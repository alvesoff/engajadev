// Sair e sessão vencida, no modo api com o fetch simulado: Sair só diz que saiu quando o servidor encerrou a sessão; a
// sessão que acaba no meio do uso leva ao Entrar com o motivo, uma vez só, e devolve a tela e o que a pessoa escrevia; e o
// Voltar do navegador não mostra a conta de quem já saiu. E as telas da conta sem becos: dois toques, link novo na mesma aba,
// cancelar a troca de e-mail, Entrar e Cadastro com a sessão aberta e o @ com maiúsculas.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const POST_7 = { id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: AGORA - 36e5, editadoEm: null, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' }, curtidas: 4, comentarios: 0, curtiu: false };
const VENCIDA = [401, { erro: 'Você não está conectado. Entre para continuar.' }];
const MOTIVO = 'Sua sessão terminou. Entre de novo para continuar de onde parou.';

let rotas;
let chamadas;
let contaDaSessao; // de quem é a sessão no servidor, se outra aba já trocou
let ouvintes;
let gravados; // o que o servidor gravou no nome da conta da sessão
const placar = (periodo, tipo) => [`GET /api/rankings?periodo=${periodo}&tipo=${tipo}`, [200, { pessoas: [] }]];
const comSessao = (eu = EU_API) => ({
  'GET /api/auth/eu': [200, eu],
  'GET /api/regras': [200, {}],
  'GET /api/posts?limite=50': [200, { posts: [POST_7], proximo: null }],
  'GET /api/posts/destaque': [200, { destaque: null }],
  'GET /api/posts/7?comentarios=0': [200, { post: POST_7 }],
  'GET /api/posts/7/comentarios?limite=20': [200, { comentarios: [], total: 0, proximo: null }],
  ...Object.fromEntries([placar('semana', 'engajador'), placar('semana', 'criador'), placar('geral', 'engajador'), placar('geral', 'criador')]),
  'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, semana: 9, hoje: { engajador: 2, criador: 1 }, extrato: [], proximo: null, resgates: [] }],
  'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
  'GET /api/notificacoes': [200, { notificacoes: [], proximo: null, naoLidas: 0 }],
  'GET /api/premios': [200, { premios: [] }],
  'GET /api/auth/sessoes': [200, { outras: 0 }],
  'GET /api/termos': [200, { versao: '1' }],
  [`GET /api/usuarios/${eu.usuario}`]: [200, { usuario: eu, pontos: { total: 9 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }],
});
const publicas = ['GET /api/regras', 'GET /api/termos'];
/** A sessão acabou no servidor: tudo o que pede conta responde 401. */
const vencer = () => {
  const antes = rotas;
  rotas = new Proxy({}, { get: (_, chave) => (publicas.includes(chave) || String(chave).includes('/rankings') ? antes[chave] : VENCIDA) });
};
function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
  if (contaDaSessao && !chave.startsWith('GET')) {
    // como o servidor de verdade: sem dizer de que conta é a tela, o pedido vale para quem está na sessão
    const recusa = init.headers?.['x-conta'] && init.headers['x-conta'] !== contaDaSessao;
    if (!recusa) gravados.push(chave);
    return Promise.resolve(new Response(JSON.stringify(recusa ? { erro: 'Você entrou com outra conta neste navegador.', outraConta: true } : {}), { status: recusa ? 409 : 200, headers: { 'content-type': 'application/json' } }));
  }
  const r = typeof rotas[chave] === 'function' ? rotas[chave]() : rotas[chave];
  if (r === 'cair') return Promise.reject(new TypeError('Failed to fetch'));
  const [status, corpo] = r || [404, { erro: `sem rota simulada: ${chave}` }];
  return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}
function memoria() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear(), get length() { return m.size; } };
}
const pedidos = (chave) => chamadas.filter((c) => c.chave === chave);

let navegar;
function Navegar() {
  navegar = useNavigate();
  return null;
}
/** Abre um endereço como uma página nova do navegador (o que ele guarda continua). Devolve o servidor da página. */
async function abrir(rota) {
  cleanup();
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  servidor.recomecar = undefined;
  const iniciar = (await import('../fonte-api.js')).default;
  servidor.recomecar = vi.fn();
  await iniciar();
  const [{ ProvedorEstado }, { default: App }] = [await import('../estado.jsx'), await import('../App.jsx')];
  render(
    <MemoryRouter initialEntries={[window.location.pathname + window.location.search + window.location.hash]}>
      <ProvedorEstado>
        <App />
        <Navegar />
      </ProvedorEstado>
    </MemoryRouter>,
    { container: document.getElementById('raiz') },
  );
  return servidor;
}
const tocarEmSair = async () => fireEvent.click(within(await screen.findByRole('navigation', { name: 'Sua conta' }, ESPERA)).getByRole('link', { name: 'Sair' }));
const mudarDePagina = (tipo) => act(async () => void window.dispatchEvent(Object.assign(new Event(tipo), { persisted: true })));
const escrever = (campo, value) => fireEvent.change(campo, { target: { value } });

beforeEach(() => {
  rotas = comSessao();
  chamadas = [];
  contaDaSessao = null;
  gravados = [];
  // o Node novo traz um localStorage próprio, sem valor, que esconde o do jsdom
  vi.stubGlobal('localStorage', memoria());
  vi.stubGlobal('sessionStorage', memoria());
  document.body.innerHTML = '<div id="raiz"></div>';
  // cada página aberta põe os seus ouvintes na janela: eles saem junto com o teste
  ouvintes = [];
  const por = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((...a) => {
    ouvintes.push(a);
    por(...a);
  });
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const [tipo, fn, o] of ouvintes) window.removeEventListener(tipo, fn, o);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Sair', () => {
  it.each([
    ['a conexão falha', 'cair', /conexão falhou\. Sua conta continua aberta/],
    ['o servidor falha', [500, { erro: 'Algo deu errado.' }], /Não deu para sair agora\. Sua conta continua aberta/],
  ])('se %s, avisa que a conta continua aberta e deixa tentar de novo', async (_, falha, texto) => {
    const servidor = await abrir('/conta');
    rotas['POST /api/auth/sair'] = falha;
    await tocarEmSair();
    expect(await screen.findByText(texto, {}, ESPERA)).toBeTruthy();
    expect(servidor.recomecar).not.toHaveBeenCalled();
    rotas['POST /api/auth/sair'] = [200, {}];
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar'), ESPERA);
    expect(pedidos('POST /api/auth/sair')).toHaveLength(2);
  });

  it('dois toques mandam um pedido só, e quem saiu não lê que a sessão terminou', async () => {
    const servidor = await abrir('/conta');
    rotas['POST /api/auth/sair'] = [200, {}];
    await tocarEmSair();
    await tocarEmSair();
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar'), ESPERA);
    expect(pedidos('POST /api/auth/sair')).toHaveLength(1);
    vencer();
    await abrir('/carteira');
    expect(window.location.pathname + window.location.search).toBe('/entrar');
    expect(screen.queryByText(MOTIVO)).toBeNull();
  });
});

describe('Voltar do navegador depois de sair', () => {
  it('a página guardada fica escondida e é carregada de novo, sem mostrar a conta', async () => {
    const servidor = await abrir('/carteira');
    rotas['POST /api/auth/sair'] = [200, {}];
    await servidor.sair();
    await mudarDePagina('pagehide');
    const raiz = document.getElementById('raiz');
    expect(raiz.style.visibility).toBe('hidden');
    servidor.recomecar.mockClear();
    await mudarDePagina('pageshow');
    expect(raiz.style.visibility).toBe('hidden');
    expect(servidor.recomecar).toHaveBeenCalledWith('/carteira');
  });

  it('se quem saiu foi outra aba, também', async () => {
    const servidor = await abrir('/carteira');
    await mudarDePagina('pagehide');
    localStorage.clear(); // a outra aba saiu
    await mudarDePagina('pageshow');
    expect(document.getElementById('raiz').style.visibility).toBe('hidden');
    expect(servidor.recomecar).toHaveBeenCalledWith('/carteira');
  });

  it('com a conta ainda conectada, a página volta como estava', async () => {
    const servidor = await abrir('/carteira');
    await mudarDePagina('pagehide');
    await mudarDePagina('pageshow');
    expect(document.getElementById('raiz').style.visibility).toBe('');
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });
});

describe('Sessão vencida', () => {
  it.each(['/feed', '/p/7', '/postar', '/u/anadev', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/como-pontuar'])('%s, aberta com a sessão vencida, leva ao Entrar com o motivo e volta para ela', async (rota) => {
    await abrir('/feed');
    vencer();
    await abrir(rota);
    expect(window.location.pathname + window.location.search).toBe('/entrar?sessao=vencida');
    expect(await screen.findByText(MOTIVO, {}, ESPERA)).toBeTruthy();
    rotas = { ...comSessao(), 'POST /api/auth/entrar': [200, EU_API] };
    const { servidor } = await import('../fonte.js');
    escrever(screen.getByLabelText(/e-mail/i), 'anadev@exemplo.com');
    escrever(screen.getByLabelText(/^senha/i), 'senha-forte-123');
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith(rota), ESPERA);
  });

  it('quem nunca entrou neste navegador só vê o Entrar', async () => {
    vencer();
    await abrir('/carteira');
    expect(window.location.search).toBe('');
    expect(screen.queryByText(MOTIVO)).toBeNull();
  });

  it('no meio do uso: o comentário não mostra erro, a pessoa vai ao Entrar uma vez só e o texto volta', async () => {
    const servidor = await abrir('/p/7');
    const texto = 'Um comentário comprido que deu trabalho para escrever.';
    escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), texto);
    vencer();
    fireEvent.submit(document.querySelector('form.comentar, form.comentar-barra, form'));
    servidor.conta().catch(() => {}); // outro pedido no mesmo instante
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?sessao=vencida'), ESPERA);
    await act(() => new Promise((ok) => setTimeout(ok, 30)));
    expect(servidor.recomecar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/não está conectado/)).toBeNull();

    rotas = comSessao();
    await abrir('/p/7');
    expect((await screen.findByRole('textbox', { name: /coment/i }, ESPERA)).value).toBe(texto);
    // continua lá ao recarregar, até ser enviado
    await abrir('/p/7');
    expect((await screen.findByRole('textbox', { name: /coment/i }, ESPERA)).value).toBe(texto);
    rotas['POST /api/posts/7/comentarios'] = [201, { comentario: { id: 90, texto, criadoEm: AGORA, autor: EU_API }, pontos: 3 }];
    fireEvent.submit(document.querySelector('form.comentar-caixa'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /coment/i }).value).toBe(''), ESPERA);
    expect(sessionStorage.length).toBe(0);
    await abrir('/p/7');
    expect((await screen.findByRole('textbox', { name: /coment/i }, ESPERA)).value).toBe('');
  });

  it('o que uma pessoa escrevia não aparece para outra que entra no mesmo navegador', async () => {
    const servidor = await abrir('/p/7');
    escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), 'Texto que é só da Ana, de mais ninguém.');
    vencer();
    servidor.conta().catch(() => {});
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalled(), ESPERA);
    const BIA = { ...EU_API, id: 2, nome: 'Bia', usuario: 'bia', email: 'bia@exemplo.com' };
    rotas = { ...comSessao(BIA), 'POST /api/auth/entrar': [200, BIA] };
    await expect(servidor.entrar('bia@exemplo.com', 'senha-forte-123')).resolves.toBe('/feed');
    await abrir('/p/7');
    expect((await screen.findByRole('textbox', { name: /coment/i }, ESPERA)).value).toBe('');
    expect(sessionStorage.length).toBe(0);
  });

  it('Postar volta com o link, o título e a descrição', async () => {
    const servidor = await abrir('/postar');
    escrever(await screen.findByLabelText(/link/i, { selector: 'input' }, ESPERA), 'https://dev.to/anadev/filas');
    fireEvent.click(await screen.findByRole('button', { name: 'Conferir o post' }, ESPERA)); // a busca da prévia termina antes
    escrever(await screen.findByRole('textbox', { name: /^Título/ }, ESPERA), 'Filas no Node');
    vencer();
    servidor.conta().catch(() => {});
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalled(), ESPERA);
    rotas = comSessao();
    await abrir('/postar');
    expect((await screen.findByRole('textbox', { name: /^Título/ }, ESPERA)).value).toBe('Filas no Node');
  });

  // A sessão vence com a tela aberta, a pessoa entra de novo e a mesma tela abre outra vez.
  const vencerEVoltar = async (servidor, rota, eu, extras) => {
    vencer();
    act(() => void servidor.conta().catch(() => {}));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?sessao=vencida'), ESPERA);
    rotas = { ...comSessao(eu), ...extras };
    return abrir(rota);
  };
  const ADMIN = { ...EU_API, admin: true };

  it('Prêmios do Admin: a janela que estava aberta volta com o que foi escrito, e só o que mudou é salvo', async () => {
    const caneca = { id: 4, nome: 'Caneca', descricao: 'De louça', custo: 50, estoque: 9, tipo: 'brinde', diasDestaque: null, ativo: true };
    const catalogo = (estoque) => ({ 'GET /api/admin/premios': [200, { premios: [{ ...caneca, estoque }] }], 'GET /api/admin/resgates?status=pendente&limite=1': [200, { resgates: [], proximo: null, pendentes: 0 }] });
    rotas = { ...comSessao(ADMIN), ...catalogo(9) };
    let servidor = await abrir('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Caneca' }, ESPERA));
    escrever(await screen.findByLabelText(/^Descrição/, {}, ESPERA), 'De louça, com o logo');
    // enquanto isso alguém resgatou uma: o estoque da janela ficou velho e não pode ser gravado por cima
    await vencerEVoltar(servidor, '/admin/premios', ADMIN, { ...catalogo(8), 'PUT /api/admin/premios/4': [200, { ...caneca, estoque: 8, descricao: 'De louça, com o logo' }] });
    expect((await screen.findByLabelText(/^Descrição/, {}, ESPERA)).value).toBe('De louça, com o logo');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar mudanças' }));
    await waitFor(() => expect(pedidos('PUT /api/admin/premios/4').map((c) => c.corpo)).toEqual([{ descricao: 'De louça, com o logo' }]), ESPERA);

    // prêmio novo
    rotas = { ...comSessao(ADMIN), ...catalogo(8) };
    servidor = await abrir('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar prêmio' }, ESPERA));
    escrever(await screen.findByLabelText(/^Nome/, {}, ESPERA), 'Camiseta');
    await vencerEVoltar(servidor, '/admin/premios', ADMIN, catalogo(8));
    expect((await screen.findByLabelText(/^Nome/, {}, ESPERA)).value).toBe('Camiseta');
    expect(screen.getByRole('heading', { name: 'Criar prêmio' })).toBeTruthy();
    // uma vez só: na próxima visita nenhuma janela abre sozinha
    await abrir('/admin/premios');
    await screen.findByRole('button', { name: 'Editar Caneca' }, ESPERA);
    expect(screen.queryByLabelText(/^Nome/)).toBeNull();
  });

  it('Regras do Admin: só os valores mudados voltam, por cima das regras que valem agora', async () => {
    const { REGRAS, FAIXAS_REGRAS } = await vi.importActual('../dados.js');
    const regras = (mudou = {}) => ({ 'GET /api/admin/regras': [200, { regras: Object.entries(FAIXAS_REGRAS).map(([chave, [min, max]]) => ({ chave, min, max, valor: mudou[chave] ?? REGRAS[chave.split('.')[0]][chave.split('.')[1]] })) }], 'GET /api/admin/resgates?status=pendente&limite=1': [200, { resgates: [], proximo: null, pendentes: 0 }] });
    rotas = { ...comSessao(ADMIN), ...regras() };
    const servidor = await abrir('/admin/regras');
    escrever(await screen.findByLabelText('Comentar um post', {}, ESPERA), '4');
    await vencerEVoltar(servidor, '/admin/regras', ADMIN, regras({ 'limites.postsPorDia': 7 }));
    expect((await screen.findByLabelText('Comentar um post', {}, ESPERA)).value).toBe('4');
    expect(screen.getByLabelText('Posts por dia').value).toBe('7');
    expect(screen.getByText('1 mudança para revisar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(screen.getByText('Nenhuma mudança')).toBeTruthy();
  });

  it('Denúncia de post: a janela volta com o motivo e o detalhe', async () => {
    const motivos = { 'GET /api/denuncias/motivos': [200, { motivos: { spam: 'Propaganda', outro: 'Outro' } }] };
    rotas = { ...comSessao(), ...motivos };
    const servidor = await abrir('/p/7');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    fireEvent.click(await screen.findByLabelText('Outro', {}, ESPERA));
    escrever(screen.getByLabelText(/^O que aconteceu/), 'O link leva a um golpe.');
    await vencerEVoltar(servidor, '/p/7', EU_API, motivos);
    expect((await screen.findByLabelText(/^O que aconteceu/, {}, ESPERA)).value).toBe('O link leva a um golpe.');
    expect(screen.getByLabelText('Outro').checked).toBe(true);
  });

  it('Denúncia de perfil: a janela volta com o motivo e o detalhe', async () => {
    const extras = {
      'GET /api/usuarios/brunoqa': [200, { usuario: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa', bio: '', criadoEm: AGORA }, pontos: { total: 0 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }],
      'GET /api/denuncias/motivos?de=perfil': [200, { motivos: { spam: 'Propaganda', outro: 'Outro' } }],
    };
    rotas = { ...comSessao(), ...extras };
    const servidor = await abrir('/u/brunoqa');
    fireEvent.click(await screen.findByRole('button', { name: /^Denunciar/ }, ESPERA));
    fireEvent.click(await screen.findByLabelText('Outro', {}, ESPERA));
    escrever(screen.getByLabelText(/^O que aconteceu/), 'Finge ser outra pessoa.');
    await vencerEVoltar(servidor, '/u/brunoqa', EU_API, extras);
    expect((await screen.findByLabelText(/^O que aconteceu/, {}, ESPERA)).value).toBe('Finge ser outra pessoa.');
    expect(screen.getByLabelText('Outro').checked).toBe(true);
  });

  describe('com duas abas', () => {
    const TEXTO = 'Um comentário comprido que deu trabalho para escrever.';
    /** Outra aba mexe na conta lembrada: o navegador muda o valor e avisa as outras. */
    const outraAba = (conta) => {
      const chave = 'engajadev:conta';
      if (conta) localStorage.setItem(chave, conta);
      else localStorage.removeItem(chave);
      window.dispatchEvent(new StorageEvent('storage', { key: chave, newValue: conta }));
    };

    it('a conta saiu na outra: esta vai ao Entrar sem falar em sessão vencida e não guarda o texto', async () => {
      const servidor = await abrir('/p/7');
      escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), TEXTO);
      outraAba(null);
      vencer();
      fireEvent.submit(document.querySelector('form.comentar, form.comentar-barra, form'));
      await waitFor(() => expect(servidor.recomecar).toHaveBeenCalled(), ESPERA);
      expect(servidor.recomecar.mock.calls).toEqual([['/entrar']]);
      expect(sessionStorage.length).toBe(0);
    });

    it.each([['saiu', null], ['deu lugar a outra conta', '2']])('a conta %s na outra: o texto que esta já tinha guardado é apagado', async (_, conta) => {
      const servidor = await abrir('/p/7');
      escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), TEXTO);
      vencer();
      act(() => void servidor.conta().catch(() => {}));
      await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?sessao=vencida'), ESPERA);
      await abrir('/entrar?sessao=vencida');
      expect(sessionStorage.getItem('engajadev:volta')).toContain(TEXTO);
      expect(sessionStorage.getItem('engajadev:rascunhos')).toContain(TEXTO);
      outraAba(conta);
      expect(sessionStorage.length).toBe(0);
    });

    it('a outra entrou com outra conta: esta recomeça no Feed, já na conta nova, sem levar o texto', async () => {
      const servidor = await abrir('/p/7');
      escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), TEXTO);
      outraAba(null);
      expect(servidor.recomecar).not.toHaveBeenCalled();
      outraAba('1'); // entrou de novo com a mesma conta: nada muda aqui
      expect(servidor.recomecar).not.toHaveBeenCalled();
      outraAba('2');
      outraAba('2');
      expect(servidor.recomecar.mock.calls).toEqual([['/feed']]);
      expect(sessionStorage.length).toBe(0);
    });

    // O aviso entre abas pode não chegar (navegador que bloqueia o armazenamento, aba congelada, ou a outra ainda abrindo).
    it('sem o aviso entre abas: o comentário não é gravado no nome da outra conta, e a tela recomeça sem mostrar erro', async () => {
      const servidor = await abrir('/p/7');
      escrever(await screen.findByRole('textbox', { name: /coment/i }, ESPERA), TEXTO);
      contaDaSessao = '2';
      fireEvent.submit(document.querySelector('form.comentar, form.comentar-barra, form'));
      await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
      expect(gravados).toEqual([]);
      expect(screen.queryByText(/outra conta/)).toBeNull();
      expect(sessionStorage.length).toBe(0);
    });

    it('sem o aviso entre abas: nada do que muda alguma coisa vale no nome da outra conta', async () => {
      const servidor = await abrir('/feed');
      const { acoesAdmin } = await import('../admin-acoes.js');
      contaDaSessao = '2';
      const acoes = [
        () => servidor.comentar('7', TEXTO),
        () => servidor.curtir('7', true),
        () => servidor.postar({ url: 'https://dev.to/a/b', titulo: 'Filas', descricao: '' }),
        () => servidor.editarPost('7', { titulo: 'Filas', descricao: '' }),
        () => servidor.removerPost('7'),
        () => servidor.denunciar('7', { motivo: 'spam' }),
        () => servidor.denunciar('7', { motivo: 'spam' }, '9'),
        () => servidor.apagarComentario('7', '9'),
        () => servidor.resgatar('1', { custo: 4, chave: 'c' }),
        () => servidor.salvarPerfil({ nome: 'Ana', bio: '' }),
        () => servidor.trocarSenha({ senhaAtual: 'a', senhaNova: 'b' }),
        () => servidor.mudarEmail({ senhaAtual: 'a', emailNovo: 'b@exemplo.com' }),
        () => servidor.cancelarTrocaEmail(),
        () => servidor.sairDosOutros(),
        () => servidor.excluirConta({ senha: 'a' }),
        () => servidor.aceitarTermos('1'),
        () => servidor.salvarRegrasAdmin({ 'pontos.curtir': 2 }),
        () => acoesAdmin.criarPremio({ nome: 'Caneca' }, []),
        () => acoesAdmin.editarPremio(4, { custo: 9 }),
        () => acoesAdmin.atender(3, 'entregue'),
        () => acoesAdmin.manter('7'),
        () => acoesAdmin.devolver('7'),
      ];
      const falhas = [];
      const antes = chamadas.length;
      for (const acao of acoes) acao().catch((e) => falhas.push(e.message));
      await act(() => new Promise((ok) => setTimeout(ok, 50)));
      expect(chamadas.slice(antes).filter((c) => !c.chave.startsWith('GET'))).toHaveLength(acoes.length);
      expect(gravados).toEqual([]);
      expect(falhas).toEqual([]);
      expect(servidor.recomecar.mock.calls).toEqual([['/feed']]);
    });

    it('a outra saiu com esta aba parada: o texto guardado some quando ela abre de novo', async () => {
      sessionStorage.setItem('engajadev:volta', JSON.stringify({ id: '1', rota: '/p/7', textos: { 'comentar:7': TEXTO } }));
      rotas['GET /api/auth/eu'] = VENCIDA;
      await abrir('/entrar');
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('401 com a sessão ainda valendo, ou sem conseguir conferir, mostra o erro e fica na tela (sem ir e voltar do Entrar)', async () => {
    const servidor = await abrir('/conta');
    for (const eu of [[200, EU_API], 'cair']) {
      rotas = { ...comSessao(), 'PUT /api/auth/perfil': VENCIDA, 'GET /api/auth/eu': eu };
      await expect(servidor.salvarPerfil({ nome: 'Ana', bio: '' })).rejects.toMatchObject({ status: 401 });
    }
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });
});

// Quem entrou volta à página pelo Entrar já com a sessão: é a mesma conta de destino do botão Entrar (link-direto.e2e.mjs o usa).
describe('Link aberto por quem não tem conta', () => {
  const onde = () => window.location.pathname + window.location.search;
  const chegarSemConta = async (rota) => {
    vencer();
    await abrir(rota);
    expect(onde()).toBe('/entrar');
  };

  it.each(['/p/7', '/p/7?de=email', '/u/brunoqa', '/u/brunoqa/seguidores'])('%s: depois de recarregar o Entrar e entrar, volta para ele, uma vez só', async (rota) => {
    await chegarSemConta(rota);
    await abrir('/entrar');
    await abrir('/cadastro');
    rotas = comSessao();
    await abrir('/entrar');
    expect(onde()).toBe(rota);
    await abrir('/entrar');
    expect(onde()).toBe('/feed');
  });

  it('vale o último link aberto', async () => {
    await chegarSemConta('/p/7');
    await chegarSemConta('/u/brunoqa');
    rotas = comSessao();
    await abrir('/entrar');
    expect(onde()).toBe('/u/brunoqa');
  });

  it.each(['https://golpe.example/feed', '//golpe.example/feed', '/\\golpe.example/feed', 'javascript:alert(1)', '/entrar', '/nao-existe', 'feed'])('%s guardado no lugar da tela é ignorado: vai ao Feed', async (rota) => {
    sessionStorage.setItem('engajadev:pedida', rota);
    await abrir('/entrar');
    expect(onde()).toBe('/feed');
  });

  it('navegador que bloqueia o armazenamento: o Entrar abre, e entrar leva ao Feed', async () => {
    const bloqueado = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('sessionStorage', { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado });
    await chegarSemConta('/p/7');
    rotas = comSessao();
    await abrir('/entrar');
    expect(onde()).toBe('/feed');
  });
});

describe('Dois toques e link novo na mesma aba', () => {
  const semSessao = () => {
    rotas['GET /api/auth/eu'] = VENCIDA;
  };
  const enviarDuasVezes = () => act(async () => {
    const form = document.querySelector('form');
    // os dois no mesmo instante, antes de o botão travar
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  const preencherSenha = async (senha) => {
    escrever(await screen.findByLabelText('Senha nova', {}, ESPERA), senha);
    escrever(screen.getByLabelText('Repita a senha nova'), senha);
  };

  it('Mandar o link: um pedido só, e depois dá para pedir outro', async () => {
    semSessao();
    rotas['POST /api/auth/esqueci-senha'] = [200, { mensagem: 'Enviamos um link.' }];
    await abrir('/esqueci-senha');
    escrever(await screen.findByLabelText('E-mail da conta', {}, ESPERA), 'ana@exemplo.com');
    await enviarDuasVezes();
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir outro link' }, ESPERA));
    expect(pedidos('POST /api/auth/esqueci-senha')).toHaveLength(1);
    await enviarDuasVezes();
    await screen.findByRole('heading', { name: 'Confira seu e-mail' }, ESPERA);
    expect(pedidos('POST /api/auth/esqueci-senha')).toHaveLength(2);
  });

  it('Criar senha nova: um pedido só, e quem criou não lê que o link venceu; se falhar, dá para repetir', async () => {
    semSessao();
    let n = 0;
    rotas['POST /api/auth/redefinir-senha'] = () => ['cair', [200, { ok: true }], [400, { erro: 'Este link não vale mais.', campo: 'token' }]][n++];
    await abrir('/redefinir-senha#token=bom');
    await preencherSenha('senha-nova-123');
    await enviarDuasVezes();
    expect(await screen.findByText(/Sem conexão com o servidor/, {}, ESPERA)).toBeTruthy();
    expect(pedidos('POST /api/auth/redefinir-senha')).toHaveLength(1);
    await enviarDuasVezes();
    expect(await screen.findByRole('heading', { name: 'Senha nova criada' }, ESPERA)).toBeTruthy();
    expect(pedidos('POST /api/auth/redefinir-senha')).toHaveLength(2);
  });

  it('senha: o link novo aberto na aba do link vencido mostra o formulário e vai com o token novo', async () => {
    semSessao();
    rotas['POST /api/auth/redefinir-senha'] = [400, { erro: 'Este link não vale mais.', campo: 'token' }];
    await abrir('/redefinir-senha#token=velho');
    await preencherSenha('senha-nova-123');
    await enviarDuasVezes();
    await screen.findByRole('heading', { name: 'Link vencido' }, ESPERA);
    rotas['POST /api/auth/redefinir-senha'] = [200, { ok: true }];
    act(() => navegar('/redefinir-senha#token=novo'));
    await preencherSenha('senha-nova-456');
    await enviarDuasVezes();
    await screen.findByRole('heading', { name: 'Senha nova criada' }, ESPERA);
    expect(pedidos('POST /api/auth/redefinir-senha').map((c) => c.corpo.token)).toEqual(['velho', 'novo']);
  });

  it('e-mail: o link novo aberto na aba do link vencido confirma, e a resposta atrasada do antigo não conta', async () => {
    semSessao();
    let responderVelho;
    const velho = new Promise((ok) => {
      responderVelho = ok;
    });
    vi.stubGlobal('fetch', vi.fn((url, init) => (init?.body?.includes('velho') ? velho.then(() => responder(url, init)) : responder(url, init))));
    rotas['POST /api/auth/confirmar-email'] = () => (chamadas.at(-1).corpo.token === 'novo' ? [200, { ok: true, email: 'novo@exemplo.com' }] : [400, { erro: 'Este link não vale mais.', campo: 'token' }]);
    await abrir('/confirmar-email#token=velho');
    await screen.findByRole('heading', { name: 'Confirmando seu e-mail' }, ESPERA);
    act(() => navegar('/confirmar-email#token=novo'));
    expect(await screen.findByRole('heading', { name: 'E-mail confirmado' }, ESPERA)).toBeTruthy();
    responderVelho();
    await act(() => new Promise((ok) => setTimeout(ok, 30)));
    expect(screen.getByRole('heading', { name: 'E-mail confirmado' })).toBeTruthy();
  });
});

describe('Cancelar a troca de e-mail', () => {
  beforeEach(() => {
    rotas = comSessao({ ...EU_API, emailPendente: 'outro@exemplo.com' });
  });

  it('se falhar, diz o motivo e o botão continua lá para tentar de novo', async () => {
    rotas['POST /api/auth/cancelar-email'] = 'cair';
    await abrir('/conta');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar troca' }, ESPERA));
    expect(await screen.findByText(/Sem conexão com o servidor/, {}, ESPERA)).toBeTruthy();
    expect(screen.getByText(/Falta confirmar outro@exemplo.com/)).toBeTruthy();
    rotas['POST /api/auth/cancelar-email'] = [200, {}];
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar troca' }, ESPERA));
    expect(await screen.findByText(/^Troca cancelada/, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/Sem conexão com o servidor/)).toBeNull();
  });

  it('dois cliques no mesmo instante: um pedido só e nenhum erro', async () => {
    rotas['POST /api/auth/cancelar-email'] = [200, {}];
    const falhas = [];
    const ouvir = (e) => falhas.push(e);
    process.on('unhandledRejection', ouvir);
    await abrir('/conta');
    const botao = await screen.findByRole('button', { name: 'Cancelar troca' }, ESPERA);
    await act(async () => {
      botao.click();
      botao.click();
    });
    expect(await screen.findByText(/^Troca cancelada/, {}, ESPERA)).toBeTruthy();
    await new Promise((ok) => setTimeout(ok, 20));
    process.off('unhandledRejection', ouvir);
    expect(falhas).toEqual([]);
    expect(pedidos('POST /api/auth/cancelar-email')).toHaveLength(1);
  });
});

describe('Entrar e Cadastro com a sessão aberta', () => {
  it.each(['/entrar', '/cadastro', '/cadastro?etapa=2'])('%s vai ao Feed', async (rota) => {
    await abrir(rota);
    expect(window.location.pathname + window.location.search).toBe('/feed');
    expect(await screen.findByRole('heading', { name: 'Feed' }, ESPERA)).toBeTruthy();
  });

  it.each(['/entrar', '/cadastro'])('%s, por um link dentro do site, também', async (rota) => {
    await abrir('/termos');
    await screen.findByRole('heading', { level: 1, name: 'Termos de uso' }, ESPERA);
    act(() => navegar(rota));
    expect(await screen.findByRole('heading', { name: 'Feed' }, ESPERA)).toBeTruthy();
  });

  it('quem acabou de criar a conta segue nas etapas 2 e 3 do Cadastro', async () => {
    rotas['GET /api/auth/eu'] = VENCIDA;
    rotas['POST /api/auth/cadastro'] = [201, EU_API];
    const servidor = await abrir('/cadastro');
    escrever(await screen.findByLabelText('Nome', {}, ESPERA), 'Ana Dev');
    escrever(screen.getByLabelText('E-mail'), 'anadev@exemplo.com');
    escrever(screen.getByLabelText('Senha'), 'senha-forte-123');
    escrever(screen.getByLabelText('Confirmar senha'), 'senha-forte-123');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    escrever(await screen.findByLabelText('Seu @usuário', {}, ESPERA), 'anadev');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByRole('heading', { name: 'Seu primeiro post' }, ESPERA)).toBeTruthy();
    expect(servidor.recomecar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Pular e ir para o feed' }));
    expect(servidor.recomecar).toHaveBeenCalledWith('/feed');
  });
});

describe('Perfil com o @ em outras maiúsculas', () => {
  const perfil = (u) => [200, { usuario: { ...u, bio: '', criadoEm: AGORA }, pontos: { total: 3 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }];

  it('abre o perfil da pessoa, mesmo quando o @ gravado também tem maiúsculas', async () => {
    rotas['GET /api/usuarios/carlaux'] = perfil({ id: 3, nome: 'Carla Souza', usuario: 'CarlaUX' });
    await abrir('/u/carlaux');
    expect(await screen.findByRole('heading', { level: 1, name: 'Carla Souza' }, ESPERA)).toBeTruthy();
    expect(screen.getByText(/@CarlaUX/)).toBeTruthy();
  });

  it('o próprio @ em maiúsculas abre o próprio perfil', async () => {
    rotas['GET /api/usuarios/ANADEV'] = rotas['GET /api/usuarios/anadev'];
    await abrir('/u/ANADEV');
    expect(await screen.findByRole('link', { name: 'Editar perfil' }, ESPERA)).toBeTruthy();
  });

  it('quem não existe continua "Perfil não encontrado"', async () => {
    await abrir('/u/Ninguem');
    expect(await screen.findByRole('heading', { level: 1, name: 'Perfil não encontrado' }, ESPERA)).toBeTruthy();
  });
});

describe('Perfil de alguém que o site ainda não conhece', () => {
  const PERFIL = 'GET /api/usuarios/carla_codes';

  it('404: diz que o perfil não existe, sem oferecer nova tentativa', async () => {
    rotas[PERFIL] = [404, { erro: 'Usuário não encontrado.' }];
    await abrir('/u/carla_codes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Perfil não encontrado' }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it.each([
    ['503', [503, { erro: 'Fora do ar.' }]],
    ['sem rede', () => 'cair'],
  ])('%s: diz que não deu para carregar, e Tentar de novo abre o perfil', async (_, falha) => {
    rotas[PERFIL] = falha;
    await abrir('/u/carla_codes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Não deu para carregar o perfil' }, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Perfil não encontrado')).toBeNull();
    expect(screen.queryByText(/Ninguém usa esse @/)).toBeNull();
    rotas[PERFIL] = [200, { usuario: { id: 3, nome: 'Carla Mendes', usuario: 'carla_codes', bio: '', criadoEm: AGORA }, pontos: { total: 3 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }];
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Carla Mendes' }, ESPERA)).toBeTruthy();
  });
});

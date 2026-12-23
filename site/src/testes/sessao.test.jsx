// Sair e sessão vencida, no modo api com o fetch simulado: Sair só diz que saiu quando o servidor encerrou a sessão; a
// sessão que acaba no meio do uso leva ao Entrar com o motivo, uma vez só, e devolve a tela e o que a pessoa escrevia; e o
// Voltar do navegador não mostra a conta de quem já saiu.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const POST_7 = { id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: AGORA - 36e5, editadoEm: null, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' }, curtidas: 4, comentarios: 0, curtiu: false };
const VENCIDA = [401, { erro: 'Você não está conectado. Entre para continuar.' }];
const MOTIVO = 'Sua sessão terminou. Entre de novo para continuar de onde parou.';

let rotas;
let chamadas;
let ouvintes;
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
    <MemoryRouter initialEntries={[window.location.pathname + window.location.search]}>
      <ProvedorEstado>
        <App />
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
    // uma vez só: na próxima visita o campo começa vazio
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
    fireEvent.click(screen.getByRole('button', { name: 'Conferir o post' }));
    escrever(await screen.findByRole('textbox', { name: /^Título/ }, ESPERA), 'Filas no Node');
    vencer();
    servidor.conta().catch(() => {});
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalled(), ESPERA);
    rotas = comSessao();
    await abrir('/postar');
    expect((await screen.findByRole('textbox', { name: /^Título/ }, ESPERA)).value).toBe('Filas no Node');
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

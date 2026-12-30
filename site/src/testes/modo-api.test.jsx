// Modo api (VITE_FONTE=api) com o fetch simulado: as telas e fonte-api.js conversam com /api no formato do backend
// (backend/src/rotas). Cada teste carrega os módulos de novo, com VITE_FONTE=api, e começa sem nenhum dado de exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();

const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: 'Back-end.', criadoEm: AGORA - 864e5 * 30, admin: false };
const autor = (id, nome, usuario) => ({ id, nome, usuario });
const POST_7 = { id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: 'Como escrevo testes.', rede: 'devto', criadoEm: AGORA - 2 * 36e5, editadoEm: null, autor: autor(2, 'Bruno QA', 'brunoqa'), curtidas: 4, comentarios: 1, curtiu: false };
const POST_8 = { id: 8, url: 'https://www.tabnews.com.br/anadev/filas', titulo: 'Filas no Node', descricao: '', rede: 'tabnews', criadoEm: AGORA - 10 * 6e4, editadoEm: null, autor: autor(1, 'Ana Dev', 'anadev'), curtidas: 0, comentarios: 0, curtiu: false };
const REGRAS_API = {
  pontos: { curtir: 2, comentar: 5, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3, cadastrosPorIpHora: 10, denunciasPorDia: 10 },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};
const ranking = (pessoas) => ({ periodo: 'semana', tipo: 'engajador', inicio: 0, fim: 0, minimo: 1, pessoas });

// Respostas do backend por "MÉTODO /caminho". Um teste troca as que precisa.
let rotas;
let chamadas;
function respostasPadrao({ logado = true } = {}) {
  return {
    'GET /api/auth/eu': logado ? [200, EU_API] : [401, { erro: 'Entre na sua conta para continuar.' }],
    'GET /api/regras': [200, REGRAS_API],
    'GET /api/posts?limite=50': [200, { posts: [POST_8, POST_7], proximo: null, destaques: [] }],
    'GET /api/rankings?periodo=semana&tipo=engajador': [200, ranking([{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 12 }, { posicao: 2, id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 6 }])],
    'GET /api/rankings?periodo=semana&tipo=criador': [200, ranking([{ posicao: 1, id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 3 }])],
    'GET /api/rankings?periodo=geral&tipo=total': [200, ranking([{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 40 }])],
    'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, resgatado: 0, porPapel: { engajador: 6, criador: 3 }, semana: 9, hoje: { engajador: 2, criador: 1, posts: 1 }, extrato: [{ id: 3, tipo: 'curtir', papel: 'engajador', pontos: 2, criadoEm: AGORA - 6e4, post: { id: 7, titulo: 'Testes que não quebram' } }], proximo: 3, resgates: [] }],
    'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
    'GET /api/premios': [200, { premios: [{ id: 1, nome: 'Adesivo', descricao: 'Um adesivo.', custo: 100, estoque: null, tipo: 'brinde', diasDestaque: null, ativo: true }] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 9, semana: 9, porPapel: { engajador: 6, criador: 3 } }, posicoes: { semana: { engajador: { posicao: 2, pontos: 6 }, criador: { posicao: 1, pontos: 3 } }, geral: { engajador: null, criador: null } }, numeros: { posts: 1, curtidasRecebidas: 0, comentariosRecebidos: 0, curtidasFeitas: 3, comentariosFeitos: 0 }, posts: [POST_8] }],
  };
}

function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
  const r = typeof rotas[chave] === 'function' ? rotas[chave](init) : rotas[chave];
  const [status, corpo] = r || [404, { erro: `sem rota simulada: ${chave}` }];
  return Promise.resolve(new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}

// Módulos novos com VITE_FONTE=api e o início do modo api (sessão, regras, feed...) já feito.
async function carregar({ rota = '/feed' } = {}) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const fonte = await import('../fonte.js');
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
  const dados = await import('../dados.js');
  return { ...fonte, dados };
}
function montar(rota, { ProvedorEstado }, { default: App }) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}
async function abrirTela(rota) {
  const m = await carregar({ rota });
  const [estado, app] = [await import('../estado.jsx'), await import('../App.jsx')];
  // a recarga de página (servidor.recomecar) vira uma chamada observável
  m.servidor.recomecar = vi.fn();
  montar(window.location.pathname, estado, app);
  return m;
}

beforeEach(() => {
  rotas = respostasPadrao();
  chamadas = [];
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Modo api · menu', () => {
  it('o item Perfil da barra leva ao @usuario de quem está logada', async () => {
    const m = await abrirTela('/feed');
    await screen.findAllByText('Filas no Node', {}, ESPERA);
    expect(m.dados.EU.usuario).toBe('anadev');
    const perfil = within(document.querySelector('.barra-baixo')).getByText('Perfil').closest('a');
    expect(perfil.getAttribute('href')).toBe('/u/anadev');
  });

  it('se o usuário da sessão muda depois do carregamento, o menu acompanha (nada fixo no módulo)', async () => {
    const m = await carregar({ rota: '/feed' });
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    Object.assign(m.dados.EU, { usuario: 'outra_pessoa' });
    m.servidor.abertura = null; // o que a abertura trouxe era da outra conta
    render(<MemoryRouter initialEntries={['/feed']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
    await screen.findAllByText('Filas no Node', {}, ESPERA);
    const hrefs = screen.getAllByRole('link', { name: /perfil/i }).map((a) => a.getAttribute('href'));
    expect(hrefs.every((h) => h === '/u/outra_pessoa')).toBe(true);
  });
});

describe('Modo api · sessão e entrar', () => {
  it('sem sessão, qualquer tela interna vai para /entrar e nenhum dado de exemplo aparece', async () => {
    rotas = respostasPadrao({ logado: false });
    const { API, dados } = await carregar({ rota: '/carteira' });
    expect(API).toBe(true);
    expect(window.location.pathname).toBe('/entrar');
    expect(dados.POSTS).toHaveLength(0); // sem sessão o feed nem é pedido
    expect(dados.PESSOAS.biaramos).toBeUndefined();
    expect(dados.EU.nome).toBe('');
    expect(dados.NOTIFICACOES).toHaveLength(0);
  });

  it('sem sessão, endereço que não existe mostra a 404 com Entrar, sem ir para o login nem mostrar a moldura', async () => {
    rotas = respostasPadrao({ logado: false });
    await abrirTela('/nada-aqui');
    expect(await screen.findByRole('heading', { level: 1, name: 'Essa página não existe' }, ESPERA)).toBeTruthy();
    expect(window.location.pathname).toBe('/nada-aqui');
    expect(within(document.getElementById('conteudo')).getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
    expect(document.querySelector('.topo:not(.topo--publico), .barra-baixo')).toBeNull();
  });

  it('com sessão, a 404 continua dentro da moldura e leva ao feed', async () => {
    await abrirTela('/nada-aqui');
    expect(await screen.findByRole('link', { name: 'Ir para o feed' }, ESPERA)).toBeTruthy();
    expect(document.querySelector('.topo')).toBeTruthy();
  });

  it.each(['/u/anadev', '/conta'])('%s: Sair, no menu da conta, encerra a sessão no servidor e recomeça no login', async (rota) => {
    const { servidor } = await abrirTela(rota);
    rotas['POST /api/auth/sair'] = [200, {}];
    // no perfil o menu abre pelo botão do alto; em Minha conta ele já está na página
    if (rota !== '/conta') fireEvent.click(await screen.findByRole('button', { name: 'Menu da conta' }, ESPERA));
    const menu = rota === '/conta' ? await screen.findByRole('navigation', { name: 'Sua conta' }, ESPERA) : await screen.findByRole('dialog', { name: 'Menu da conta' }, ESPERA);
    fireEvent.click(within(menu).getByRole('link', { name: 'Sair' }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar'));
    expect(chamadas.filter((x) => x.chave === 'POST /api/auth/sair')).toHaveLength(1);
  });

  it.each([[true, 0], [false, 1]])('Termos com sessão = %s: %i rodapé (só o visitante vê)', async (logado, quantos) => {
    rotas = respostasPadrao({ logado });
    await abrirTela('/termos');
    await screen.findByRole('heading', { level: 1, name: 'Termos de uso' }, ESPERA);
    expect(screen.queryAllByRole('contentinfo')).toHaveLength(quantos);
  });

  it('entrar manda e-mail e senha para POST /api/auth/entrar e recarrega no feed', async () => {
    rotas = respostasPadrao({ logado: false });
    rotas['POST /api/auth/entrar'] = [200, EU_API];
    const { servidor } = await abrirTela('/entrar');
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'anadev@exemplo.com' } });
    fireEvent.change(screen.getByLabelText(/^senha/i), { target: { value: 'senha-forte-123' } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
    expect(chamadas.find((c) => c.chave === 'POST /api/auth/entrar').corpo).toEqual({ email: 'anadev@exemplo.com', senha: 'senha-forte-123' });
  });

  it('senha errada mostra a mensagem do servidor e não sai da tela', async () => {
    rotas = respostasPadrao({ logado: false });
    rotas['POST /api/auth/entrar'] = [401, { erro: 'E-mail ou senha incorretos.' }];
    const { servidor } = await abrirTela('/entrar');
    fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'anadev@exemplo.com' } });
    fireEvent.change(screen.getByLabelText(/^senha/i), { target: { value: 'senha-errada-1' } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(await screen.findByText('E-mail ou senha incorretos.', {}, ESPERA)).toBeTruthy();
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });
});

describe('Modo api · feed, curtir e postar', () => {
  it('o feed é o de GET /api/posts: autores, redes e números do servidor', async () => {
    const { dados } = await carregar();
    expect(dados.POSTS.map((p) => p.id)).toEqual(['8', '7']);
    const p7 = dados.POSTS.find((p) => p.id === '7');
    expect(p7).toMatchObject({ autor: 'brunoqa', plataforma: 'devto', titulo: 'Testes que não quebram', curtidas: 4, comentarios: 1, url: 'dev.to/brunoqa/testes' });
    expect(dados.POSTS.find((p) => p.id === '8').plataforma).toBe('tabnews');
    expect(dados.pessoa('brunoqa')).toMatchObject({ nome: 'Bruno QA', iniciais: 'BQ' });
    expect(dados.pessoa('anadev').eu).toBe(true);
    expect(dados.EU).toMatchObject({ usuario: 'anadev', nome: 'Ana Dev', saldo: 9, semana: 9, hoje: 3 });
    expect(dados.EU.limites).toMatchObject({ engajador: 2, criador: 1, posts: 1 });
  });

  it('a tela do feed lista os posts do servidor', async () => {
    await abrirTela('/feed');
    expect((await screen.findAllByText('Testes que não quebram', {}, ESPERA)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Como cortei 40% do tempo de build/)).toBeNull();
  });

  it('o que a pessoa já curtiu vem do servidor e aparece no coração do post', async () => {
    rotas['GET /api/posts?limite=50'] = [200, { posts: [{ ...POST_7, curtiu: true, comentou: true }, POST_8] }];
    await abrirTela('/feed');
    const post = await screen.findByRole('article', { name: /Testes que não quebram/ }, ESPERA);
    expect(within(post).getByRole('button', { name: /^Curtir o post/ }).getAttribute('aria-pressed')).toBe('true');
    const outro = screen.getByRole('article', { name: /Filas no Node/ });
    expect(within(outro).queryByRole('button', { name: /^Curtir o post/, pressed: true })).toBeNull();
  });

  it.each([
    [500, 'Algo deu errado no servidor. Tente de novo em instantes.', 'Não deu para curtir. O servidor teve um problema.'],
    [503, 'O servidor está sem conexão com o banco.', 'Não deu para curtir. O servidor não está respondendo.'],
    [404, 'Este post não existe mais.', 'Este post não existe mais.'],
    [0, '', 'Não deu para curtir. Confira a conexão.'],
  ])('a curtida falha (%i): o aviso diz o que falhou e por quê', async (status, erro, aviso) => {
    rotas['POST /api/posts/7/curtida'] = [status, { erro }];
    await abrirTela('/feed');
    const post = await screen.findByRole('article', { name: /Testes que não quebram/ }, ESPERA);
    if (!status) fetch.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')));
    fireEvent.click(within(post).getByRole('button', { name: /^Curtir o post/ }));
    await screen.findByRole('button', { name: /^Tentar de novo: Curtir/ }, ESPERA);
    expect(document.querySelector('.aviso .cresce').textContent).toBe(aviso);
  });

  it('tirar a curtida falha e o coração, tocado de novo, resolve: o aviso de falha sai e não sobra botão que curta outra vez', async () => {
    rotas['GET /api/posts?limite=50'] = [200, { posts: [{ ...POST_7, curtiu: true }, POST_8] }];
    let cair = true;
    rotas['DELETE /api/posts/7/curtida'] = () => (cair ? [500, { erro: 'Algo deu errado.' }] : [200, { post: { ...POST_7, curtidas: 3, curtiu: false } }]);
    await abrirTela('/feed');
    const post = await screen.findByRole('article', { name: /Testes que não quebram/ }, ESPERA);
    const coracao = () => within(post).getByRole('button', { name: /^Curtir o post/ });
    fireEvent.click(coracao());
    await screen.findByRole('button', { name: /^Tentar de novo: Descurtir/ }, ESPERA);
    expect(document.querySelector('.aviso .cresce').textContent).toBe('Não deu para tirar a curtida. O servidor teve um problema.');
    await waitFor(() => expect(coracao().getAttribute('aria-pressed')).toBe('true'));
    cair = false;
    fireEvent.click(coracao());
    await waitFor(() => expect(post.querySelector('.post__curtidas').textContent).toMatch(/^3 /), ESPERA);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Tentar de novo/ })).toBeNull());
    expect(coracao().getAttribute('aria-pressed')).toBe('false');
  });

  it('comentário com a resposta perdida: tentar de novo avisa o servidor, e na tela fica um só', async () => {
    const TEXTO = 'Explicação direta, usei hoje no trabalho.';
    rotas['GET /api/posts/7?comentarios=0'] = [200, { post: POST_7 }];
    rotas['GET /api/posts/7/comentarios?limite=20'] = [200, { comentarios: [], total: 0, proximo: null }];
    let gravado = null;
    rotas['POST /api/posts/7/comentarios'] = (init) => {
      const { texto, repetindoHa } = JSON.parse(init.body);
      if (!gravado) {
        gravado = { id: 90, texto, criadoEm: Date.now(), autor: autor(1, 'Ana Dev', 'anadev') };
        throw new TypeError('Failed to fetch');
      }
      return repetindoHa >= 0 ? [200, { comentario: gravado, pontos: { engajador: 5, criador: 2 }, repetido: true }] : [201, { comentario: { ...gravado, id: 91 }, pontos: { engajador: 0, criador: 0 } }];
    };
    await abrirTela('/p/7');
    fireEvent.change(await screen.findByRole('textbox', { name: /comentar no post/i }, ESPERA), { target: { value: TEXTO } });
    fireEvent.click(screen.getByRole('button', { name: /^comentar$/i }));
    expect(await screen.findByText(/A conexão falhou antes da resposta\. Seu comentário continua aqui/, {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(await screen.findByText('Comentário publicado', {}, ESPERA)).toBeTruthy();
    expect(screen.getAllByText(TEXTO, { selector: '.comentario p' })).toHaveLength(1);
    const [primeiro, segundo] = chamadas.filter((c) => c.chave === 'POST /api/posts/7/comentarios').map((c) => c.corpo);
    expect(primeiro).toEqual({ texto: TEXTO });
    expect(segundo).toEqual({ texto: TEXTO, repetindoHa: expect.any(Number) });
  });

  it.each([
    ['cortada no meio', (inteira) => inteira.slice(0, 40)],
    ['vazia', () => ''],
  ])('comentário gravado com a resposta %s: não vira sucesso, e tentar de novo avisa o servidor', async (_nome, estragar) => {
    const TEXTO = 'Explicação direta, usei hoje no trabalho.';
    const gravado = { id: 90, texto: TEXTO, criadoEm: Date.now(), autor: autor(1, 'Ana Dev', 'anadev') };
    rotas['GET /api/posts/7?comentarios=0'] = [200, { post: POST_7 }];
    rotas['GET /api/posts/7/comentarios?limite=20'] = [200, { comentarios: [], total: 0, proximo: null }];
    rotas['POST /api/posts/7/comentarios'] = [200, { comentario: gravado, pontos: { engajador: 5, criador: 2 }, repetido: true }];
    await abrirTela('/p/7');
    const inteiro = globalThis.fetch;
    let estragou = false;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const r = await inteiro(url, init);
      if (init?.method !== 'POST' || estragou) return r;
      estragou = true;
      return new Response(estragar(await r.text()), { status: 201 });
    }));
    fireEvent.change(await screen.findByRole('textbox', { name: /comentar no post/i }, ESPERA), { target: { value: TEXTO } });
    fireEvent.click(screen.getByRole('button', { name: /^comentar$/i }));
    expect(await screen.findByText(/Seu comentário continua aqui/, {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(await screen.findByText('Comentário publicado', {}, ESPERA)).toBeTruthy();
    const [primeiro, segundo] = chamadas.filter((c) => c.chave === 'POST /api/posts/7/comentarios').map((c) => c.corpo);
    expect(primeiro).toEqual({ texto: TEXTO });
    expect(segundo).toEqual({ texto: TEXTO, repetindoHa: expect.any(Number) });
    expect(screen.getAllByText(TEXTO, { selector: '.comentario p' })).toHaveLength(1);
  });

  describe('comentário que pode já estar gravado', () => {
    const TEXTO = 'Explicação direta, usei hoje no trabalho.';
    const gravado = { id: 90, texto: TEXTO, criadoEm: Date.now(), autor: autor(1, 'Ana Dev', 'anadev') };
    const deNovo = [200, { comentario: gravado, pontos: { engajador: 5, criador: 2 }, repetido: true }];
    const corpos = () => chamadas.filter((c) => c.chave === 'POST /api/posts/7/comentarios').map((c) => c.corpo);
    const comentar = async (texto = TEXTO) => {
      fireEvent.change(await screen.findByRole('textbox', { name: /comentar no post/i }, ESPERA), { target: { value: texto } });
      fireEvent.click(screen.getByRole('button', { name: /^(comentar|tentar de novo)$/i }));
    };
    beforeEach(() => {
      rotas['GET /api/posts/7?comentarios=0'] = [200, { post: POST_7 }];
      rotas['GET /api/posts/7/comentarios?limite=20'] = [200, { comentarios: [], total: 0, proximo: null }];
    });

    it('o navegador reenviou sozinho e a resposta que chegou é a espera (429): tentar de novo avisa o servidor', async () => {
      rotas['POST /api/posts/7/comentarios'] = () => (corpos().length > 1 ? deNovo : [429, { erro: 'Calma! Espere 9 segundos antes da próxima curtida ou comentário.', esperarSegundos: 9 }]);
      await abrirTela('/p/7');
      await comentar();
      await screen.findByText(/Calma! Espere 9 segundos.*Seu comentário continua aqui/, {}, ESPERA);
      await comentar();
      await screen.findByText('Comentário publicado', {}, ESPERA);
      expect(corpos()).toEqual([{ texto: TEXTO }, { texto: TEXTO, repetindoHa: expect.any(Number) }]);
    });

    it.each([
      ['a resposta se perdeu', () => { throw new TypeError('Failed to fetch'); }, () => screen.findByText(/Seu comentário continua aqui/, {}, ESPERA)],
      ['a resposta ainda não tinha chegado', () => null, () => waitFor(() => expect(corpos()).toHaveLength(1), ESPERA)],
    ])('%s, a pessoa recarrega a página e escreve igual: avisa o servidor', async (_nome, primeira, espera) => {
      rotas['POST /api/posts/7/comentarios'] = primeira;
      await abrirTela('/p/7');
      const inteiro = globalThis.fetch;
      vi.stubGlobal('fetch', vi.fn((url, init) => (init?.method === 'POST' && !primeira.toString().includes('throw') ? inteiro(url, init).then(() => new Promise(() => {})) : inteiro(url, init))));
      await comentar();
      await espera();
      expect(JSON.stringify({ ...window.sessionStorage })).not.toContain('Explicação'); // o texto não fica guardado
      cleanup();
      vi.stubGlobal('fetch', inteiro);
      rotas['POST /api/posts/7/comentarios'] = deNovo;
      await abrirTela('/p/7');
      await comentar();
      await screen.findByText('Comentário publicado', {}, ESPERA);
      expect(corpos().at(-1)).toEqual({ texto: TEXTO, repetindoHa: expect.any(Number) });
      // confirmado, a marca sai: o mesmo texto de novo, de propósito, é outro comentário
      await comentar();
      await waitFor(() => expect(corpos()).toHaveLength(3), ESPERA);
      expect(corpos().at(-1)).toEqual({ texto: TEXTO });
    });

    it('mudar o texto e voltar ao primeiro ainda avisa o servidor', async () => {
      const OUTRO = `${TEXTO} E recomendo.`;
      rotas['POST /api/posts/7/comentarios'] = () => { throw new TypeError('Failed to fetch'); };
      await abrirTela('/p/7');
      for (const texto of [TEXTO, OUTRO, TEXTO]) {
        const antes = corpos().length;
        await comentar(texto);
        await waitFor(() => expect(corpos()).toHaveLength(antes + 1), ESPERA);
        await screen.findByRole('button', { name: /^tentar de novo$/i }, ESPERA);
      }
      expect(corpos()).toEqual([{ texto: TEXTO }, { texto: OUTRO }, { texto: TEXTO, repetindoHa: expect.any(Number) }]);
    });

    it('o servidor recusou de vez: a próxima tentativa é um envio novo', async () => {
      rotas['POST /api/posts/7/comentarios'] = [400, { erro: 'O comentário não pode ser publicado.', campo: 'texto' }];
      await abrirTela('/p/7');
      await comentar();
      await screen.findByText(/não pode ser publicado/, {}, ESPERA);
      await comentar();
      await waitFor(() => expect(corpos()).toHaveLength(2), ESPERA);
      expect(corpos()[1]).toEqual({ texto: TEXTO });
    });
  });

  it('comentário com a resposta perdida, já na lista ao voltar ao post: repetir não conta duas vezes', async () => {
    const TEXTO = 'Explicação direta, usei hoje no trabalho.';
    const gravado = { id: 90, texto: TEXTO, criadoEm: Date.now(), autor: autor(1, 'Ana Dev', 'anadev') };
    let foi = false;
    rotas['GET /api/posts/7?comentarios=0'] = () => [200, { post: { ...POST_7, comentarios: foi ? 2 : 1 } }];
    rotas['GET /api/posts/7/comentarios?limite=20'] = () => [200, { comentarios: foi ? [gravado] : [], total: foi ? 2 : 1, proximo: null }];
    rotas['POST /api/posts/7/comentarios'] = () => {
      if (foi) return [200, { comentario: gravado, pontos: { engajador: 3, criador: 2 }, pontosGerados: { curtidas: 4, comentarios: 6 }, repetido: true }];
      foi = true;
      throw new TypeError('Failed to fetch');
    };
    await abrirTela('/p/7');
    const { servidor } = await import('../fonte.js');
    await screen.findByRole('textbox', { name: /comentar no post/i }, ESPERA);
    await expect(servidor.comentar('7', TEXTO)).rejects.toThrow();
    await servidor.carregarComentarios('7'); // a pessoa voltou ao post: o comentário já está lá
    expect((await servidor.comentar('7', TEXTO)).jaContado).toBe(true);
    const { COMENTARIOS } = await import('../dados.js');
    expect(COMENTARIOS['7'].filter((c) => c.id === '90')).toHaveLength(1);
  });

  // Quem trocou pontos pelo prêmio "Post em destaque" tem o post no alto do Feed por 24 h.
  const titulosDoFeed = () => screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'));

  it('prêmio "Post em destaque": o post vai para o alto do Feed, sem se repetir na lista', async () => {
    rotas['GET /api/posts/destaque'] = [200, { destaque: { ...POST_7, motivo: 'premio' } }];
    await abrirTela('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    expect(titulosDoFeed()).toHaveLength(2);
    expect(titulosDoFeed()[0]).toMatch(/Testes que não quebram/);
    expect(titulosDoFeed()[1]).toMatch(/Filas no Node/);
  });

  it('curtir na gaveta do post acerta a contagem do mesmo post no Feed', async () => {
    rotas['POST /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 5, curtiu: true }, pontos: { engajador: 2, criador: 1 } }];
    rotas['GET /api/posts/7?comentarios=0'] = [200, { post: POST_7 }];
    rotas['GET /api/posts/7/comentarios?limite=20'] = [200, { comentarios: [], total: 1, proximo: null }];
    await abrirTela('/feed/p/7');
    const gaveta = await screen.findByRole('dialog', { name: /Testes que não quebram/ }, ESPERA);
    const noFeed = () => [...document.querySelectorAll('article.post')].find((a) => /Testes que não quebram/.test(a.getAttribute('aria-label')));
    await waitFor(() => expect(noFeed()).toBeTruthy(), ESPERA);
    expect(noFeed().querySelector('.post__curtidas').textContent).toMatch(/^4 /);
    fireEvent.click(await within(gaveta).findByRole('button', { name: /curti/i }, ESPERA));
    await waitFor(() => expect(noFeed().querySelector('.post__curtidas').textContent).toMatch(/^5 /), ESPERA);
  });

  it('sem prêmio de destaque, ou com a busca dele falhando, o Feed segue do mais novo para o mais antigo', async () => {
    for (const resposta of [[200, { destaque: null }], [200, { destaque: { ...POST_7, motivo: 'semana' } }], [500, { erro: 'Algo deu errado.' }]]) {
      rotas['GET /api/posts/destaque'] = resposta;
      await abrirTela('/feed');
      await screen.findAllByRole('article', {}, ESPERA);
      expect(titulosDoFeed()).toHaveLength(2);
      expect(titulosDoFeed()[0]).toMatch(/Filas no Node/);
      expect(screen.queryByText(/destaque/i)).toBeNull();
      cleanup();
    }
  });

  it('curtir vai a POST /api/posts/:id/curtida e devolve a contagem e os pontos do servidor', async () => {
    rotas['POST /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 5, curtiu: true }, pontos: { engajador: 2, criador: 1 } }];
    rotas['DELETE /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 4, curtiu: false } }];
    const { servidor } = await carregar();
    expect(await servidor.curtir('7', true)).toEqual({ curtidas: 5, pontos: { pts: 2, motivo: undefined } });
    expect(await servidor.curtir('7', false)).toEqual({ curtidas: 4, pontos: { pts: 0, motivo: undefined } });
    expect(chamadas.map((c) => c.chave)).toContain('DELETE /api/posts/7/curtida');
  });

  it('curtir de novo um post que já pontuou traz o motivo do servidor', async () => {
    rotas['POST /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 5, curtiu: true }, pontos: { engajador: 0, criador: 0, motivo: 'ja_pontuou' } }];
    const { servidor } = await carregar();
    expect((await servidor.curtir('7', true)).pontos).toEqual({ pts: 0, motivo: 'ja_pontuou' });
  });

  it('postar: link repetido (409) mostra a mensagem do servidor e mantém o que foi digitado', async () => {
    rotas['POST /api/posts'] = [409, { erro: 'Este link já foi divulgado no EngajaDev.', campo: 'url' }];
    await abrirTela('/postar');
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: 'dev.to/brunoqa/testes' } });
    fireEvent.click(await screen.findByRole('button', { name: /^conferir o post$/i })); // espera a prévia do link
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Meu post repetido' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(await screen.findByText('Este link já foi divulgado no EngajaDev.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByDisplayValue('Meu post repetido')).toBeTruthy();
    // o link vai com https:// (o backend exige o esquema)
    expect(chamadas.find((c) => c.chave === 'POST /api/posts').corpo).toMatchObject({ url: 'https://dev.to/brunoqa/testes', titulo: 'Meu post repetido' });
  });

  it('postar com sucesso põe o post no feed', async () => {
    const novo = { ...POST_7, id: 9, titulo: 'Post novo', autor: autor(1, 'Ana Dev', 'anadev'), criadoEm: Date.now() };
    rotas['POST /api/posts'] = [201, { post: novo, pontos: { criador: 0 } }];
    const { servidor, dados } = await carregar();
    await servidor.postar({ url: 'https://dev.to/anadev/novo', titulo: 'Post novo', descricao: '' });
    expect(dados.POSTS[0]).toMatchObject({ id: '9', autor: 'anadev', titulo: 'Post novo' });
  });
});

describe('Modo api · nova tentativa sozinha nas telas de lista', () => {
  const premiosOk = [200, { premios: [{ id: 1, nome: 'Adesivo', descricao: 'Um adesivo.', custo: 100, estoque: null, tipo: 'brinde', diasDestaque: null, ativo: true }] }];

  beforeEach(() => vi.stubEnv('VITE_ESCALA_NOVA_TENTATIVA', '0.01')); // esperas de 20, 50 e 100 ms (o afterEach geral desfaz)

  it('a API volta depois da falha: avisa que está reconectando, tenta sozinha e mostra o catálogo sem clique', async () => {
    let n = 0;
    // 1ª chamada = início do modo api, 2ª = a tela abrindo; a 3ª (nova tentativa sozinha) passa
    rotas['GET /api/premios'] = () => (++n < 3 ? [502, { erro: 'fora do ar' }] : premiosOk);
    await abrirTela('/premios');
    expect(await screen.findByText('Não deu para carregar o catálogo', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Tentando reconectar sozinho…')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Nenhum prêmio encontrado')).toBeNull();
    expect(screen.queryByText('Não deu para carregar o catálogo')).toBeNull();
    expect(n).toBe(3);
  });

  it.each([
    [429, { erro: 'Muitos pedidos.', esperarSegundos: 42 }, /^Muitos pedidos em pouco tempo; espere 42 segundos\. Seus pontos estão salvos; tente de novo\.$/],
    [429, { erro: 'Muitos pedidos.' }, /^Muitos pedidos em pouco tempo; espere um minuto\./],
    [500, { erro: 'Algo deu errado no servidor.' }, /^O servidor teve um problema\. Seus pontos estão salvos/],
  ])('erro %i diz o que houve, não fala em conexão e não insiste sozinho', async (status, corpo, texto) => {
    let n = 0;
    const certo = rotas['GET /api/premios'];
    rotas['GET /api/premios'] = () => (n++, [status, corpo]);
    await abrirTela('/premios');
    expect(await screen.findByText(texto, {}, ESPERA)).toBeTruthy();
    const antes = n;
    await new Promise((ok) => setTimeout(ok, 300)); // as três novas tentativas caberiam aqui
    expect(n).toBe(antes);
    expect(screen.queryByText('Tentando reconectar sozinho…')).toBeNull();
    expect(document.querySelector('main').textContent).not.toMatch(/conexão/);
    rotas['GET /api/premios'] = certo;
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA)).toBeTruthy();
  });

  it('servidor iniciando (503): diz que ele não está respondendo e continua tentando sozinha', async () => {
    let n = 0;
    rotas['GET /api/premios'] = () => (++n < 4 ? [503, { erro: 'O servidor está iniciando.' }] : premiosOk);
    await abrirTela('/premios');
    expect(await screen.findByText(/^O servidor não está respondendo\./, {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Tentando reconectar sozinho…')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA)).toBeTruthy();
  });

  it('a API não volta: tenta só 3 vezes, o aviso some e sobra o "Tentar de novo" (sem laço infinito)', async () => {
    let n = 0;
    rotas['GET /api/premios'] = () => (++n, [502, { erro: 'fora do ar' }]);
    await abrirTela('/premios');
    await waitFor(() => expect(n).toBe(5), ESPERA); // início + tela + 3 novas tentativas
    await waitFor(() => expect(screen.queryByText('Tentando reconectar sozinho…')).toBeNull(), ESPERA);
    await new Promise((r) => setTimeout(r, 150));
    expect(n).toBe(5);
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeTruthy();
    // a pessoa pede de novo: volta a ter novas tentativas sozinhas
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    await waitFor(() => expect(n).toBe(9), ESPERA);
  });

  it('o navegador avisa que a rede voltou: tenta na hora, sem esperar o intervalo', async () => {
    let n = 0;
    rotas['GET /api/premios'] = () => (++n < 3 ? [502, { erro: 'fora do ar' }] : premiosOk);
    vi.stubEnv('VITE_ESCALA_NOVA_TENTATIVA', '10'); // 20 s, 50 s, 100 s: só a rede voltando faz tentar
    await abrirTela('/premios');
    await screen.findByText('Não deu para carregar o catálogo', {}, ESPERA);
    window.dispatchEvent(new Event('online'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA)).toBeTruthy();
  });
});

describe('Modo api · catálogo de prêmios', () => {
  it('prêmio que saiu do catálogo some de /premios quando a tela recarrega', async () => {
    const [, { premios: [adesivo] }] = rotas['GET /api/premios'];
    const caneca = { ...adesivo, id: 2, nome: 'Caneca' };
    // a abertura do site ainda traz a caneca; quem volta aos Prêmios depois já não a encontra
    let pedidos = 0;
    rotas['GET /api/premios'] = () => [200, { premios: pedidos++ === 0 ? [adesivo, caneca] : [adesivo] }];
    const { dados } = await abrirTela('/premios');
    expect(await screen.findByRole('heading', { name: 'Caneca' }, ESPERA)).toBeTruthy();
    fireEvent.click(within(document.querySelector('.barra-baixo')).getByText('Carteira').closest('a'));
    fireEvent.click(await screen.findByRole('link', { name: 'Ver prêmios' }, ESPERA));
    expect(await screen.findByRole('heading', { name: 'Adesivo' }, ESPERA)).toBeTruthy();
    await waitFor(() => expect(dados.PREMIOS).toHaveLength(1), ESPERA);
    expect(dados.PREMIOS.map((p) => p.nome)).toEqual(['Adesivo']);
    expect(screen.queryByRole('heading', { name: 'Caneca' })).toBeNull();
  });
});

describe('Modo api · vazios dizem o que está vazio', () => {
  const carteira = (extra) => [200, { saldo: 0, totalGanho: 0, resgatado: 0, porPapel: { engajador: 0, criador: 0 }, semana: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], proximo: null, resgates: [], ...extra }];
  const perfil = (usuario) => [200, { usuario, pontos: { total: 0, semana: 0, porPapel: { engajador: 0, criador: 0 } }, posicoes: { semana: { engajador: null, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 0, curtidasRecebidas: 0, comentariosRecebidos: 0, curtidasFeitas: 0, comentariosFeitos: 0 }, posts: [] }];
  const RESGATE = { id: 5, premio: { id: 1, nome: 'Adesivo' }, custo: 100, status: 'pendente' };

  it('Geral vazio fala do mínimo de pontos das regras, e o da semana fala da semana', async () => {
    rotas['GET /api/regras'] = [200, { ...REGRAS_API, ranking: { limiarTopGeral: 25, tamanho: 50 } }];
    for (const periodo of ['semana', 'geral']) for (const tipo of ['engajador', 'criador', 'total']) rotas[`GET /api/rankings?periodo=${periodo}&tipo=${tipo}`] = [200, ranking([])];
    await abrirTela('/placar');
    expect(await screen.findByRole('heading', { name: 'O 1º lugar pode ser seu' }, ESPERA)).toBeTruthy();
    expect(screen.getByText(/^Ninguém pontuou ainda esta semana\. Curtir vale /)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir para o feed' }).getAttribute('href')).toBe('/feed');
    // o Criador vazio leva a postar: é o que abre o pódio dele
    fireEvent.click(screen.getByRole('button', { name: 'Criador' }));
    expect(screen.getByText(/^Ninguém pontuou ainda esta semana com os próprios posts\./)).toBeTruthy();
    expect(within(document.querySelector('.convite')).getByRole('link', { name: 'Postar link' }).getAttribute('href')).toBe('/postar');
    fireEvent.click(screen.getByRole('tab', { name: 'Geral' }));
    expect(screen.getByText(/^Ninguém entrou no geral ainda\. Entra quem junta 25\spts, curtindo, comentando ou com o que os próprios posts recebem/)).toBeTruthy();
    expect(screen.queryByText(/esta semana|zerou na segunda/)).toBeNull();
  });

  it('Top geral: uma linha por pessoa, com o total e a posição que o servidor somou', async () => {
    const pessoa = (posicao, id, usuario, pontos) => ({ posicao, id, nome: usuario, usuario, pontos });
    rotas['GET /api/rankings?periodo=geral&tipo=total'] = [200, ranking([pessoa(1, 2, 'brunoqa', 21), pessoa(2, 3, 'carla', 18), pessoa(3, 1, 'anadev', 16)])];
    // as listas de cada papel vêm cortadas no mínimo: quem somasse as duas erraria a conta
    rotas['GET /api/rankings?periodo=geral&tipo=engajador'] = [200, ranking([pessoa(1, 1, 'anadev', 16), pessoa(2, 2, 'brunoqa', 12)])];
    rotas['GET /api/rankings?periodo=geral&tipo=criador'] = [200, ranking([])];
    const { dados } = await carregar();
    expect(dados.RANKING_GERAL).toEqual(['brunoqa', 'carla', 'eu']);
    expect(dados.PESSOAS.brunoqa).toMatchObject({ pontos: 21, topGeral: 1 });
    expect(dados.EU.topGeral).toBe(3);
  });

  it('a API anterior recusa tipo=total: o Placar abre com a soma das duas listas dela', async () => {
    const pessoa = (posicao, id, usuario, pontos) => ({ posicao, id, nome: usuario, usuario, pontos });
    rotas['GET /api/rankings?periodo=geral&tipo=total'] = [400, { erro: 'Tipo inválido. Use "engajador" ou "criador".' }];
    rotas['GET /api/rankings?periodo=geral&tipo=engajador'] = [200, ranking([pessoa(1, 1, 'anadev', 16), pessoa(2, 2, 'brunoqa', 12)])];
    rotas['GET /api/rankings?periodo=geral&tipo=criador'] = [200, ranking([pessoa(1, 2, 'brunoqa', 11)])];
    const { dados } = await carregar();
    expect(dados.RANKING_GERAL).toEqual(['brunoqa', 'eu']);
    expect(dados.PESSOAS.brunoqa).toMatchObject({ pontos: 23, topGeral: 1 });
  });

  it('os posts de hoje são os que o servidor conta, também os que já saíram do feed', async () => {
    rotas['GET /api/carteira'] = [200, { ...rotas['GET /api/carteira'][1], hoje: { engajador: 2, criador: 1, posts: 3 } }];
    const { dados } = await carregar();
    expect(dados.EU.limites.posts).toBe(3);
  });

  it('Placar vazio: o texto, a ação e os três degraus livres, sem ninguém de exemplo e sem posição', async () => {
    for (const periodo of ['semana', 'geral']) for (const tipo of ['engajador', 'criador', 'total']) rotas[`GET /api/rankings?periodo=${periodo}&tipo=${tipo}`] = [200, ranking([])];
    await abrirTela('/placar');
    await screen.findByRole('heading', { name: 'O 1º lugar pode ser seu' }, ESPERA);
    expect(document.querySelectorAll('.podio > .podio__livre')).toHaveLength(3);
    expect(document.querySelector('.placar .avatar, .placar a[href^="/u/"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ir para o feed' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Como ganhar pontos' }).getAttribute('href')).toBe('/como-pontuar');
    expect(screen.queryByRole('region', { name: 'Sua posição' })).toBeNull();
  });

  it.each([1, 2])('Placar com %i no pódio: quem pontuou aparece e os outros lugares mostram só o degrau', async (n) => {
    const pessoas = [{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 12 }, { posicao: 2, id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 6 }];
    rotas['GET /api/rankings?periodo=semana&tipo=engajador'] = [200, ranking(pessoas.slice(0, n))];
    await abrirTela('/placar');
    await screen.findByRole('list', { name: 'Pódio' }, ESPERA);
    await screen.findAllByText('Bruno QA', {}, ESPERA);
    const lugares = document.querySelectorAll('.podio > li');
    expect(lugares).toHaveLength(3);
    expect(document.querySelectorAll('.podio__livre')).toHaveLength(3 - n);
    expect(lugares[1].textContent).toMatch(/^1º lugar: Bruno QA/);
    expect(screen.queryByText('O 1º lugar pode ser seu')).toBeNull();
    expect(document.querySelector('.ordem')).toBeNull();
    expect(document.querySelector('.placar.placar--so')).toBeTruthy(); // no computador, o pódio ocupa o lugar da lista
  });

  it('catálogo sem prêmios: diz que não foram publicados, sem filtros nem busca', async () => {
    rotas['GET /api/premios'] = [200, { premios: [] }];
    await abrirTela('/premios');
    expect(await screen.findByText('Os prêmios ainda não foram publicados', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Nenhum prêmio encontrado')).toBeNull();
    expect(screen.queryByLabelText(/buscar prêmio/i)).toBeNull();
    expect(document.body.textContent).not.toMatch(/0 prêmios/);
    expect(screen.getByRole('link', { name: 'Ganhar pontos' }).getAttribute('href')).toBe('/feed');
  });

  it('catálogo com prêmios e busca sem resultado continua falando da busca', async () => {
    await abrirTela('/premios');
    await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA);
    fireEvent.change(screen.getByLabelText(/buscar prêmio/i), { target: { value: 'nada disso' } });
    expect(screen.getByText('Nenhum prêmio encontrado')).toBeTruthy();
    expect(screen.queryByText('Os prêmios ainda não foram publicados')).toBeNull();
  });

  it('Meus resgates sem pedidos tem texto e volta ao catálogo', async () => {
    await abrirTela('/premios');
    await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA);
    fireEvent.click(screen.getByRole('tab', { name: 'Meus resgates' }));
    expect(screen.getByText('Você ainda não resgatou')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver catálogo' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Adesivo' })).toBeTruthy();
  });

  describe('prêmio de destaque', () => {
    const DESTAQUE = { id: 4, nome: 'Post em destaque', descricao: 'Seu post no topo do feed.', custo: 20, estoque: null, tipo: 'destaque', diasDestaque: 1, ativo: true };
    const POST_9 = { ...POST_8, id: 9, titulo: 'Logs que ajudam' };
    const POST_10 = { ...POST_8, id: 10, titulo: 'Filas sem dor' };
    const emDestaque = (post, extra) => ({ id: 70 + post.id, premio: { id: 4, nome: DESTAQUE.nome }, custo: 20, status: 'entregue', post: { id: post.id }, destaqueAte: Date.now() + 36e5, ...extra });
    const preparar = (posts, resgates = []) => {
      rotas['GET /api/premios'] = [200, { premios: [DESTAQUE] }];
      rotas['GET /api/carteira'] = carteira({ saldo: 100, resgates });
      const [status, corpo] = perfil(EU_API);
      rotas['GET /api/usuarios/anadev'] = [status, { ...corpo, numeros: { ...corpo.numeros, posts: posts.length }, posts }];
    };
    const abrirConfirmacao = async () => {
      await abrirTela('/premios');
      fireEvent.click(await screen.findByRole('button', { name: /^Resgatar/ }, ESPERA));
      return within(await screen.findByRole('dialog'));
    };
    const pedidos = () => chamadas.filter((c) => c.chave === 'POST /api/premios/4/resgatar');
    const TENTATIVA = { custo: 20, chave: expect.any(String) }; // vão em todo resgate; o post, só no de destaque

    it('sem escolher não envia; escolhido o post, manda o postId e diz qual post está em destaque', async () => {
      preparar([POST_10, POST_9]);
      rotas['POST /api/premios/4/resgatar'] = [201, { resgate: emDestaque(POST_9), saldo: 80 }];
      const modal = await abrirConfirmacao();
      await modal.findByLabelText('Logs que ajudam', {}, ESPERA);
      fireEvent.click(modal.getByRole('button', { name: 'Confirmar resgate' }));
      expect(modal.getByRole('alert').textContent).toBe('Escolha qual dos seus posts vai ficar em destaque.');
      expect(document.activeElement).toBe(modal.getByLabelText('Filas sem dor'));
      expect(pedidos()).toHaveLength(0);

      fireEvent.click(modal.getByLabelText('Logs que ajudam'));
      expect(modal.queryByRole('alert')).toBeNull();
      fireEvent.click(modal.getByRole('button', { name: 'Confirmar resgate' }));
      const feito = within(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA));
      expect(pedidos().map((c) => c.corpo)).toEqual([{ ...TENTATIVA, postId: 9 }]);
      expect(feito.getByText('Logs que ajudam').parentElement.textContent).toMatch(/já está em destaque até/);
      expect(feito.queryByText(/combina a entrega/)).toBeNull();
    });

    it('post já em destaque aparece desligado; prazo vencido ou resgate cancelado não conta; só um livre já vem marcado', async () => {
      preparar([POST_10, POST_9, POST_8], [emDestaque(POST_10), emDestaque(POST_9), emDestaque(POST_8, { destaqueAte: Date.now() - 1000 })]);
      const modal = await abrirConfirmacao();
      expect((await modal.findByLabelText(/^Filas sem dor · já em destaque até/, {}, ESPERA)).disabled).toBe(true);
      expect(modal.getByLabelText(/^Logs que ajudam · já em destaque até/).disabled).toBe(true);
      expect(modal.getByLabelText(POST_8.titulo).checked).toBe(true);
      cleanup();
      preparar([POST_10, POST_9], [emDestaque(POST_10, { status: 'cancelado' })]);
      const outro = await abrirConfirmacao();
      expect((await outro.findByLabelText('Filas sem dor', {}, ESPERA)).disabled).toBe(false);
    });

    it('sem nenhum post, explica e leva a Postar, sem botão de confirmar', async () => {
      preparar([]);
      const modal = await abrirConfirmacao();
      expect(await modal.findByText(/você ainda não postou nenhum/, {}, ESPERA)).toBeTruthy();
      expect(modal.getByRole('link', { name: 'Postar link' }).getAttribute('href')).toBe('/postar');
      expect(modal.queryByRole('button', { name: 'Confirmar resgate' })).toBeNull();
    });

    it('com todos os posts já em destaque, também leva a Postar', async () => {
      preparar([POST_10], [emDestaque(POST_10)]);
      const modal = await abrirConfirmacao();
      expect(await modal.findByText(/Seus posts já estão em destaque/, {}, ESPERA)).toBeTruthy();
      expect(modal.getByRole('link', { name: 'Postar link' })).toBeTruthy();
    });

    it('a busca dos posts falha: não deixa confirmar e dá para tentar de novo; recusa do servidor (409) aparece e some ao trocar de post', async () => {
      preparar([POST_10, POST_9]);
      const perfilOk = rotas['GET /api/usuarios/anadev'];
      await abrirTela('/premios');
      const resgatar = await screen.findByRole('button', { name: /^Resgatar/ }, ESPERA);
      rotas['GET /api/usuarios/anadev'] = [502, { erro: 'fora do ar' }];
      fireEvent.click(resgatar);
      const modal = within(await screen.findByRole('dialog'));
      expect(await modal.findByText('Não deu para carregar seus posts', {}, ESPERA)).toBeTruthy();
      expect(modal.getByRole('button', { name: 'Confirmar resgate' }).disabled).toBe(true);
      rotas['GET /api/usuarios/anadev'] = perfilOk;
      fireEvent.click(modal.getByRole('button', { name: 'Tentar de novo' }));
      fireEvent.click(await modal.findByLabelText('Filas sem dor', {}, ESPERA));
      rotas['POST /api/premios/4/resgatar'] = [409, { erro: 'Este post já está em destaque.', campo: 'postId' }];
      fireEvent.click(modal.getByRole('button', { name: 'Confirmar resgate' }));
      expect(await modal.findByText('Este post já está em destaque.', {}, ESPERA)).toBeTruthy();
      fireEvent.click(modal.getByLabelText('Logs que ajudam'));
      expect(modal.queryByText('Este post já está em destaque.')).toBeNull();
      expect(modal.getByRole('button', { name: 'Confirmar resgate' })).toBeTruthy();
    });

    // o post escolhido para o destaque não pode ir junto no próximo prêmio, nem aparecer na confirmação dele
    const CANECA = { ...DESTAQUE, id: 1, nome: 'Caneca', tipo: 'brinde' };
    const resgatarCaneca = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Resgatar Caneca' }));
      const modal = within(await screen.findByRole('dialog', { name: 'Resgatar Caneca?' }));
      expect(modal.queryByRole('radio')).toBeNull();
      fireEvent.click(modal.getByRole('button', { name: 'Confirmar resgate' }));
      const feito = within(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA));
      expect(chamadas.filter((c) => c.chave === 'POST /api/premios/1/resgatar').map((c) => c.corpo)).toEqual([TENTATIVA]);
      expect(feito.getByText(/combinam a entrega pelo/)).toBeTruthy();
      expect(feito.queryByText(/em destaque/)).toBeNull();
    };
    const escolherDestaque = async () => {
      preparar([POST_10, POST_9]);
      rotas['GET /api/premios'] = [200, { premios: [DESTAQUE, CANECA] }];
      rotas['POST /api/premios/1/resgatar'] = [201, { resgate: RESGATE, saldo: 60 }];
      await abrirTela('/premios');
      fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Post em destaque' }, ESPERA));
      const modal = within(await screen.findByRole('dialog'));
      fireEvent.click(await modal.findByLabelText('Logs que ajudam', {}, ESPERA));
      return modal;
    };

    it('destaque cancelado com um post marcado, e depois um brinde: o brinde vai sem post', async () => {
      const modal = await escolherDestaque();
      fireEvent.click(modal.getByRole('button', { name: 'Cancelar' }));
      await resgatarCaneca();
      expect(pedidos()).toHaveLength(0);
    });

    it('destaque concluído, e depois um brinde: o brinde vai sem post', async () => {
      const modal = await escolherDestaque();
      rotas['POST /api/premios/4/resgatar'] = [201, { resgate: emDestaque(POST_9), saldo: 80 }];
      fireEvent.click(modal.getByRole('button', { name: 'Confirmar resgate' }));
      const feito = within(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA));
      fireEvent.click(feito.getByRole('button', { name: 'Continuar' }));
      await resgatarCaneca();
      expect(pedidos().map((c) => c.corpo)).toEqual([{ ...TENTATIVA, postId: 9 }]);
    });

    it('os outros prêmios continuam iguais: sem escolha, sem buscar posts e sem post no pedido', async () => {
      preparar([POST_9]);
      rotas['GET /api/premios'] = [200, { premios: [{ ...DESTAQUE, id: 1, nome: 'Adesivo', tipo: 'brinde' }] }];
      rotas['POST /api/premios/1/resgatar'] = [201, { resgate: RESGATE, saldo: 80 }];
      await abrirTela('/premios');
      const resgatar = await screen.findByRole('button', { name: /^Resgatar/ }, ESPERA);
      const antes = chamadas.filter((c) => c.chave === 'GET /api/usuarios/anadev').length;
      fireEvent.click(resgatar);
      expect(screen.queryByRole('radio')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar resgate' }));
      expect(await screen.findByText(/combinam a entrega pelo/, {}, ESPERA)).toBeTruthy();
      expect(chamadas.find((c) => c.chave === 'POST /api/premios/1/resgatar').corpo).toEqual(TENTATIVA);
      expect(chamadas.filter((c) => c.chave === 'GET /api/usuarios/anadev')).toHaveLength(antes);
    });
  });

  it('Meus resgates busca de novo ao entrar na aba: o status e o saldo mudam sem recarregar a página; se a busca falha, avisa', async () => {
    rotas['GET /api/carteira'] = carteira({ saldo: 10, resgates: [RESGATE] });
    await abrirTela('/premios');
    await screen.findByRole('heading', { level: 2, name: 'Adesivo' }, ESPERA);
    // a equipe cancelou o pedido com a tela aberta: os pontos voltaram
    rotas['GET /api/carteira'] = carteira({ saldo: 25, resgates: [{ ...RESGATE, status: 'cancelado' }] });
    fireEvent.click(screen.getByRole('tab', { name: 'Meus resgates' }));
    const lista = screen.getByRole('tabpanel', { name: 'Meus resgates' });
    expect(await within(lista).findByText('Cancelado', {}, ESPERA)).toBeTruthy();
    expect(within(lista).queryByText('Pedido feito')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Catálogo' }));
    expect(document.querySelector('.premios__saldo b').textContent).toBe('25');
    rotas['GET /api/carteira'] = [502, { erro: 'fora do ar' }];
    fireEvent.click(screen.getByRole('tab', { name: 'Meus resgates' }));
    expect(await screen.findByText(/o status pode ter mudado/, {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Cancelado')).toBeTruthy();
    rotas['GET /api/carteira'] = carteira({ saldo: 25, resgates: [{ ...RESGATE, status: 'entregue' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Entregue', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/o status pode ter mudado/)).toBeNull();
  });

  it('Meus resgates: se a carteira falha, não diz que a pessoa não resgatou; quando ela volta, o pedido aparece', async () => {
    rotas['GET /api/carteira'] = [502, { erro: 'fora do ar' }];
    await abrirTela('/premios');
    await screen.findByText('Não deu para carregar o catálogo', {}, ESPERA);
    fireEvent.click(screen.getByRole('tab', { name: 'Meus resgates' }));
    expect(screen.getByText('Não deu para carregar seus resgates')).toBeTruthy();
    expect(screen.queryByText('Você ainda não resgatou')).toBeNull();
    rotas['GET /api/carteira'] = carteira({ resgates: [RESGATE] });
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    const lista = await screen.findByRole('tabpanel', { name: 'Meus resgates' }, ESPERA);
    expect(within(lista).getByText('Adesivo')).toBeTruthy();
    expect(within(lista).getByText('Pedido feito')).toBeTruthy();
  });

  it('Carteira: filtro sem resultado não diz que o extrato está vazio, e "Ver tudo" traz os lançamentos', async () => {
    await abrirTela('/carteira');
    await screen.findByText(/Curtiu “Testes que não quebram”/, {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Comentários' }));
    expect(screen.getByText('Nenhum lançamento recente neste filtro')).toBeTruthy();
    expect(screen.queryByText('Seu extrato está vazio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver tudo' }));
    expect(screen.getByText(/Curtiu “Testes que não quebram”/)).toBeTruthy();
  });

  it('Carteira sem nenhum lançamento: só o aviso, a frase e Ir para o feed, sem filtros e sem repetir quanto vale cada ação', async () => {
    rotas['GET /api/carteira'] = carteira();
    await abrirTela('/carteira');
    await screen.findByText('Seu extrato está vazio', {}, ESPERA);
    expect(screen.queryByRole('group', { name: 'Filtrar extrato' })).toBeNull();
    const aviso = screen.getByText('Seu extrato está vazio').closest('.estado');
    expect(within(aviso).getByRole('link', { name: 'Ir para o feed' }).getAttribute('href')).toBe('/feed');
    expect(document.querySelector('.lista-regras')).toBeNull();
    expect(screen.queryByText('Curtir um post')).toBeNull();
  });

  it('Carteira com poucos lançamentos: termina no extrato, e o próximo prêmio vem do catálogo', async () => {
    await abrirTela('/carteira');
    await screen.findByText(/Curtiu “Testes que não quebram”/, {}, ESPERA);
    expect([...document.querySelectorAll('.coluna h2[id]')].at(-1).id).toBe('extrato');
    expect(screen.getByText('Próximo prêmio')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Progresso até Adesivo: 9 de 100' })).toBeTruthy();
  });

  it('Carteira abre mesmo se o catálogo falhar, só sem o próximo prêmio', async () => {
    rotas['GET /api/premios'] = [502, { erro: 'fora do ar' }];
    await abrirTela('/carteira');
    expect(await screen.findByText(/Curtiu “Testes que não quebram”/, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Próximo prêmio')).toBeNull();
  });

  it('Prêmios: se todos cabem no saldo, o destaque é o mais caro, com Resgatar; esgotado nunca é destaque', async () => {
    const premio = (id, nome, custo, estoque = null) => ({ id, nome, descricao: '', custo, estoque, tipo: 'brinde', diasDestaque: null, ativo: true });
    rotas['GET /api/carteira'] = carteira({ saldo: 200 });
    rotas['GET /api/premios'] = [200, { premios: [premio(1, 'Adesivo', 100), premio(2, 'Caneca', 150), premio(3, 'Moletom', 300, 0)] }];
    await abrirTela('/premios');
    const destaque = await screen.findByRole('region', { name: 'Caneca' }, ESPERA);
    expect(within(destaque).getByRole('button', { name: 'Resgatar Caneca' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'Caneca' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: /^Também cabem no seu saldo/ })).toBeTruthy();
  });

  it('Prêmios: esgotado não tem Resgatar, mesmo com saldo de sobra', async () => {
    const premio = (id, nome, custo, estoque = null) => ({ id, nome, descricao: '', custo, estoque, tipo: 'brinde', diasDestaque: null, ativo: true });
    rotas['GET /api/carteira'] = carteira({ saldo: 200 });
    rotas['GET /api/premios'] = [200, { premios: [premio(1, 'Adesivo', 100, 0), premio(2, 'Caneca', 150, 3), premio(3, 'Moletom', 300, 0)] }];
    await abrirTela('/premios');
    expect((await screen.findAllByRole('button', { name: /^Resgatar/ }, ESPERA)).map((b) => b.getAttribute('aria-label'))).toEqual(['Resgatar Caneca']);
    expect(screen.queryByRole('heading', { name: /cabem no seu saldo|Faltam mais pontos/ })).toBeNull();
    const esgotados = screen.getByRole('region', { name: /^Esgotados/ });
    expect(within(esgotados).getAllByRole('listitem').map((li) => li.querySelector('.premios__acao').textContent.trim())).toEqual(['Esgotado', 'Esgotado']);
    cleanup();
    rotas['GET /api/premios'] = [200, { premios: [premio(1, 'Adesivo', 100, 0)] }];
    await abrirTela('/premios');
    expect(await screen.findByRole('region', { name: /^Esgotados/ }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Resgatar/ })).toBeNull();
  });

  it('Atividade vazia tem texto: no próprio perfil e no de outra pessoa', async () => {
    rotas['GET /api/carteira'] = carteira();
    rotas['GET /api/usuarios/anadev'] = perfil(EU_API);
    rotas['GET /api/usuarios/leo'] = perfil({ ...EU_API, id: 9, nome: 'Leo Dias', usuario: 'leo' });
    for (const periodo of ['semana', 'geral']) for (const tipo of ['engajador', 'criador', 'total']) rotas[`GET /api/rankings?periodo=${periodo}&tipo=${tipo}`] = [200, ranking([])];
    await abrirTela('/u/anadev');
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    expect(await screen.findByText('Nada rendeu pontos ainda', {}, ESPERA)).toBeTruthy();
    cleanup();
    await abrirTela('/u/leo');
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    expect(await screen.findByText('Nenhuma atividade para mostrar', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText(/^Quando Leo postar/)).toBeTruthy();
    expect(document.querySelector('ul.atividade')).toBeNull();
  });

  it('se só o extrato falha, o próprio perfil abre e a Atividade diz que não carregou', async () => {
    rotas['GET /api/carteira'] = carteira();
    rotas['GET /api/usuarios/anadev'] = perfil(EU_API);
    rotas['GET /api/carteira'] = [502, { erro: 'fora do ar' }];
    await carregar({ rota: '/u/anadev' });
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(<MemoryRouter initialEntries={['/u/anadev']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    expect(await screen.findByText('Não deu para carregar sua atividade', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Nada rendeu pontos ainda')).toBeNull();
    expect(screen.queryByText('Não deu para carregar o perfil')).toBeNull();
  });

  it('Atividade do próprio perfil usa o extrato de agora, e não o do começo da sessão', async () => {
    const comLancamento = rotas['GET /api/carteira'];
    rotas['GET /api/carteira'] = carteira();
    await carregar({ rota: '/notificacoes' }); // o site abriu em outra tela, antes do lançamento
    rotas['GET /api/carteira'] = comLancamento;
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(<MemoryRouter initialEntries={['/u/anadev']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    expect(await screen.findByText(/Curtiu “Testes que não quebram”/, {}, ESPERA)).toBeTruthy();
  });
});

// Quem já apareceu no feed ou no placar da semana, mas não está no Top geral (abaixo do mínimo de pontos), é conhecido sem
// o total de pontos nem o número de posts: eles só chegam com GET /api/usuarios/:usuario.
describe('Modo api · perfil de outra pessoa já conhecida pelo feed', () => {
  const LEO = { ...EU_API, id: 9, nome: 'Leo Dias', usuario: 'leo', bio: 'Front-end.' };
  const POST_9 = { ...POST_7, id: 9, titulo: 'Grid sem medo', autor: autor(9, 'Leo Dias', 'leo') };
  const perfilLeo = (total) => [200, { usuario: LEO, pontos: { total, semana: total, porPapel: { engajador: total, criador: 0 } }, posicoes: { semana: { engajador: total ? { posicao: 3, pontos: total } : null, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 1, curtidasRecebidas: 0, comentariosRecebidos: 0, curtidasFeitas: 0, comentariosFeitos: 0 }, posts: [POST_9] }];
  // o número da linha do perfil; '' enquanto não chegou, undefined se não está na tela
  const numero = (rotulo) => {
    const li = [...document.querySelectorAll('.perfil-topo__numeros li')].find((x) => x.textContent.trim().endsWith(rotulo));
    return li && li.querySelector('strong').textContent.trim();
  };
  const placar = () => document.querySelector('a.perfil-placar__linha')?.textContent.trim();
  beforeEach(() => {
    rotas['GET /api/posts?limite=50'] = [200, { posts: [POST_9, POST_8, POST_7], proximo: null, destaques: [] }];
  });

  it.each([0, 5, 7])('pelo endereço, com %i pontos: carrega sem inventar número e depois mostra o total', async (total) => {
    let soltar;
    const espera = new Promise((r) => (soltar = r));
    rotas['GET /api/usuarios/leo'] = perfilLeo(total);
    vi.stubGlobal('fetch', vi.fn((url, init) => (url === '/api/usuarios/leo' ? espera.then(() => responder(url, init)) : responder(url, init))));
    await abrirTela('/u/leo');
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo Dias' }, ESPERA)).toBeTruthy();
    expect(placar()).toBeUndefined(); // ainda não se sabe: nem zero, nem erro
    expect(numero('posts')).toBe('');
    soltar();
    await waitFor(() => expect(placar()).toMatch(new RegExp(`(^|\\s)${total} pontos$`)), ESPERA);
    expect(numero('post')).toBe('1');
    expect(screen.getByRole('article', { name: 'Grid sem medo, post de Leo Dias' })).toBeTruthy(); // o mais recente é o cartão do Feed
  });

  it('sem saber nada da pessoa: a aba escolhida enquanto carrega fica, com o foco, e o perfil é pedido uma vez só', async () => {
    rotas['GET /api/posts?limite=50'] = [200, { posts: [POST_8, POST_7], proximo: null, destaques: [] }];
    let soltar;
    const espera = new Promise((r) => (soltar = r));
    rotas['GET /api/usuarios/leo'] = perfilLeo(5);
    const pedidos = vi.fn((url, init) => (url === '/api/usuarios/leo' ? espera.then(() => responder(url, init)) : responder(url, init)));
    vi.stubGlobal('fetch', pedidos);
    await abrirTela('/u/leo');
    const aba = await screen.findByRole('tab', { name: 'Atividade' }, ESPERA);
    expect(screen.queryByRole('heading', { name: 'Leo Dias' })).toBeNull();
    aba.focus();
    fireEvent.click(aba);
    soltar();
    await screen.findByRole('heading', { level: 1, name: 'Leo Dias' }, ESPERA);
    expect(document.activeElement).toBe(aba);
    expect(aba.getAttribute('aria-selected')).toBe('true');
    expect(pedidos.mock.calls.filter(([url]) => url === '/api/usuarios/leo').length).toBe(1);
  });

  it('conhecida só pelo histórico: o perfil dela abre pelo nome, sem inventar número', async () => {
    rotas['GET /api/posts?limite=50'] = [200, { posts: [POST_8, POST_7], proximo: null, destaques: [] }]; // Leo não está no feed
    rotas['GET /api/historico'] = [200, { seguidores: [{ quem: { id: 9, nome: 'Leo Dias', usuario: 'leo' }, criadoEm: AGORA - 6e4, sigo: false }], posts: [], avisos: [], naoLidas: 0, ate: 9 }];
    let soltar;
    const espera = new Promise((r) => (soltar = r));
    rotas['GET /api/usuarios/leo'] = perfilLeo(5);
    vi.stubGlobal('fetch', vi.fn((url, init) => (url === '/api/usuarios/leo' ? espera.then(() => responder(url, init)) : responder(url, init))));
    await abrirTela('/notificacoes');
    fireEvent.click(await screen.findByRole('link', { name: /Leo Dias/ }, ESPERA));
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo Dias' }, ESPERA)).toBeTruthy();
    expect(placar()).toBeUndefined();
    expect(numero('posts')).toBe('');
    soltar();
    await waitFor(() => expect(placar()).toMatch(/\s5 pontos$/), ESPERA);
    expect(numero('post')).toBe('1');
  });

  it('se o perfil não carrega, os números somem e Tentar de novo resolve', async () => {
    rotas['GET /api/usuarios/leo'] = [502, { erro: 'fora do ar' }];
    await abrirTela('/u/leo');
    expect(await screen.findByText('Não deu para carregar o perfil', {}, ESPERA)).toBeTruthy();
    expect(placar()).toBeUndefined();
    expect(numero('posts')).toBeUndefined();
    rotas['GET /api/usuarios/leo'] = perfilLeo(5);
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    await waitFor(() => expect(placar()).toMatch(/\s5 pontos$/), ESPERA);
  });
});

describe('Modo api · regras', () => {
  it('as regras vêm de GET /api/regras e os tetos do dia saem delas', async () => {
    const { dados } = await carregar();
    expect(chamadas.map((c) => c.chave)).toContain('GET /api/regras');
    expect(dados.REGRAS.pontos).toMatchObject({ curtir: 2, comentar: 5 });
    expect(dados.REGRAS.limites.postsPorDia).toBe(3);
    expect(dados.EU.limites).toMatchObject({ engajadorMax: 40, criadorMax: 80, postsMax: 3 });
    const { tabelaRegras } = await import('../contas-do-jogo.js');
    expect(tabelaRegras().find((l) => l.acao === 'comentar').pts).toBe(5);
  });

  it.each([['cheio', () => {}], ['vazio', () => { rotas['GET /api/carteira'][1].extrato = []; }], ['com erro', () => { rotas['GET /api/carteira'] = [500, { erro: 'fora do ar' }]; rotas['GET /api/premios'] = [500, { erro: 'fora do ar' }]; }]])('Carteira com o extrato %s: o botão Como pontuar abre a tela, sem a tabela repetida', async (nome, preparar) => {
    preparar();
    await abrirTela('/carteira');
    await screen.findByText({ cheio: /Curtiu “Testes que não quebram”/, vazio: 'Seu extrato está vazio', 'com erro': 'Não deu para carregar o extrato' }[nome], {}, ESPERA);
    expect(document.getElementById('como-ganhar')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Como pontuar' }));
    await screen.findByRole('heading', { level: 1, name: 'Como pontuar' }, ESPERA);
    expect(screen.getByRole('link', { name: 'Voltar à Carteira' }).getAttribute('href')).toBe('/carteira');
  });

  it('Como pontuar mostra os valores do servidor', async () => {
    await abrirTela('/como-pontuar');
    const como = (await screen.findByRole('heading', { name: 'Quanto vale cada ação' }, ESPERA)).closest('section');
    const linha = within(como).getByText('Comentar um post').closest('li');
    expect(linha.textContent).toMatch(/5 pontos/);
    expect(within(como).getByText('Curtir um post').closest('li').textContent).toMatch(/2 pontos/);
  });
});

describe('Cadastro no modo api: aceite dos termos', () => {
  it('a conta é criada com aceitouTermos (a caixa da etapa 1) e o backend guarda o aceite', async () => {
    rotas = respostasPadrao({ logado: false });
    rotas['POST /api/auth/cadastro'] = [201, { ...EU_API, termos: { versao: '2026-12-18', aceitoEm: AGORA, pendente: false } }];
    const { servidor } = await carregar({ rota: '/cadastro' });
    await servidor.cadastrar({ nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true });
    const envio = chamadas.find((c) => c.chave === 'POST /api/auth/cadastro');
    expect(envio.corpo).toEqual({ nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true });
  });
});

describe('Recuperar a senha no modo api', () => {
  it('pede o link e cria a senha nova com o token do endereço', async () => {
    rotas = respostasPadrao({ logado: false });
    rotas['POST /api/auth/esqueci-senha'] = [200, { ok: true, mensagem: 'Se houver uma conta com este e-mail, enviamos um link.' }];
    rotas['POST /api/auth/redefinir-senha'] = [200, { ok: true, mensagem: 'Senha nova criada. Entre com ela.' }];
    const { servidor } = await carregar({ rota: '/esqueci-senha' });
    expect(await servidor.esqueciSenha('ana@exemplo.com')).toBe('Se houver uma conta com este e-mail, enviamos um link.');
    await servidor.redefinirSenha('tok123', 'senha-nova-123');
    expect(chamadas.find((c) => c.chave === 'POST /api/auth/esqueci-senha').corpo).toEqual({ email: 'ana@exemplo.com' });
    expect(chamadas.find((c) => c.chave === 'POST /api/auth/redefinir-senha').corpo).toEqual({ token: 'tok123', senhaNova: 'senha-nova-123' });
  });

  it('link vencido: a mensagem do servidor aparece na tela', async () => {
    rotas = respostasPadrao({ logado: false });
    rotas['POST /api/auth/redefinir-senha'] = [400, { erro: 'Este link não vale mais: ele já foi usado ou passou de 1 hora. Peça um novo.', campo: 'token' }];
    await carregar({ rota: '/redefinir-senha?token=velho' });
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={['/redefinir-senha?token=velho']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText('Senha nova', {}, ESPERA), { target: { value: 'senha-nova-123' } });
    fireEvent.change(screen.getByLabelText('Repita a senha nova'), { target: { value: 'senha-nova-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar senha nova/ }));
    expect(await screen.findByText(/Este link não vale mais/, {}, ESPERA)).toBeTruthy();
  });
});

describe('Modo api · histórico (o coração)', () => {
  const BRUNO = autor(2, 'Bruno QA', 'brunoqa');
  const CARLA = autor(3, 'Carla Dias', 'carla');
  const FILAS = { id: 8, titulo: 'Filas no Node', rede: 'tabnews', url: 'https://www.tabnews.com.br/anadev/filas' };
  const aviso = (id, tipo, extra) => ({ id, tipo, criadoEm: AGORA - 5 * 6e4, lida: false, quem: null, pessoas: 0, post: null, resgate: null, ...extra });
  const AVISOS = [
    aviso(7, 'resgate', { resgate: { status: 'entregue', premio: 'Caneca' } }),
    aviso(6, 'resgate', { resgate: { status: 'cancelado', premio: 'Adesivo' } }),
    aviso(5, 'post_removido', { post: { id: 3, titulo: 'Fora do tema' } }),
    aviso(4, 'denuncia_com_remocao'),
    aviso(3, 'denuncia_sem_remocao'),
  ];
  const HISTORICO = {
    seguidores: [{ quem: CARLA, criadoEm: AGORA - 40 * 6e4, sigo: false }],
    posts: [{ post: FILAS, curtidas: { total: 3, quem: [BRUNO, CARLA], ultimaEm: AGORA - 5 * 6e4 }, comentarios: [{ id: 21, quem: BRUNO, texto: 'Usei isso ontem no trabalho.', criadoEm: AGORA - 12 * 6e4 }] }],
    avisos: AVISOS,
    naoLidas: 3,
    ate: 9,
  };
  const pedidos = (trecho) => chamadas.filter((c) => c.chave.includes(trecho)).map((c) => c.chave);
  const coracao = (nome) => screen.findByRole('button', { name: nome }, ESPERA);
  const secao = async (titulo) => (await screen.findByRole('heading', { name: titulo }, ESPERA)).closest('section');
  beforeEach(() => {
    rotas['GET /api/historico'] = [200, HISTORICO];
    rotas['POST /api/notificacoes/lidas'] = [200, { naoLidas: 0 }];
  });

  it('quem começou a seguir, com seguir de volta; e cada post seu com as curtidas juntas e os comentários', async () => {
    rotas['PUT /api/usuarios/carla/seguir'] = rotas['POST /api/usuarios/carla/seguir'] = [200, { sigo: true, seguidores: 1 }];
    await abrirTela('/notificacoes');
    const gente = await secao('Começaram a seguir você');
    expect(within(gente).getByRole('link', { name: /Carla Dias/ }).getAttribute('href')).toBe('/u/carla');
    expect(gente.textContent).toMatch(/há 40 min/);
    expect(within(gente).getByRole('button', { name: 'Seguir Carla Dias' }).getAttribute('aria-pressed')).toBe('false');
    const meus = await secao('Nos seus posts');
    expect(within(meus).getByRole('link', { name: /Filas no Node/ }).getAttribute('href')).toBe('/p/8');
    expect(meus.querySelector('.meu-post__curtidas').textContent).toMatch(/Bruno QA e mais 2 curtiram 5 min$/);
    expect(meus.querySelector('.meu-post__comentario').textContent).toMatch(/Bruno QA comentou 12 min\s*Usei isso ontem no trabalho\.$/);
  });

  it('cada aviso diz o que houve e leva ao lugar certo; um tipo que o site não conhece não aparece', async () => {
    rotas['GET /api/historico'] = [200, { ...HISTORICO, avisos: [...AVISOS, aviso(2, 'tipo_do_futuro')] }];
    await abrirTela('/notificacoes');
    const avisos = within(await secao('Avisos')).getAllByRole('link');
    expect(avisos.map((a) => [a.getAttribute('href'), a.firstChild.textContent])).toEqual([
      ['/premios', 'Seu pedido “Caneca” foi entregue'],
      ['/premios', 'Seu pedido “Adesivo” foi cancelado e os pontos voltaram'],
      ['/termos', 'A equipe removeu seu post “Fora do tema”'],
      ['/termos', 'Sua denúncia foi analisada. O que você apontou saiu do ar.'],
      ['/termos', 'Sua denúncia foi analisada. Nada saiu do ar.'],
    ]);
  });

  it('ao abrir o site, um pedido só: a contagem. Ela acende o coração; trocar de tela logo depois não pergunta de novo', async () => {
    rotas['GET /api/notificacoes/nao-lidas'] = [200, { naoLidas: 1 }];
    await abrirTela('/feed');
    expect(await coracao('Histórico: 1 novidade')).toBeTruthy();
    expect(document.querySelector('.coracao__ponto')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('link', { name: /placar/i })[0]);
    await screen.findByRole('heading', { level: 1, name: /placar/i }, ESPERA);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pedidos('/notificacoes')).toEqual(['GET /api/notificacoes/nao-lidas']);
    expect(pedidos('/historico')).toEqual([]);
  });

  it('voltar para a aba depois de 5 minutos confere de novo; com a aba escondida, não', async () => {
    await abrirTela('/feed');
    await waitFor(() => expect(pedidos('/nao-lidas')).toHaveLength(1), ESPERA);
    const agora = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 6e4 + 1);
    const escondida = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pedidos('/nao-lidas')).toHaveLength(1);
    escondida.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pedidos('/nao-lidas')).toHaveLength(2);
    agora.mockRestore();
    escondida.mockRestore();
  });

  it('sem sessão, o coração não pergunta nada', async () => {
    rotas = respostasPadrao({ logado: false });
    await abrirTela('/entrar');
    await screen.findAllByRole('button', { name: /entrar/i }, ESPERA);
    expect(pedidos('/notificacoes')).toEqual([]);
    expect(pedidos('/historico')).toEqual([]);
  });

  it('abrir o histórico apaga a bolinha até a mais nova da lista, sem pedir a contagem à parte', async () => {
    await abrirTela('/notificacoes');
    await secao('Avisos');
    await waitFor(() => expect(pedidos('/lidas')).toHaveLength(1), ESPERA);
    expect(chamadas.find((c) => c.chave.endsWith('/lidas')).corpo).toEqual({ ate: 9 });
    await waitFor(() => expect(document.querySelector('.coracao__ponto')).toBeNull(), ESPERA);
    expect(pedidos('/nao-lidas')).toEqual([]);
  });

  it('sem novidade, abrir o histórico não marca nada no servidor', async () => {
    rotas['GET /api/historico'] = [200, { ...HISTORICO, naoLidas: 0 }];
    await abrirTela('/notificacoes');
    await secao('Avisos');
    expect(pedidos('/lidas')).toEqual([]);
  });

  it('marcar como visto falhou: a bolinha continua, ninguém vê erro, e abrir de novo tenta outra vez', async () => {
    rotas['POST /api/notificacoes/lidas'] = [500, { erro: 'Algo deu errado no servidor.' }];
    await abrirTela('/feed');
    fireEvent.click(await coracao(/^Histórico/));
    await secao('Avisos');
    await waitFor(() => expect(pedidos('/lidas')).toHaveLength(1), ESPERA);
    expect(document.querySelector('.coracao__ponto')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    rotas['POST /api/notificacoes/lidas'] = [200, { naoLidas: 0 }];
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Histórico' })).toBeNull(), ESPERA);
    fireEvent.click(await coracao(/^Histórico/));
    await waitFor(() => expect(document.querySelector('.coracao__ponto')).toBeNull(), ESPERA);
    expect(pedidos('/lidas')).toHaveLength(2);
  });

  it('novidade que chega com o histórico aberto continua acesa', async () => {
    rotas['POST /api/notificacoes/lidas'] = [200, { naoLidas: 1 }];
    await abrirTela('/notificacoes');
    expect(await coracao('Histórico: 1 novidade')).toBeTruthy();
  });

  it('contagem que demorou e chega depois de abrir o histórico não reacende o coração', async () => {
    let responderContagem;
    vi.stubGlobal('fetch', vi.fn((url, init) => {
      if (url !== '/api/notificacoes/nao-lidas') return responder(url, init);
      return new Promise((ok) => (responderContagem = () => ok(new Response(JSON.stringify({ naoLidas: 3 }), { status: 200 }))));
    }));
    await abrirTela('/feed');
    await waitFor(() => expect(responderContagem).toBeTruthy(), ESPERA);
    fireEvent.click(await coracao('Histórico'));
    await secao('Avisos');
    await waitFor(() => expect(pedidos('/lidas')).toHaveLength(1), ESPERA);
    await waitFor(() => expect(document.querySelector('.coracao__ponto')).toBeNull(), ESPERA);
    responderContagem();
    await new Promise((ok) => setTimeout(ok, 50));
    expect(document.querySelector('.coracao__ponto')).toBeNull();
  });

  it('site novo com a API anterior (sem /historico): o mesmo histórico sai da lista de avisos dela', async () => {
    delete rotas['GET /api/historico']; // sem rota simulada = 404
    const notif = (id, tipo, extra) => aviso(id, tipo, { quem: BRUNO, pessoas: 1, post: { id: 8, titulo: 'Filas no Node' }, ...extra });
    rotas['GET /api/notificacoes'] = [200, { notificacoes: [notif(12, 'seguidor', { quem: CARLA, post: null }), notif(11, 'comentario'), notif(10, 'curtida', { pessoas: 3 }), ...AVISOS], proximo: null, naoLidas: 2 }];
    await abrirTela('/notificacoes');
    expect((await secao('Começaram a seguir você')).textContent).toMatch(/Carla Dias/);
    const meus = await secao('Nos seus posts');
    expect(meus.querySelectorAll('.meu-post')).toHaveLength(1);
    expect(meus.textContent).toMatch(/Bruno QA e mais 2 curtiram/);
    expect(meus.textContent).toMatch(/Bruno QA comentou/);
    expect(within(await secao('Avisos')).getAllByRole('link')).toHaveLength(5);
    await waitFor(() => expect(chamadas.find((c) => c.chave.endsWith('/lidas'))?.corpo).toEqual({ ate: 12 }), ESPERA);
  });

  it('API sem nenhuma das duas rotas: a tela mostra o vazio normal, não um erro', async () => {
    delete rotas['GET /api/historico'];
    await abrirTela('/notificacoes');
    expect(await screen.findByText('Nada por aqui ainda', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Não deu para carregar o histórico')).toBeNull();
    expect(document.querySelector('.coracao__ponto')).toBeNull();
  });

  it('com o histórico fora do ar, o feed, curtir e comentar funcionam e ninguém vê aviso de erro', async () => {
    rotas['GET /api/notificacoes/nao-lidas'] = [500, { erro: 'Algo deu errado no servidor.' }];
    rotas['GET /api/historico'] = [500, { erro: 'Algo deu errado no servidor.' }];
    rotas['POST /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 5, curtiu: true }, pontos: { engajador: 2, criador: 1 } }];
    const m = await abrirTela('/feed');
    await screen.findAllByText('Filas no Node', {}, ESPERA);
    await waitFor(() => expect(pedidos('/nao-lidas')).toHaveLength(1), ESPERA);
    expect(document.querySelector('.aviso--erro, .avisos [role="alert"]')).toBeNull();
    expect((await m.servidor.curtir('7', true)).curtidas).toBe(5);
    // o painel do coração mostra o erro só dentro dele, com "Tentar de novo"
    fireEvent.click(await coracao('Histórico'));
    const painel = await screen.findByRole('dialog', { name: 'Histórico' }, ESPERA);
    await within(painel).findByText('Não deu para carregar o histórico', {}, ESPERA);
    rotas['GET /api/historico'] = [200, HISTORICO];
    fireEvent.click(within(painel).getByRole('button', { name: /tentar de novo/i }));
    expect(await within(painel).findByRole('link', { name: /Filas no Node/ }, ESPERA)).toBeTruthy();
  });
});

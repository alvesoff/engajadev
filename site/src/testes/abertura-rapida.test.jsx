// Abertura no modo api: cada tela aparece com o que ela usa, sem esperar o resto, e o que a abertura já trouxe não é pedido de novo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const ESPERA = { timeout: 4000 };
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const POST = { id: 8, url: 'https://dev.to/brunoqa/filas', titulo: 'Filas no Node', descricao: '', rede: 'devto', criadoEm: Date.now() - 6e5, editadoEm: null, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' }, curtidas: 1, comentarios: 0, curtiu: false, comentou: false };
const pessoas = [{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 12 }];
const NUNCA = () => new Promise(() => {});

let rotas;
let pedidos;
const quantos = (chave) => pedidos.filter((p) => p === chave).length;

beforeEach(() => {
  pedidos = [];
  rotas = {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/regras': [200, {}],
    'GET /api/posts?limite=50': [200, { posts: [POST], proximo: null }],
    'GET /api/posts/destaque': [200, { destaque: null }],
    'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, semana: 9, hoje: { engajador: 2, criador: 1, posts: 0 }, extrato: [], resgates: [] }],
    'GET /api/premios': [200, { premios: [{ id: 1, nome: 'Adesivo', descricao: 'Um adesivo.', custo: 100, estoque: null, tipo: 'brinde', ativo: true }] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, numeros: { posts: 0, seguidores: 0, seguindo: 0 }, pontos: { total: 9 }, posicoes: { semana: { engajador: null, criador: null } }, posts: [] }],
    'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
    'GET /api/versao-termos': [404, {}],
    'GET /api/posts/8?comentarios=0': [200, { post: POST }],
    'GET /api/posts/8/comentarios?limite=20': [200, { comentarios: [], total: 0, proximo: null }],
  };
  for (const r of ['semana&tipo=engajador', 'semana&tipo=criador', 'geral&tipo=total']) rotas[`GET /api/rankings?periodo=${r}`] = [200, { pessoas }];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    pedidos.push(chave);
    const r = rotas[chave] ?? [404, { erro: `sem rota simulada: ${chave}` }];
    const [status, corpo] = typeof r === 'function' ? await r() : r;
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

let navegar;
const Guia = () => {
  navegar = useNavigate();
  return null;
};
// Sobe o site como main.jsx: a tela só monta quando a abertura libera.
async function abrir(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const [{ servidor }, inicio] = [await import('../fonte.js'), await import('../fonte-api.js')];
  servidor.recomecar = vi.fn();
  let liberou = false;
  const pronta = inicio.default().then(() => (liberou = true));
  await vi.waitFor(() => expect(liberou).toBe(true), 2500);
  await pronta;
  const [{ ProvedorEstado }, { default: App }] = [await import('../estado.jsx'), await import('../App.jsx')];
  render(<MemoryRouter initialEntries={[window.location.pathname]}><ProvedorEstado><Guia /><App /></ProvedorEstado></MemoryRouter>);
  return { servidor, ...(await import('../dados.js')) };
}

describe('Nenhuma tela espera o que não usa', () => {
  it.each([['/termos', 'Termos de uso'], ['/privacidade', 'Privacidade'], ['/cadastro', '.+']])('%s abre com o servidor ainda acordando', async (rota, titulo) => {
    for (const chave of Object.keys(rotas)) rotas[chave] = NUNCA;
    await abrir(rota);
    expect(await screen.findByRole('heading', { level: 1, name: new RegExp(titulo, 'i') }, ESPERA)).toBeTruthy();
  });

  it('o Feed não espera o placar, os prêmios nem o perfil; o saldo entra quando chega', async () => {
    let soltar;
    rotas['GET /api/carteira'] = () => new Promise((ok) => (soltar = () => ok([200, { saldo: 321, totalGanho: 321, semana: 0, hoje: { engajador: 0, criador: 0, posts: 0 }, extrato: [], resgates: [] }])));
    for (const chave of Object.keys(rotas)) if (/rankings|premios|usuarios/.test(chave)) rotas[chave] = NUNCA;
    const { EU } = await abrir('/feed');
    expect((await screen.findAllByText('Filas no Node', {}, ESPERA)).length).toBeGreaterThan(0);
    expect(EU.saldo).toBeNull();
    await act(async () => soltar());
    await waitFor(() => expect(EU.saldo).toBe(321), ESPERA);
  });

  it('o post aberto por um link não espera o feed nem o placar', async () => {
    for (const chave of Object.keys(rotas)) if (/limite=50|destaque|rankings|premios|usuarios|carteira/.test(chave)) rotas[chave] = NUNCA;
    await abrir('/p/8');
    expect(await screen.findByRole('heading', { level: 1, name: 'Filas no Node' }, ESPERA)).toBeTruthy();
  });

  it.each(['/feed', '/p/8', '/carteira'])('%s: o aviso dos Termos nasce junto com a tela, e não a empurra depois', async (rota) => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, termos: { pendente: true } }];
    rotas['GET /api/termos'] = [200, { versao: '1' }];
    // o arquivo do aviso demora mais que a tela, como na rede de verdade
    vi.doMock('../componentes/AvisoTermos.jsx', async () => {
      await new Promise((ok) => setTimeout(ok, 400));
      return vi.importActual('../componentes/AvisoTermos.jsx');
    });
    let nasceuCom; // no primeiro instante em que a moldura está na página, o aviso já está nela?
    const olho = new MutationObserver(() => {
      const main = document.querySelector('#conteudo:not([aria-busy])');
      if (main && nasceuCom === undefined) nasceuCom = !!main.querySelector('.aviso-termos');
    });
    olho.observe(document.body, { childList: true, subtree: true });
    await abrir(rota);
    await waitFor(() => expect(nasceuCom).toBeDefined(), ESPERA);
    olho.disconnect();
    vi.doUnmock('../componentes/AvisoTermos.jsx');
    expect(nasceuCom).toBe(true);
  });

  it('quem já tinha entrado e abre o Cadastro com o servidor lento vai ao Feed quando ele responde', async () => {
    let soltar;
    rotas['GET /api/auth/eu'] = () => new Promise((ok) => (soltar = () => ok([200, EU_API])));
    const { servidor } = await abrir('/cadastro');
    await act(async () => soltar());
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
  });
});

describe('A abertura e a tela não pedem a mesma coisa duas vezes', () => {
  it.each([
    ['/feed', 'GET /api/posts?limite=50'],
    ['/placar', 'GET /api/rankings?periodo=semana&tipo=engajador'],
    ['/premios', 'GET /api/premios'],
    ['/premios', 'GET /api/carteira'],
    ['/carteira', 'GET /api/carteira'],
    ['/u/anadev', 'GET /api/usuarios/anadev'],
    ['/u/anadev', 'GET /api/carteira'],
  ])('%s: %s sai uma vez só', async (rota, chave) => {
    await abrir(rota);
    await screen.findByRole('navigation', { name: 'Menu principal' }, ESPERA);
    await waitFor(() => expect(document.querySelector('main .esqueleto')).toBeNull(), ESPERA);
    await act(() => new Promise((ok) => setTimeout(ok, 50)));
    expect(quantos(chave)).toBe(1);
  });

  it('sair do Feed e voltar busca os posts de agora', async () => {
    await abrir('/feed');
    await screen.findAllByText('Filas no Node', {}, ESPERA);
    await act(async () => navegar('/placar'));
    await screen.findByRole('heading', { level: 1, name: /placar/i }, ESPERA);
    await act(async () => navegar('/feed'));
    await waitFor(() => expect(quantos('GET /api/posts?limite=50')).toBe(2), ESPERA);
  });

  it('se a parte da tela falhou na abertura, a tela pede de novo', async () => {
    let n = 0;
    const bom = rotas['GET /api/posts?limite=50'];
    rotas['GET /api/posts?limite=50'] = () => (++n === 1 ? [500, { erro: 'Algo deu errado no servidor.' }] : bom);
    await abrir('/feed');
    expect((await screen.findAllByText('Filas no Node', {}, ESPERA)).length).toBeGreaterThan(0);
    expect(n).toBe(2);
  });
});

describe('O texto escrito e não enviado fica no lugar dele', () => {
  const GUARDADOS = 'engajadev:rascunhos';
  const textos = () => JSON.parse(sessionStorage.getItem(GUARDADOS))?.textos;
  beforeEach(() => {
    const itens = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => itens.get(k) ?? null, setItem: (k, v) => itens.set(k, String(v)), removeItem: (k) => itens.delete(k) });
    sessionStorage.clear();
  });
  afterEach(() => sessionStorage.clear());
  const comentar = () => screen.findByLabelText(/^Comentar no post/, {}, ESPERA);

  it('de um post direto para outro: cada um com o seu comentário começado', async () => {
    const outro = { ...POST, id: 9, titulo: 'Outro post' };
    rotas['GET /api/posts?limite=50'] = [200, { posts: [outro, POST], proximo: null }];
    rotas['GET /api/posts/9?comentarios=0'] = [200, { post: outro }];
    rotas['GET /api/posts/9/comentarios?limite=20'] = [200, { comentarios: [], total: 0, proximo: null }];
    await abrir('/feed');
    await act(async () => navegar('/p/9'));
    fireEvent.change(await comentar(), { target: { value: 'texto do nove' } });
    await act(async () => navegar('/feed'));
    await act(async () => navegar('/p/8'));
    expect((await comentar()).value).toBe('');
    fireEvent.change(await comentar(), { target: { value: 'texto do oito' } });
    await act(async () => navegar('/p/9'));
    await screen.findByRole('heading', { level: 1, name: 'Outro post' }, ESPERA);
    expect((await comentar()).value).toBe('texto do nove');
    expect(Object.values(textos()).sort()).toEqual(['texto do nove', 'texto do oito']);
  });

  it.each(['/termos', '/privacidade'])('%s com a resposta da sessão atrasada: os textos guardados continuam', async (rota) => {
    localStorage.setItem('engajadev:conta', '1');
    sessionStorage.setItem(GUARDADOS, JSON.stringify({ id: '1', textos: { 'postar:titulo': 'Meu título' } }));
    let soltar;
    rotas['GET /api/auth/eu'] = () => new Promise((ok) => (soltar = () => ok([200, EU_API])));
    const { EU } = await abrir(rota);
    await act(async () => soltar());
    await waitFor(() => expect(EU.usuario).toBe('anadev'), ESPERA);
    await act(async () => navegar('/p/8'));
    fireEvent.change(await comentar(), { target: { value: 'novo' } });
    expect(Object.values(textos()).sort()).toEqual(['Meu título', 'novo']);
  });
});

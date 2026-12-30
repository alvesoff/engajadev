// O "Placar da semana" de quem está sem conta: em Entrar (a raiz e /entrar), na senha e no e-mail, é sempre o de exemplo. Nome e
// pontos de quem usa o site não aparecem ali, e nenhuma tela sem conta pede posts, pessoas ou placar ao servidor.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const DE_VERDADE = { id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 10, posicao: 1 };
const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const nunca = () => new Promise(() => {});

const EXEMPLO = ['Lívia Rocha', 'Davi Moura', 'Iara Reis'];
const bloco = () => screen.getByRole('region', { name: 'Placar da semana (exemplo)' });
const lugares = () => [...bloco().querySelectorAll('.placar-mini__lugar')];
function confereExemplo() {
  expect(bloco().textContent).toMatch(/Placar da semana zera toda segunda/);
  expect(bloco().querySelector('.selo').textContent).toBe('Exemplo');
  expect(bloco().textContent).toMatch(/Placar de exemplo, com pessoas e pontos inventados/);
  expect(lugares().map((l) => l.querySelector('.placar-mini__posicao').textContent)).toEqual(['1º', '2º', '3º']);
  expect(lugares().map((l) => l.querySelector('.nome-pessoa').textContent)).toEqual(EXEMPLO);
  expect(lugares().map((l) => l.querySelector('.placar-mini__pts').title)).toEqual(['386 pts', '318 pts', '254 pts']);
  expect(document.body.textContent).not.toMatch(/Ana Dev|Não deu para carregar/);
}

async function montar(rota) {
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  await screen.findByRole('heading', { level: 1 }, ESPERA); // o arquivo da tela chegou
}
async function exemplo(rota) {
  vi.resetModules();
  await montar(rota);
}
/** Abre no modo api. sessao: o que /auth/eu responde. O resto devolve gente de verdade, como a API de antes fazia sem sessão. */
async function modoApi(rota, sessao = () => json(401, { erro: 'Entre.' })) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (url.includes('/auth/eu')) return sessao();
    if (url === '/api/regras') return json(200, {});
    if (url === '/api/termos') return json(200, { versao: '1' });
    return json(200, { pessoas: [DE_VERDADE], posts: [], usuario: DE_VERDADE });
  }));
  const { servidor } = await import('../fonte.js');
  await (await import('../fonte-api.js')).default();
  servidor.recomecar = vi.fn();
  await montar(window.location.pathname + window.location.search);
  return servidor;
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.sessionStorage?.clear();
  window.history.replaceState(null, '', '/');
});

const COM_PODIO = ['/', '/entrar', '/esqueci-senha', '/redefinir-senha', '/confirmar-email'];

describe('Entrar, senha e e-mail · só o pódio de exemplo', () => {
  it.each(COM_PODIO)('%s: com gente pontuando no servidor, continua o exemplo', async (rota) => {
    await modoApi(rota);
    await new Promise((ok) => setTimeout(ok, 100));
    confereExemplo();
  });

  it.each(['/entrar', '/entrar?estado=vazio', '/esqueci-senha', '/esqueci-senha?estado=carregando', '/confirmar-email?estado=erro'])('%s no modo exemplo: o mesmo pódio', async (rota) => {
    await exemplo(rota);
    confereExemplo();
  });

  it('as pessoas do exemplo não existem nos dados do site e os pontos cabem nas regras', async () => {
    const { PESSOAS, EU, REGRAS } = await import('../dados.js');
    for (const p of [EU, ...Object.values(PESSOAS)]) expect(EXEMPLO).not.toContain(p.nome);
    await exemplo('/entrar');
    const pts = lugares().map((l) => parseInt(l.querySelector('.placar-mini__pts').title, 10));
    expect(pts).toEqual([...pts].sort((a, b) => b - a));
    for (const n of pts) expect(n > 0 && n <= REGRAS.limites.pontosDiariosCriador * 7).toBe(true);
  });

  it.each(['/placar?estado=vazio', '/cadastro'])('%s não recebe as pessoas do exemplo', async (rota) => {
    await exemplo(rota);
    for (const nome of EXEMPLO) expect(document.body.textContent).not.toContain(nome);
  });

  it.each(['/', '/entrar'])('%s com a API dormindo: abre sem esperar a sessão, já com o exemplo', async (rota) => {
    await modoApi(rota, nunca);
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeTruthy();
    confereExemplo();
  });

  it('API dormindo com sessão aberta: quando ela responde, vai para o feed', async () => {
    let responder;
    const servidor = await modoApi('/entrar', () => new Promise((ok) => (responder = ok)));
    expect(servidor.recomecar).not.toHaveBeenCalled();
    responder(json(200, { id: 1, nome: 'Ana Dev', usuario: 'anadev', criadoEm: 0 }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
  });
});

describe('nenhuma tela sem conta pede dados de outras pessoas', () => {
  it.each([...COM_PODIO, '/cadastro', '/termos', '/privacidade', '/nao-existe', '/feed', '/p/7', '/placar'])('%s', async (rota) => {
    await modoApi(rota);
    await new Promise((ok) => setTimeout(ok, 100));
    const pedidos = [...new Set(fetch.mock.calls.map(([url]) => url))].filter((url) => !['/api/auth/eu', '/api/regras', '/api/termos'].includes(url));
    expect(pedidos).toEqual([]);
    expect(document.body.textContent).not.toMatch(/Ana Dev/);
  });
});

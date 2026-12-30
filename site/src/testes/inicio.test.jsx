// A raiz (/): a página de quem ainda não tem conta. Quem já entrou neste navegador nunca a vê, mesmo com o servidor demorando ou
// fora do ar; quem nunca entrou a vê na hora, sem esperar o servidor. Pontos e limites saem das regras.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, cleanup, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now(), admin: false };
const CONTA = 'engajadev:conta';
const REGRAS_DO_SERVIDOR = { pontos: { curtir: 4, comentar: 7, curtidaRecebida: 1, comentarioRecebido: 5 }, limites: { pontosDiariosEngajador: 45, pontosDiariosCriador: 0 } };
const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
function memoria() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() };
}

let responderSessao; // termina o GET /api/auth/eu na hora que o teste quiser
let regras;
let pedidos;
/** Abre a raiz como o main.jsx: o App (com raiz.js) antes, depois a sessão. */
async function abrirRaiz() {
  window.history.replaceState(null, '', '/');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await import('../raiz.js');
  const naAbertura = window.location.pathname;
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  servidor.recomecar = vi.fn();
  const estado = { pronto: false };
  const fim = iniciar().then(() => (estado.pronto = true));
  return { servidor, estado, fim, naAbertura };
}
async function mostrar() {
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: Inicio } = await import('../paginas/Inicio.jsx');
  return render(<MemoryRouter><ProvedorEstado><Inicio /></ProvedorEstado></MemoryRouter>).container;
}
beforeEach(() => {
  vi.stubGlobal('localStorage', memoria());
  vi.stubGlobal('sessionStorage', memoria());
  regras = () => resposta(200, {});
  pedidos = [];
  const sessao = new Promise((ok) => (responderSessao = (status, corpo) => ok(resposta(status, corpo))));
  vi.stubGlobal('fetch', vi.fn((url) => {
    pedidos.push(url);
    if (url === '/api/auth/eu') return sessao;
    return Promise.resolve(url === '/api/regras' ? regras() : resposta(404, { erro: 'sem rota simulada' }));
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

describe('Raiz para quem já entrou neste navegador', () => {
  it('vai ao Feed antes da primeira tela e espera o servidor lento por lá', async () => {
    localStorage.setItem(CONTA, '1');
    const { servidor, estado, fim, naAbertura } = await abrirRaiz();
    expect(naAbertura).toBe('/feed');
    await espera(1300);
    expect(estado.pronto).toBe(false);
    responderSessao(200, EU_API);
    await fim;
    expect(window.location.pathname).toBe('/feed');
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });

  it('com o servidor fora do ar, vê o aviso, e não a apresentação', async () => {
    localStorage.setItem(CONTA, '1');
    const { servidor, fim } = await abrirRaiz();
    responderSessao(502, { erro: 'Bad gateway' });
    await fim;
    expect(servidor.foraDoAr).toBe(true);
    expect(window.location.pathname).toBe('/feed');
  });

  it('com a sessão vencida, vai ao Entrar com o motivo', async () => {
    localStorage.setItem(CONTA, '1');
    const { fim } = await abrirRaiz();
    responderSessao(401, { erro: 'Entre para continuar.' });
    await fim;
    expect(window.location.pathname + window.location.search).toBe('/entrar?sessao=vencida');
  });
});

describe('Raiz para quem nunca entrou', () => {
  it('abre sem esperar o servidor; se ainda assim houver sessão, vai ao Feed', async () => {
    const { servidor, fim, naAbertura } = await abrirRaiz();
    await fim; // a sessão ainda não respondeu
    expect(naAbertura).toBe('/');
    expect(window.location.pathname).toBe('/');
    expect(servidor.foraDoAr).toBeFalsy();
    responderSessao(200, EU_API);
    await vi.waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'));
  });

  it('com o armazenamento bloqueado, vale a apresentação', async () => {
    localStorage.getItem = () => {
      throw new Error('bloqueado');
    };
    expect((await abrirRaiz()).naAbertura).toBe('/');
  });
});

describe('O que a página mostra', () => {
  it('os pontos e os limites são os do servidor, pedidos uma vez só', async () => {
    regras = () => resposta(200, REGRAS_DO_SERVIDOR);
    await abrirRaiz();
    await mostrar();
    responderSessao(401, {});
    const lista = within(screen.getByRole('region', { name: 'Como você ganha pontos' }));
    await waitFor(() => expect(lista.getAllByRole('listitem').map((li) => li.querySelector('strong').textContent)).toEqual(['4 pontos', '7 pontos', '1 ponto', '5 pontos']));
    expect(lista.getByText(/^Até 45 pts por dia/).textContent).toMatch(/sem teto/);
    await espera(50);
    expect(pedidos.filter((u) => u === '/api/regras')).toHaveLength(1);
  });

  it('se as regras não chegam, valem as que vêm com o site', async () => {
    regras = () => resposta(503, { erro: 'fora do ar' });
    await abrirRaiz();
    await mostrar();
    const { tabelaRegras } = await import('../contas-do-jogo.js');
    await espera(20);
    const pontos = [...document.querySelectorAll('.lista-pontos li strong')].map((s) => parseInt(s.textContent, 10));
    expect(pontos).toEqual(tabelaRegras().map((r) => r.pts));
  });

  it('o post é dito como exemplo, sem pessoa, sem número de curtidas e sem link para fora', async () => {
    await mostrar();
    const post = within(screen.getByRole('article', { name: 'Post de exemplo' }));
    expect(post.getByText('Exemplo')).toBeTruthy();
    expect(post.queryByText(/curtida/)).toBeNull();
    expect(document.querySelector('a[target="_blank"], .avatar')).toBeNull();
    for (const nome of ['Criar conta para curtir', 'Criar conta para comentar']) expect(post.getByRole('link', { name: nome }).getAttribute('href')).toBe('/cadastro');
  });

  it('um título só, Criar conta, Entrar, Termos e Privacidade; nenhuma promessa de prêmio', async () => {
    const c = await mostrar();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const destinos = (nome) => [...new Set(screen.getAllByRole('link', { name: nome }).map((a) => a.getAttribute('href')))];
    expect(destinos('Criar conta')).toEqual(['/cadastro']);
    expect(destinos('Entrar')).toEqual(['/entrar']);
    expect(destinos('Termos')).toEqual(['/termos']);
    expect(destinos('Privacidade')).toEqual(['/privacidade']);
    expect(c.textContent).not.toMatch(/prêmio|resgat|brinde/i);
    expect(c.querySelector('footer')).toBeNull();
  });
});

describe('Fotos da página', () => {
  it('toda foto de src/imagens está nos créditos, com licença, e pesa até 60 KB', () => {
    const pasta = path.resolve(__dirname, '../imagens');
    const creditos = fs.readFileSync(path.join(pasta, 'CREDITOS.md'), 'utf8').split('\n');
    const fotos = fs.readdirSync(pasta).filter((a) => a !== 'CREDITOS.md');
    expect(fotos.length).toBeGreaterThan(0);
    for (const f of fotos) {
      const linha = creditos.find((l) => l.startsWith(`| \`${f}\``));
      expect(linha, f).toMatch(/https:\/\/.*CC0 1\.0.*\d{2}\/\d{2}\/\d{4}/);
      expect(fs.statSync(path.join(pasta, f)).size, f).toBeLessThanOrEqual(60 * 1024);
    }
  });
});

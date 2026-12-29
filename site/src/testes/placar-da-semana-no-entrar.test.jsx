// O "Placar da semana" de quem está sem conta. Em senha e e-mail ele aparece sempre, com 3 lugares: com pontos, com 1 ou 2 pessoas,
// sem ninguém, carregando e com erro. Em Entrar (a raiz e /entrar), é sempre o de exemplo.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';

const ESPERA = { timeout: 3000 };
const NINGUEM = /ninguém pontuou nesta semana/i;
const TODOS = [['Ana Dev', 'anadev', 10], ['Bruno QA', 'brunoqa', 8], ['Caio Ops', 'caio', 7], ['Duda Web', 'duda', 2]]
  .map(([nome, usuario, pontos], i) => ({ posicao: i + 1, id: i + 1, nome, usuario, pontos }));
const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const nunca = () => new Promise(() => {});

const bloco = () => screen.getByRole('region', { name: /^Placar da semana/ });
const lugares = () => [...bloco().querySelectorAll('.placar-mini__lugar')];
const livres = () => lugares().filter((l) => /pode ser você/.test(l.textContent)).length;
const EXEMPLO = /Lívia Rocha|Davi Moura|Iara Reis/;
function confereExemplo() {
  confereBloco();
  expect(screen.getByRole('region', { name: 'Placar da semana (exemplo)' })).toBeTruthy();
  expect(bloco().querySelector('.selo').textContent).toBe('Exemplo');
  expect(bloco().querySelector('[role=status]').textContent).toMatch(/Placar de exemplo, com pessoas e pontos inventados/);
  expect(lugares().map((l) => l.querySelector('.nome-pessoa').textContent)).toEqual(['Lívia Rocha', 'Davi Moura', 'Iara Reis']);
  expect(livres()).toBe(0);
}
// dado inventado (o do modo demonstração) leva a palavra; o que veio do servidor, nunca
const comSelo = () => {
  expect(bloco().getAttribute('aria-label')).toBe('Placar da semana (exemplo)');
  expect(bloco().querySelector('.selo').textContent).toBe('Exemplo');
};
const semExemplo = () => {
  expect(bloco().textContent).not.toMatch(EXEMPLO);
  expect(bloco().querySelector('.selo')).toBeNull();
};
function confereBloco() {
  expect(bloco().textContent).toMatch(/Placar da semana zera toda segunda/);
  expect(lugares()).toHaveLength(3);
  expect(lugares().map((l) => l.querySelector('.placar-mini__posicao').textContent)).toEqual(['1º', '2º', '3º']);
}

async function montar(rota) {
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  if (rota.startsWith('/esqueci-senha')) await screen.findByRole('region', { name: /^Placar da semana/ }, ESPERA); // o arquivo da tela chegou
}
async function exemplo(rota, preparar) {
  vi.resetModules();
  preparar?.(await import('../dados.js'));
  await montar(rota);
}
// sessao e placar: funções que devolvem a resposta (ou uma promessa) de /auth/eu e de cada /rankings
async function modoApi({ sessao = () => json(401, { erro: 'Entre.' }), placar, rota = '/esqueci-senha' }) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  vi.stubEnv('VITE_ESCALA_NOVA_TENTATIVA', '100'); // as novas tentativas sozinhas não entram no teste
  vi.stubGlobal('fetch', vi.fn(async (url) => (url.includes('/auth/eu') ? sessao() : url.includes('/rankings') ? placar(url) : json(200, {}))));
  const { servidor } = await import('../fonte.js');
  await (await import('../fonte-api.js')).default();
  servidor.recomecar = vi.fn();
  await montar(rota);
  return servidor;
}
const pessoas = (lista) => (url) => json(200, { pessoas: url.includes('periodo=semana&tipo=engajador') ? lista : [] });

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

const TELAS = ['/esqueci-senha', '/redefinir-senha', '/confirmar-email'];

describe('Senha e e-mail · placar da semana no modo exemplo', () => {
  it('com pontos: as 3 primeiras pessoas, sem lugar livre e sem passar pelo carregando', async () => {
    await exemplo('/esqueci-senha');
    confereBloco();
    comSelo();
    expect(livres()).toBe(0);
    expect(bloco().textContent).not.toMatch(NINGUEM);
    expect(bloco().textContent).not.toMatch(/Carregando/);
  });

  it.each([1, 2])('com %i pessoa(s): os outros lugares ficam livres', async (n) => {
    await exemplo('/esqueci-senha', ({ PESSOAS, EU }) => {
      EU.usuario = '';
      const ficam = Object.values(PESSOAS).filter((p) => p.engajador).slice(0, n);
      for (const p of Object.values(PESSOAS)) if (!ficam.includes(p)) p.engajador = null;
    });
    confereBloco();
    expect(livres()).toBe(3 - n);
    comSelo();
    expect(bloco().textContent).not.toMatch(EXEMPLO);
    expect(bloco().textContent).not.toMatch(NINGUEM);
  });

  it('ninguém pontuou: pódio cheio de exemplo, com o selo, e o leitor de tela sabe que é exemplo', async () => {
    await exemplo('/esqueci-senha?estado=vazio');
    confereExemplo();
  });

  it('as pessoas do exemplo não existem nos dados do site e os pontos cabem nas regras', async () => {
    const { PESSOAS, EU, REGRAS } = await import('../dados.js');
    for (const p of [EU, ...Object.values(PESSOAS)]) expect(p.nome).not.toMatch(EXEMPLO);
    await exemplo('/esqueci-senha?estado=vazio');
    const pts = lugares().map((l) => parseInt(l.querySelector('.placar-mini__pts').title, 10));
    expect(pts).toEqual([...pts].sort((a, b) => b - a));
    for (const n of pts) expect(n > 0 && n <= REGRAS.limites.pontosDiariosEngajador).toBe(true);
  });

  it.each(['/placar?estado=vazio', '/cadastro'])('%s não recebe as pessoas do exemplo', async (rota) => {
    await exemplo(rota);
    await waitFor(() => expect(document.querySelector('main')).toBeTruthy(), ESPERA);
    expect(document.body.textContent).not.toMatch(EXEMPLO);
  });

  it.each(TELAS)('%s: pessoa inventada sempre com a palavra Exemplo, com a semana cheia ou vazia', async (rota) => {
    await exemplo(rota);
    await screen.findByRole('region', { name: /^Placar da semana/ }, ESPERA);
    confereBloco();
    comSelo();
    cleanup();
    await exemplo(`${rota}?estado=vazio`);
    await screen.findByRole('region', { name: /^Placar da semana/ }, ESPERA);
    confereExemplo();
  });

  it('carregando e erro: o mesmo bloco, sem dizer que ninguém pontuou nem que há lugar livre', async () => {
    for (const [estado, frase] of [['carregando', /Carregando o placar/], ['erro', /Não deu para carregar o placar/]]) {
      await exemplo(`/esqueci-senha?estado=${estado}`);
      confereBloco();
      expect(bloco().textContent).toMatch(frase);
      expect(bloco().textContent).not.toMatch(NINGUEM);
      expect(livres()).toBe(0);
      semExemplo();
      cleanup();
    }
  });
});

describe('Senha e e-mail · placar da semana no modo api', () => {
  it('com pontos: só as 3 primeiras do servidor, em ordem', async () => {
    await modoApi({ placar: pessoas(TODOS) });
    await screen.findByText('Ana Dev', {}, ESPERA);
    confereBloco();
    expect(lugares().map((l) => l.querySelector('.nome-pessoa').textContent)).toEqual(['Ana Dev', 'Bruno QA', 'Caio Ops']);
    expect(livres()).toBe(0);
  });

  it.each([1, 2])('com %i pessoa(s): os outros lugares ficam livres', async (n) => {
    await modoApi({ placar: pessoas(TODOS.slice(0, n)) });
    await screen.findByText('Ana Dev', {}, ESPERA);
    confereBloco();
    expect(livres()).toBe(3 - n);
    semExemplo();
    expect(bloco().textContent).not.toMatch(NINGUEM);
  });

  it.each(TELAS)('%s: placar do servidor aparece sem a palavra Exemplo; sem ninguém, o pódio de exemplo com ela', async (rota) => {
    await modoApi({ placar: pessoas(TODOS), rota });
    await screen.findByText('Ana Dev', {}, ESPERA);
    confereBloco();
    semExemplo();
    cleanup();
    await modoApi({ placar: pessoas([]), rota });
    await screen.findByText(NINGUEM, {}, ESPERA);
    confereExemplo();
  });

  // uma palavra só não encolhe a caixa do nome: sem o teto da coluna, ela passava por cima dos vizinhos
  it('nome comprido sem espaço fica na coluna dele, e o nome inteiro aparece ao passar o mouse', async () => {
    const comprido = 'Wolfeschlegelsteinhausenbergerdorff';
    await modoApi({ placar: pessoas(TODOS.map((p, i) => (i === 2 ? { ...p, nome: comprido } : p))) });
    const nome = await screen.findByText(comprido, {}, ESPERA);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    const estilo = document.head.appendChild(document.createElement('style'));
    estilo.textContent = css.match(/^\.placar-mini[^{\n]*\{[^}\n]*\}/gm).join('\n');
    expect(getComputedStyle(nome).maxWidth).toBe('100%');
    expect(nome.title).toBe(comprido);
    estilo.remove();
  });

  it('vazio: diz que ninguém pontuou só depois que o servidor responde', async () => {
    let responder;
    const espera = new Promise((ok) => (responder = ok));
    await modoApi({ placar: async (url) => { await espera; return pessoas([])(url); } });
    confereBloco();
    expect(bloco().textContent).toMatch(/Carregando o placar/);
    expect(bloco().textContent).not.toMatch(NINGUEM);
    semExemplo();
    responder();
    await screen.findByText(NINGUEM, {}, ESPERA);
    confereExemplo();
  });

  it.each([
    ['503', () => json(503, { erro: 'Fora do ar.' })],
    ['resposta que não é o placar', () => json(200, {})],
  ])('erro (%s): avisa, não diz que ninguém pontuou, e "Tentar de novo" traz o placar', async (_nome, falha) => {
    let voltou = false;
    await modoApi({ placar: (url) => (voltou ? pessoas(TODOS)(url) : falha()) });
    await screen.findByText(/Não deu para carregar o placar/, {}, ESPERA);
    confereBloco();
    expect(bloco().textContent).not.toMatch(NINGUEM);
    expect(livres()).toBe(0);
    semExemplo();
    voltou = true;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByText('Ana Dev', {}, ESPERA);
    confereBloco();
  });
});

// Nome e pontos de quem usa o site não aparecem para quem não tem conta: o pódio é sempre o de exemplo, e nada é pedido.
describe('Entrar (a raiz e /entrar) · só o pódio de exemplo', () => {
  const pediuPlacar = () => fetch.mock.calls.filter(([url]) => url.includes('/rankings'));
  function confereSoExemplo() {
    confereBloco();
    comSelo();
    expect(bloco().textContent).toMatch(/Placar de exemplo, com pessoas e pontos inventados/);
    expect(lugares().map((l) => l.querySelector('.nome-pessoa').textContent)).toEqual(['Lívia Rocha', 'Davi Moura', 'Iara Reis']);
    expect(lugares().map((l) => l.querySelector('.placar-mini__pts').title)).toEqual(['10 pts', '8 pts', '7 pts']);
    expect(bloco().textContent).not.toMatch(/Carregando|Não deu para carregar/);
  }

  it.each(['/', '/entrar'])('%s: com gente pontuando no servidor, continua o exemplo e o placar não é pedido', async (rota) => {
    await modoApi({ placar: pessoas(TODOS), rota });
    await new Promise((ok) => setTimeout(ok, 600)); // mais que a espera do carregando
    confereSoExemplo();
    expect(document.body.textContent).not.toMatch(/Ana Dev|Bruno QA|Caio Ops/);
    expect(pediuPlacar()).toHaveLength(0);
  });

  it.each(['/entrar', '/entrar?estado=vazio', '/entrar?estado=carregando', '/entrar?estado=erro'])('%s no modo exemplo: o mesmo pódio', async (rota) => {
    await exemplo(rota);
    confereSoExemplo();
  });

  it.each(['/', '/entrar'])('%s com a API dormindo: abre sem esperar a sessão, já com o exemplo', async (rota) => {
    await modoApi({ sessao: nunca, placar: nunca, rota });
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeTruthy();
    confereSoExemplo();
  });

  it('API dormindo com sessão aberta: quando ela responde, vai para o feed', async () => {
    let responder;
    const servidor = await modoApi({ sessao: () => new Promise((ok) => (responder = ok)), placar: nunca, rota: '/entrar' });
    expect(servidor.recomecar).not.toHaveBeenCalled();
    responder(json(200, { id: 1, nome: 'Ana Dev', usuario: 'anadev', criadoEm: 0 }));
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
  });
});

// Termos atualizados: aviso no topo das telas logadas (modo api, fetch simulado no formato do backend) e a versão dos
// termos igual no site (textos-legais.js) e no backend (termos.js).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { aceiteDosTermos } from '../../../backend/src/termos.js';
import { INTERVALO } from '../clique-duplo.js';
import { TERMOS_ATUALIZADOS } from '../textos-legais.js';

const ESPERA = { timeout: 3000 };
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5 * 30, admin: false };
const REGRAS_API = {
  pontos: { curtir: 2, comentar: 5, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3, cadastrosPorIpHora: 10, denunciasPorDia: 10 },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};
const vazio = (periodo, tipo) => ({ periodo, tipo, inicio: 0, fim: 0, minimo: 1, pessoas: [] });

let rotas;
let chamadas;
async function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
  const r = await (typeof rotas[chave] === 'function' ? rotas[chave](init) : rotas[chave]);
  const [status, corpo] = r || [404, { erro: `sem rota simulada: ${chave}` }];
  return Promise.resolve(new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}

async function abrirApi(rota, { logado = true } = {}) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  if (!logado) rotas['GET /api/auth/eu'] = [401, { erro: 'Você não está conectado.' }];
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}
async function abrirExemplo(rota) {
  vi.resetModules();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  chamadas = [];
  rotas = {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/regras': [200, REGRAS_API],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null, destaques: [] }],
    'GET /api/rankings?periodo=semana&tipo=engajador': [200, vazio('semana', 'engajador')],
    'GET /api/rankings?periodo=semana&tipo=criador': [200, vazio('semana', 'criador')],
    'GET /api/rankings?periodo=geral&tipo=total': [200, vazio('geral', 'total')],
    'GET /api/carteira': [200, { saldo: 0, totalGanho: 0, resgatado: 0, porPapel: { engajador: 0, criador: 0 }, semana: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], proximo: null, resgates: [] }],
    'GET /api/premios': [200, { premios: [] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 0, semana: 0, porPapel: { engajador: 0, criador: 0 } }, posicoes: { semana: { engajador: null, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 0, curtidasRecebidas: 0, comentariosRecebidos: 0, curtidasFeitas: 0, comentariosFeitos: 0 }, posts: [] }],
    'GET /api/auth/sessoes': [200, { outras: 0 }],
  };
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const PENDENTE = { termos: { versao: '2026-01-01', aceitoEm: 1, pendente: true } };

describe('Aviso de termos atualizados', () => {
  it('sem aceite pendente, não aparece', async () => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, termos: { versao: '2026-12-18', aceitoEm: 1, pendente: false } }];
    await abrirApi('/feed');
    expect(await screen.findByRole('heading', { level: 1 }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Termos atualizados' })).toBeNull();
    expect(chamadas.some((c) => c.chave === 'GET /api/termos')).toBe(false);
  });

  it('quem aceitou os termos de 18/12/2026 não vê aviso, mesmo com a Privacidade atualizada depois', async () => {
    const termos = aceiteDosTermos({ termos_versao: '2026-12-18', termos_aceitos_em: 1 }); // a conta que o backend de verdade daria
    expect(termos.pendente).toBe(false);
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, termos }];
    await abrirApi('/feed');
    expect(await screen.findByRole('heading', { level: 1 }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Termos atualizados' })).toBeNull();
  });

  it('com aceite pendente, aparece no topo e Li e aceito manda a versão lida', async () => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, ...PENDENTE }];
    rotas['GET /api/termos'] = [200, { versao: '2026-12-18' }];
    rotas['POST /api/auth/termos'] = [200, { ...EU_API, termos: { versao: '2026-12-18', aceitoEm: 2, pendente: false } }];
    await abrirApi('/feed');
    const aviso = await screen.findByRole('region', { name: 'Termos atualizados' }, ESPERA);
    expect(aviso.querySelector('a[href="/termos"]')).toBeTruthy();
    await waitFor(() => expect(chamadas.some((c) => c.chave === 'GET /api/termos')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(chamadas.find((c) => c.chave === 'POST /api/auth/termos').corpo).toEqual({ versao: '2026-12-18' });
  });

  const aceites = () => chamadas.filter((c) => c.chave === 'POST /api/auth/termos').map((c) => c.corpo.versao);
  const tocar = () => fireEvent.click(screen.getByRole('button', { name: 'Li e aceito' }));
  const buscas = () => chamadas.filter((c) => c.chave === 'GET /api/termos').length;
  /** Abre o feed com o aceite pendente; cada busca da versão recebe a próxima resposta. */
  async function comRespostas(...respostas) {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, ...PENDENTE }];
    rotas['GET /api/termos'] = () => {
      const r = respostas.shift();
      if (r === 'sem conexão') throw new TypeError('Failed to fetch');
      return r;
    };
    rotas['POST /api/auth/termos'] = [200, { ...EU_API, termos: { versao: '2026-12-18', aceitoEm: 2, pendente: false } }];
    await abrirApi('/feed');
    return screen.findByRole('region', { name: 'Termos atualizados' }, ESPERA);
  }

  it.each([['a conexão cai', 'sem conexão'], ['a resposta vem sem a versão', [200, {}]]])('se %s ao buscar a versão, o toque busca de novo e só então aceita', async (_, falha) => {
    const aviso = await comRespostas(falha, falha, [200, { versao: '2026-12-18' }]);
    await waitFor(() => expect(aviso.textContent).toMatch(/tente de novo/i), ESPERA);
    expect(aviso.textContent).not.toMatch(/recarregue/i);
    tocar(); // a busca falha outra vez: nada é aceito, e o botão continua respondendo
    await waitFor(() => expect(buscas()).toBe(2), ESPERA);
    await screen.findByRole('button', { name: 'Li e aceito' }, ESPERA);
    expect(aviso.textContent).toMatch(/tente de novo/i);
    expect(aceites()).toEqual([]);
    tocar();
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(aceites()).toEqual(['2026-12-18']);
  });

  it('se a versão que chega no toque não é a do texto do site, conta, abre o texto do zero e espera outro toque', async () => {
    const aviso = await comRespostas('sem conexão', [200, { versao: '2027-01-02' }]);
    await waitFor(() => expect(aviso.textContent).toMatch(/tente de novo/i), ESPERA);
    tocar();
    await waitFor(() => expect(aviso.textContent).toContain('Os termos têm uma versão nova, de 2 de janeiro de 2027. Abra, leia e toque em “Li e aceito”.'), ESPERA);
    await screen.findByRole('button', { name: 'Li e aceito' }, ESPERA);
    expect(aceites()).toEqual([]);
    const evento = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.addEventListener('click', (e) => { expect(e.defaultPrevented).toBe(false); e.preventDefault(); }, { once: true });
    aviso.querySelector('a[href="/termos"]').dispatchEvent(evento); // quem abre é o navegador, não o site
    tocar();
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(aceites()).toEqual(['2027-01-02']);
  });

  it('se a versão nova chega entre os dois toques de um clique duplo, o segundo não aceita', async () => {
    let soltar;
    const aviso = await comRespostas(new Promise((ok) => (soltar = ok)));
    const botao = screen.getByRole('button', { name: 'Li e aceito' });
    fireEvent.click(botao, { detail: 1 });
    soltar([200, { versao: '2027-01-02' }]);
    await waitFor(() => expect(aviso.textContent).toContain('versão nova, de 2 de janeiro de 2027'), ESPERA);
    await waitFor(() => expect(botao.getAttribute('aria-disabled')).toBeNull(), ESPERA);
    fireEvent.click(botao, { detail: 2 });
    await new Promise((ok) => setTimeout(ok, 50));
    expect(aceites()).toEqual([]);
    await new Promise((ok) => setTimeout(ok, INTERVALO));
    fireEvent.click(botao, { detail: 1 }); // com calma, depois de ver o aviso
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(aceites()).toEqual(['2027-01-02']);
  });

  it('tocar enquanto a versão ainda está vindo espera a mesma busca e aceita', async () => {
    let soltar;
    const aviso = await comRespostas(new Promise((ok) => (soltar = ok)));
    fireEvent.click(await screen.findByRole('button', { name: 'Li e aceito' }));
    expect(aceites()).toEqual([]);
    soltar([200, { versao: '2026-12-18' }]);
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(aviso.isConnected).toBe(false);
    expect(buscas()).toBe(1);
    expect(aceites()).toEqual(['2026-12-18']);
  });

  it('se os termos mudaram enquanto a pessoa lia, mostra o aviso do servidor e aceita a versão nova depois', async () => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, ...PENDENTE }];
    rotas['GET /api/termos'] = [200, { versao: '2026-12-18' }];
    let vez = 0;
    rotas['POST /api/auth/termos'] = () => {
      vez += 1;
      return vez === 1
        ? [409, { erro: 'Os termos mudaram enquanto você lia. Abra de novo e confira a versão nova.', versao: '2027-01-02' }]
        : [200, { ...EU_API, termos: { versao: '2027-01-02', aceitoEm: 2, pendente: false } }];
    };
    await abrirApi('/feed');
    await screen.findByRole('region', { name: 'Termos atualizados' }, ESPERA);
    await waitFor(() => expect(chamadas.some((c) => c.chave === 'GET /api/termos')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByText(/mudaram enquanto você lia/, {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByText('Pronto! Você aceitou os termos em vigor.', {}, ESPERA)).toBeTruthy();
    expect(chamadas.filter((c) => c.chave === 'POST /api/auth/termos').map((c) => c.corpo.versao)).toEqual(['2026-12-18', '2027-01-02']);
  });
});

describe('Versão dos termos', () => {
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  it('a data dos Termos em textos-legais.js é a mesma TERMOS_VERSAO do backend', () => {
    const backend = fs.readFileSync(path.resolve(__dirname, '../../../backend/src/termos.js'), 'utf8');
    const [, dia, mes, ano] = TERMOS_ATUALIZADOS.match(/^(\d{1,2}) de (\p{L}+) de (\d{4})$/u);
    const versao = backend.match(/export const TERMOS_VERSAO = '(\d{4}-\d{2}-\d{2})'/)[1];
    const doSite = `${ano}-${String(MESES.indexOf(mes) + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`;
    expect(doSite).toBe(versao);
  });
});

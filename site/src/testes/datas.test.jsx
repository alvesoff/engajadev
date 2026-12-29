// Datas dos exemplos: um "agora" só (dados.js), o mesmo dia na Carteira, no Placar e nas notificações.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { AGORA, diaCurto, REGRAS } from '../dados.js';
import { fraseReset, resetSemanal, segundosAteReset, tempoQueFalta } from '../contas-do-jogo.js';

afterEach(cleanup);

const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );

describe('Um dia só nos dados de exemplo', () => {
  it('Carteira e Placar falam do mesmo dia, e o Placar zera na segunda', async () => {
    const c = abrir('/carteira');
    expect((await c.findAllByText(`Hoje · ${diaCurto(0)}`, { exact: false }, { timeout: 3000 })).length).toBeGreaterThan(0);
    cleanup();
    const p = abrir('/placar');
    expect((await p.findAllByText(fraseReset(), { exact: false }, { timeout: 3000 })).length).toBeGreaterThan(0);
    expect(fraseReset()).toMatch(/^Hoje, domingo · zera à meia-noite/);
    expect(diaCurto(0)).toMatch(/^dom, /);
  });

  it('o reset semanal cai na segunda às 00:00 depois do "agora"', () => {
    const fim = new Date(AGORA.getTime() + segundosAteReset() * 1000);
    expect(REGRAS.periodo).toMatchObject({ inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 }); // igual ao backend
    expect(resetSemanal().dia).toBe('segunda');
    expect(fim.getDay()).toBe(1);
    expect(fim.getHours()).toBe(0);
    expect(fim.getMinutes()).toBe(0);
    expect(segundosAteReset()).toBeGreaterThan(0);
  });
});

describe('Quanto falta para a semana zerar', () => {
  it.each([
    [0, '0h 00min'],
    [9 * 60 + 5, '9h 05min'],
    [23 * 60 + 59, '23h 59min'],
    [24 * 60, '1 dia'],
    [25 * 60 + 40, '1 dia e 1h'],
    [48 * 60 + 59, '2 dias'],
    [109 * 60 + 32, '4 dias e 13h'],
  ])('%i minutos viram "%s"', (minutos, texto) => expect(tempoQueFalta(minutos)).toBe(texto));

  it('o selo do Placar usa esse texto', async () => {
    const { findByText } = abrir('/placar');
    expect((await findByText(/^\s*Zera em/, {}, { timeout: 3000 })).textContent).toContain(`Zera em ${tempoQueFalta(Math.floor(segundosAteReset() / 60))}`);
  });
});

// Modo api, com o relógio de mentira. A semana das regras zera na segunda 00:00 de Brasília (03:00 UTC).
describe('Contagem do placar com o site aberto (modo api)', () => {
  const fuso = process.env.TZ;
  let rotas;
  const chamadas = (chave) => vi.mocked(fetch).mock.calls.filter(([url]) => url === chave).length;
  const pessoa = (posicao, id, usuario, pontos) => ({ posicao, id, nome: usuario, usuario, pontos });
  async function abrirApi(quando, rota = '/placar') {
    vi.useFakeTimers({ now: quando, shouldAdvanceTime: true });
    vi.resetModules();
    vi.stubEnv('VITE_FONTE', 'api');
    window.history.replaceState(null, '', rota);
    const eu = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'ana@exemplo.com', bio: '', criadoEm: quando - 864e5 };
    const autor = { id: 2, nome: 'Bruno', usuario: 'bruno' };
    rotas = {
      '/api/auth/eu': eu,
      '/api/regras': { periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 } },
      '/api/posts?limite=50': { posts: [{ id: 7, url: 'https://dev.to/x/y', rede: 'devto', titulo: 'Filas no Node', autor, curtidas: 0, comentarios: 0, criadoEm: quando }], proximo: null },
      '/api/carteira': { saldo: 0, totalGanho: 0, semana: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], proximo: null, resgates: [] },
      '/api/premios': { premios: [] },
      '/api/usuarios/anadev': { usuario: eu, pontos: { total: 0 }, posicoes: { semana: {} }, numeros: { posts: 0 }, posts: [] },
      '/api/rankings?periodo=semana&tipo=engajador': { pessoas: [pessoa(1, 2, 'bruno', 9)] },
      '/api/rankings?periodo=semana&tipo=criador': { pessoas: [] },
      '/api/rankings?periodo=geral&tipo=total': { pessoas: [] },
    };
    vi.stubGlobal('fetch', vi.fn(async (url) => new Response(JSON.stringify(rotas[url] ?? { erro: 'sem rota' }), { status: rotas[url] ? 200 : 404 })));
    const { default: iniciar } = await import('../fonte-api.js');
    await iniciar();
    const { ProvedorEstado: Estado } = await import('../estado.jsx');
    const { default: Site } = await import('../App.jsx');
    const dados = await import('../dados.js');
    const contas = await import('../contas-do-jogo.js');
    const { servidor } = await import('../fonte.js');
    const tela = render(
      <MemoryRouter initialEntries={[rota]}>
        <Estado>
          <Site />
        </Estado>
      </MemoryRouter>,
    );
    return { tela, dados, contas, servidor };
  }
  const passar = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
  const topo = () => document.querySelector('.podio-card__topo')?.textContent.replace(/\s+/g, ' ');
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    window.history.replaceState(null, '', '/');
    if (fuso === undefined) delete process.env.TZ;
    else process.env.TZ = fuso;
  });

  const DOMINGO_22H = Date.UTC(2026, 11, 7, 1, 0, 0); // domingo, 6 de dezembro, 22:00 em Brasília

  it('quem deixou o site aberto e abre o Placar mais tarde vê quanto falta agora, e não quando o site abriu', async () => {
    const { tela } = await abrirApi(DOMINGO_22H - 2 * 3600e3, '/como-pontuar'); // 20:00
    vi.setSystemTime(DOMINGO_22H);
    act(() => tela.getAllByRole('link', { name: /placar/i })[0].click());
    await vi.waitFor(() => expect(topo()).toContain('Zera em 2h 00min'), { timeout: 3000 });
  });

  it('na virada da semana, a contagem recomeça, a frase muda de dia e o placar novo chega sozinho', async () => {
    await abrirApi(DOMINGO_22H + 2 * 3600e3 - 90e3); // 23:58:30
    await vi.waitFor(() => expect(topo()).toMatch(/Zera em 0h 01min.*Hoje, domingo · zera à meia-noite/), { timeout: 3000 });
    const antes = chamadas('/api/rankings?periodo=semana&tipo=engajador');
    rotas['/api/rankings?periodo=semana&tipo=engajador'] = { pessoas: [] };
    await passar(95e3);
    await vi.waitFor(() => expect(topo()).toMatch(/Zera em 6 dias e 23h.*Hoje, segunda · zera segunda às 00:00/), { timeout: 3000 });
    expect(chamadas('/api/rankings?periodo=semana&tipo=engajador')).toBe(antes + 1);
    expect(document.querySelector('.podio-card').textContent).toContain('O 1º lugar pode ser seu');
  });

  it.each(['America/Manaus', 'America/Rio_Branco', 'Asia/Tokyo'])('com o aparelho em %s, falta o mesmo que em Brasília', async (tz) => {
    process.env.TZ = tz;
    const { contas } = await abrirApi(DOMINGO_22H);
    expect(contas.segundosAteReset()).toBe(2 * 3600);
    expect(contas.fraseReset()).toBe('Hoje, domingo · zera à meia-noite (Brasília)');
  });

  it('a idade dos posts anda com o site aberto, também na lista que já estava carregada', async () => {
    const { dados, servidor } = await abrirApi(DOMINGO_22H);
    expect(dados.post('7').quando).toBe('agora');
    vi.setSystemTime(DOMINGO_22H + 3 * 3600e3);
    await act(() => servidor.carregarCarteira());
    expect(dados.post('7').quando).toBe('há 3 h');
  });
});

describe('Ação ao lado do título', () => {
  it('no desktop a ação fica alinhada ao topo do bloco do título (regra única do cabeçalho)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.cabecalho-pagina \{ flex-direction: row; justify-content: space-between; align-items: flex-start; \}/);
    expect(css).not.toMatch(/\.cabecalho-pagina[^{]*\{[^}]*align-items: (flex-end|center)/);
  });
});

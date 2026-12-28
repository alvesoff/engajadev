// Qualquer @ que o cadastro aceita (letras, números e _) funciona em todas as telas, também os que coincidem com nomes que todo
// objeto do JavaScript já traz. Modo api, com o fetch simulado, e modo exemplo.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const FALA = 'Usei isso ontem no trabalho e deu certo.';
const NOMES = ['brunoreis', 'constructor', '__proto__', 'toString']; // o primeiro é um nome comum, para comparar

function respostas(usuario) {
  const quem = { id: 2, nome: 'Bruno Reis', usuario };
  const post = { id: 7, url: 'https://dev.to/bruno/testes', titulo: 'Testes que não quebram', descricao: 'Como escrevo testes.', rede: 'devto', criadoEm: AGORA - 72e5, editadoEm: null, autor: quem, curtidas: 1, comentarios: 1, curtiu: false, comentou: false, pontosGerados: { curtidas: 1, comentarios: 2 } };
  const meu = { id: 8, titulo: 'Filas no Node', url: 'https://www.tabnews.com.br/anadev/filas', rede: 'tabnews' };
  const semana = { periodo: 'semana', tipo: 'engajador', inicio: 0, fim: 0, minimo: 1, pessoas: [{ posicao: 1, ...quem, pontos: 12 }, { posicao: 2, id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 6 }] };
  const perfil = { pontos: { total: 40, semana: 12, porPapel: { engajador: 40, criador: 0 } }, posicoes: { semana: { engajador: { posicao: 1, pontos: 12 }, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 1, curtidasRecebidas: 1, comentariosRecebidos: 1, curtidasFeitas: 0, comentariosFeitos: 0 } };
  return {
    'GET /api/auth/eu': EU_API,
    'GET /api/regras': {
      pontos: { curtir: 2, comentar: 5, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
      limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3, cadastrosPorIpHora: 10, denunciasPorDia: 20 },
      ranking: { limiarTopGeral: 10, tamanho: 50 },
      periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
      texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
    },
    'GET /api/posts?limite=50': { posts: [post], proximo: null, destaques: [] },
    'GET /api/posts/7?comentarios=0': { post },
    'GET /api/posts/7/comentarios?limite=20': { comentarios: [{ id: 21, texto: FALA, criadoEm: AGORA - 6e5, autor: quem, pontuou: true }], total: 1, proximo: null },
    'GET /api/rankings?periodo=semana&tipo=engajador': semana,
    'GET /api/rankings?periodo=semana&tipo=criador': { ...semana, tipo: 'criador', pessoas: [] },
    'GET /api/rankings?periodo=geral&tipo=total': { ...semana, periodo: 'geral', pessoas: [{ posicao: 1, ...quem, pontos: 40 }] },
    'GET /api/carteira': { saldo: 9, totalGanho: 9, resgatado: 0, porPapel: { engajador: 6, criador: 3 }, semana: 9, hoje: { engajador: 2, criador: 1 }, extrato: [], resgates: [] },
    'GET /api/notificacoes/nao-lidas': { naoLidas: 1 },
    'POST /api/notificacoes/lidas': { naoLidas: 0 },
    'GET /api/premios': { premios: [] },
    'GET /api/historico': {
      seguidores: [{ quem, criadoEm: AGORA - 24e5, sigo: false }],
      posts: [{ post: meu, curtidas: { total: 1, quem: [quem], ultimaEm: AGORA - 3e5 }, comentarios: [{ id: 22, quem, texto: FALA, criadoEm: AGORA - 6e5 }] }],
      avisos: [],
      naoLidas: 1,
      ate: 9,
    },
    'GET /api/usuarios/anadev': { usuario: EU_API, ...perfil, posts: [] },
    [`GET /api/usuarios/${usuario}`]: { usuario: { ...quem, bio: 'Escrevo testes.', criadoEm: AGORA - 864e5 * 9, sigo: false, seguidores: 1, seguindo: 0 }, ...perfil, posts: [post] },
    [`GET /api/usuarios/${usuario}/seguidores?limite=20`]: { pessoas: [{ id: 1, nome: 'Ana Dev', usuario: 'anadev', sigo: null }], total: 1, proximo: null },
    [`PUT /api/usuarios/${usuario}/seguir`]: { sigo: true, seguidores: 2 },
  };
}

async function abrir(rota, usuario) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  if (usuario) {
    const rotas = respostas(usuario);
    vi.stubEnv('VITE_FONTE', 'api');
    vi.stubGlobal('fetch', vi.fn((url, init = {}) => {
      const corpo = rotas[`${init.method || 'GET'} ${url}`];
      return Promise.resolve(new Response(JSON.stringify(corpo ?? { erro: 'sem rota simulada' }), { status: corpo ? 200 : 404, headers: { 'content-type': 'application/json' } }));
    }));
    await (await import('../fonte-api.js')).default();
  }
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  return import('../dados.js');
}
const secao = async (titulo) => within((await screen.findByRole('heading', { name: titulo }, ESPERA)).closest('section'));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe.each(NOMES)('Conta com o @ %s', (usuario) => {
  it('Histórico: aparece em quem começou a seguir, nas curtidas e nos comentários, e dá para seguir de volta', async () => {
    await abrir('/notificacoes', usuario);
    const seguidores = await secao('Começaram a seguir você');
    expect(seguidores.getByRole('link', { name: /Bruno Reis/ }).getAttribute('href')).toBe(`/u/${usuario}`);
    const posts = await secao('Nos seus posts');
    expect(posts.getAllByText('Bruno Reis')).toHaveLength(2); // curtiu e comentou
    expect(posts.getByText(FALA)).toBeTruthy();
    const seguir = seguidores.getByRole('button', { name: 'Seguir Bruno Reis' });
    fireEvent.click(seguir);
    await waitFor(() => expect(seguir.getAttribute('aria-pressed')).toBe('true'), ESPERA);
  });

  it('Feed: o post dela sai com o nome e o link do perfil', async () => {
    await abrir('/feed', usuario);
    expect(await screen.findByRole('link', { name: /Testes que não quebram/ }, ESPERA)).toBeTruthy();
    expect(document.querySelector('.capa__quem').getAttribute('href')).toBe(`/u/${usuario}`);
    expect(document.querySelector('.capa__quem b').textContent).toBe('Bruno Reis');
  });

  it('Post: o autor e o comentário dela aparecem, com o link do perfil', async () => {
    await abrir('/p/7', usuario);
    expect(await screen.findByText(FALA, undefined, ESPERA)).toBeTruthy();
    expect(screen.getAllByText('Bruno Reis').length).toBeGreaterThan(1); // no post e no comentário
    const perfis = [...document.querySelectorAll('main a[href^="/u/"]')].map((a) => a.getAttribute('href'));
    expect([...new Set(perfis)]).toEqual([`/u/${usuario}`]);
  });

  it('Placar: os pontos são os dela, sem variação nem contagem inventada', async () => {
    const { PONTOS_SEMANA, PONTOS_GERAL, VARIACAO, ACOES_SEMANA } = await abrir('/placar', usuario);
    expect((await screen.findAllByText('Bruno Reis', undefined, ESPERA)).length).toBeGreaterThan(0);
    expect(PONTOS_SEMANA.engajador[usuario]).toBe(12);
    expect(PONTOS_GERAL[usuario]).toBe(40);
    expect([VARIACAO[usuario], ACOES_SEMANA[usuario]]).toEqual([undefined, undefined]); // a API não manda: a linha não mostra
    expect(document.body.textContent).not.toMatch(/NaN|undefined/);
  });

  it('Perfil: abre com o nome, o @ e a lista de quem segue', async () => {
    await abrir(`/u/${usuario}/seguidores`, usuario);
    expect(await screen.findByRole('heading', { name: 'Bruno Reis', hidden: true }, ESPERA)).toBeTruthy();
    expect(await screen.findByRole('dialog', undefined, ESPERA)).toBeTruthy();
    expect(document.querySelector('main').textContent).toContain(`@${usuario}`);
  });

  it('no modo exemplo, onde ninguém tem esse @, não acha a pessoa', async () => {
    const { pessoa } = await abrir(`/u/${usuario}`);
    expect(pessoa(usuario)).toBeUndefined();
    expect(await screen.findByRole('heading', { level: 1 }, ESPERA)).toBeTruthy();
  });
});

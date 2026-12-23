// Ponta a ponta com o backend de verdade (não roda no npm test comum). As chamadas saem de api.js e fonte-api.js,
// passam pelo proxy /api do Vite e chegam ao backend. Para rodar:
//   cd backend && PGLITE_DIR=/tmp/e2e npm run semear
//   PGLITE_DIR=/tmp/e2e PORT=4499 ADMIN_EMAILS=anadev@exemplo.com node src/index.js
//   cd site && ENGAJADEV_API=http://localhost:4499 SITE_PORT=5499 npm run dev:api
//   ENGAJADEV_E2E=http://localhost:5499 npx vitest run src/testes/e2e-api.test.jsx
// Usa as contas do semear (senha senha-forte-123). Banco novo a cada rodada: o teste curte, comenta e posta.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';

const SITE = process.env.ENGAJADEV_E2E;
let cookie = '';

// fetch do navegador: endereço relativo ao site e o cookie da sessão guardado entre as chamadas
async function fetchDoSite(url, init = {}) {
  const res = await globalThis.__fetchOriginal(`${SITE}${url}`, { ...init, headers: { ...init.headers, cookie } });
  const novo = res.headers.get('set-cookie');
  if (novo) cookie = novo.split(';')[0];
  return res;
}

async function carregar(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const fonte = await import('../fonte.js');
  await (await import('../fonte-api.js')).default();
  fonte.servidor.recomecar = vi.fn();
  return { ...fonte, dados: await import('../dados.js') };
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!SITE)('Ponta a ponta com o backend (site → proxy do Vite → backend)', () => {
  beforeAll(() => {
    globalThis.__fetchOriginal = globalThis.fetch;
    vi.stubGlobal('fetch', fetchDoSite);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('sem sessão: vai para /entrar, sem dados de exemplo; o placar público carrega', async () => {
    const { servidor, dados } = await carregar('/feed');
    expect(window.location.pathname).toBe('/entrar');
    expect(dados.POSTS).toHaveLength(0);
    // a tela Entrar abre sem esperar o placar; o teste espera como o pódio dela (Entrada.jsx): pela mesma busca da abertura
    if (!servidor.placarPronto) await servidor.carregarPlacar();
    expect(servidor.placarPronto).toBe(true);
    expect(dados.RANKING.semana.engajador.length).toBeGreaterThan(0);
    expect(dados.PESSOAS.biaramos).toBeUndefined();
  });

  it('senha errada volta a mensagem do servidor', async () => {
    const { servidor } = await carregar('/entrar');
    await expect(servidor.entrar('anadev@exemplo.com', 'senha-errada-1')).rejects.toMatchObject({ status: 401, message: 'E-mail ou senha incorretos.' });
  });

  it('entrar, feed, regras, carteira, perfil e placar', async () => {
    let m = await carregar('/entrar');
    await m.servidor.entrar('anadev@exemplo.com', 'senha-forte-123');
    expect(cookie).toMatch(/^engajadev_sessao=/);
    m = await carregar('/feed');
    const { dados } = m;
    expect(dados.EU.usuario).toBe('ana_dev');
    expect(dados.POSTS.length).toBeGreaterThan(0);
    expect(dados.POSTS.every((p) => dados.pessoa(p.autor))).toBe(true);
    expect(dados.REGRAS.limites.postsPorDia).toBe(5);
    expect(dados.EU.limites).toMatchObject({ engajadorMax: 30, criadorMax: 60, postsMax: 5 });
    expect(dados.PREMIOS.length).toBeGreaterThan(0);
    const perfil = await m.servidor.carregarPerfil('ana_dev');
    expect(perfil.eu || perfil === dados.EU).toBe(true);
    expect(await m.servidor.carregarPerfil('ninguem-assim')).toBeNull();
    await m.servidor.carregarPlacar();
    expect(dados.RANKING_GERAL.length).toBeGreaterThan(0);
  });

  it('curtir, descurtir e comentar (com a espera de 10 s do backend entre as ações)', async () => {
    const { servidor, dados } = await carregar('/feed');
    // posts de outras pessoas: um que você ainda não curtiu e outro que ainda não comentou (o semear já deixa
    // curtidas e comentários seus em todos; cada um falta de um jeito)
    const deOutros = dados.POSTS.filter((x) => x.autor !== 'ana_dev');
    const alvo = deOutros.find((x) => !dados.EU.curtidos.includes(x.id));
    let paraComentar = null;
    for (const p of deOutros) {
      await servidor.carregarPost(p.id);
      await servidor.carregarComentarios(p.id);
      if (!dados.COMENTARIOS[p.id].some((c) => c.autor === 'eu')) {
        paraComentar = p.id;
        break;
      }
    }
    expect(alvo).toBeTruthy();
    expect(paraComentar).toBeTruthy();
    const antes = alvo.curtidas;
    const hojeAntes = (await servidor.conta()).limites.engajador;
    const curtiu = await servidor.curtir(alvo.id, true);
    expect(curtiu.curtidas).toBe(antes + 1);
    expect(curtiu.pontos.pts).toBe(1);
    // descurtir não passa pela espera; a próxima curtida ou comentário passa
    expect((await servidor.curtir(alvo.id, false)).curtidas).toBe(antes);
    await expect(servidor.comentar(paraComentar, 'Comentário cedo demais, antes dos dez segundos.')).rejects.toMatchObject({ status: 429 });
    await esperar(10_500);
    const r = await servidor.comentar(paraComentar, 'Comentário de teste ponta a ponta, com mais de vinte letras.');
    expect(r.pontos.engajador).toBe(3);
    expect(dados.COMENTARIOS[paraComentar][0]).toMatchObject({ autor: 'eu' });
    const conta = await servidor.conta();
    expect(conta.limites.engajador).toBe(hojeAntes + 3); // a curtida desfeita (descurtir) sai do dia
    expect(dados.EXTRATO[0].itens[0]).toMatchObject({ tipo: 'comentario', pts: 3 });
  }, 30_000);

  it('postar: link repetido dá 409; link novo entra no feed', async () => {
    const { servidor, dados } = await carregar('/postar');
    const repetido = `https://${dados.POSTS[0].url}`;
    await expect(servidor.postar({ url: repetido, titulo: 'Repetido', descricao: '' })).rejects.toMatchObject({ status: 409, campo: 'url', message: 'Este link já foi divulgado no EngajaDev.' });
    const novo = await servidor.postar({ url: `dev.to/ana_dev/e2e-${Date.now()}`, titulo: 'Post da rodada ponta a ponta', descricao: 'Criado pelo teste.' });
    expect(novo.post).toMatchObject({ autor: 'ana_dev', plataforma: 'devto' });
    expect(dados.POSTS[0].id).toBe(novo.post.id);
    expect((await servidor.conta()).limites.posts).toBe(1);
  });

  it('admin: lê as regras com as faixas e salva sem mudar nada', async () => {
    const { servidor, dados } = await carregar('/admin/regras');
    const { regras, faixas } = await servidor.regrasAdmin();
    expect(regras.pontos.curtir).toBe(1);
    expect(faixas['pontos.curtir']).toHaveLength(2);
    const salvas = await servidor.salvarRegrasAdmin({ 'pontos.curtir': 1 });
    expect(salvas.pontos.curtir).toBe(1);
    expect(dados.REGRAS.pontos.curtir).toBe(1);
  });

  it('sair encerra a sessão', async () => {
    const { servidor } = await carregar('/feed');
    await servidor.sair();
    expect(servidor.recomecar).toHaveBeenCalledWith('/entrar');
    const { dados } = await carregar('/feed');
    expect(dados.EU.usuario).toBe('');
    expect(window.location.pathname).toBe('/entrar');
  });
});

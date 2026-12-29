// A promessa de pontos do comentário (página do post, gaveta e campo) só aparece para quem ainda pode ganhar ali. O número vem do servidor
// (pontosAoComentar, em cada post); com a API anterior, o site tira do extrato o que dá para saber. O servidor simulado
// segue backend/src/pontos.js: o lançamento do comentário apagado fica no extrato, e quem apagou um que pontuou não pontua mais no post.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PADRAO as REGRAS_PADRAO } from '../../../backend/src/regras.js';

const ESPERA = { timeout: 4000 };
const AGORA = Date.now();
const ANA = { id: 1, nome: 'Ana Dev', usuario: 'anadev' };
const BRUNO = { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' };
const TELAS = [['página do post', '/p/7'], ['gaveta', '/feed/p/7']];
const LONGO = 'Rodei no projeto daqui e resolveu.';
const POSTADO = AGORA - 72e5;

let banco; // comentários do post 7
let extrato; // os lançamentos da Ana, do mais novo para o mais antigo
let hoje; // pontos que ela já ganhou hoje curtindo e comentando
let pedidos;
let carteiraFalha;
let doServidor; // o pontosAoComentar do post; undefined = a API anterior, que não manda

const comentario = (id, autor, pontuou) => ({ id, texto: `Comentário número ${id}`, criadoEm: AGORA - 6e4, autor, ...(autor === ANA && { pontuou }) });
const lancamento = (id, tipo, post, criadoEm = AGORA - 6e4) => ({ id, tipo, papel: 'engajador', pontos: tipo === 'comentar' ? 3 : 1, criadoEm, post: { id: post, titulo: `Post ${post}` } });
const post = () => ({ id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: POSTADO, editadoEm: null, autor: BRUNO, curtidas: 0, comentarios: banco.length, curtiu: false, comentou: banco.some((c) => c.autor === ANA), ...(doServidor !== undefined && { pontosAoComentar: doServidor }) });

function resposta(chave, corpo) {
  if (chave === 'GET /api/auth/eu') return [200, { ...ANA, email: 'ana@exemplo.com', bio: '', criadoEm: AGORA, admin: false }];
  if (chave === 'GET /api/regras') return [200, REGRAS_PADRAO];
  if (chave === 'GET /api/carteira') return carteiraFalha ? [500, { erro: 'fora do ar' }] : [200, { saldo: 9, totalGanho: 9, resgatado: 0, semana: 9, hoje: { engajador: hoje, criador: 0, posts: 0 }, extrato, proximo: null, resgates: [] }];
  if (chave === 'GET /api/posts?limite=50') return [200, { posts: [post()], proximo: null }];
  if (chave === 'GET /api/posts/7?comentarios=0') return [200, { post: post() }];
  if (chave.startsWith('GET /api/posts/7/comentarios')) return [200, { comentarios: banco, total: banco.length, proximo: null }];
  if (chave === 'POST /api/posts/7/comentarios') {
    const pontuou = corpo.texto.length >= 20 && !extrato.some((l) => l.tipo === 'comentar' && l.post.id === 7);
    const novo = { ...comentario(200 + banco.length, ANA, pontuou), texto: corpo.texto };
    banco = [novo, ...banco];
    if (pontuou) extrato = [lancamento(900, 'comentar', 7, Date.now()), ...extrato];
    if (pontuou && doServidor !== undefined) doServidor = 0;
    const motivo = corpo.texto.length < 20 ? 'comentario_curto' : 'limite_comentarios_post';
    return [201, { comentario: novo, pontos: { engajador: pontuou ? 3 : 0, criador: pontuou ? 2 : 0, ...(!pontuou && { motivo }) }, ...(doServidor !== undefined && { pontosAoComentar: doServidor }) }];
  }
  if (chave.startsWith('DELETE /api/posts/7/comentarios/')) {
    banco = banco.filter((c) => c.id !== Number(chave.split('/').at(-1)));
    return [200, { motivo: 'autor', post: post() }];
  }
  return [404, { erro: `sem rota simulada: ${chave}` }];
}

beforeEach(() => {
  banco = [];
  extrato = [];
  hoje = 0;
  pedidos = [];
  carteiraFalha = false;
  doServidor = undefined;
  const guardados = new Map(); // o Node deste ambiente não tem localStorage
  vi.stubGlobal('localStorage', { getItem: (k) => guardados.get(k) ?? null, setItem: (k, v) => guardados.set(k, String(v)), removeItem: (k) => guardados.delete(k) });
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    pedidos.push(chave);
    const [status, corpo] = resposta(chave, init.body && JSON.parse(init.body));
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

// Abrir de novo é recarregar a página: os módulos começam do zero, e só o servidor lembra.
async function abrir(rota) {
  cleanup();
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  await campo();
  await waitFor(() => expect(document.querySelectorAll('.comentario[data-id]')).toHaveLength(banco.length), ESPERA);
}
const campo = () => screen.findByRole('textbox', { name: 'Comentar no post de Bruno' }, ESPERA);
const form = async () => (await campo()).closest('form');
// Tudo o que a tela diz sobre ganhar pontos ao comentar: o convite, o campo e o botão.
const falas = async () => {
  const f = await form();
  const convite = document.querySelector('.comentarios-bloco__cabeca').textContent;
  return `${convite} | ${(await campo()).placeholder} | ${f.textContent}`;
};
const semPromessa = async () => expect(await falas()).not.toMatch(/\+\s?\d|ganhe|\bpts?\b/);
const promete = async (quanto) => waitFor(async () => expect(await falas()).toContain(quanto), ESPERA);
const publicar = async (texto) => {
  fireEvent.change(await campo(), { target: { value: texto } });
  fireEvent.submit(await form());
};
const CAPRICHE = 'Comentário publicado. Comentários curtos não pontuam: capriche mais no próximo!';
// O aviso que sobe depois de publicar um comentário curto. Quem ainda pode ganhar confirma no segundo envio.
const avisoDoCurto = async (texto, ganha) => {
  await publicar(texto);
  if (ganha) fireEvent.submit(await form());
  await waitFor(() => expect(document.querySelector('.aviso')?.textContent).toContain('Comentário publicado'), ESPERA);
  return document.querySelector('.aviso').textContent.trim();
};
const apagarOMeu = async () => {
  fireEvent.click(within(document.querySelector('.comentario--seu')).getByRole('button', { name: /^Apagar/ }));
  fireEvent.click(within(screen.getByRole('dialog', { name: /Apagar/ })).getByRole('button', { name: 'Apagar comentário' }));
  await waitFor(() => expect(document.querySelector('.comentario--seu')).toBeNull(), ESPERA);
};

describe.each(TELAS)('Pontos ao comentar, com a API anterior · %s', (_, rota) => {
  it('quem nunca comentou ali continua vendo quanto ganha', async () => {
    await abrir(rota);
    await promete('+3 pts');
    expect(screen.getByText('Seja a primeira pessoa a comentar e ganhe 3 pts.')).toBeTruthy();
  });

  it('comentar tira a promessa; apagar o comentário não a traz de volta, nem ao recarregar', async () => {
    await abrir(rota);
    await promete('+3 pts');
    await publicar(LONGO);
    await waitFor(() => expect(document.querySelector('.comentario--seu')).toBeTruthy(), ESPERA);
    await semPromessa();
    await apagarOMeu();
    expect(screen.getByText('Seja a primeira pessoa a comentar.')).toBeTruthy();
    await semPromessa();

    await abrir(rota);
    expect(screen.getByText('Seja a primeira pessoa a comentar.')).toBeTruthy();
    await semPromessa();
  });

  it('comentário que já pontuou, ao abrir a página: sem promessa, e o curto sai direto, sem o aviso de pontos', async () => {
    banco = [comentario(102, BRUNO), comentario(101, ANA, true)];
    extrato = [lancamento(50, 'comentar', 7)];
    await abrir(rota);
    await semPromessa();
    await publicar('Valeu!');
    await waitFor(() => expect(pedidos).toContain('POST /api/posts/7/comentarios'), ESPERA);
    expect(screen.queryByText(/não pontua: são precisos/)).toBeNull();
  });

  it('o aviso do curto só fala em pontos para quem ainda pode ganhar ali', async () => {
    await abrir(rota);
    await promete('+3 pts');
    expect(await avisoDoCurto('Valeu!', true)).toBe(CAPRICHE);

    banco = [comentario(101, ANA, true)];
    extrato = [lancamento(50, 'comentar', 7)];
    await abrir(rota);
    expect(await avisoDoCurto('Valeu!', false)).toBe('Comentário publicado');
  });

  it('o curto não pontuou: com ele na tela ou apagado, a pessoa ainda pode ganhar', async () => {
    banco = [comentario(101, ANA, false)];
    await abrir(rota);
    await promete('+3 pts');
    await apagarOMeu();
    await promete('ganhe 3 pts');
  });

  it('limite do dia: sem promessa quando acabou, e só o que ainda cabe quando falta pouco', async () => {
    hoje = REGRAS_PADRAO.limites.pontosDiariosEngajador;
    await abrir(rota);
    await semPromessa();

    hoje -= 1;
    await abrir(rota);
    await promete('+1 pt');
    expect(await falas()).toContain('ganhe 1 pt.');
    expect(await falas()).not.toMatch(/3/);
  });

  it('na dúvida, sem promessa e sem nenhum pedido a mais: extrato que não vai até a data do post, ou conta que não chegou', async () => {
    extrato = Array.from({ length: 30 }, (_, i) => lancamento(100 - i, 'curtir', 1000 + i, AGORA - i * 1000));
    await abrir(rota);
    await semPromessa();
    expect(pedidos.filter((p) => p.includes('/carteira'))).toEqual(['GET /api/carteira']);

    // o mesmo tamanho de extrato, mas começando antes do post: dá para saber que ela não comentou ali
    extrato = [...extrato.slice(0, 29), lancamento(1, 'curtir', 2000, POSTADO - 1000)];
    await abrir(rota);
    await promete('+3 pts');

    carteiraFalha = true;
    await abrir(rota);
    await semPromessa();
  });
});

const EXTRATO_CORTADO = Array.from({ length: 30 }, (_, i) => lancamento(100 - i, 'curtir', 1000 + i, AGORA - i * 1000)); // não vai até a data do post

describe.each(TELAS)('Pontos ao comentar, com o número do servidor · %s', (_, rota) => {
  it('quem é muito ativo vê a promessa também no post mais antigo que o extrato', async () => {
    doServidor = 3;
    extrato = EXTRATO_CORTADO;
    await abrir(rota);
    await promete('ganhe 3 pts');
    expect(await falas()).toContain('+3 pts');
  });

  it('o 0 vale mesmo quando o extrato não mostra nada (comentário removido pela moderação): o texto é o de sempre, sem dizer o motivo', async () => {
    doServidor = 0;
    await abrir(rota);
    expect(screen.getByText('Seja a primeira pessoa a comentar.')).toBeTruthy();
    await semPromessa();
    expect(document.body.textContent).not.toMatch(/modera|removid/i);
  });

  it('comentar zera na hora; apagar e recarregar não traz a promessa de volta', async () => {
    doServidor = 3;
    await abrir(rota);
    await promete('+3 pts');
    await publicar(LONGO);
    await waitFor(() => expect(document.querySelector('.comentario--seu')).toBeTruthy(), ESPERA);
    await semPromessa();
    await apagarOMeu();
    await semPromessa();
    await abrir(rota);
    await semPromessa();
  });

  it('o aviso do curto segue o número do servidor: com 0, só confirma o comentário; se ainda dá para ganhar, fala em pontos', async () => {
    doServidor = 0;
    await abrir(rota);
    expect(await avisoDoCurto('Valeu!', false)).toBe('Comentário publicado');

    doServidor = 3;
    await abrir(rota);
    await promete('+3 pts');
    expect(await avisoDoCurto('Valeu!', true)).toBe(CAPRICHE);

    // aberto com 3, mas o servidor responde que ali não dá mais (ela pontuou em outra aba): vale a resposta
    await abrir(rota);
    await promete('+3 pts');
    doServidor = 0;
    expect(await avisoDoCurto('Valeu!', true)).toBe('Comentário publicado');
  });

  it('o número parcial é o que aparece, e o limite de hoje já batido em outro post vale mais que o número antigo', async () => {
    doServidor = 1;
    await abrir(rota);
    await promete('ganhe 1 pt.');

    doServidor = 3;
    hoje = REGRAS_PADRAO.limites.pontosDiariosEngajador;
    await abrir(rota);
    await semPromessa();
  });
});

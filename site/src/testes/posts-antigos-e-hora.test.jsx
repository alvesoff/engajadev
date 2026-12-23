// Modo api: publicar sem repetir, aviso velho que sai ao trocar o link, post antigo pelo id, próxima página, hora que anda e
// post removido que some da página inteira.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const HORA = 3600e3;
const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const BIA = { id: 2, nome: 'Bia Dev', usuario: 'biadev' };
const REPETIDO = 'Este link já foi divulgado no EngajaDev.';
let salvos; // do mais novo para o mais antigo, como no banco
let removidos;
let engajados; // ids com curtida e comentário da Ana
let semContagem; // a API de antes, que não manda engajarHoje
let pedidos;
let perderResposta;
let falharEm; // trecho do pedido em que a conexão cai
let segurar; // { trecho, promessa }: a resposta desse pedido espera a promessa

const post = (id, extra = {}) => ({
  id, url: `https://dev.to/bia/${id}`, titulo: `Post ${id}`, descricao: '', rede: id % 2 ? 'devto' : 'x', criadoEm: Date.now() - (1000 - id) * 60e3,
  autor: BIA, curtidas: id, comentarios: 0, curtiu: false, comentou: false, ...extra,
});

function publicar({ url, titulo, descricao }) {
  const ja = salvos.find((p) => p.url === url);
  if (ja) return ja.autor.id === EU.id && ja.titulo === titulo ? [200, { post: ja, pontos: { engajador: 0, criador: 0 }, repetido: true }] : [409, { erro: REPETIDO, campo: 'url' }];
  salvos.unshift(post(1000 + salvos.length, { url, titulo, descricao, autor: EU, criadoEm: Date.now() }));
  if (perderResposta) {
    perderResposta = false;
    throw new TypeError('Failed to fetch');
  }
  return [201, { post: salvos[0], pontos: { engajador: 0, criador: 0 } }];
}

const contagem = () => (semContagem ? {} : { engajarHoje: { posts: salvos.filter((p) => p.autor !== EU).length, engajados: engajados.size } });
function responder(url, init) {
  const { pathname, searchParams: q } = new URL(url, 'http://site');
  if (pathname === '/api/auth/eu') return [200, EU];
  if (pathname === '/api/posts' && init.method === 'POST') return publicar(JSON.parse(init.body));
  if (pathname === '/api/carteira') return [200, { saldo: 0, semana: 0, totalGanho: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], resgates: [], ...contagem() }];
  const alvo = salvos.find((p) => pathname.startsWith(`/api/posts/${p.id}/`) || pathname === `/api/posts/${p.id}`);
  if (alvo && init.method === 'PUT') return [200, { post: Object.assign(alvo, JSON.parse(init.body)) }];
  if (alvo && init.method === 'POST' && pathname.endsWith('/curtida')) {
    engajados.add(alvo.id); // o comentário dela já estava lá
    return [200, { post: Object.assign(alvo, { curtiu: true, curtidas: alvo.curtidas + 1 }), pontos: { engajador: 1, criador: 0 } }];
  }
  const noAr = salvos.filter((p) => !removidos.has(p.id));
  if (pathname === '/api/posts') {
    const achados = noAr.filter((p) => (!q.get('antes') || p.id < Number(q.get('antes'))) && (!q.get('rede') || p.rede === q.get('rede')));
    const posts = achados.slice(0, Number(q.get('limite')));
    return [200, { posts, proximo: achados.length > posts.length ? posts.at(-1).id : null, destaques: [], ...(!q.get('antes') && contagem()) }];
  }
  if (pathname === '/api/posts/destaque') return [200, { destaque: null }];
  const comentarios = pathname.match(/^\/api\/posts\/(\d+)\/comentarios$/);
  if (comentarios) return removidos.has(Number(comentarios[1])) ? [404, { erro: 'Este post foi removido.' }] : [200, { comentarios: [], total: 0, proximo: null }];
  const um = noAr.find((p) => pathname === `/api/posts/${p.id}`);
  if (um) return [200, { post: um }];
  if (pathname === '/api/usuarios/biadev') {
    return [200, { usuario: { ...BIA, criadoEm: Date.now() - 9e9 }, numeros: { posts: noAr.length }, pontos: { total: 0 }, posicoes: { semana: {} }, posts: noAr.filter((p) => p.autor === BIA).slice(0, 50) }];
  }
  return [404, { erro: 'sem rota simulada' }];
}

async function carregar(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  await iniciar();
  const { POSTS } = await import('../dados.js');
  const achar = (id) => POSTS.find((p) => p.id === String(id));
  return { servidor, POSTS, achar };
}
async function abrir(rota) {
  const fonte = await carregar(rota);
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  return fonte;
}

beforeEach(() => {
  salvos = [];
  removidos = new Set();
  engajados = new Set();
  semContagem = false;
  pedidos = [];
  perderResposta = false;
  segurar = null;
  falharEm = null;
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    pedidos.push(url);
    if (falharEm && url.includes(falharEm)) throw new TypeError('Failed to fetch');
    const [status, corpo] = responder(url, init);
    if (segurar && url.includes(segurar.trecho)) await segurar.promessa;
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const muitos = (n) => Array.from({ length: n }, (_, i) => post(n - i));

describe('Postar', () => {
  const irAConferir = async (link) => {
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: link } });
    fireEvent.click(screen.getByRole('button', { name: /^conferir o post$/i }));
  };
  const publicarCom = async (link, titulo) => {
    await irAConferir(link);
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: titulo } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
  };

  it('o aviso de link repetido sai quando a pessoa troca o link, e fica se ela só volta e segue', async () => {
    salvos = [post(1, { url: 'https://dev.to/bia/um' })];
    await abrir('/postar');
    await publicarCom('https://dev.to/bia/um', 'Meu título');
    await screen.findByText(REPETIDO, {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: /passo anterior/i }));
    fireEvent.click(screen.getByRole('button', { name: /^conferir o post$/i }));
    expect(screen.queryByText(REPETIDO)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /passo anterior/i }));
    await irAConferir('https://dev.to/ana/outro');
    expect(screen.getByRole('textbox', { name: /^título/i }).value).toBe('Meu título');
    expect(screen.queryByText(REPETIDO)).toBeNull();
  });

  it('a resposta se perde e "Tentar de novo" mostra o post publicado, uma vez só', async () => {
    perderResposta = true;
    const { POSTS } = await abrir('/postar');
    await publicarCom('https://dev.to/ana/perdida', 'Resposta perdida');
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }, ESPERA));
    await screen.findByRole('heading', { name: 'Seu post está no feed' }, ESPERA);
    expect(screen.queryByText(REPETIDO)).toBeNull();
    expect(salvos).toHaveLength(1);
    expect(POSTS.filter((p) => p.titulo === 'Resposta perdida')).toHaveLength(1);
  });
});

describe('Postar: mesmo link e mesmo título, outra descrição', () => {
  const repetir = async () => {
    salvos = [post(7, { url: 'https://dev.to/ana/sete', titulo: 'Sete dicas', descricao: 'A de antes', autor: EU })];
    await abrir('/postar');
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: 'https://dev.to/ana/sete' } });
    fireEvent.click(screen.getByRole('button', { name: /^conferir o post$/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Sete dicas' } });
    fireEvent.change(screen.getByRole('textbox', { name: /^descrição/i }), { target: { value: 'A de agora' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByRole('heading', { name: 'Esse post já estava publicado' }, ESPERA);
  };

  it('diz que já estava publicado, com a descrição de antes, e o atalho edita com a de agora', async () => {
    await repetir();
    expect(screen.getByText(/O post continua com a descrição de antes/)).toBeTruthy();
    expect(screen.getByText('A de antes')).toBeTruthy();
    expect(screen.queryByText('Post publicado no feed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Editar o post' }));
    await screen.findByRole('heading', { name: 'Edite o seu post' });
    expect(screen.getByRole('textbox', { name: /^descrição/i }).value).toBe('A de agora');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await screen.findByRole('heading', { name: 'Post atualizado' }, ESPERA);
    expect(salvos).toHaveLength(1);
    expect(salvos[0].descricao).toBe('A de agora');
    fireEvent.click(screen.getByRole('button', { name: 'Postar outro' }));
    expect(screen.getByRole('heading', { name: 'Cole o link do seu post' })).toBeTruthy();
  });

  it('salvar falha: avisa, guarda o texto e tenta de novo; Cancelar não muda o post', async () => {
    await repetir();
    fireEvent.click(screen.getByRole('button', { name: 'Editar o post' }));
    falharEm = '/api/posts/7';
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await screen.findByText(/^Não deu para salvar: a conexão falhou/, {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await screen.findByRole('heading', { name: 'Esse post já estava publicado' });
    expect(salvos[0].descricao).toBe('A de antes');
    falharEm = null;
    fireEvent.click(screen.getByRole('button', { name: 'Editar o post' }));
    expect(screen.queryByText(/^Não deu para salvar/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await screen.findByRole('heading', { name: 'Post atualizado' }, ESPERA);
  });
});

describe('post antigo pelo id', () => {
  it('vem do servidor mesmo fora dos 50 do feed, e o feed que chega depois não o apaga', async () => {
    salvos = muitos(120);
    const { servidor, achar } = await carregar('/feed/p/3');
    expect(achar(3)).toBeUndefined();
    let soltar;
    segurar = { trecho: 'limite=50', promessa: new Promise((ok) => { soltar = ok; }) };
    const feed = servidor.carregarFeed();
    expect((await servidor.carregarPost('3')).titulo).toBe('Post 3');
    soltar();
    await feed;
    expect(achar(3)?.titulo).toBe('Post 3');
    expect(servidor.jaNoFeed(achar(3))).toBe(false);
    expect(servidor.jaNoFeed(achar(120))).toBe(true);
  });
});

// jsdom não tem matchMedia: 'computador' = cabem os dois painéis; 'celular' = só a fila, e o post abre na gaveta.
const tela = (computador) => vi.stubGlobal('matchMedia', () => ({ matches: computador, addEventListener() {}, removeEventListener() {} }));

describe('Feed: post antigo no endereço', () => {
  const painel = () => screen.findByRole('region', { name: 'Post aberto' }, ESPERA);

  it('no computador, o painel abre o post do endereço, e ele não entra na fila fora do lugar', async () => {
    tela(true);
    salvos = muitos(120);
    await abrir('/feed/p/3');
    expect((await within(await painel()).findByRole('heading', { name: 'Post 3' }, ESPERA)).tagName).toBe('H2');
    expect(within(screen.getByRole('region', { name: 'Posts para engajar' })).queryByRole('link', { name: 'Post 3' })).toBeNull();
  });

  it('no celular, a gaveta abre o post do endereço', async () => {
    tela(false);
    salvos = muitos(120);
    await abrir('/feed/p/3');
    await screen.findByRole('dialog', { name: 'Post: Post 3' }, ESPERA);
  });

  it('tocar num post antigo no perfil abre esse post', async () => {
    tela(true);
    salvos = [...muitos(60).map((p) => ({ ...p, id: p.id + 100, titulo: `Novo ${p.id}`, autor: EU })), post(4)];
    await abrir('/u/biadev');
    fireEvent.click(await screen.findByRole('link', { name: 'Post 4' }, ESPERA));
    await within(await painel()).findByRole('heading', { name: 'Post 4' }, ESPERA);
    await waitFor(() => expect(document.querySelectorAll('.linha-post').length).toBeGreaterThan(10), ESPERA);
    expect(within(await painel()).queryByRole('heading', { name: 'Post 4' })).not.toBeNull();
  });

  it.each([['computador', true], ['celular', false]])('no %s, post que saiu do ar: diz que não existe mais, e nunca abre outro', async (_, computador) => {
    tela(computador);
    salvos = muitos(5);
    removidos.add(3);
    await abrir('/feed/p/3');
    await screen.findByText('Esse post não existe mais', {}, ESPERA);
    expect(document.querySelector('#leitura-titulo')).toBeNull();
  });

  it('se a busca do post falha, "Tentar de novo" abre o post', async () => {
    tela(true);
    salvos = muitos(120);
    falharEm = '/posts/3?';
    await abrir('/feed/p/3');
    await screen.findByText('Não deu para abrir o post', {}, ESPERA);
    falharEm = null;
    fireEvent.click(within(await painel()).getByRole('button', { name: 'Tentar de novo' }));
    await within(await painel()).findByRole('heading', { name: 'Post 3' }, ESPERA);
  });
});

describe('Feed: ver mais posts', () => {
  const aba = (nome) => screen.findByRole('button', { name: nome }, ESPERA);
  const naFila = () => document.querySelectorAll('.lista-feed__posts li[data-id]').length;
  const botao = () => screen.queryByRole('button', { name: 'Ver mais posts' });

  it('vai até o último post; o foco segue no primeiro que chegou, e no fim o botão some', async () => {
    tela(true);
    salvos = muitos(120);
    await abrir('/feed');
    fireEvent.click(await aba(/^Todos 50\+$/));
    expect(naFila()).toBe(50);
    botao().focus();
    fireEvent.click(botao());
    await waitFor(() => expect(naFila()).toBe(100), ESPERA);
    await waitFor(() => expect(document.activeElement.textContent).toBe('Post 70'), ESPERA);
    fireEvent.click(botao());
    await waitFor(() => expect(naFila()).toBe(120), ESPERA);
    expect(botao()).toBeNull();
    await aba(/^Todos 120$/);
  });

  it('se falha, avisa embaixo do botão e deixa tentar de novo', async () => {
    tela(true);
    salvos = muitos(60);
    await abrir('/feed');
    fireEvent.click(await aba(/^Todos 50\+$/));
    falharEm = 'antes=';
    fireEvent.click(botao());
    await screen.findByText('Não deu para carregar mais posts. Tente de novo.', {}, ESPERA);
    expect(naFila()).toBe(50);
    falharEm = null;
    fireEvent.click(botao());
    await waitFor(() => expect(naFila()).toBe(60), ESPERA);
  });

  it('rede que só tem posts antigos: busca antes de dizer que ninguém postou', async () => {
    tela(true);
    salvos = [...muitos(80), post(0, { rede: 'github', titulo: 'Só este do GitHub' })];
    await abrir('/feed');
    await aba(/^Todos 50\+$/);
    fireEvent.change(screen.getByLabelText('Filtrar por rede'), { target: { value: 'github' } });
    await aba(/^Todos 1$/);
    fireEvent.click(await aba(/^Todos 1$/));
    await screen.findByRole('link', { name: 'Só este do GitHub' }, ESPERA);
    fireEvent.change(screen.getByLabelText('Filtrar por rede'), { target: { value: 'medium' } });
    await screen.findByText(/^Ninguém postou do Medium/, {}, ESPERA);
  });
});

describe('Feed: "Você engajou em X de N posts de hoje"', () => {
  const deHoje = (n) => muitos(n).map((p) => ({ ...p, criadoEm: Date.now() - 1000, comentou: true }));
  const frase = (x, n) => screen.findByText(new RegExp(`^Você engajou em ${x} de ${n} posts de hoje\\.`), {}, ESPERA);

  it('com mais de 50 no dia, vale o número do servidor, e uma curtida nova já conta', async () => {
    tela(true);
    salvos = deHoje(120);
    engajados = new Set([1, 2, 3]); // fora dos 50 carregados
    await abrir('/feed');
    await frase(3, 120);
    expect(document.querySelectorAll('.fila__progresso span')).toHaveLength(50);
    expect(document.querySelectorAll('.fila__feito')).toHaveLength(1);
    fireEvent.click(within(screen.getByRole('region', { name: 'Post aberto' })).getByRole('button', { name: /curtir/i }));
    await frase(4, 120);
  });

  it('com a API de antes, conta os que estão na tela', async () => {
    tela(true);
    semContagem = true;
    salvos = deHoje(5);
    await abrir('/feed');
    await frase(0, 5);
  });
});

describe('carregar mais', () => {
  it('traz as páginas até o último post, sem repetir nem pular', async () => {
    salvos = muitos(120);
    const { servidor, POSTS } = await carregar('/feed');
    expect([POSTS.length, servidor.temMaisPosts()]).toEqual([50, true]);
    pedidos = [];
    const [a, b] = await Promise.all([servidor.carregarMaisPosts(), servidor.carregarMaisPosts()]); // dois toques
    expect(a).toEqual({ novos: 50, temMais: true });
    expect(b).toBe(a);
    expect(pedidos).toEqual(['/api/posts?limite=50&antes=71']);
    expect(await servidor.carregarMaisPosts()).toEqual({ novos: 20, temMais: false });
    expect(POSTS.map((p) => p.id)).toEqual(salvos.map((p) => String(p.id)));
    expect(servidor.temMaisPosts()).toBe(false);
    pedidos = [];
    expect(await servidor.carregarMaisPosts()).toEqual({ novos: 0, temMais: false });
    expect(pedidos).toEqual([]);
  });

  it('com o filtro de uma rede traz só os dela, e o feed todo continua de onde parou', async () => {
    salvos = muitos(220);
    const { servidor, POSTS } = await carregar('/feed');
    const daRede = () => POSTS.filter((p) => p.plataforma === 'devto').length;
    expect(await servidor.carregarMaisPosts('devto')).toEqual({ novos: 50, temMais: true });
    expect(daRede()).toBe(75);
    expect(await servidor.carregarMaisPosts('devto')).toEqual({ novos: 35, temMais: false });
    expect([daRede(), servidor.temMaisPosts('devto'), servidor.temMaisPosts()]).toEqual([110, false, true]);
    while (servidor.temMaisPosts()) await servidor.carregarMaisPosts();
    expect(POSTS.map((p) => p.id)).toEqual(salvos.map((p) => String(p.id)));
  });

  it('se a página falha, dá para pedir de novo; se o feed recarrega no meio, ela não entra', async () => {
    salvos = muitos(120);
    const { servidor, POSTS } = await carregar('/feed');
    fetch.mockImplementationOnce(async () => { throw new TypeError('Failed to fetch'); });
    await expect(servidor.carregarMaisPosts()).rejects.toThrow();
    let soltar;
    segurar = { trecho: 'antes=71', promessa: new Promise((ok) => { soltar = ok; }) };
    const pagina = servidor.carregarMaisPosts();
    await servidor.carregarFeed();
    soltar();
    expect(await pagina).toEqual({ novos: 0, temMais: true });
    expect(POSTS).toHaveLength(50);
    expect(await servidor.carregarMaisPosts()).toEqual({ novos: 50, temMais: true });
  });
});

describe('a hora anda com a aba aberta', () => {
  it.each([
    ['o feed', (s) => s.carregarFeed()],
    ['um post', (s) => s.carregarPost('1')],
    ['um perfil', (s) => s.carregarPerfil('biadev')],
    ['a próxima página', (s) => s.carregarMaisPosts()],
  ])('três horas depois, carregar %s diz "há 3 h"', async (_, acao) => {
    const agora = Date.now();
    salvos = [post(99, { criadoEm: agora }), ...muitos(60)];
    const { servidor, achar } = await carregar('/feed');
    expect(achar(99).quando).toBe('agora');
    vi.useFakeTimers({ now: agora + 3 * HORA + 1000, toFake: ['Date'] });
    await acao(servidor);
    expect(achar(99).quando).toBe('há 3 h');
  });
});

describe('post removido', () => {
  it('some da página inteira sem recarregar o site', async () => {
    salvos = muitos(3);
    const { achar } = await carregar('/p/2');
    expect(achar(2)).toBeDefined();
    removidos.add(2);
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(<MemoryRouter initialEntries={['/p/2']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
    await screen.findByText(/esse post não existe mais/i, {}, ESPERA);
    await waitFor(() => expect(screen.queryByText('Post 2')).toBeNull());
    expect(achar(2)).toBeUndefined();
    expect(achar(3)).toBeDefined();
  });
});

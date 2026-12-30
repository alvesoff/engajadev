// Postar no modo api: o link como o aplicativo do celular compartilha (com texto junto), o filtro com todas as redes e dois
// cliques no Publicar. O fetch é simulado; o reconhecimento do link é comparado com o do backend de verdade.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { analisarLink, NOMES_REDES } from '../../../backend/src/redes.js';

const ESPERA = { timeout: 3000 };
const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const post = (id, rede, url) => ({ id, url, titulo: `Post ${rede}`, descricao: '', rede, criadoEm: Date.now() - id * 6e4, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' }, curtidas: 0, comentarios: 0, curtiu: false });
// Um post de cada rede que o backend reconhece, e o que a capa diz dela.
const ORIGENS = {
  linkedin: ['https://linkedin.com/posts/ana_1', 'no LinkedIn'],
  instagram: ['https://instagram.com/p/abc', 'no Instagram'],
  devto: ['https://dev.to/ana/filas', 'no Dev.to'],
  x: ['https://x.com/ana/status/1', 'no X'],
  youtube: ['https://youtube.com/watch?v=abc', 'no YouTube'],
  medium: ['https://medium.com/@ana/filas', 'no Medium'],
  github: ['https://github.com/ana/filas', 'no GitHub'],
  tabnews: ['https://tabnews.com.br/ana/filas', 'no TabNews'],
  outra: ['https://blog.ana.dev/x', 'em blog.ana.dev'],
};
const POSTS = Object.entries(ORIGENS).map(([rede, [url]], i) => post(i + 1, rede, url));
let enviados;
let responderPostar;
let comSessao;

async function abrir(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  await iniciar();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  return servidor;
}

beforeEach(() => {
  enviados = [];
  comSessao = true;
  responderPostar = () => [201, { post: { ...POSTS[0], id: 9 }, pontos: { criador: 0 } }];
  const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    if (init.method === 'POST' && url === '/api/posts') {
      enviados.push(JSON.parse(init.body));
      return json(...responderPostar());
    }
    if (url === '/api/auth/eu') return comSessao ? json(200, EU) : json(401, { erro: 'Entre na sua conta para continuar.' });
    if (url === '/api/usuarios/brunoqa') return json(200, { usuario: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa', bio: '', criadoEm: Date.now() - 864e5 * 60 }, pontos: { total: 0 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: POSTS.length }, posts: POSTS });
    if (url.startsWith('/api/posts?')) return json(200, { posts: POSTS, proximo: null, destaques: [] });
    return json(404, { erro: 'sem rota simulada' });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const LINK = 'https://lnkd.in/dAbC123';
const COLADOS = {
  'texto antes': `Confira este post de Ana Souza: ${LINK}`,
  'texto depois': `${LINK} Vale a leitura!`,
  'quebra de linha': `Filas no Node sem dor\n${LINK}\n\nEnviado do meu celular`,
  'ponto final': `Leia em ${LINK}.`,
};
const campo = () => screen.findByLabelText('Link do post', {}, ESPERA);
const conferir = () => screen.getByRole('button', { name: /^conferir o post$/i });

describe('Postar: link colado com texto junto', () => {
  for (const [nome, colado] of Object.entries(COLADOS)) {
    it(`${nome}: colar no campo deixa só o link e reconhece a rede`, async () => {
      await abrir('/postar');
      fireEvent.paste(await campo(), { clipboardData: { getData: () => colado } });
      expect((await campo()).value).toBe(LINK);
      expect(screen.getByText(/LinkedIn reconhecido/)).toBeTruthy();
      expect(conferir().disabled).toBe(false);
    });

    it(`${nome}: o botão Colar faz o mesmo`, async () => {
      await abrir('/postar');
      await campo();
      vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { readText: async () => colado } }));
      fireEvent.click(screen.getByRole('button', { name: 'Colar' }));
      expect(await screen.findByText(/LinkedIn reconhecido/, {}, ESPERA)).toBeTruthy();
      expect((await campo()).value).toBe(LINK);
    });

    it(`${nome}: o site acha o mesmo link que o backend`, async () => {
      const servidor = await abrir('/postar');
      expect(servidor.acharLink(colado)).toBe(analisarLink(colado).url);
      expect(servidor.redeDoLink(colado).id).toBe(analisarLink(colado).rede);
    });
  }

  it('o teclado do celular cola sem o evento de colar: o texto junto também sai, e vai só o link para o servidor', async () => {
    await abrir('/postar');
    fireEvent.change(await campo(), { target: { value: `Veja ${LINK} agora` } });
    expect((await campo()).value).toBe(LINK);
    fireEvent.click(conferir());
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Filas no Node' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByRole('heading', { name: 'Seu post está no feed' }, ESPERA);
    expect(enviados).toEqual([{ url: LINK, titulo: 'Filas no Node', descricao: '' }]);
  });

  it('link sozinho fica inteiro, igual ao backend; no fim de uma frase, o ponto sai', async () => {
    const servidor = await abrir('/postar');
    for (const colado of ['https://en.wikipedia.org/wiki/Yahoo!', 'https://en.wikipedia.org/wiki/Yahoo.', 'https://en.wikipedia.org/wiki/Yahoo*', "https://en.wikipedia.org/wiki/Yahoo'"]) {
      expect(servidor.acharLink(colado)).toBe(colado);
      expect(analisarLink(colado).url).toBe(colado);
    }
    expect(servidor.acharLink('Leia https://lnkd.in/a.')).toBe('https://lnkd.in/a');
    // e é o link inteiro que vai para o servidor
    fireEvent.change(await campo(), { target: { value: 'https://en.wikipedia.org/wiki/Yahoo!' } });
    fireEvent.click(conferir());
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Yahoo' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await vi.waitFor(() => expect(enviados.map((e) => e.url)).toEqual(['https://en.wikipedia.org/wiki/Yahoo!']));
  });

  it('site comum: "Blog ou site" no Postar e na etapa 3 do Cadastro', async () => {
    await abrir('/postar');
    fireEvent.change(await campo(), { target: { value: 'https://blog.ana.dev/filas' } });
    expect(screen.getByText(/^Blog ou site reconhecido · link público\./)).toBeTruthy();
    cleanup();
    comSessao = false; // quem já está conectado vai do Cadastro para o Feed
    await abrir('/cadastro?etapa=3');
    fireEvent.change(await screen.findByLabelText(/^Link do/, {}, ESPERA), { target: { value: 'https://blog.ana.dev/filas' } });
    expect(screen.getByText('Blog ou site reconhecido · link público.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Link do/), { target: { value: 'https://www.linkedin.com/posts/ana-1' } });
    expect(screen.getByText('LinkedIn reconhecido · link público.')).toBeTruthy();
  });

  it('a prévia mostra a marca e o site certos: cada rede com a sua, e a folha em blog e site', async () => {
    await abrir('/postar');
    const marcas = new Set();
    for (const [link, site, nome] of [
      ['https://www.linkedin.com/posts/ana', 'linkedin.com', 'LinkedIn'],
      ['https://www.youtube.com/watch?v=1', 'youtube.com', 'YouTube'],
      ['https://github.com/ana/filas', 'github.com', 'GitHub'],
      ['https://blog.ana.dev/filas', 'blog.ana.dev', 'blog.ana.dev'],
    ]) {
      fireEvent.change(await campo(), { target: { value: link } });
      await vi.waitFor(() => expect(document.querySelector('.post--previa .capa__site')?.textContent).toBe(site));
      expect(document.querySelector('.post--previa .capa__onde').textContent).toBe(`${nome}, agora`);
      marcas.add(document.querySelector('.post--previa .origem').innerHTML);
    }
    expect(marcas.size).toBe(4);
  });

  it('link sem https no meio do texto também vale', async () => {
    const servidor = await abrir('/postar');
    expect(servidor.redeDoLink('veja linkedin.com/posts/ana_1 agora').id).toBe('linkedin');
    expect(servidor.redeDoLink('isso não é um link')).toBeNull();
  });

  it('quem digita o endereço não perde o ponto que acabou de escrever', async () => {
    await abrir('/postar');
    for (const parte of ['https://blog.ana.', 'https://blog.ana.dev/a.']) {
      fireEvent.change(await campo(), { target: { value: parte } });
      expect((await campo()).value).toBe(parte);
    }
  });

  it('dois cliques no mesmo instante mandam um pedido só; se falhar, dá para tentar de novo', async () => {
    responderPostar = () => [500, { erro: 'Algo deu errado do nosso lado.' }];
    await abrir('/postar');
    fireEvent.change(await campo(), { target: { value: LINK } });
    fireEvent.click(conferir());
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Filas no Node' } });
    const { act } = await import('react');
    const publicar = screen.getByRole('button', { name: /^publicar$/i });
    await act(async () => {
      publicar.click();
      publicar.click();
    });
    expect(enviados).toHaveLength(1);
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }, ESPERA));
    await vi.waitFor(() => expect(enviados).toHaveLength(2));
  });
});

describe('Feed e Perfil: origem de cada post no modo api', () => {
  it('a capa diz para onde o link leva, em toda rede que o backend reconhece', async () => {
    expect(Object.keys(ORIGENS).toSorted()).toEqual(NOMES_REDES.toSorted());
    await abrir('/feed');
    for (const [rede, [url, onde]] of Object.entries(ORIGENS)) {
      expect(analisarLink(url)).toMatchObject({ url, rede });
      const post = await screen.findByRole('article', { name: new RegExp(`^Post ${rede},`) }, ESPERA);
      const capa = within(post).getByRole('link', { name: `Abrir em outra aba, ${onde}: Post ${rede}` });
      expect(capa.getAttribute('target')).toBe('_blank');
      expect(capa.getAttribute('href')).toBe(url);
      expect(post.querySelector('.capa__onde').textContent).toBe(`${onde.replace(/^(no|em) /, '')}, há ${POSTS.findIndex((p) => p.rede === rede) + 1} min`);
    }
  });

  it('o Perfil diz de onde é cada post igual ao Feed: a rede e, em blog ou site, o endereço', async () => {
    await abrir('/u/brunoqa');
    const recente = POSTS.at(-1); // o de maior número é o cartão do Feed; os outros, linhas
    const cartao = await screen.findByRole('article', { name: new RegExp(`^${recente.titulo},`) }, ESPERA);
    expect(cartao.querySelector('.capa__onde').textContent).toBe(`${ORIGENS[recente.rede][1].replace(/^(no|em) /, '')}, há ${POSTS.length} min`);
    for (const [i, { rede, titulo }] of [...POSTS.entries()].slice(0, -1)) {
      const linha = (await screen.findByRole('link', { name: titulo }, ESPERA)).closest('.post-linha');
      expect(linha.querySelector('.post-linha__origem').textContent).toBe(`${ORIGENS[rede][1].replace(/^(no|em) /, '')}, há ${i + 1} min`);
    }
  });
});

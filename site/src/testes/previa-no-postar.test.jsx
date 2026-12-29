// Postar no modo api: título e descrição vêm da prévia que o servidor busca, sem passar por cima do que a pessoa escreveu. O fetch é
// simulado: cada teste decide o que /api/previa responde e quando.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FONTES } from '../../../backend/src/previa-fontes.js';
import { NOMES_REDES } from '../../../backend/src/redes.js';
import { juntarPrevia } from '../previa-do-link.js';

const ESPERA = { timeout: 3000 };
const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const DEVTO = 'https://dev.to/ana/filas';
const OUTRO = 'https://dev.to/ana/cache';
const LINKEDIN = 'https://www.linkedin.com/posts/ana_filas-1';
const previa = (titulo, descricao = null, mais = {}) => ({ site: 'dev.to', titulo, descricao, imagem: null, imagemLargura: null, imagemAltura: null, duracao: null, repositorio: null, ...mais });
const DADOS = { [DEVTO]: previa('Filas no Node', 'Tentativas com espera.'), [OUTRO]: previa('Cache sem susto', 'Quando apagar.') };

let pedidos;
let publicados;
let responder;
const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

async function abrir() {
  window.history.replaceState(null, '', '/postar');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  await iniciar();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={['/postar']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  await screen.findByRole('heading', { level: 1 }, ESPERA);
  return servidor;
}

beforeEach(() => {
  const guardados = new Map(); // o Node deste ambiente não tem localStorage; sem ele a conta não é lembrada, e o rascunho não fica
  vi.stubGlobal('localStorage', { getItem: (k) => guardados.get(k) ?? null, setItem: (k, v) => guardados.set(k, String(v)), removeItem: (k) => guardados.delete(k) });
  pedidos = [];
  publicados = [];
  responder = (url) => json(200, { previa: DADOS[url] ?? null });
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    if (url === '/api/previa') {
      const link = JSON.parse(init.body).url;
      pedidos.push(link);
      return responder(link);
    }
    if (init.method === 'POST' && url === '/api/posts') {
      publicados.push(JSON.parse(init.body));
      return json(201, { post: { id: 9, rede: 'devto', autor: EU, criadoEm: Date.now(), curtidas: 0, comentarios: 0, curtiu: false, ...publicados.at(-1) }, pontos: { criador: 0 } });
    }
    if (url === '/api/auth/eu') return json(200, EU);
    if (url.startsWith('/api/posts?')) return json(200, { posts: [], proximo: null, destaques: [] });
    return json(404, { erro: 'sem rota simulada' });
  }));
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const escrever = (campo, value) => fireEvent.change(campo, { target: { value } });
const campoDoLink = () => screen.findByLabelText('Link do post', {}, ESPERA);
const colar = async (link) => escrever(await campoDoLink(), link);
const botao = () => screen.findByRole('button', { name: 'Conferir o post' }, ESPERA);
const conferir = async () => fireEvent.click(await botao());
const voltar = () => fireEvent.click(screen.getByRole('button', { name: 'Passo anterior' }));
const titulo = () => screen.getByRole('textbox', { name: /^Título/ });
const descricao = () => screen.getByRole('textbox', { name: /^Descrição/ });
const textos = () => [titulo().value, descricao().value];
const tela = () => document.querySelector('main').textContent;
const esperar = (ms) => act(() => new Promise((ok) => setTimeout(ok, ms)));

describe('Postar: a prévia preenche o título e a descrição', () => {
  it('cola o link: uma busca só, "Prévia pronta" quando ela chega, e os dois campos vêm preenchidos e podem ser editados', async () => {
    let soltar;
    responder = () => new Promise((ok) => { soltar = () => ok(json(200, { previa: DADOS[DEVTO] })); });
    await abrir();
    await colar(DEVTO);
    expect(screen.getByRole('button', { name: 'Buscando a prévia' }).disabled).toBe(true);
    expect(tela()).not.toContain('Prévia pronta');
    await waitFor(() => expect(pedidos).toEqual([DEVTO]));
    soltar();
    await conferir();
    expect(textos()).toEqual(['Filas no Node', 'Tentativas com espera.']);
    expect(document.querySelector('.post--previa .capa').textContent).toContain('Filas no Node');
    escrever(titulo(), 'Filas do meu jeito');
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    await screen.findByRole('heading', { name: 'Seu post está no feed' }, ESPERA);
    expect(publicados).toEqual([{ url: DEVTO, titulo: 'Filas do meu jeito', descricao: 'Tentativas com espera.' }]);
    expect(pedidos).toHaveLength(1);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('Filas');
  });

  it('"Prévia pronta" aparece com a prévia, e ir e voltar entre os passos não busca de novo', async () => {
    await abrir();
    await colar(DEVTO);
    await screen.findByText('Dev.to reconhecido · link público. Prévia pronta.', {}, ESPERA);
    await conferir();
    voltar();
    await screen.findByText(/Prévia pronta\.$/, {}, ESPERA);
    await esperar(300);
    expect(pedidos).toHaveLength(1);
  });

  it('publicar, "Postar outro" e colar o mesmo link: os campos vêm preenchidos de novo, sem outra busca nem o texto do post anterior', async () => {
    await abrir();
    await colar(DEVTO);
    await conferir();
    escrever(titulo(), 'Filas do meu jeito');
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Postar outro' }, ESPERA));
    expect((await campoDoLink()).value).toBe('');
    await colar(DEVTO);
    await screen.findByText('Dev.to reconhecido · link público. Prévia pronta.', {}, ESPERA);
    await conferir();
    expect(textos()).toEqual(['Filas no Node', 'Tentativas com espera.']);
    expect(pedidos).toHaveLength(1);
  });

  it('quem digita letra a letra faz uma busca só, com o link inteiro', async () => {
    await abrir();
    const campo = await campoDoLink();
    for (let i = 1; i <= DEVTO.length; i += 1) escrever(campo, DEVTO.slice(0, i));
    await conferir();
    expect(pedidos).toEqual([DEVTO]);
  });

  it('Enter com a busca no meio: o passo 2 abre sozinho quando ela termina, já preenchido; trocar o link desiste', async () => {
    responder = (url) => (pedidos.length === 1 ? new Promise(() => {}) : json(200, { previa: DADOS[url] }));
    await abrir();
    const campo = await campoDoLink();
    escrever(campo, DEVTO);
    fireEvent.keyDown(campo, { key: 'Enter' });
    await waitFor(() => expect(pedidos).toHaveLength(1));
    escrever(campo, OUTRO);
    await botao(); // continua no passo 1
    await colar(DEVTO);
    fireEvent.keyDown(await campoDoLink(), { key: 'Enter' });
    await screen.findByRole('heading', { level: 1, name: 'Confira e publique' }, ESPERA);
    expect(textos()).toEqual(['Filas no Node', 'Tentativas com espera.']);
  });

  it('a resposta atrasada do link antigo não entra no novo', async () => {
    const soltar = {};
    responder = (url) => new Promise((ok) => { soltar[url] = () => ok(json(200, { previa: DADOS[url] })); });
    await abrir();
    await colar(DEVTO);
    await waitFor(() => expect(soltar[DEVTO]).toBeTruthy());
    await colar(OUTRO);
    await waitFor(() => expect(soltar[OUTRO]).toBeTruthy());
    soltar[DEVTO]();
    await esperar(50);
    expect(tela()).not.toContain('Prévia pronta');
    soltar[OUTRO]();
    await conferir();
    expect(textos()).toEqual(['Cache sem susto', 'Quando apagar.']);
  });

  it('trocar o link troca só o que não foi mexido', async () => {
    await abrir();
    await colar(DEVTO);
    await conferir();
    escrever(titulo(), 'Título que escrevi');
    voltar();
    await colar(OUTRO);
    await conferir();
    expect(textos()).toEqual(['Título que escrevi', 'Quando apagar.']);
    // para uma rede sem prévia: sai o que era do outro link, fica o que a pessoa escreveu
    voltar();
    await colar(LINKEDIN);
    await conferir();
    expect(textos()).toEqual(['Título que escrevi', '']);
    expect(tela()).not.toContain('Este link não traz o título');
  });

  it('o rascunho guardado não muda ao voltar para a tela: nem o texto escrito, nem o campo apagado', async () => {
    await abrir();
    await colar(DEVTO);
    await conferir();
    escrever(titulo(), 'Meu rascunho');
    escrever(descricao(), '');
    voltar();
    cleanup();
    await abrir();
    await conferir();
    await esperar(100);
    expect(textos()).toEqual(['Meu rascunho', '']);
    // e o que a prévia tinha posto, sem edição, ainda é trocado com o link
    cleanup();
    await abrir();
    escrever(titulo(), 'Filas no Node');
    voltar();
    await colar(OUTRO);
    await conferir();
    expect(textos()).toEqual(['Cache sem susto', 'Quando apagar.']);
  });

  it('página recarregada no passo 2 com o título vazio: a prévia muda a capa, não o campo', async () => {
    await abrir();
    await colar(LINKEDIN);
    await conferir();
    cleanup();
    const guardado = JSON.parse(sessionStorage.getItem('engajadev:rascunhos'));
    guardado.textos['postar:link'] = DEVTO;
    sessionStorage.setItem('engajadev:rascunhos', JSON.stringify(guardado));
    await abrir();
    await waitFor(() => expect(document.querySelector('.post--previa .capa')?.textContent).toContain('Filas no Node'), ESPERA);
    expect(textos()).toEqual(['', '']);
  });
});

describe('Postar: sem prévia, a pessoa escreve o título', () => {
  it.each([['LinkedIn', LINKEDIN], ['Instagram', 'https://www.instagram.com/p/abc'], ['X', 'https://x.com/ana/status/1']])('%s: não pergunta nada ao servidor, e a frase pede o título', async (nome, link) => {
    await abrir();
    await colar(link);
    expect(screen.getByText(`${nome} reconhecido · link público. Escreva o título no próximo passo.`)).toBeTruthy();
    await conferir();
    expect(textos()).toEqual(['', '']);
    expect(screen.getByText('Este link não traz o título. Escreva o do seu post.')).toBeTruthy();
    expect(pedidos).toEqual([]);
  });

  it.each([
    ['o servidor não conseguiu', () => json(200, { previa: null })],
    ['erro do servidor', () => json(500, { erro: 'Algo deu errado.' })],
    ['limite de pedidos', () => json(429, { erro: 'Muitos pedidos.' })],
    ['sem conexão', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('%s: a frase aparece, o Postar segue e nada diz que a prévia está pronta', async (_, resposta) => {
    responder = resposta;
    await abrir();
    await colar(DEVTO);
    await screen.findByText('Dev.to reconhecido · link público. A prévia não veio. Escreva o título no próximo passo.', {}, ESPERA);
    expect(tela()).not.toContain('Prévia pronta');
    await conferir();
    expect(screen.getByText('Não deu para buscar o título. Escreva o do seu post.')).toBeTruthy();
    escrever(titulo(), 'Escrevi eu');
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    await screen.findByRole('heading', { name: 'Seu post está no feed' }, ESPERA);
    expect(pedidos).toHaveLength(1);
  });

  it('demorou: em 4 segundos o botão volta, e a resposta que chega depois não mexe em nada', async () => {
    let soltar;
    responder = () => new Promise((ok) => { soltar = () => ok(json(200, { previa: DADOS[DEVTO] })); });
    await abrir();
    await colar(DEVTO);
    fireEvent.click(await screen.findByRole('button', { name: 'Conferir o post' }, { timeout: 5000 }));
    soltar();
    await esperar(50);
    expect(textos()).toEqual(['', '']);
  }, 10_000);

  it('a rede respondeu sem título (a página de um perfil, por exemplo): conta como sem dados', async () => {
    responder = () => json(200, { previa: previa(null) });
    await abrir();
    await colar('https://dev.to/ana');
    expect(await screen.findByText(/Escreva o título no próximo passo\.$/, {}, ESPERA)).toBeTruthy();
    expect(tela()).not.toMatch(/Prévia pronta|A prévia não veio/);
  });
});

describe('Postar: o que o site sabe da prévia bate com o servidor', () => {
  it('as redes com busca e as que têm imagem são as mesmas, e a frase da imagem só aparece nelas', async () => {
    const servidor = await abrir();
    expect(NOMES_REDES.filter(servidor.temPrevia).toSorted()).toEqual(Object.keys(FONTES).toSorted());
    expect(NOMES_REDES.filter(servidor.imagemDepois).toSorted()).toEqual(Object.keys(FONTES).filter((r) => FONTES[r].imagens).toSorted());
    responder = () => json(200, { previa: previa('Um título') });
    const FRASE = 'Se o link tiver imagem, ela entra depois de publicar.';
    await colar(DEVTO);
    await botao();
    expect(tela()).not.toContain(FRASE); // só na conferência
    await conferir();
    expect(screen.getByText(FRASE)).toBeTruthy();
    voltar();
    await colar('https://github.com/ana/filas');
    await conferir();
    expect(tela()).not.toContain(FRASE);
  });

  it('título maior que o campo é cortado sem partir um emoji', () => {
    const limites = { tituloMax: 10, descricaoMax: 20 };
    const nada = { titulo: '', resumo: '', veio: {} };
    expect(juntarPrevia(nada, 'a', { titulo: '12345678🚀9', descricao: null }, limites)).toMatchObject({ titulo: '12345678…', resumo: '' });
    expect(juntarPrevia(nada, 'a', { titulo: '1234567890' }, limites).titulo).toBe('1234567890');
  });
});

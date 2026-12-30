// O Feed Retrato: a capa de cada post, na ordem combinada (imagem do link, retrato em azul, arquivos do GitHub, pedaço do texto),
// e o que o Feed deixou de ter. Pedido da dona de dezembro de 2026.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { partesDoPost } from '../componentes/Capa.jsx';
import { POSTS, PESSOAS } from '../dados.js';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const abrir = (rota = '/feed') =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
const posts = async () => {
  await screen.findAllByRole('link', { name: /^Abrir em outra aba/ }, ESPERA);
  return screen.getAllByRole('article');
};
const post = (id) => POSTS.find((p) => p.id === id);
const nada = new Set();

afterEach(cleanup);

describe('a capa do post', () => {
  const comFoto = Object.values(PESSOAS).find((p) => p.fotoGrande);
  const semFoto = Object.values(PESSOAS).find((p) => !p.fotoGrande && !p.eu);
  const previa = (mais) => ({ site: 'exemplo.com', titulo: null, descricao: null, imagem: null, imagemLargura: null, imagemAltura: null, duracao: null, repositorio: null, ...mais });
  const de = (pessoa, mais, texto = {}) => ({ id: 'x', autor: pessoa.usuario, titulo: 'O que escrevi', resumo: 'Minha linha.', plataforma: 'outra', url: 'exemplo.com/a', previa: previa(mais), ...texto });
  const imagem = { imagem: 'https://exemplo.com/capa.jpg', imagemLargura: 1200, imagemAltura: 630 };

  it('a imagem do link vem primeiro, mesmo de quem tem foto', () => {
    expect(partesDoPost(de(comFoto, imagem), nada)).toMatchObject({ imagem: imagem.imagem, tituloEmbaixo: 'O que escrevi' });
  });

  it('imagem pequena ou que não abriu dá lugar ao retrato; retrato que não abriu, ao pedaço do texto', () => {
    expect(partesDoPost(de(comFoto, { ...imagem, imagemLargura: 120 }), nada)).toMatchObject({ retrato: comFoto.fotoGrande });
    expect(partesDoPost(de(comFoto, { ...imagem, imagemLargura: 320 }), nada)).toMatchObject({ retrato: comFoto.fotoGrande }); // vídeo sem capa grande no YouTube
    expect(partesDoPost(de(comFoto, imagem), new Set([imagem.imagem])).retrato).toBe(comFoto.fotoGrande);
    const semNenhuma = partesDoPost(de(comFoto, { ...imagem, descricao: 'Começo do texto.' }), new Set([imagem.imagem, comFoto.fotoGrande]));
    expect(semNenhuma).toMatchObject({ retrato: null, trecho: 'Começo do texto.' });
  });

  it('sem foto, o repositório mostra os arquivos e os números que o GitHub informou', () => {
    const repositorio = { nome: 'ana/fila', linguagem: 'Go', estrelas: 1, forks: 18, arquivos: [{ nome: 'src', pasta: true }] };
    const partes = partesDoPost(de(semFoto, { repositorio }), nada);
    expect(partes).toMatchObject({ titulo: 'ana/fila', corpo: 'Go, 1 estrela, 18 forks', arquivos: repositorio.arquivos });
    expect(partesDoPost(de(semFoto, { repositorio: { ...repositorio, linguagem: null, arquivos: [] } }), nada)).toMatchObject({ corpo: '1 estrela, 18 forks', arquivos: null });
  });

  it('nada é inventado: sem prévia (LinkedIn, Instagram), a capa usa só o que a pessoa escreveu', () => {
    const partes = partesDoPost(de(semFoto, {}, { plataforma: 'linkedin' }), nada);
    expect(partes).toMatchObject({ titulo: 'O que escrevi', trecho: 'Minha linha.', tituloEmbaixo: null });
    expect(partesDoPost(de(semFoto, {}, { resumo: '' }), nada).trecho).toBe(null);
  });
});

describe('o post aberto', () => {
  it('tem a capa do Feed, que abre o link original em outra aba, e não o cartão pequeno', async () => {
    abrir('/p/filas-sem-misterio');
    const capa = await screen.findByRole('link', { name: 'Abrir em outra aba, no YouTube: Filas sem mistério' }, ESPERA);
    expect(capa.className).toBe('capa__link');
    expect(capa.getAttribute('href')).toBe(`https://${post('filas-sem-misterio').url}`);
    expect(capa.target).toBe('_blank');
    expect(document.querySelector('.cartao-link')).toBeNull();
    expect(document.querySelectorAll('.capa, .capa-post .pessoa')).toHaveLength(1); // quem publicou já está na capa
  });

  it.each([[300, true], [5000, false]])('com %i px de altura, ficar preso enquanto a conversa rola: %s (só se couber inteiro na janela)', async (altura, preso) => {
    vi.stubGlobal('ResizeObserver', class { constructor(avisar) { this.avisar = avisar; } observe() { this.avisar(); } disconnect() {} });
    const medida = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(altura);
    document.head.insertAdjacentHTML('beforeend', '<style id="topo-de-teste">.capa-post { top: 108px; }</style>');
    try {
      abrir('/p/build-monorepo');
      await screen.findByRole('button', { name: 'Comentar' }, ESPERA);
      expect(document.querySelector('.capa-post').classList.contains('post--preso')).toBe(preso);
    } finally {
      medida.mockRestore();
      vi.unstubAllGlobals();
      document.getElementById('topo-de-teste').remove();
    }
  });

  // capa com imagem, com o retrato, com os arquivos do repositório e com um pedaço do texto
  it.each(['filas-sem-misterio', 'build-monorepo', 'fila-postgres', 'monolito'])('%s: um título principal só, e na tela ele não se repete', async (id) => {
    abrir(`/p/${id}`);
    const h1 = await screen.findByRole('heading', { level: 1, name: post(id).titulo }, ESPERA);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const naCapa = document.querySelector('.capa__texto strong')?.textContent;
    expect(h1.className === 'sr-only').toBe(naCapa === post(id).titulo);
  });
});

describe('o Feed Retrato', () => {
  it('a capa abre o link original em outra aba; o nome abre o perfil; o balão abre o post', async () => {
    abrir();
    const cartao = (await posts()).find((a) => a.getAttribute('aria-label').startsWith('Filas sem mistério'));
    const capa = within(cartao).getByRole('link', { name: 'Abrir em outra aba, no YouTube: Filas sem mistério' });
    expect(capa.getAttribute('href')).toBe(`https://${post('filas-sem-misterio').url}`);
    expect(capa.target).toBe('_blank');
    expect(cartao.querySelector('.capa__quem').getAttribute('href')).toBe(`/u/${post('filas-sem-misterio').autor}`);
    fireEvent.click(within(cartao).getByRole('link', { name: /^Comentar no post de/ }));
    expect(await screen.findByRole('dialog', { name: 'Post: Filas sem mistério' }, ESPERA)).toBeTruthy();
  });

  it('curtir muda o botão e o número; tocar de novo desfaz', async () => {
    abrir();
    const cartao = (await posts()).find((a) => a.getAttribute('aria-label').startsWith('Filas sem mistério'));
    const botao = within(cartao).getByRole('button', { name: /^Curtir o post de/ });
    const numero = () => parseInt(cartao.querySelector('.post__curtidas').textContent.replace(/\D/g, ''), 10);
    const [antes, ligado] = [numero(), botao.getAttribute('aria-pressed')];
    fireEvent.click(botao);
    expect(botao.getAttribute('aria-pressed')).not.toBe(ligado);
    expect(Math.abs(numero() - antes)).toBe(1);
  });

  it('sem foto, a capa tem a altura do conteúdo; com imagem ou retrato, a altura de sempre', async () => {
    abrir();
    const vistas = new Set();
    for (const a of await posts()) {
      const capa = a.querySelector('.capa');
      const comFoto = !!capa.querySelector('.capa__imagem, .capa__rosto');
      vistas.add(comFoto);
      expect(capa.classList.contains('capa--sem-foto')).toBe(!comFoto);
    }
    expect(vistas.size).toBe(2); // o Feed de exemplo tem dos dois
  });

  it('o título inteiro está sempre no post, uma vez só', async () => {
    abrir();
    for (const a of await posts()) {
      const [capa, embaixo] = [a.querySelector('.capa__texto strong')?.textContent, a.querySelector('h2')?.textContent];
      expect(capa || embaixo).toBeTruthy();
      expect(capa).not.toBe(embaixo);
    }
  });

  it('saiu o que o desenho tirou: engajar hoje, abas, filtro de rede, pontos, destaque, fim da lista e rodapé', async () => {
    const { container } = abrir();
    await posts();
    const texto = container.textContent;
    for (const fora of [/para engajar hoje/i, /fim da lista/i, /post em destaque/i, /\bpts\b/, /saldo/i]) expect(texto).not.toMatch(fora);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
  });

  it('cabeçalho só com o nome e o coração; barra com as cinco telas, cada ícone com nome', async () => {
    abrir();
    await posts();
    const topo = screen.getByRole('banner');
    expect(topo.textContent.trim()).toBe('EngajaDev');
    expect(within(topo).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^Histórico/)]);
    const barra = document.querySelector('.barra-baixo');
    expect(within(barra).getAllByRole('link').map((l) => l.getAttribute('aria-label') || l.textContent.trim())).toEqual(['Feed', 'Placar', 'Postar', 'Carteira', 'Perfil']);
  });

  it('carregando, vazio e erro têm texto próprio', async () => {
    abrir('/feed?estado=carregando');
    expect(await screen.findByText('Carregando posts', {}, ESPERA)).toBeTruthy();
    cleanup();
    abrir('/feed?estado=vazio');
    expect(await screen.findByText('Nenhum post por aqui ainda', {}, ESPERA)).toBeTruthy();
    expect(within(document.querySelector('.posts')).getByRole('link', { name: 'Postar link' }).getAttribute('href')).toBe('/postar');
    cleanup();
    abrir('/feed?estado=erro');
    expect(await screen.findByText('Não deu para carregar o feed', {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect((await posts()).length).toBeGreaterThan(0);
  });
});

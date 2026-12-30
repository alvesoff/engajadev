// A coluna central é uma só: a do Feed. As telas entram nela pelo "coluna" dos modelos de página, com a lateral depois do principal.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync, readdirSync } from 'node:fs';
import Abertura from '../Abertura.jsx';
import App from '../App.jsx';
import { ProvedorEstado } from '../estado.jsx';
import { PaginaConteudo, PaginaLista, PaginaPassos } from '../componentes/ModelosDePagina.jsx';

const css = (nome) => readFileSync(`src/estilos/${nome}.css`, 'utf8');
const abrir = (tela) => render(<MemoryRouter>{tela}</MemoryRouter>).container.firstChild;
afterEach(cleanup);

describe('coluna central', () => {
  it('os três modelos entram na mesma coluna, sem o contêiner da tela toda', () => {
    for (const [Pagina, props] of [[PaginaLista, {}], [PaginaConteudo, {}], [PaginaPassos, { previa: <p>prévia</p> }]]) {
      const caixa = abrir(<Pagina coluna titulo="Tela" {...props}><p>conteúdo</p></Pagina>);
      expect([...caixa.classList]).toEqual(expect.arrayContaining(['coluna', 'pagina']));
      expect(caixa.classList.contains('conteiner')).toBe(false);
      cleanup();
    }
  });

  it('sem "coluna" a tela continua como era', () => {
    const caixa = abrir(<PaginaLista titulo="Tela"><p>conteúdo</p></PaginaLista>);
    expect(caixa.className).toBe('conteiner pagina modelo modelo--lista');
  });

  it('a lateral vem depois do principal', () => {
    abrir(<PaginaLista coluna titulo="Tela" lateral={<p>lateral</p>}><p>principal</p></PaginaLista>);
    const ordem = screen.getByText('principal').compareDocumentPosition(screen.getByText('lateral'));
    expect(ordem & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a largura fica só em coluna.css: o Feed não tem a sua', () => {
    expect(css('coluna')).toMatch(/\.coluna \{ width: min\(var\(--largura-posts\), 100% - var\(--lado-topo\) \* 2\); margin: 0 auto;/);
    expect(css('feed')).not.toMatch(/--largura-posts/);
    // no computador, toda tela tem a largura da página, numa conta só
    expect(css('tokens')).toMatch(/@media \(--bp-pagina-larga\) \{ :root \{ --largura-da-pagina: min\(100% - 2 \* clamp\(24px, 4\.17vw, 80px\), 2040px\); --largura-posts: var\(--largura-da-pagina\); \} \}/);
    expect(css('tokens').match(/--largura-da-pagina:/g)).toHaveLength(2);
  });

  it.each([
    '/cadastro', '/esqueci-senha', '/redefinir-senha#token=exemplo', '/confirmar-email#token=abc', '/termos', '/privacidade', '/feed', '/postar', '/p/build-monorepo', '/placar', '/carteira', '/premios',
    '/notificacoes', '/conta', '/u/anasouza', '/como-pontuar', '/admin/resgates', '/admin/denuncias', '/admin/premios', '/admin/regras', '/nao-existe',
  ])('o logo do topo é um só, o do Feed: %s', async (rota) => {
    const { container } = render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
    await waitFor(() => expect(container.querySelector('.topo .marca')).toBeTruthy());
    const logos = container.querySelectorAll('.topo .marca');
    expect(logos).toHaveLength(1);
    expect(logos[0].parentElement.className).toBe('topo__barra');
    expect(logos[0].parentElement.firstElementChild).toBe(logos[0]);
    expect(logos[0].className.trim()).toBe('marca'); // sem variação de cor ou de tamanho
    expect(logos[0].querySelector('.marca__icone')).toBeNull();
    expect(logos[0].getAttribute('style')).toBeNull();
  });

  it.each(['/cadastro', '/termos', '/privacidade', '/feed', '/placar', '/carteira', '/conta', '/admin/regras'])('enquanto carrega, o logo e a coluna já são os da tela pronta: %s', (rota) => {
    const { container } = render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><Abertura /></ProvedorEstado></MemoryRouter>);
    const logos = container.querySelectorAll('.topo .topo__barra > .marca');
    expect(logos).toHaveLength(1);
    expect(logos[0].querySelector('.marca__icone')).toBeNull();
    expect(container.querySelector('.coluna')).toBeTruthy();
    expect(container.querySelector('.conteiner')).toBeNull();
  });

  it('Feed no computador: dois posts por linha, e quem abre o site já vê dois lugares na mesma lista', () => {
    expect(css('feed-largo')).toMatch(/@media \(--bp-lado-a-lado\) \{\s+\.coluna\.posts \{ grid-template-columns: 1fr 1fr;/);
    const { container } = render(<MemoryRouter initialEntries={['/feed']}><ProvedorEstado><Abertura /></ProvedorEstado></MemoryRouter>);
    expect(container.querySelectorAll('.coluna.posts > .post--carregando')).toHaveLength(2);
  });

  // o texto fica ao lado da capa, medido por ela: com a capa em 3/5 da página, ele tem 2/3 dela. Com a largura do caso de 3, 5, 7 posts, sairia da tela
  it.each([[1, 66.67], [3, 100]])('Feed com %i post(s): o texto do último, ao lado da capa, cabe na página', (quantos, largura) => {
    const estilo = document.createElement('style');
    estilo.textContent = css('feed-largo').replace(/@media \(--bp-lado-a-lado\) \{([\s\S]*)\}\s*$/, '$1');
    document.head.append(estilo);
    const { container } = render(<div className="coluna posts">{Array.from({ length: quantos }, (_, i) => <article key={i} className="post"><div className="post__pe" /></article>)}</div>);
    expect(parseFloat(getComputedStyle(container.querySelector('.post:last-child .post__pe')).width.replace('calc(', ''))).toBeCloseTo(largura, 1); // em %
    estilo.remove();
  });

  it.each([['abrindo o site', Abertura, ''], ['buscando o post', App, '?estado=carregando'], ['com o post', App, '']])('página do Post, %s: as mesmas duas partes, o post e a conversa', async (_, Tela, estado) => {
    const { container } = render(<MemoryRouter initialEntries={[`/p/build-monorepo${estado}`]}><ProvedorEstado><Tela /></ProvedorEstado></MemoryRouter>);
    await waitFor(() => expect(container.querySelector('.detalhe-post')).toBeTruthy());
    const partes = [...container.querySelector('.detalhe-post').children].filter((e) => !e.matches('.sr-only'));
    expect(partes).toHaveLength(2);
    expect(partes[0].matches('.post')).toBe(true);
    expect(partes[1].matches('.card')).toBe(true);
  });

  // Entrar (a raiz e /entrar) tem o topo do desenho dela, sem a faixa do Feed: o logo solto, à esquerda, igual enquanto carrega.
  it.each([['/', App], ['/entrar', App], ['/', Abertura], ['/entrar', Abertura]])('%s: um logo só, sem ícone, no começo do topo de Entrar', (rota, Tela) => {
    const { container } = render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><Tela /></ProvedorEstado></MemoryRouter>);
    const logos = container.querySelectorAll('.marca');
    expect(logos).toHaveLength(1);
    expect(logos[0].parentElement.className).toBe('entrar__topo');
    expect(logos[0].parentElement.firstElementChild).toBe(logos[0]);
    expect(logos[0].className.trim()).toBe('marca');
    expect(logos[0].querySelector('.marca__icone')).toBeNull();
    expect(logos[0].getAttribute('style')).toBeNull();
    expect(container.querySelector('.topo, .conteiner')).toBeNull();
  });

  it('o tamanho do logo do topo sai de uma regra só, e o de Entrar de outra', () => {
    const regras = readdirSync('src/estilos').flatMap((f) => readFileSync(`src/estilos/${f}`, 'utf8').match(/[^{}]*\.marca\b[^{}]*\{[^}]*font-size[^}]*\}/g) || []).map((r) => r.trim().replace(/\s+/g, ' '));
    expect(regras.map((r) => r.slice(r.lastIndexOf('*/') + 1).replace(/^\/ /, '').split(' {')[0])).toEqual(['.marca', '.topo .marca', '.entrar__topo .marca']);
  });
});

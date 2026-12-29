// A coluna central é uma só: a do Feed. As telas entram nela pelo "coluna" dos modelos de página, com a lateral depois do principal.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { PaginaConteudo, PaginaLista, PaginaPassos } from '../componentes/Paginas.jsx';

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
  });
});

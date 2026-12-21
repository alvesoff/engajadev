// Páginas de erro: a que não existe (404) e a de erro inesperado, ambas no padrão visual e com saída para o feed.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import Fronteira from '../componentes/Fronteira.jsx';

afterEach(cleanup);

describe('Página que não existe', () => {
  it('mostra o aviso como título da página e leva ao feed', async () => {
    render(
      <MemoryRouter initialEntries={['/nada-aqui']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Essa página não existe' }, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir para o feed' }).getAttribute('href')).toBe('/feed');
  });
});

describe('Erro inesperado fora da moldura', () => {
  it('mostra a página de erro com Tentar de novo e Ir para o feed, sem tela em branco', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Quebrada = () => {
      throw new Error('boom');
    };
    render(
      <MemoryRouter initialEntries={['/termos']}>
        <Fronteira geral chave="/termos">
          <Quebrada />
        </Fronteira>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: /Não deu para abrir esta página/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir para o feed' }).getAttribute('href')).toBe('/feed');
    expect(document.querySelector('main#conteudo')).toBeTruthy();
  });
});

// Páginas de erro: a que não existe (404) e a de erro inesperado, ambas no padrão visual e com saída para o feed.
import { lazy, Suspense } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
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

describe('Falha ao baixar o arquivo da tela', () => {
  const quebrada = (mensagem) => {
    const Tela = lazy(() => Promise.reject(new TypeError(mensagem)));
    return (recarregar) => (
      <MemoryRouter initialEntries={['/termos']}>
        <Fronteira geral chave="/termos" recarregar={recarregar}>
          <Suspense fallback={null}>
            <Tela />
          </Suspense>
        </Fronteira>
      </MemoryRouter>
    );
  };

  it('Tentar de novo recarrega a página, porque o React.lazy guarda a recusa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const recarregar = vi.fn();
    render(quebrada('Failed to fetch dynamically imported module: https://x/assets/Legal-abc.js')(recarregar));
    fireEvent.click(await screen.findByRole('button', { name: /Tentar de novo/ }));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('erro comum ao desenhar continua só limpando o aviso, sem recarregar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const recarregar = vi.fn();
    render(quebrada('boom')(recarregar));
    fireEvent.click(await screen.findByRole('button', { name: /Tentar de novo/ }));
    expect(recarregar).not.toHaveBeenCalled();
  });
});

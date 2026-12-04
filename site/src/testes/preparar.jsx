// O jsdom não implementa a rolagem da janela; nos testes ela não faz nada.
window.scrollTo = () => {};

// As telas carregam sob demanda (code splitting). Antes dos testes, cada rota é aberta uma vez e o arquivo dela
// termina de carregar; assim os testes leem a tela logo depois de abrir, como antes.
import { beforeAll } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ROTAS = ['/cadastro', '/feed', '/p/build-monorepo', '/postar', '/u/biaramos', '/placar', '/notificacoes', '/premios', '/carteira', '/padrao', '/admin/regras', '/rota-que-nao-existe'];

beforeAll(async () => {
  for (const rota of ROTAS) {
    render(
      <MemoryRouter initialEntries={[rota]}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    cleanup();
  }
});

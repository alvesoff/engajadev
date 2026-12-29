// O jsdom não implementa a rolagem da janela; nos testes ela não faz nada.
window.scrollTo = () => {};

// As telas carregam sob demanda (code splitting). Antes dos testes, cada rota é aberta uma vez e o arquivo dela
// termina de carregar; assim os testes leem a tela logo depois de abrir, como antes.
import { afterEach, beforeAll, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ROTAS = ['/cadastro', '/feed', '/p/build-monorepo', '/postar', '/u/biaramos', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/confirmar-email', '/padrao', '/admin/regras', '/admin/resgates', '/admin/denuncias', '/admin/premios', '/rota-que-nao-existe'];

beforeAll(async () => {
  // Os arquivos das telas sob demanda terminam de carregar antes (com a máquina ocupada, 30 ms não bastavam para a
  // /padrao e a /padrao falhava ao acaso); depois disso o import() de cada React.lazy resolve na hora.
  await Promise.all([
    import('../paginas/Cadastro.jsx'),
    import('../paginas/Padrao.jsx'),
    import('../paginas/AdminRegras.jsx'),
    import('../paginas/AdminResgates.jsx'),
    import('../paginas/AdminDenuncias.jsx'),
    import('../paginas/AdminPremios.jsx'),
    import('../paginas/Conta.jsx'),
    import('../paginas/ConfirmarEmail.jsx'),
    import('../paginas/NaoEncontrada.jsx'),
    import('../componentes/Moldura.jsx'),
    import('../paginas/Feed.jsx'),
    import('../paginas/PostPagina.jsx'),
    import('../paginas/Postar.jsx'),
    import('../paginas/Perfil.jsx'),
    import('../paginas/Rankings.jsx'),
    import('../paginas/Notificacoes.jsx'),
    import('../paginas/Premios.jsx'),
    import('../paginas/Carteira.jsx'),
    import('../paginas/ComoPontuar.jsx'),
    import('../paginas/Legal.jsx'),
    import('../paginas/RecuperarSenha.jsx'),
  ]);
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

// O histórico do jsdom é um só para o arquivo inteiro. A janela que estava aberta no fim do teste ainda tira dele a entrada que
// pôs (voltar.js), e o teste seguinte espera por isso.
afterEach(async () => {
  cleanup();
  if (window.history.state?.camada) await new Promise((r) => setTimeout(r, 20));
});
// Módulos novos = página nova: ela não herda o que o voltar.js da anterior pôs no histórico.
const recomecarModulos = vi.resetModules;
vi.resetModules = () => {
  for (const nome of ['pushState', 'replaceState', 'go']) delete window.history[nome];
  return recomecarModulos();
};

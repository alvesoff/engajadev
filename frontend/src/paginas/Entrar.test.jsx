import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Entrar from './Entrar.jsx';

// A sessão é controlada pelo teste: assim dá para simular "carregando", "ninguém conectado" e "já conectado".
const sessao = { eu: null, entrou: vi.fn() };
vi.mock('../sessao.jsx', () => ({ useSessao: () => sessao }));

/** Responde ao fetch como o backend responderia. */
function responder(status, corpo) {
  return Promise.resolve(new Response(corpo === undefined ? '' : JSON.stringify(corpo), { status }));
}

function abrir({ de } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/entrar', state: de ? { de } : undefined }]}>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/" element={<p>Página do feed</p>} />
        <Route path="/carteira" element={<p>Página da carteira</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** O botão de enviar (o outro botão 'Entrar' é o da escolha de modo). */
const botaoEnviar = () => screen.getAllByRole('button').find((b) => b.type === 'submit');

const USUARIO = { id: 1, nome: 'Ana Teste', usuario: 'ana_teste', email: 'ana@exemplo.com', admin: false };

beforeEach(() => {
  sessao.eu = null;
  sessao.entrou = vi.fn();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe('tela de entrar', () => {
  it('mostra o estado de carregando enquanto confere a sessão', () => {
    sessao.eu = undefined;
    abrir();
    expect(screen.getByRole('status')).toHaveTextContent('Conferindo se você já está conectado');
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
  });

  it('quem já está conectado vai direto para o destino', () => {
    sessao.eu = USUARIO;
    abrir({ de: '/carteira' });
    expect(screen.getByText('Página da carteira')).toBeTruthy();
  });

  it('tem título, campos com rótulo e botão', () => {
    abrir();
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar na sua conta' })).toBeTruthy();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Entrar', pressed: true })).toBeTruthy();
  });

  it('ao enviar vazio mostra os erros, liga-os aos campos e foca o primeiro', async () => {
    const u = userEvent.setup();
    abrir();
    await u.click(botaoEnviar());
    const email = screen.getByLabelText('E-mail');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Informe seu e-mail.');
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Informe sua senha.');
    await waitFor(() => expect(email).toHaveFocus());
    expect(fetch).not.toHaveBeenCalled();
  });

  it('avisa ao sair de um e-mail mal digitado e limpa o erro quando a pessoa corrige', async () => {
    const u = userEvent.setup();
    abrir();
    const email = screen.getByLabelText('E-mail');
    await u.type(email, 'ana@exemplo');
    await u.tab();
    expect(email).toHaveAccessibleDescription('Este e-mail não parece válido. Confira se digitou certo.');
    await u.type(email, '.com');
    expect(email).not.toHaveAttribute('aria-invalid');
  });

  it('entra com sucesso: mostra carregando, avisa a sessão e volta para onde estava', async () => {
    let liberar;
    fetch.mockReturnValue(new Promise((r) => (liberar = r)));
    const u = userEvent.setup();
    abrir({ de: '/carteira' });
    await u.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await u.type(screen.getByLabelText('Senha'), 'senha-de-teste');
    await u.keyboard('{Enter}');

    const botao = botaoEnviar();
    expect(botao).toHaveTextContent('Entrando…');
    expect(botao).toBeDisabled();
    expect(fetch).toHaveBeenCalledWith('/api/auth/entrar', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ email: 'ana@exemplo.com', senha: 'senha-de-teste' });

    liberar(await responder(200, USUARIO));
    await screen.findByText('Página da carteira');
    expect(sessao.entrou).toHaveBeenCalledWith(USUARIO);
  });

  it('mostra o erro do servidor quando a senha está errada e libera o botão', async () => {
    fetch.mockReturnValue(responder(401, { erro: 'E-mail ou senha incorretos.' }));
    const u = userEvent.setup();
    abrir();
    await u.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await u.type(screen.getByLabelText('Senha'), 'senha-errada');
    await u.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(botaoEnviar()).toBeEnabled();
    expect(botaoEnviar()).toHaveTextContent('Entrar');
    expect(sessao.entrou).not.toHaveBeenCalled();
  });

  it('mostra aviso claro quando não há conexão', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const u = userEvent.setup();
    abrir();
    await u.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await u.type(screen.getByLabelText('Senha'), 'senha-de-teste');
    await u.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor');
  });

  it('funciona só com o teclado, na ordem da tela', async () => {
    const u = userEvent.setup();
    abrir();
    const ordem = [];
    for (let i = 0; i < 7; i++) {
      await u.tab();
      const el = document.activeElement;
      ordem.push(el.getAttribute('aria-label') || el.name || el.textContent.trim());
    }
    expect(ordem).toEqual(['Entrar', 'Criar conta', 'email', 'senha', 'Mostrar senha', 'Entrar', 'Ver o feed sem entrar']);
  });

  it('mostra e esconde a senha', async () => {
    const u = userEvent.setup();
    abrir();
    const senha = screen.getByLabelText('Senha');
    await u.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(senha).toHaveAttribute('type', 'text');
    await u.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(senha).toHaveAttribute('type', 'password');
  });
});

describe('criar conta na mesma tela', () => {
  async function irParaCadastro(u) {
    abrir();
    await u.click(screen.getByRole('button', { name: 'Criar conta', pressed: false }));
  }

  it('troca para o cadastro com os campos extras e as dicas', async () => {
    const u = userEvent.setup();
    await irParaCadastro(u);
    expect(screen.getByRole('heading', { level: 1, name: 'Criar sua conta' })).toBeTruthy();
    expect(screen.getByLabelText('Nome')).toBeTruthy();
    expect(screen.getByLabelText('@usuário')).toHaveAccessibleDescription('De 3 a 20 letras, números ou _. Ex.: ana_dev');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'new-password');
  });

  it('cria a conta e manda só os campos do cadastro', async () => {
    fetch.mockReturnValue(responder(201, USUARIO));
    const u = userEvent.setup();
    await irParaCadastro(u);
    await u.type(screen.getByLabelText('Nome'), 'Ana Teste');
    await u.type(screen.getByLabelText('@usuário'), 'ana_teste');
    await u.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await u.type(screen.getByLabelText('Senha'), 'senha-de-teste');
    await u.keyboard('{Enter}');

    await screen.findByText('Página do feed');
    expect(fetch.mock.calls[0][0]).toBe('/api/auth/cadastro');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      nome: 'Ana Teste',
      usuario: 'ana_teste',
      email: 'ana@exemplo.com',
      senha: 'senha-de-teste',
    });
  });

  it('leva o erro do servidor para o campo certo (e-mail já usado)', async () => {
    fetch.mockReturnValue(responder(409, { erro: 'Já existe uma conta com este e-mail. Tente entrar.', campo: 'email' }));
    const u = userEvent.setup();
    await irParaCadastro(u);
    await u.type(screen.getByLabelText('Nome'), 'Ana Teste');
    await u.type(screen.getByLabelText('@usuário'), 'ana_teste');
    await u.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await u.type(screen.getByLabelText('Senha'), 'senha-de-teste');
    await u.keyboard('{Enter}');

    const email = screen.getByLabelText('E-mail');
    await waitFor(() => expect(email).toHaveAccessibleDescription('Já existe uma conta com este e-mail. Tente entrar.'));
    await waitFor(() => expect(email).toHaveFocus());
  });
});

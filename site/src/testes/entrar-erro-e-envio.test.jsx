// Entrar: o erro e o envio na tela e no leitor de tela. Cada um é anunciado uma vez só, e o que não é de um campo fica no aviso geral.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';

const ERRADA = 'E-mail ou senha incorretos.';
let entrar;
vi.mock('../fonte.js', async (original) => ({ ...(await original()), API: true, servidor: { entrar: (...a) => entrar(...a), recomecar: vi.fn() } }));
vi.resetModules(); // preparar.jsx já trouxe a tela com a fonte de exemplo
const { default: Entrar } = await import('../paginas/Entrar.jsx');

const email = () => screen.getByLabelText('E-mail');
const senha = () => screen.getByLabelText('Senha');
const botao = () => screen.getByRole('button', { name: 'Entrar' });
const envio = () => document.querySelector('form > [role=status].sr-only');
const descricao = (campo) => document.getElementById(campo.getAttribute('aria-describedby'));
const preencher = (e, s) => {
  fireEvent.change(email(), { target: { value: e } });
  fireEvent.change(senha(), { target: { value: s } });
};

beforeEach(() => {
  entrar = vi.fn(() => new Promise(() => {}));
  render(<MemoryRouter><Entrar /></MemoryRouter>);
});
afterEach(cleanup);

describe('Entrar: erro', () => {
  it('pelo botão, o foco vai ao primeiro campo com erro, que lê a frase na descrição, sem aviso repetido', () => {
    botao().focus();
    fireEvent.click(botao());
    expect(document.activeElement).toBe(email());
    expect(descricao(email()).textContent).toMatch(/e-mail válido/);
    expect(descricao(senha()).textContent).toMatch(/pelo menos 8/);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(entrar).not.toHaveBeenCalled();
  });

  it('com o foco já no campo, o aviso fala, e só o dele', () => {
    email().focus();
    fireEvent.submit(email().form);
    expect(document.activeElement).toBe(email());
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([expect.stringMatching(/e-mail válido/)]);
  });

  it('quem corrige um campo tira o erro dele, sem perder o do outro nem o lugar do foco', () => {
    fireEvent.click(botao());
    fireEvent.change(email(), { target: { value: 'a' } });
    expect(email().hasAttribute('aria-invalid')).toBe(false);
    expect(senha().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(email());
  });

  it('senha que não bate: a frase fica no campo da senha, uma vez, e o foco vai para lá', async () => {
    entrar = vi.fn(() => Promise.reject(Object.assign(new Error(ERRADA), { status: 401 })));
    preencher('ana@exemplo.com', 'senha-errada-1');
    botao().focus();
    fireEvent.click(botao());
    await waitFor(() => expect(document.activeElement).toBe(senha()));
    expect(screen.getAllByText(ERRADA)).toHaveLength(1);
    expect(descricao(senha()).textContent).toBe(ERRADA);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(envio().textContent).toBe('');
  });

  it.each([[0, 'Sem resposta do servidor.'], [429, 'Muitas tentativas. Espere um pouco.']])('recusa que não é de um campo (%i) fica no aviso geral', async (status, frase) => {
    entrar = vi.fn(() => Promise.reject(Object.assign(new Error(frase), { status })));
    preencher('ana@exemplo.com', 'senha-forte-1');
    fireEvent.click(botao());
    expect((await screen.findByRole('alert')).textContent).toBe(frase);
    expect(senha().hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('Entrar: envio', () => {
  it('"Entrando" é anunciado uma vez; o nome do botão não muda, os campos travam e o segundo clique não envia', () => {
    preencher('ana@exemplo.com', 'senha-forte-1');
    expect(envio().textContent).toBe('');
    fireEvent.click(botao());
    fireEvent.click(botao());
    expect(entrar).toHaveBeenCalledTimes(1);
    expect(envio().textContent).toBe('Entrando');
    expect(botao().textContent).toBe('Entrando');
    expect(botao().getAttribute('aria-busy')).toBe('true');
    expect(botao().querySelector('svg.pulso').getAttribute('aria-hidden')).toBe('true');
    expect(botao().querySelector('.giro')).toBeNull();
    expect([email().readOnly, senha().readOnly]).toEqual([true, true]);
  });
});

it('o cartão tem um canto só, sem fita, e os degraus do pódio são retos', () => {
  const [entrada, tokens] = ['entrar.css', 'tokens.css'].map((f) => fs.readFileSync(path.resolve(__dirname, '../estilos', f), 'utf8'));
  expect(entrada).not.toMatch(/entrar__cartao::before/);
  expect(entrada).toMatch(/\.placar-mini__degrau \{[^}]*border-radius: 0;/);
  expect([...tokens.matchAll(/--r-cartao: ([^;]+);/g)].map((m) => m[1])).toEqual(['24px', '28px']);
});

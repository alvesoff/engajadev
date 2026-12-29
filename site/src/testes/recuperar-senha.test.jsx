// Recuperar a senha (modo exemplo): o link "Esqueci a senha" do Login, o pedido do link e a tela de senha nova.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

afterEach(cleanup);
const ESPERA = { timeout: 3000 };

// Mostra o endereço atual, para conferir que o token sai dele.
function Endereco() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="endereco">{pathname + search + hash}</output>;
}

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
        <Endereco />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

describe('Esqueci a senha', () => {
  it('o Login leva para /esqueci-senha', async () => {
    abrir('/entrar');
    expect((await screen.findByRole('link', { name: 'Esqueci a senha' })).getAttribute('href')).toBe('/esqueci-senha');
  });

  it('e-mail inválido mostra o erro no campo; válido mostra que o link foi mandado', async () => {
    abrir('/esqueci-senha');
    const botao = await screen.findByRole('button', { name: /Mandar o link/ });
    fireEvent.click(botao);
    expect(await screen.findByText('Digite um e-mail válido, como voce@exemplo.com.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('E-mail da conta'), { target: { value: 'ana@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Mandar o link/ }));
    expect(await screen.findByText(/enviamos um link para criar uma senha nova/, {}, ESPERA)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })));
    // a única ação volta ao formulário, com o e-mail digitado
    expect(document.querySelectorAll('.form-entrada .btn')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Pedir outro link' }).className).toMatch(/btn--turquesa/); // a mesma cor e o mesmo canto do "Mandar o link"
    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro link' }));
    expect(screen.getByLabelText('E-mail da conta').value).toBe('ana@exemplo.com');
  });
});

describe('Criar senha nova', () => {
  it('sem o código do link, oferece pedir um link novo', async () => {
    abrir('/redefinir-senha');
    expect(await screen.findByText(/sem o código do link/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Pedir um link novo/ }).getAttribute('href')).toBe('/esqueci-senha');
  });

  it('o token do link (no #) sai do endereço assim que a tela abre, e a tela continua com ele', async () => {
    abrir('/redefinir-senha#token=abc');
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/redefinir-senha'));
    expect(screen.queryByText(/sem o código do link/)).toBeNull();
    expect(await screen.findByLabelText('Senha nova')).toBeTruthy();
  });

  it('confere tamanho e as duas senhas iguais; depois leva para Entrar', async () => {
    abrir('/redefinir-senha?token=abc');
    fireEvent.change(await screen.findByLabelText('Senha nova'), { target: { value: 'curta' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar senha nova/ }));
    expect(await screen.findByText('A senha precisa ter pelo menos 8 caracteres.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Senha nova'), { target: { value: 'senha-nova-123' } });
    fireEvent.change(screen.getByLabelText('Repita a senha nova'), { target: { value: 'outra-coisa' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar senha nova/ }));
    expect(await screen.findByText('As duas senhas não são iguais.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Repita a senha nova'), { target: { value: 'senha-nova-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar senha nova/ }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Senha nova criada' })).toBeTruthy(), ESPERA);
    for (const l of screen.getAllByRole('link', { name: /^Entrar$/ })) expect(l.getAttribute('href')).toBe('/entrar');
    expect(document.querySelectorAll('.form-entrada .btn')).toHaveLength(1);
  });

  it('link vencido: some o formulário e a única ação é pedir um link novo', async () => {
    abrir('/redefinir-senha#token=expirado');
    fireEvent.change(await screen.findByLabelText('Senha nova'), { target: { value: 'senha-nova-123' } });
    fireEvent.change(screen.getByLabelText('Repita a senha nova'), { target: { value: 'senha-nova-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar senha nova/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Link vencido' }, ESPERA)).toBeTruthy();
    expect(screen.queryByLabelText('Senha nova')).toBeNull();
    expect([...document.querySelectorAll('.form-entrada .btn')].map((b) => b.getAttribute('href'))).toEqual(['/esqueci-senha']);
  });
});

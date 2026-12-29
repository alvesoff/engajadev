// O que o leitor de tela diz e o que o teclado faz: resultado da busca anunciado, Home e End nas abas, nome de botão que não se
// contradiz, contador fora do nome do campo e Enter que avança no Postar.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { Campo } from '../componentes/ui.jsx';
import { Abas, AcaoCurtir } from '../componentes/ui-telas.jsx';

const ESPERA = { timeout: 3000 };
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
afterEach(cleanup);

describe('Prêmios: a busca diz o resultado', () => {
  it('sem resultado e com resultado, numa região viva que fica sempre na tela', async () => {
    abrir('/premios');
    const busca = await screen.findByLabelText('Buscar prêmio', {}, ESPERA);
    await screen.findAllByRole('button', { name: /resgatar/i }, ESPERA); // a busca já aparece antes do catálogo
    const regiao = document.getElementById('premios-resultado');
    expect(regiao.getAttribute('role')).toBe('status');
    expect(regiao.textContent).toBe('');
    fireEvent.change(busca, { target: { value: 'nada com este nome' } });
    expect(regiao.textContent).toBe('Nenhum prêmio com esse filtro.');
    fireEvent.change(busca, { target: { value: 'caneca' } });
    expect(document.getElementById('premios-resultado')).toBe(regiao);
    expect(regiao.textContent).toMatch(/^\d+ prêmios? encontrados?\.$/);
    fireEvent.change(busca, { target: { value: '' } });
    expect(regiao.textContent).toBe('');
  });
});

describe('Abas', () => {
  it('Home vai à primeira e End à última, como as setas', () => {
    const mudar = vi.fn();
    render(<Abas abas={['a', 'b', 'c'].map((v) => ({ valor: v, nome: v }))} ativa="b" onChange={mudar} rotulo="Abas" idBase="t" />);
    const aba = (nome) => screen.getByRole('tab', { name: nome });
    aba('b').focus();
    expect(fireEvent.keyDown(aba('b'), { key: 'End' })).toBe(false); // a página não rola
    expect(mudar).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(aba('c'));
    fireEvent.keyDown(aba('c'), { key: 'Home' });
    expect(mudar).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(aba('a'));
  });
});

describe('Botões de ligar e desligar: o nome ou o estado, nunca os dois', () => {
  it('Curtir tem o mesmo nome nos dois estados, e o apertado diz se está curtido', () => {
    const { rerender } = render(<AcaoCurtir total={3} curtido={false} />);
    expect(screen.getByRole('button', { name: 'Curtir, 3 curtidas', pressed: false })).toBeTruthy();
    rerender(<AcaoCurtir total={4} curtido />);
    expect(screen.getByRole('button', { name: 'Curtir, 4 curtidas', pressed: true })).toBeTruthy();
  });

  it('Seguir muda de nome (Seguindo), então não leva também o apertado', async () => {
    abrir('/u/biaramos');
    const botao = await screen.findByRole('button', { name: /^(Seguir|Seguindo) Bia Ramos$/ }, ESPERA);
    expect(botao.hasAttribute('aria-pressed')).toBe(false);
  });
});

describe('Campo com contador', () => {
  it('o nome é só o rótulo; o contador vem na descrição, junto da ajuda', () => {
    render(<Campo rotulo="Bio" contador="12/160" ajuda="Uma frase sobre você." defaultValue="" />);
    const campo = screen.getByRole('textbox', { name: 'Bio' });
    const descricao = campo.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent);
    expect(descricao).toEqual(['Uma frase sobre você.', '12/160']);
    expect(document.querySelector('label').contains(document.querySelector('.campo__contador'))).toBe(true); // o lugar na tela é o mesmo
  });
});

describe('Postar: Enter avança', () => {
  it('no link, vai ao passo 2; link que não serve mostra o erro; no título, publica', async () => {
    abrir('/postar');
    const link = screen.getByLabelText('Link do post');
    fireEvent.change(link, { target: { value: 'isto não é um link' } });
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(within(link.closest('.campo')).getByRole('alert').textContent).toMatch(/link/);
    fireEvent.change(link, { target: { value: 'linkedin.com/posts/ana/filas' } });
    await screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA);
    fireEvent.keyDown(link, { key: 'Enter' });
    await screen.findByRole('heading', { level: 1, name: 'Confira e publique' }, ESPERA);
    const titulo = screen.getByRole('textbox', { name: /^Título/ });
    fireEvent.change(titulo, { target: { value: '' } });
    fireEvent.keyDown(titulo, { key: 'Enter' });
    expect(within(titulo.closest('.campo')).getByRole('alert').textContent).toBe('Dê um título ao post.');
    expect(document.activeElement).toBe(titulo); // o foco vai ao campo que falta, como nos outros formulários
    fireEvent.change(titulo, { target: { value: 'Filas no Node' } });
    fireEvent.keyDown(titulo, { key: 'Enter' });
    await screen.findByRole('heading', { level: 1, name: 'Seu post está no feed' }, ESPERA);
  });
});

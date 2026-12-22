// Regras do guia de layout que o olho não pega na revisão: hover só com mouse, token pouco usado no CSS pronto,
// largura do botão enquanto carrega, clique duplo no Login e uma ação principal só em Minha conta.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import postcss from 'postcss';
import config from '../../postcss.config.js';
import fs from 'node:fs';
import { Botao } from '../componentes/ui.jsx';
import { Comentarios } from '../componentes/Post.jsx';
import { POSTS } from '../dados.js';
import Entrar from '../paginas/Entrar.jsx';
import Conta from '../paginas/Conta.jsx';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';

afterEach(cleanup);
const montar = (css) => postcss(config.plugins).process(css, { from: undefined }).css.replace(/\s+/g, ' ');

describe('CSS pronto', () => {
  it('hover sai em @media (hover: hover) e os outros seletores da regra continuam valendo no toque', () => {
    const css = montar('.a:hover, .a.mostra { color: red; } @media (hover: hover) { .b:hover { color: red; } }');
    expect(css).toMatch(/^\.a\.mostra \{ color: red; \}/);
    expect(css).toMatch(/@media \(hover: hover\) ?\{ ?\.a:hover \{ color: red;? \}/);
    expect(css.match(/@media/g)).toHaveLength(2);
  });
  it('token de até 2 usos vira o valor; o de 3 usos, o com dois valores e o que o JavaScript usa continuam', () => {
    const css = montar(`:root { --um: 1; --tres: 3; --duplo: 4; --duplo: 5; --teclado: 0; }
      .x { order: var(--um); flex: var(--tres); z-index: var(--duplo); bottom: var(--teclado); } .y { flex: var(--tres); } .z { flex: var(--tres); }`);
    expect(css).toMatch(/order: 1;/);
    expect(css).not.toMatch(/--um/);
    expect(css).toMatch(/flex: var\(--tres\); z-index: var\(--duplo\); bottom: var\(--teclado\);/);
  });
});

describe('Botões', () => {
  it('carregando mantém a largura que o botão tinha', () => {
    const largura = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(123);
    const { rerender } = render(<Botao>Publicar</Botao>);
    const botao = screen.getByRole('button');
    expect(botao.style.width).toBe('');
    rerender(<Botao carregando>Publicando</Botao>);
    expect(botao.style.width).toBe('123px');
    rerender(<Botao>Publicar</Botao>);
    expect(botao.style.width).toBe('');
    largura.mockRestore();
  });
  it('sem largura para prender, o respiro do botão fica', () => {
    render(<><Botao carregando>Publicando</Botao><Botao bloco carregando>Entrando</Botao></>);
    for (const b of screen.getAllByRole('button')) expect(b.getAttribute('style') || '').toBe('');
  });
  // na caixa (página), no painel do Feed e na barra (gaveta): 3 lugares, 1 regra só
  it.each([['pagina', 'caixa'], ['painel', 'painel do feed'], ['gaveta', 'barra']])('Comentar enviando mantém a largura (%s: %s)', async (modo) => {
    window.history.replaceState(null, '', '/?rede=lenta');
    const largura = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(146);
    render(<MemoryRouter><ProvedorEstado><Comentarios post={POSTS.find((p) => p.id === 'build-monorepo')} modo={modo} /></ProvedorEstado></MemoryRouter>);
    const botao = document.querySelector('form button[type=submit]');
    expect(botao.style.width).toBe('');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Usei o cache remoto e caiu de 9 para 3 minutos.' } });
    fireEvent.click(botao);
    const enviando = document.querySelector('form button[type=submit]');
    expect(enviando.getAttribute('aria-busy')).toBe('true');
    expect(enviando.style.width).toBe('146px');
    expect(enviando.style.paddingInline || enviando.getAttribute('style')).toMatch(/^0|padding-inline: 0/);
    largura.mockRestore();
    window.history.replaceState(null, '', '/');
  });
  it('nenhuma regra de CSS tira o respiro de botão ocupado sem prender a largura', () => {
    const css = fs.readdirSync('src/estilos').map((a) => fs.readFileSync(`src/estilos/${a}`, 'utf8')).join('\n');
    expect(css).not.toMatch(/\.btn[^{},]*\[aria-busy[^{]*\{[^}]*padding/);
  });
  it('Login: enviar duas vezes seguidas entra uma vez só', () => {
    vi.useFakeTimers();
    render(<MemoryRouter><Entrar /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@exemplo.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: '12345678' } });
    const antes = vi.getTimerCount();
    fireEvent.submit(document.querySelector('form'));
    fireEvent.submit(document.querySelector('form'));
    expect(vi.getTimerCount() - antes).toBe(1);
    vi.useRealTimers();
  });
  it('Minha conta: um botão cheio só (Salvar perfil)', () => {
    render(<MemoryRouter><ProvedorEstado><Conta /></ProvedorEstado></MemoryRouter>);
    expect([...document.querySelectorAll('.btn--primario')].map((b) => b.textContent)).toEqual(['Salvar perfil']);
  });
});

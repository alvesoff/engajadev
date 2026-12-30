// Abertura do site (Abertura.jsx): a casca da tela enquanto o servidor responde, sem nenhum dado.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import Abertura from '../Abertura.jsx';
import { COM_CONTA } from '../rotas-telas.js';

const abrir = (rota) => render(<MemoryRouter initialEntries={[rota]}><Abertura /></MemoryRouter>).container;
afterEach(cleanup);

describe('Abertura', () => {
  it.each(['/cadastro', '/esqueci-senha', '/nada-aqui'])('%s: casca das telas de entrada, sem placar e sem menu', (rota) => {
    const c = abrir(rota);
    expect(c.querySelector('.topo--publico')).toBeTruthy();
    expect(c.querySelectorAll('.esqueleto').length).toBeGreaterThan(2);
    expect(c.querySelector('.placar-mini, .menu')).toBeNull();
  });

  it.each(['/feed', '/feed/p/7', '/placar', '/carteira', '/u/alguem'])('%s: topo, menus inertes e esqueleto, sem número nem pessoa', (rota) => {
    const c = abrir(rota);
    expect(c.querySelector('header.topo').hasAttribute('inert')).toBe(true);
    expect(c.querySelector('.barra-baixo').closest('[inert]')).toBeTruthy();
    expect(c.querySelector('main#conteudo').getAttribute('aria-busy')).toBe('true');
    expect(c.textContent).not.toMatch(/\d/);
  });

  it.each(['/', '/entrar'])('%s: já o arranjo de Entrar, com o lugar dos dois campos e o pódio de exemplo, sem nada para preencher nem menu', (rota) => {
    const c = abrir(rota);
    expect(c.querySelector('.entrar .entrar__cartao .titulo').textContent).toBe('Entrar');
    expect(c.querySelectorAll('.entrar__cartao .campo__caixa')).toHaveLength(2);
    expect(c.querySelector('.entrar__cartao').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('region', { name: 'Placar da semana (exemplo)' }).querySelector('.selo').textContent).toBe('Exemplo');
    expect(c.querySelector('input, button, .barra-baixo, .menu, .capa')).toBeNull();
  });

  it('a espera de Entrar fica parada: o pulso e os degraus só se movem na tela pronta', () => {
    const c = abrir('/entrar');
    expect(c.querySelector('.entrar').classList.contains('entrar--abrindo')).toBe(true);
    expect(c.querySelector('.placar-mini').classList.contains('visto')).toBe(false);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/entrar.css'), 'utf8');
    expect(css).toMatch(/\.entrar--abrindo \.entrar__pulso \{ visibility: hidden; animation: none; \}/);
  });

  it('termos: só a marca no topo, sem menu', () => {
    const c = abrir('/termos');
    expect(c.querySelector('header.topo')).toBeTruthy();
    expect(c.querySelector('.menu, .barra-baixo')).toBeNull();
  });

  it('avisa o leitor de tela e não fala em erro', () => {
    const c = abrir('/feed');
    expect(screen.getByRole('status').textContent).toBe('Carregando a página');
    expect(c.textContent).not.toMatch(/erro|falh|fora do ar/i);
  });

  it('COM_CONTA tem as mesmas rotas da moldura no App', () => {
    const app = fs.readFileSync(path.resolve(__dirname, '../App.jsx'), 'utf8');
    const moldura = app.slice(app.indexOf('<Route element={<Moldura />}>'), app.indexOf('</Routes>'));
    const rotas = [...moldura.matchAll(/<Route path="(\/[^"]*)"/g)].map((m) => m[1]);
    expect([...rotas].sort()).toEqual([...COM_CONTA].sort());
  });
});

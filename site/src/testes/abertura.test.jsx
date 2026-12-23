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
  it.each(['/entrar', '/cadastro', '/esqueci-senha', '/nada-aqui'])('%s: casca das telas de entrada, sem placar e sem menu', (rota) => {
    const c = abrir(rota);
    expect(c.querySelector('.entrada__topo')).toBeTruthy();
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

  it('página pública (/): só a marca, sem esqueleto de formulário nem menu', () => {
    const c = abrir('/');
    expect(screen.getByRole('img', { name: 'EngajaDev' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Carregando a página');
    expect(c.querySelector('.esqueleto, .campo, .menu, .barra-baixo')).toBeNull();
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

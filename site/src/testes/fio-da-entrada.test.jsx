// O fio de Entrar: anda por CSS desde o primeiro quadro e, depois, balança com o mouse (fio.js, baixado à parte).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { MolduraEntrar } from '../componentes/MolduraEntrar.jsx';
import fio from '../fio.js';

const css = fs.readFileSync(path.resolve(__dirname, '../estilos/entrar.css'), 'utf8');
const regra = (seletor) => css.slice(css.indexOf(`\n${seletor} {`)).split('}')[0];
const CAIXA = { left: 0, top: 500, width: 1440, height: 280 };
let c, svg, traco, desenho;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  c = render(<MemoryRouter><MolduraEntrar>formulário</MolduraEntrar></MemoryRouter>).container;
  svg = c.querySelector('.entrar__pulso');
  svg.getBoundingClientRect = () => CAIXA;
  traco = svg.firstElementChild; // o jsdom não lê o CSS: os dois traços aparecem, e o primeiro é o do computador
  desenho = traco.getAttribute('d');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const mexer = (tipo, clientX, clientY, pointerType = 'mouse') => {
  const e = new MouseEvent(tipo, { bubbles: true, clientX, clientY });
  Object.defineProperties(e, { pointerType: { value: pointerType }, timeStamp: { value: performance.now() + 1000 } });
  c.querySelector('.entrar').dispatchEvent(e);
};
const mudou = () => traco.getAttribute('d') !== desenho;

describe('o andar', () => {
  it('é só CSS, sem espera: o menos movimento zera a duração, e o fio e os degraus já nascem prontos', () => {
    for (const [seletor, nome] of [['.entrar__pulso', 'fio-anda'], ['.entrar .placar-mini__degrau', 'degrau-sobe']]) {
      expect(regra(seletor)).toContain(`animation: ${nome} `);
      expect(regra(seletor)).not.toMatch(/animation-delay|backwards|both|forwards|infinite/);
    }
    expect(css).toContain('@keyframes degrau-sobe { from, 84% { transform: scaleY(0); } }');
  });

  it('o balanço só é pedido quando o fio acaba de andar', async () => {
    expect(svg.style.animation).toBe('');
    // o jsdom não tem AnimationEvent, e então o React escuta o nome antigo
    for (const nome of ['animationend', 'webkitAnimationEnd']) fireEvent(svg, new Event(nome, { bubbles: true }));
    await vi.waitFor(() => expect(svg.style.animation).toContain('none'));
  });
});

describe('o balanço', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    fio(svg);
  });

  it('curva onde o mouse encosta, com a ponta no lugar, e volta ao desenho; parado, nada roda', () => {
    mexer('pointermove', 400, 690);
    vi.advanceTimersByTime(32);
    expect(mudou()).toBe(true);
    expect(traco.getAttribute('d')).toMatch(/L1374\.0 214\.0$/);
    vi.advanceTimersByTime(1500);
    expect(mudou()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('em duas partes, com o pulso junto do pódio, nunca passa da ponta, por mais que se esfregue o mouse nele', () => {
    svg.children[0].style.display = 'none';
    const [, dois] = svg.children;
    const parado = dois.getAttribute('d');
    const ponta = Number(parado.match(/L(\d+) \d+$/)[1]);
    let curvou = false;
    for (let i = 0; i < 40; i += 1) {
      mexer('pointermove', ponta - 60 + (i % 3) * 5, 640 + (i % 2) * 60);
      vi.advanceTimersByTime(16);
      const d = dois.getAttribute('d');
      curvou ||= d !== parado;
      const xs = [...d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
      expect(Math.max(...xs)).toBeLessThanOrEqual(ponta);
    }
    expect(curvou).toBe(true);
  });

  it('longe do fio, nada acontece', () => {
    mexer('pointermove', 400, 100);
    vi.advanceTimersByTime(32);
    expect(mudou()).toBe(false);
  });

  it('o dedo que rola a página não o balança; o toque balança', () => {
    mexer('pointermove', 400, 700, 'touch');
    vi.advanceTimersByTime(32);
    expect(mudou()).toBe(false);
    mexer('click', 400, 700, 'touch');
    vi.advanceTimersByTime(32);
    expect(mudou()).toBe(true);
  });

  it('com menos movimento, fica parado', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    mexer('pointermove', 400, 700);
    mexer('click', 400, 700);
    vi.advanceTimersByTime(32);
    expect(mudou()).toBe(false);
  });
});

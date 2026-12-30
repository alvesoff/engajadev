// O toque duplo nas janelas de Prêmios: o segundo toque cai no botão que nasceu no lugar do primeiro e não pode valer.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, createEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 4000 };
afterEach(cleanup);

// quando = a hora do toque (a do evento é a do jsdom, que não é a de performance.now)
const tocar = (botao, quando, { x = 195, y = 760, detail = 1 } = {}) => {
  const e = createEvent.click(botao, { detail, clientX: x, clientY: y });
  Object.defineProperty(e, 'timeStamp', { value: quando });
  fireEvent(botao, e);
};
const botao = (name) => screen.findByRole('button', { name }, ESPERA);
const abrirPremios = async () => {
  render(
    <MemoryRouter initialEntries={['/premios']}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  return (await screen.findAllByRole('button', { name: /^Resgatar / }, ESPERA))[0];
};

describe('Toque duplo no resgate', () => {
  it('no Confirmar: o segundo toque não fecha a confirmação; um toque novo fecha', async () => {
    fireEvent.click(await abrirPremios());
    const primeiro = performance.now();
    tocar(await botao('Confirmar resgate'), primeiro + 1000);
    tocar(await botao('Continuar'), primeiro + 130);
    expect(screen.getByRole('dialog', { name: 'Resgate confirmado' })).toBeTruthy();
    tocar(await botao('Continuar'), performance.now() + 1000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pelo teclado, o Continuar vale na hora', async () => {
    fireEvent.click(await abrirPremios());
    tocar(await botao('Confirmar resgate'), performance.now() + 1000);
    tocar(await botao('Continuar'), performance.now(), { detail: 0 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no Resgatar da lista: o segundo toque não confirma; em outro lugar da tela, o Confirmar vale na hora', async () => {
    const abridor = await abrirPremios();
    const primeiro = performance.now();
    tocar(abridor, primeiro);
    const confirmar = await botao('Confirmar resgate');
    tocar(confirmar, primeiro + 130);
    await new Promise((r) => setTimeout(r, 700)); // o tempo de o resgate de exemplo se confirmar, se tivesse saído
    expect(screen.queryByRole('dialog', { name: 'Resgate confirmado' })).toBeNull();
    expect(confirmar.isConnected).toBe(true);
    tocar(confirmar, performance.now(), { y: 500 });
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
  });
});

// Itens da auditoria de design que não dependiam de decisão (retomada do item 149): um bloco por item.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const css = (arquivo) => fs.readFileSync(path.resolve(__dirname, `../estilos/${arquivo}`), 'utf8');
const regra = (texto, seletor) => {
  const i = texto.indexOf(`${seletor} {`);
  expect(i, `regra ${seletor}`).toBeGreaterThanOrEqual(0);
  return texto.slice(i, texto.indexOf('}', i));
};

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('Feed: linha inteira clicável e espera da curtida com nome (F1, F3)', () => {
  it('o link do título cobre a linha inteira e as ações ficam por cima dele', () => {
    const telas = css('telas.css');
    expect(regra(telas, '.linha-post:has(.card-post__link)')).toMatch(/position: relative/);
    expect(regra(telas, '.linha-post .subtitulo.linha-post__titulo')).toMatch(/position: static/);
    expect(regra(telas, '.linha-post .card-post__link::after')).toMatch(/inset: 0/);
    expect(regra(telas, '.linha-post__acoes')).toMatch(/position: relative; z-index: 1/);
  });

  it('cada linha tem um link só para o post (o resto da linha é o alvo dele)', async () => {
    const { container } = abrir('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    for (const linha of container.querySelectorAll('.lista-feed__posts .linha-post')) {
      expect(linha.querySelectorAll('a.card-post__link')).toHaveLength(1);
    }
  });

  it('a espera mostra o coração e diz o que espera: "Espere 10 segundos para curtir de novo"', async () => {
    abrir('/feed');
    const espera = await screen.findByRole('img', { name: 'Espere 10 segundos para curtir de novo' }, ESPERA);
    expect(espera.getAttribute('title')).toBe('Espere 10 s para curtir de novo');
    expect(espera.textContent).toMatch(/10 s/);
    expect(espera.querySelectorAll('svg')).toHaveLength(2); // coração apagado + relógio do tempo
  });
});

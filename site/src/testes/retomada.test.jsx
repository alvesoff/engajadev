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
    expect(espera.querySelectorAll('svg')).toHaveLength(1); // o coração apagado (a ação que espera), não um relógio solto
  });
});

describe('Admin: sem aviso interno e com a barra "Revisar e aplicar" fixa (A1, A2)', () => {
  it('a tela não mostra "provisório" nem fala de Penpot; o aviso de dados fictícios fica no README', async () => {
    const { container } = abrir('/admin/regras');
    await screen.findByRole('heading', { level: 1, name: 'Regras do jogo' }, ESPERA);
    expect(container.querySelector('.alerta--provisorio')).toBeNull();
    expect(screen.queryByText(/provisório|penpot/i)).toBeNull();
    const readme = fs.readFileSync(path.resolve(__dirname, '../../README.md'), 'utf8');
    expect(readme).toMatch(/\/admin\/regras.*valores fictícios/);
  });

  it('a barra fica presa no pé da tela, acima do menu de baixo, e diz quantas mudanças há', async () => {
    const telas = css('telas.css');
    const barra = regra(telas, '.barra-aplicar');
    expect(barra).toMatch(/position: sticky/);
    expect(barra).toMatch(/bottom: calc\(var\(--barra-baixo\) \+ var\(--borda-segura\) \+ var\(--e-3\)\)/);
    expect(telas).toMatch(/html:has\(\.barra-aplicar\) \{ scroll-padding-bottom:/);
    abrir('/admin/regras');
    await screen.findByRole('heading', { level: 1, name: 'Regras do jogo' }, ESPERA);
    const barraEl = document.querySelector('.form-regras .barra-aplicar');
    expect(barraEl).toBeTruthy();
    const status = within(barraEl).getByRole('status');
    expect(status.textContent).toBe('Nenhuma mudança');
    const aplicar = within(barraEl).getByRole('button', { name: 'Revisar e aplicar' });
    expect(aplicar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Curtir um post'), { target: { value: '2' } });
    expect(status.textContent).toBe('1 mudança para revisar');
    expect(aplicar.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Comentar um post'), { target: { value: '99' } });
    expect(status.textContent).toBe('Um valor tem erro: corrija para aplicar');
    expect(aplicar.disabled).toBe(true);
    fireEvent.click(within(barraEl).getByRole('button', { name: 'Desfazer' }));
    expect(status.textContent).toBe('Nenhuma mudança');
  });
});

describe('Gaveta do post fala de pontos, igual à página inteira (D1)', () => {
  it('o campo e o botão da gaveta mostram o +3 do comentário; a página inteira segue com "+3 pts por comentário"', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.comentar-barra__campo').getAttribute('placeholder')).toBe('Comente e ganhe +3 pts');
    const botao = within(gaveta).getByRole('button', { name: /Comentar ?, vale 3 pts$/ }) // o jsdom põe espaço entre os spans; o navegador lê "Comentar, vale 3 pts";
    expect(botao.querySelector('.comentar-barra__pts').textContent).toBe('+3');
    cleanup();
    abrir('/p/build-monorepo');
    expect(await screen.findByText('+3 pts por comentário', {}, ESPERA)).toBeTruthy();
  });
});

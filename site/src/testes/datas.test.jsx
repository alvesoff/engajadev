// Datas dos exemplos: um "agora" só (dados.js), o mesmo dia na Carteira, no Placar e nas notificações.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { AGORA, diaCurto, diaDaSemana, fraseReset, segundosAteReset, tempoQueFalta, REGRAS, resetSemanal } from '../dados.js';

afterEach(cleanup);

const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );

describe('Um dia só nos dados de exemplo', () => {
  it('Carteira e Placar falam do mesmo dia, e o Placar zera na segunda', async () => {
    const c = abrir('/carteira');
    expect((await c.findAllByText(`Hoje · ${diaCurto(0)}`, { exact: false }, { timeout: 3000 })).length).toBeGreaterThan(0);
    cleanup();
    const p = abrir('/placar');
    expect((await p.findAllByText(fraseReset(), { exact: false }, { timeout: 3000 })).length).toBeGreaterThan(0);
    expect(fraseReset()).toContain(`Hoje, ${diaDaSemana(0)}`);
    expect(diaCurto(0).slice(0, 3)).toBe(diaDaSemana(0).slice(0, 3));
  });

  it('o reset semanal cai na segunda às 00:00 depois do "agora"', () => {
    const fim = new Date(AGORA.getTime() + segundosAteReset() * 1000);
    expect(REGRAS.periodo).toMatchObject({ inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 }); // igual ao backend
    expect(resetSemanal().dia).toBe('segunda');
    expect(fim.getDay()).toBe(1);
    expect(fim.getHours()).toBe(0);
    expect(fim.getMinutes()).toBe(0);
    expect(segundosAteReset()).toBeGreaterThan(0);
  });
});

describe('Quanto falta para a semana zerar', () => {
  it.each([
    [0, '0h 00min'],
    [9 * 60 + 5, '9h 05min'],
    [23 * 60 + 59, '23h 59min'],
    [24 * 60, '1 dia'],
    [25 * 60 + 40, '1 dia e 1h'],
    [48 * 60 + 59, '2 dias'],
    [109 * 60 + 32, '4 dias e 13h'],
  ])('%i minutos viram "%s"', (minutos, texto) => expect(tempoQueFalta(minutos)).toBe(texto));

  it('o selo do Placar usa esse texto', async () => {
    const { findByText } = abrir('/placar');
    expect((await findByText(/^\s*Zera em/, {}, { timeout: 3000 })).textContent).toContain(`Zera em ${tempoQueFalta(Math.floor(segundosAteReset() / 60))}`);
  });
});

describe('Ação ao lado do título', () => {
  it('no desktop a ação fica alinhada ao topo do bloco do título (regra única do cabeçalho)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.cabecalho-pagina \{ flex-direction: row; justify-content: space-between; align-items: flex-start; \}/);
    expect(css).not.toMatch(/\.cabecalho-pagina[^{]*\{[^}]*align-items: (flex-end|center)/);
  });
});

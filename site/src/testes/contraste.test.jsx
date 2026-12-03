// Contraste dos tokens: contornos de campo (objeto gráfico) precisam de no mínimo 3:1 sobre os fundos em que aparecem.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const tokens = fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8');

function valor(nome) {
  const m = tokens.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${nome} sem cor hexadecimal`);
  return m[1];
}

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('Contraste dos tokens', () => {
  it('a conta de contraste bate com a referência (preto sobre branco = 21:1)', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it.each([
    ['branco', 'superfícies (cards e campos)'],
    ['azul-50', 'fundo da página'],
    ['superficie-2', 'segmentado, abas e selo neutro'],
  ])('--borda-campo tem no mínimo 3:1 sobre --%s (%s)', (fundo) => {
    expect(contraste(valor('borda-campo'), valor(fundo))).toBeGreaterThanOrEqual(3);
  });
});

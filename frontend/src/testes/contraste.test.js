import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Lê os tokens da paleta 9 direto do CSS e confere o contraste (WCAG 2.1) dos pares usados na tela de entrar.
// Os testes rodam a partir da pasta frontend.
const css = readFileSync(resolve('src/tokens-paleta-9.css'), 'utf8');
const [claroCss, escuroCss] = css.split('@media (prefers-color-scheme: dark)');

function lerTokens(bloco, base = {}) {
  const t = { ...base };
  for (const [, nome, valor] of bloco.matchAll(/--p9-([\w-]+):\s*([^;]+);/g)) t[nome] = valor.trim();
  return t;
}

const hexParaRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function resolver(tokens, nome) {
  const v = tokens[nome];
  if (v.startsWith('#')) return hexParaRgb(v);
  const ref = v.match(/^var\(--p9-([\w-]+)\)$/);
  if (ref) return resolver(tokens, ref[1]);
  const mix = v.match(/^color-mix\(in srgb, var\(--p9-([\w-]+)\) (\d+)%, var\(--p9-([\w-]+)\)\)$/);
  if (mix) {
    const a = resolver(tokens, mix[1]);
    const b = resolver(tokens, mix[3]);
    const p = Number(mix[2]) / 100;
    return a.map((c, i) => Math.round(c * p + b[i] * (1 - p)));
  }
  throw new Error(`Não sei ler o token ${nome}: ${v}`);
}

function luminancia([r, g, b]) {
  const canal = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function contraste(tokens, a, b) {
  const [l1, l2] = [luminancia(resolver(tokens, a)), luminancia(resolver(tokens, b))].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const claro = lerTokens(claroCss);
const escuro = lerTokens(escuroCss, claro);

// [frente, fundo, mínimo]: 4,5 para texto; 3 para bordas de campo (componente de interface).
const PARES = [
  ['texto', 'fundo', 4.5],
  ['texto', 'superficie', 4.5],
  ['texto-suave', 'superficie', 4.5],
  ['texto-suave', 'fundo', 4.5],
  ['sobre-primaria', 'primaria', 4.5],
  ['sobre-primaria', 'primaria-forte', 4.5],
  ['sobre-painel', 'painel', 4.5],
  ['sobre-secundaria', 'secundaria', 4.5],
  ['destaque', 'superficie', 4.5],
  ['erro', 'superficie', 4.5],
  ['erro', 'erro-fundo', 4.5],
  ['primaria', 'superficie', 4.5],
  ['borda-campo', 'superficie', 3],
];

describe.each([
  ['claro', claro],
  ['escuro', escuro],
])('paleta 9, tema %s', (_tema, tokens) => {
  it.each(PARES)('%s sobre %s tem contraste de pelo menos %s:1', (frente, fundo, minimo) => {
    expect(contraste(tokens, frente, fundo)).toBeGreaterThanOrEqual(minimo);
  });
});

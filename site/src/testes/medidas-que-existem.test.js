// Uma medida usada num css e apagada de tokens.css não dá erro nenhum: o navegador ignora a linha e a letra muda de tamanho calada.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '..');
const arquivos = (pasta) => fs.readdirSync(pasta, { withFileTypes: true }).flatMap((x) => (x.name === 'testes' ? [] : x.isDirectory() ? arquivos(path.join(pasta, x.name)) : [path.join(pasta, x.name)]));
const ler = (f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const TODOS = arquivos(SRC);
const css = TODOS.filter((f) => f.endsWith('.css')).map((f) => [path.basename(f), ler(f)]);
const codigo = TODOS.filter((f) => /\.jsx?$/.test(f)).map(ler).join('\n');

// definida: num css (em tokens.css ou na própria regra) ou posta pela tela ('--v': valor)
const definidas = new Set([...css.flatMap(([, t]) => [...t.matchAll(/(--[\w-]+)\s*:/g)]), ...codigo.matchAll(/['"`](--[\w-]+)['"`]/g)].map((m) => m[1]));
const semDefinicao = (texto) => [...texto.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]).filter((nome) => !definidas.has(nome));

describe('Medidas que existem', () => {
  it('toda medida usada num css está definida', () => {
    expect(definidas.size).toBeGreaterThan(300); // a varredura achou as medidas (não passa por estar vazia)
    expect(css.flatMap(([arq, t]) => semDefinicao(t).map((nome) => `${nome} em ${arq}`))).toEqual([]);
  });

  it('toda medida usada no código das telas está definida', () => {
    expect(semDefinicao(codigo)).toEqual([]);
  });
});

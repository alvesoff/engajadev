// O que toda visita baixa antes de ver qualquer coisa (main.jsx e o que ele importa, sem os import()) fica pequeno: o que só as
// telas de dentro usam mora em arquivo à parte e não volta para cá por um import distraído.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '..');
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const ler = (rel) => semComentario(fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n'));
const juntar = (de, alvo) => path.posix.normalize(path.posix.join(path.posix.dirname(de), alvo));

/** Os arquivos que `inicio` traz junto: import e export ... from, nunca import(). */
function baixaJunto(inicio) {
  const vistos = new Set();
  const fila = [inicio];
  while (fila.length) {
    const arq = fila.pop();
    if (vistos.has(arq) || !/\.jsx?$/.test(arq)) continue;
    vistos.add(arq);
    for (const m of ler(arq).matchAll(/^(?:import|export)\s+(?:[\w\s{},*$]+?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)) fila.push(juntar(arq, m[1]));
  }
  return [...vistos];
}
const PRIMEIRA = baixaJunto('main.jsx');

describe('Primeira carga', () => {
  it('conhece os arquivos da entrada', () => {
    expect(PRIMEIRA).toEqual(expect.arrayContaining(['App.jsx', 'Abertura.jsx', 'paginas/Entrar.jsx', 'componentes/ui.jsx', 'componentes/Icone.jsx']));
    expect(PRIMEIRA).not.toContain('paginas/Feed.jsx');
  });

  it('não traz os componentes que só as telas de dentro usam', () => {
    expect(PRIMEIRA).not.toContain('componentes/ui-telas.jsx');
  });
});

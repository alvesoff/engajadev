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
const TODOS = fs.readdirSync(SRC, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.jsx?$/.test(f) && !f.startsWith('testes/'));
// Cada import('./...') do código é um arquivo que baixa sob demanda.
const SOB_DEMANDA = TODOS.flatMap((arq) => [...ler(arq).matchAll(/import\('(\.[^']+)'\)/g)].map((m) => juntar(arq, m[1]))).filter((f) => f.endsWith('.jsx'));

describe('Primeira carga', () => {
  it('conhece os arquivos da entrada', () => {
    expect(PRIMEIRA).toEqual(expect.arrayContaining(['App.jsx', 'Abertura.jsx', 'paginas/Entrar.jsx', 'componentes/ui.jsx', 'componentes/Icone.jsx']));
    expect(PRIMEIRA).not.toContain('paginas/Feed.jsx');
  });

  it('não traz os componentes que só as telas de dentro usam', () => {
    for (const arq of ['componentes/ui-telas.jsx', 'componentes/ModelosDePagina.jsx', 'componentes/ResultadoEntrada.jsx']) {
      expect(TODOS).toContain(arq);
      expect(PRIMEIRA).not.toContain(arq);
    }
  });

  it('não traz as contas e as frases que só as telas de dentro mostram', () => {
    expect(TODOS).toEqual(expect.arrayContaining(['contas-do-jogo.js', 'post-destaque.js']));
    for (const inicio of [PRIMEIRA, baixaJunto('fonte-api.js')]) {
      expect(inicio).not.toContain('contas-do-jogo.js');
      expect(inicio).not.toContain('post-destaque.js');
    }
  });
});

// Ícone sem desenho não quebra nada: vira o "info" calado. Por isso a conta é feita aqui, no código.
describe('Ícones: nenhum falta em tela nenhuma', async () => {
  const { CAMINHOS, FORMAS } = await import('../componentes/Icone.jsx');
  const nomes = () => [...Object.keys(CAMINHOS), ...Object.keys(FORMAS)];
  const daPrimeira = nomes(); // antes de os das telas entrarem
  await import('../componentes/icones-das-telas.js');
  const todos = nomes();
  const dasTelas = todos.filter((n) => !daPrimeira.includes(n));
  const DESENHOS = ['componentes/Icone.jsx', 'componentes/icones-das-telas.js'];
  const cita = (arq, lista) => lista.filter((n) => new RegExp(`['"\`]${n}['"\`]`).test(ler(arq).replace(/\bclass(?:Nam)?e="[^"]*"/g, ''))); // classe de CSS com o mesmo nome não é ícone
  const desenha = (arq) => arq.endsWith('.jsx') && !DESENHOS.includes(arq) && /from '[^']*\/(?:Icone|ui|ui-telas)\.jsx'/.test(ler(arq));

  it('os dois arquivos têm desenhos, e nenhum repetido', () => {
    expect(daPrimeira.length).toBeGreaterThan(10);
    expect(dasTelas.length).toBeGreaterThan(20);
    const escritos = DESENHOS.flatMap((arq) => [...ler(arq).matchAll(/^ {2}(?:'([\w-]+)'|(\w+)): \[?'M/gm)].map((m) => m[1] ?? m[2]));
    expect([...escritos].sort()).toEqual([...todos].sort());
  });

  it('todo nome de ícone escrito no código tem desenho', () => {
    const semDesenho = [];
    let conferidos = 0;
    for (const arq of TODOS) {
      const t = ler(arq).replace(/[!=]==?\s*'[^']*'/g, ''); // o que é comparado não é nome de ícone
      const trechos = [
        ...t.matchAll(/\bicone=("[^"]*"|\{[^}]*\})/g),
        ...t.matchAll(/<Icone\s[^>]*?\bnome=("[^"]*"|\{[^}]*\})/g),
        ...t.matchAll(/\bicone:\s*('[^']*'|[^,}\n]*\?[^,}\n]*)/g),
        ...t.matchAll(/const ICONE\w* = (\{[^}]*\})/g),
      ];
      for (const [, trecho] of trechos) {
        for (const m of trecho.matchAll(/['"]([\w-]+)['"]/g)) {
          conferidos += 1;
          if (!todos.includes(m[1])) semDesenho.push(`${arq}: ${m[1]}`);
        }
      }
    }
    expect(semDesenho).toEqual([]);
    expect(conferidos).toBeGreaterThan(80);
  });

  it('a primeira tela só usa ícones que já vêm com ela', () => {
    expect(PRIMEIRA).not.toContain('componentes/icones-das-telas.js');
    expect(PRIMEIRA.filter(desenha).flatMap((arq) => cita(arq, dasTelas).map((n) => `${arq}: ${n}`))).toEqual([]);
  });

  it.each(SOB_DEMANDA)('%s traz os ícones das telas de dentro se usa algum', (tela) => {
    const arquivos = baixaJunto(tela);
    // x.icone = o nome vem de uma lista ou dos dados (o prêmio, a linha do extrato): pode ser qualquer um
    const usa = arquivos.filter((arq) => !PRIMEIRA.includes(arq) && desenha(arq) && (cita(arq, dasTelas).length || /\.icone\b/.test(ler(arq))));
    if (usa.length) expect(arquivos, `${usa.join(', ')} usa ícone das telas`).toContain('componentes/icones-das-telas.js');
  });

  it('na primeira carga não fica ícone que só as telas de dentro usam', () => {
    const leves = SOB_DEMANDA.map(baixaJunto).filter((arquivos) => !arquivos.includes('componentes/icones-das-telas.js')).flat();
    const quem = [...new Set([...PRIMEIRA, ...leves])].filter(desenha);
    expect(daPrimeira.filter((n) => !quem.some((arq) => cita(arq, [n]).length))).toEqual([]);
  });
});

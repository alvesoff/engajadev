/**
 * Roda num processo à parte com --expose-gc (test/previas.test.js): as 8 vagas ocupadas por servidores que mandam os
 * cabeçalhos e param, ou que pingam um byte por vez, com o coletor de lixo rodando o tempo todo.
 * Imprime { demora, resultados, motivos, cheio, depois, abertas } para o teste conferir.
 */
import { createServer } from 'node:http';
import { setTimeout as esperar } from 'node:timers/promises';
import { criarPrevias } from '../src/previas.js';

const LIMITE = 5000;
let abertas = 0;
const srv = createServer((req, res) => {
  const id = new URL(new URL(req.url, 'http://x').searchParams.get('url')).searchParams.get('v');
  res.writeHead(200, { 'content-type': 'application/json' });
  if (id.startsWith('normal')) return res.end('{"title":"Voltou"}');
  abertas += 1;
  res.flushHeaders();
  const pingo = id.startsWith('pinga') ? setInterval(() => res.write(' '), 50) : null;
  res.on('close', () => {
    abertas -= 1;
    clearInterval(pingo);
  });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${srv.address().port}`;

const motivos = [];
const previas = criarPrevias({
  db: null,
  agora: Date.now,
  buscar: (endereco, opcoes) => {
    const u = new URL(endereco);
    return fetch(base + u.pathname + u.search, opcoes);
  },
  anotar: (_rede, resultado) => motivos.push(resultado),
});
const obter = (id, pessoa) => previas.obter({ url: `https://youtu.be/${id}`, rede: 'youtube' }, pessoa);

const coletor = setInterval(() => globalThis.gc(), 20);
const inicio = Date.now();
const buscas = Array.from({ length: 8 }, (_, n) => obter(`${n % 2 ? 'pinga' : 'parad'}00000${n}`, n));
await esperar(500);
const cheio = (await obter('normal00001', 90)) === null && motivos.shift() === 'cheio';
const resultados = await Promise.race([Promise.all(buscas), esperar(LIMITE + 500 - (Date.now() - inicio), 'presas')]);
const demora = Date.now() - inicio;
const depois = (await obter('normal00002', 91))?.titulo ?? null;
await esperar(200);
clearInterval(coletor);
console.log(JSON.stringify({ demora, resultados, motivos, cheio, depois, abertas }));
process.exit(0);

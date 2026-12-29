/** Semeia e mostra o EXPLAIN ANALYZE das consultas dadas (uma por argumento). node bench/explicar.js "SELECT ..." */
import { abrirBanco } from '../src/db.js';
import { semearCarga } from './semear-carga.js';
const db = await abrirBanco();
await semearCarga(db, { U: 5000, P: 50000, C: 200000, COM: 100000 });
for (const q of process.argv.slice(2)) {
  console.log('\n' + q);
  for (const l of await db.all(`EXPLAIN (ANALYZE, BUFFERS OFF) ${q}`)) console.log(l['QUERY PLAN']);
}
await db.fechar();

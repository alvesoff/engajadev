/**
 * Aplica as migrations que faltam e sai. Uso: npm run migrar (com DATABASE_URL no ambiente).
 * O servidor também aplica as que faltam ao subir; este comando serve para rodar antes, no deploy.
 */
import { abrirBanco } from './db.js';
import { migrar } from './migracoes.js';

const db = await abrirBanco({ url: process.env.DATABASE_URL || undefined, pasta: process.env.PGLITE_DIR || './data/pglite', migrar: false });
try {
  const aplicadas = await migrar(db);
  console.log(aplicadas.length ? `Migrations aplicadas: ${aplicadas.join(', ')}.` : 'O banco já está em dia.');
} catch (e) {
  console.error(`Não deu para aplicar as migrations: ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.fechar();
}

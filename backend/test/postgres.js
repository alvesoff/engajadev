/**
 * Bancos dos testes. Sem TESTE_POSTGRES_URL (o normal, `npm test`) cada banco é um PGlite na memória.
 * Com TESTE_POSTGRES_URL (o endereço de um servidor Postgres descartável, com um usuário que cria bancos) cada um é um
 * banco novo nesse servidor, apagado ao fechar. `npm run test:postgres` sobe esse servidor sozinho.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import './rapido.js';
import { abrirBanco as abrir } from '../src/db.js';

const SERVIDOR = process.env.TESTE_POSTGRES_URL || '';
export const POSTGRES_REAL = SERVIDOR !== '';

async function noServidor(sql) {
  const c = new pg.Client({ connectionString: SERVIDOR });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

/** Um banco vazio com endereço postgres:// (para o driver `pg` e para outros processos). Devolve { url, fechar }. */
export async function bancoComUrl() {
  if (POSTGRES_REAL) {
    const nome = `teste_${randomBytes(6).toString('hex')}`;
    await noServidor(`CREATE DATABASE ${nome}`);
    const url = new URL(SERVIDOR);
    url.pathname = `/${nome}`;
    return { url: url.href, fechar: () => noServidor(`DROP DATABASE ${nome} WITH (FORCE)`) };
  }
  const pglite = await PGlite.create();
  const srv = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1', maxConnections: 1 });
  await srv.start();
  return {
    url: `postgres://postgres@127.0.0.1:${srv.server.address().port}/postgres`,
    fechar: async () => {
      await srv.stop();
      await pglite.close();
    },
  };
}

/** O mesmo que abrirBanco do src/db.js, num banco vazio só do teste. */
export async function abrirBanco(opcoes = {}) {
  if (!POSTGRES_REAL || opcoes.url) return abrir(opcoes);
  const { url, fechar } = await bancoComUrl();
  try {
    const db = await abrir({ ...opcoes, url });
    const fecharPool = db.fechar;
    db.fechar = async () => {
      await fecharPool();
      await fechar();
    };
    return db;
  } catch (e) {
    await fechar();
    throw e;
  }
}

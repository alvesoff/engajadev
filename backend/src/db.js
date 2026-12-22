/**
 * Banco de dados: Postgres.
 *
 * - Com DATABASE_URL (produção, Render): conecta num Postgres de verdade pelo `pg`.
 * - Sem DATABASE_URL (desenvolvimento e testes): usa o PGlite, um Postgres completo que roda dentro do Node,
 *   sem nada para instalar. Guarda os dados em PGLITE_DIR (padrão ./data/pglite) ou só na memória.
 *
 * Todas as consultas passam por um objeto `Banco` com quatro métodos:
 *   get(sql, params)  -> a primeira linha (ou undefined)
 *   all(sql, params)  -> todas as linhas
 *   run(sql, params)  -> { changes, rows } (rows traz o RETURNING)
 *   transacao(fn)     -> roda fn(bancoDaTransacao) entre BEGIN e COMMIT; se fn lançar erro, ROLLBACK
 * No SQL, os parâmetros podem ser `?` (na ordem de um array) ou `@nome` (de um objeto). Eles viram $1, $2...
 */
import { mkdirSync } from 'node:fs';
import pg from 'pg';
import { migrar } from './migracoes.js';

// BIGINT (20) e NUMERIC (1700, resultado de SUM de BIGINT) voltam como número do JS.
// Os valores do EngajaDev (milissegundos e pontos) cabem com folga no inteiro seguro do JS.
const numero = (v) => (v === null ? null : Number(v));
const PARSERS = { 20: numero, 1700: numero };

const cacheSql = new Map();
/** Troca `?` e `@nome` por $1, $2... Devolve { texto, ordem } (ordem = nomes, ou null para `?`). */
function converter(sql) {
  let c = cacheSql.get(sql);
  if (c) return c;
  const nomes = [];
  let posicional = 0;
  // Texto entre aspas e comentários (--) ficam como estão: 'ana@exemplo.com' não vira parâmetro.
  const texto = sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\?|@([a-zA-Z_]\w*)/g, (m, nome) => {
    if (m !== '?' && !nome) return m;
    if (!nome) {
      posicional += 1;
      return `$${posicional}`;
    }
    let i = nomes.indexOf(nome);
    if (i < 0) i = nomes.push(nome) - 1;
    return `$${i + 1}`;
  });
  if (posicional && nomes.length) throw new Error('Use ? ou @nome na mesma consulta, não os dois.');
  c = { texto, ordem: nomes.length ? nomes : null };
  cacheSql.set(sql, c);
  return c;
}

function valores(ordem, params) {
  if (params === undefined) return [];
  if (!ordem) return Array.isArray(params) ? params : [params];
  return ordem.map((n) => {
    if (!(n in params)) throw new Error(`Falta o parâmetro @${n}.`);
    return params[n] ?? null;
  });
}

/** Monta um Banco em cima de uma função que roda uma consulta e devolve { rows, rowCount }. */
function criarBanco(executar, { transacao, fechar, exec }) {
  const consultar = async (sql, params) => {
    const { texto, ordem } = converter(sql);
    return executar(texto, valores(ordem, params));
  };
  return {
    async get(sql, params) {
      return (await consultar(sql, params)).rows[0];
    },
    async all(sql, params) {
      return (await consultar(sql, params)).rows;
    },
    async run(sql, params) {
      const r = await consultar(sql, params);
      return { changes: r.rowCount ?? 0, rows: r.rows };
    },
    exec,
    transacao,
    fechar,
  };
}

async function abrirPglite(pasta) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (pasta) mkdirSync(pasta, { recursive: true });
  const pgl = await PGlite.create(pasta ? { dataDir: pasta, parsers: PARSERS } : { parsers: PARSERS });
  const executar = (cliente) => async (texto, params) => {
    const r = await cliente.query(texto, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? 0 };
  };
  const banco = criarBanco(executar(pgl), {
    exec: (sql) => pgl.exec(sql),
    // O PGlite tem uma conexão só: a transação segura as outras consultas até terminar.
    transacao: (fn) =>
      pgl.transaction((cliente) => {
        const tx = criarBanco(executar(cliente), { exec: (sql) => cliente.exec(sql), transacao: (f) => f(tx), fechar: () => {} });
        return fn(tx);
      }),
    fechar: () => pgl.close(),
  });
  banco.pglite = pgl;
  return banco;
}

function abrirPg(url) {
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
    // Sem isso, banco fora do ar deixa o pedido esperando para sempre em vez de dar o erro amigável (500).
    connectionTimeoutMillis: 10_000,
    types: { getTypeParser: (oid, formato) => PARSERS[oid] ?? pg.types.getTypeParser(oid, formato) },
  });
  pool.on('error', (e) => console.error(`[banco] conexão perdida: ${e.message}`));
  const executar = (cliente) => (texto, params) => cliente.query(texto, params);
  const banco = criarBanco(executar(pool), {
    exec: (sql) => pool.query(sql),
    async transacao(fn) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const tx = criarBanco(executar(cliente), { exec: (sql) => cliente.query(sql), transacao: (f) => f(tx), fechar: () => {} });
        const r = await fn(tx);
        await cliente.query('COMMIT');
        return r;
      } catch (e) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        cliente.release();
      }
    },
    fechar: () => pool.end(),
  });
  return banco;
}

/**
 * Abre o banco e aplica as migrations que faltam.
 * @param {object} [opcoes]
 * @param {string} [opcoes.url] DATABASE_URL (postgres://...). Sem ela, usa o PGlite.
 * @param {string|null} [opcoes.pasta] pasta do PGlite; null = só na memória (testes)
 * @param {boolean} [opcoes.migrar] aplica as migrations ao abrir (padrão: sim)
 */
export async function abrirBanco({ url, pasta = null, migrar: aplicar = true } = {}) {
  const banco = url ? abrirPg(url) : await abrirPglite(pasta);
  if (aplicar) await migrar(banco);
  return banco;
}

/** Roda fn dentro de uma transação: ou grava tudo, ou nada. fn recebe o banco da transação. */
export function transacao(db, fn) {
  return db.transacao(fn);
}

/**
 * Trava as linhas das pessoas até o fim da transação, sempre na mesma ordem (do menor id para o maior),
 * para duas ações ao mesmo tempo não passarem juntas dos limites nem gastarem os mesmos pontos.
 *
 * NO KEY: segura as outras ações, mas não quem só confere que a pessoa existe (chave estrangeira). Com FOR UPDATE, a
 * virada da semana (placar_semana_montar trava o livro-razão e grava linhas que apontam para as pessoas) e uma curtida
 * (trava a pessoa e grava no livro-razão) esperariam uma pela outra, e o Postgres derrubaria uma das duas.
 */
export async function travarPessoas(tx, ...ids) {
  const unicos = [...new Set(ids.filter((id) => id != null).map(Number))].sort((a, b) => a - b);
  for (const id of unicos) await tx.get('SELECT id FROM usuarios WHERE id = ? FOR NO KEY UPDATE', [id]);
}

const TRANSITORIOS = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNRESET', '57P03', '08006', '08001']);
const ehTransitorio = (e) => TRANSITORIOS.has(e?.code) || /timeout exceeded when trying to connect|Connection terminated|the database system is (starting up|not yet accepting)/i.test(e?.message ?? '');

/**
 * Abre o banco esperando ele ficar pronto: no primeiro deploy (e quando o banco reinicia) a API pode subir antes do
 * Postgres aceitar conexão. Tenta de novo só para falha de conexão; erro de migration ou de senha sobe na hora.
 */
export async function abrirBancoComEspera(opcoes, { tentativas = 12, esperaMs = 5000, abrir = abrirBanco, avisar = console.warn, dormir = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 1; ; i++) {
    try {
      return await abrir(opcoes);
    } catch (e) {
      if (i >= tentativas || !ehTransitorio(e)) throw e;
      avisar(`[banco] ainda não aceita conexão (${e.code || e.message}); nova tentativa ${i}/${tentativas - 1} em ${esperaMs / 1000} s`);
      await dormir(esperaMs);
    }
  }
}

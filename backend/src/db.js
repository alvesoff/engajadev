/**
 * Banco de dados: Postgres.
 *
 * - Com DATABASE_URL (produção, Render): conecta num Postgres de verdade pelo `pg`.
 * - Sem DATABASE_URL (desenvolvimento e testes): usa o PGlite, um Postgres completo que roda dentro do Node,
 *   sem nada para instalar. Guarda os dados em PGLITE_DIR (padrão ./data/pglite) ou só na memória.
 *
 * Todas as consultas passam por um objeto `Banco`:
 *   get(sql, params)  -> a primeira linha (ou undefined)
 *   all(sql, params)  -> todas as linhas
 *   run(sql, params)  -> { changes, rows } (rows traz o RETURNING)
 *   encerrar(ms)      -> fecha as conexões; as que passarem de ms são derrubadas (saída do processo)
 *   transacao(fn, prazos) -> roda fn(bancoDaTransacao) entre BEGIN e COMMIT; se fn lançar erro, ROLLBACK
 * No SQL, os parâmetros podem ser `?` (na ordem de um array) ou `@nome` (de um objeto). Eles viram $1, $2...
 */
import { mkdirSync } from 'node:fs';
import pg from 'pg';
import { naoConectado } from './erros.js';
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
function criarBanco(executar, { transacao, fechar, encerrar, exec }) {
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
    encerrar,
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
    encerrar: () => pgl.close().then(() => true),
  });
  banco.pglite = pgl;
  return banco;
}

/** O banco não respondeu (fora do ar, reiniciando, sem conexão livre a tempo, ou além de um dos prazos abaixo): a API responde 503, não 500. */
const SEM_BANCO = new Set(['ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', '57P01', '57P02', '57P03', '53300', '55P03', '57014', '25P03', '08000', '08001', '08003', '08006']);
const MENSAGENS_SEM_BANCO = /timeout exceeded when trying to connect|Connection terminated|not queryable|Query read timeout/;
/** A consulta passou do prazo sem resposta: a conexão pode estar morta, e nada mais vai por ela. */
const semResposta = (e) => e?.message === 'Query read timeout';
export const semBanco = (e) => SEM_BANCO.has(e?.code) || (!e?.code && MENSAGENS_SEM_BANCO.test(e?.message ?? ''));

/** O Postgres desfez a transação por conflito com outra (deadlock ou serialização): rodar de novo resolve. */
const CONFLITO = new Set(['40P01', '40001']);
const TENTATIVAS = 4;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Prazos que o banco cobra de cada conexão, em ms: `trava` = espera por uma trava, `consulta` = duração de cada consulta,
 * `parada` = transação aberta sem mandar nada (passou, o banco encerra a conexão e solta as travas, mesmo que o processo não
 * responda mais). Uma transação pode trocar os dela. Só no Postgres de verdade: o PGlite tem uma conexão só.
 */
const PRAZOS = { trava: 'lock_timeout', consulta: 'statement_timeout', parada: 'idle_in_transaction_session_timeout' };
const TRAVA_MS = 5_000;
const CONSULTA_MS = 15_000;
const PARADA_MS = 15_000;
/** Quanto a API espera a mais que o banco: se ele responde, é ele quem cancela, e a conexão continua boa. */
const FOLGA_MS = 5_000;
/** Para o que precisa terminar mesmo demorando (excluir conta, refazer o placar): terceiro argumento de `transacao`. */
export const TRABALHO_LONGO = { trava: 60_000, consulta: 5 * 60_000 };

function abrirPg(url) {
  const consultaMs = Number(process.env.DATABASE_CONSULTA_MS) || CONSULTA_MS;
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
    // Sem prazo, um banco fora do ar deixaria os pedidos pendurados para sempre à espera de conexão.
    connectionTimeoutMillis: Number(process.env.DATABASE_ESPERA_MS) || 10_000,
    [PRAZOS.trava]: TRAVA_MS,
    [PRAZOS.consulta]: consultaMs,
    [PRAZOS.parada]: PARADA_MS,
    // O prazo do lado de cá: sem ele, uma conexão que a rede matou sem avisar deixaria o pedido pendurado para sempre.
    query_timeout: consultaMs + FOLGA_MS,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    types: { getTypeParser: (oid, formato) => PARSERS[oid] ?? pg.types.getTypeParser(oid, formato) },
  });
  pool.on('error', (e) => console.error(`[banco] conexão perdida: ${e.message}`));
  // As conexões abertas agora, até a última palavra delas: o pool dá a dele por fechada antes de o banco saber.
  const abertas = new Set();
  pool.on('connect', (cliente) => {
    abertas.add(cliente);
    cliente.once('end', () => abertas.delete(cliente));
  });
  async function fechouTudo(ms) {
    for (const fim = Date.now() + ms; abertas.size; await esperar(20)) if (Date.now() >= fim) return false;
    return true;
  }
  /**
   * Fecha as conexões e confere que fecharam. A que passar do prazo está presa numa consulta ou numa trava, e continuaria
   * no banco depois de este processo sair, segurando o que segurava: pede ao próprio banco para encerrá-la.
   * Devolve se todas fecharam por conta própria.
   */
  async function encerrar(prazoMs = 2_000) {
    pool.end().catch(() => {}); // já encerrado
    if (await fechouTudo(prazoMs)) return true;
    const pids = [...abertas].map((c) => c.processID).filter(Boolean);
    const chefe = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2_000, query_timeout: 2_000 });
    chefe.on('error', () => {});
    try {
      await chefe.connect();
      await chefe.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid = ANY($1::int[]) AND usename = current_user AND datname = current_database()', [pids]);
      await fechouTudo(1_000);
    } catch (e) {
      console.error(`[banco] ${pids.length} conexões não puderam ser encerradas (${e.code ?? 'sem resposta'})`);
    } finally {
      chefe.end().catch(() => {});
    }
    return false;
  }
  async function umaVez(fn, prazos = {}) {
    const cliente = await pool.connect();
    // Fora da fila do pool ninguém escuta o erro desta conexão: sem isto, o banco derrubar a conexão no meio de uma
    // transação derrubaria a API inteira. A consulta em andamento falha e o erro segue por ela.
    let quebrada = null;
    const aoQuebrar = (e) => {
      quebrada = e;
    };
    cliente.on('error', aoQuebrar);
    try {
      const trocados = Object.entries(prazos).map(([nome, ms]) => `SET LOCAL ${PRAZOS[nome]} = ${Number(ms)}`);
      await cliente.query(['BEGIN', ...trocados].join('; '));
      const consultar = (text, values) => cliente.query({ text, values, query_timeout: (prazos.consulta ?? consultaMs) + FOLGA_MS });
      const tx = criarBanco(consultar, { exec: (sql) => consultar(sql), transacao: (f) => f(tx), fechar: () => {} });
      const r = await fn(tx);
      await consultar('COMMIT');
      return r;
    } catch (e) {
      if (semResposta(e)) quebrada = e;
      else await cliente.query('ROLLBACK').catch((falha) => {
        quebrada ??= falha;
      });
      throw e;
    } finally {
      cliente.release(quebrada ?? undefined); // conexão quebrada não volta para o pool
      cliente.removeListener('error', aoQuebrar);
    }
  }
  const banco = criarBanco((texto, params) => pool.query(texto, params), {
    exec: (sql) => pool.query(sql),
    // fn pode rodar mais de uma vez (conflito com outra transação): dentro dela, só consultas ao banco.
    async transacao(fn, prazos) {
      for (let tentativa = 1; ; tentativa += 1) {
        try {
          return await umaVez(fn, prazos);
        } catch (e) {
          if (!CONFLITO.has(e?.code) || tentativa >= TENTATIVAS) throw e;
          await esperar(Math.random() * 50 * tentativa);
        }
      }
    },
    fechar: () => pool.end(),
    encerrar,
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
  if (aplicar) {
    try {
      await migrar(banco);
    } catch (e) {
      await banco.fechar().catch(() => {}); // quem tentar de novo abre outro
      throw e;
    }
  }
  return banco;
}

/** Roda fn dentro de uma transação: ou grava tudo, ou nada. fn recebe o banco da transação. */
export function transacao(db, fn, prazos) {
  return db.transacao(fn, prazos);
}

/**
 * Trava as linhas das pessoas até o fim da transação, sempre na mesma ordem (do menor id para o maior),
 * para duas ações ao mesmo tempo não passarem juntas dos limites nem gastarem os mesmos pontos.
 *
 * NO KEY: segura outra ação da mesma pessoa, mas deixa passar quem só confere que ela existe (toda linha nova que
 * aponta para a pessoa faz isso). Com FOR UPDATE, remontar o placar da semana ou remover um post esperava por quem
 * curtia, que esperava de volta: deadlock e erro 500.
 *
 * Toda transação que mexe em post, curtida, comentário ou lançamento trava as pessoas ANTES de tudo.
 */
export async function travarPessoas(tx, ...ids) {
  const unicos = [...new Set(ids.filter((id) => id != null).map(Number))].sort((a, b) => a - b);
  const travadas = [];
  for (const id of unicos) travadas.push(await tx.get('SELECT id, excluido_em FROM usuarios WHERE id = ? FOR NO KEY UPDATE', [id]));
  return travadas.filter(Boolean);
}

/**
 * Trava quem está agindo (e as outras pessoas da ação) e confere que a conta dela ainda existe: o pedido pode ter começado
 * antes de a conta ser excluída, e nada mais pode ser gravado nela.
 */
export async function travarQuemAge(tx, usuarioId, ...outras) {
  const eu = (await travarPessoas(tx, usuarioId, ...outras)).find((p) => p.id === Number(usuarioId));
  if (!eu || eu.excluido_em) throw naoConectado();
}

/**
 * Roda fn esperando o banco ficar pronto: no primeiro deploy (e quando o banco reinicia) a API pode subir antes do
 * Postgres aceitar conexão. Tenta de novo só para falha de conexão; erro de migration ou de senha sobe na hora.
 */
export async function esperarBanco(fn, { tentativas = 12, esperaMs = 5000, avisar = console.warn, dormir = esperar } = {}) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tentativas || !semBanco(e)) throw e;
      avisar(`[banco] ainda não aceita conexão (${e.code || 'sem resposta'}); nova tentativa ${i}/${tentativas - 1} em ${esperaMs / 1000} s`);
      await dormir(esperaMs);
    }
  }
}

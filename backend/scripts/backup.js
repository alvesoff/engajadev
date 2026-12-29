// Backup do Postgres do EngajaDev com o pg_dump, lendo o endereço do banco da variável DATABASE_URL.
// Uso:  DATABASE_URL='<endereço EXTERNO do banco, no painel da Render>' node scripts/backup.js [pasta] [--sem-previas]
//       (ou: npm run backup)
// A pasta padrão é ./backups (fora do git). Sai `engajadev-AAAAMMDD-HHMMSS.dump`, no formato custom do pg_dump.
// --sem-previas, para a cópia do dia a dia: vão as tabelas da prévia do link, mas vazias. Sem a opção, vai tudo.
// Na mesma pasta atualiza o excluidas.json, a lista das contas excluídas que o scripts/repetir-exclusoes.js usa depois de restaurar.
// O endereço do banco é um segredo: nunca é mostrado, e a senha vai ao pg_dump por PGPASSWORD, nunca na linha de comando.
// Sem o pg_dump no PATH o script não faz nada e mostra o passo a passo do backup pela Render.
import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync, statSync, chmodSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { juntarNaLista, NOME_DA_LISTA } from './lista-de-excluidas.js';

export const SEM_PG_DUMP = `Não achei o pg_dump neste computador. Duas saídas:
  1. Instale o cliente do Postgres (postgresql-client, versão igual ou mais nova que a do banco) e rode este script de novo; ou
  2. Faça o backup pela Render (sem instalar nada): painel > engajadev-banco > Recovery > Export (ou Backups, no plano pago) >
     "Create export" e baixe o arquivo quando ficar pronto. No banco grátis não há essa opção: use a saída 1.
Passo a passo completo em docs/operacao.md, seção "Backup e restauração".`;

/**
 * Só o que a rede do link informa (src/previas.js): nada enviado por pessoa. Depois de restaurar, a API busca de novo, aos
 * poucos, a prévia dos posts que alguém abrir. A foto de perfil não entra aqui: ela só existe no banco.
 */
export const TABELAS_DA_PREVIA = ['previas', 'previa_imagens'];

/** Separa o DATABASE_URL nas variáveis PG* do pg_dump. Nunca devolve nem escreve o endereço inteiro. */
export function ambienteDoUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new Error('O DATABASE_URL não é um endereço válido (postgres://usuario:senha@servidor:porta/banco).');
  }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new Error('O DATABASE_URL precisa começar com postgres:// ou postgresql://.');
  if (!u.hostname) throw new Error('O DATABASE_URL não tem o endereço do servidor.');
  const env = { PGHOST: u.hostname };
  if (u.port) env.PGPORT = u.port;
  if (u.username) env.PGUSER = decodeURIComponent(u.username);
  if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
  const banco = decodeURIComponent(u.pathname.replace(/^\//, ''));
  if (banco) env.PGDATABASE = banco;
  const ssl = u.searchParams.get('sslmode');
  if (ssl) env.PGSSLMODE = ssl;
  return env;
}

export function nomeDoArquivo(data = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `engajadev-${data.getUTCFullYear()}${p(data.getUTCMonth() + 1)}${p(data.getUTCDate())}-${p(data.getUTCHours())}${p(data.getUTCMinutes())}${p(data.getUTCSeconds())}.dump`;
}

export function temComando(cmd, env) {
  return !spawnSync(cmd, ['--version'], { env, stdio: 'ignore' }).error;
}

/** O ambiente dos programas do Postgres: sem o DATABASE_URL, com as PG* e com mensagens sem acento (no Windows sairiam ilegíveis). */
export function ambientePg(env, pg) {
  const { DATABASE_URL: _segredo, ...base } = env;
  return { ...base, ...pg, LC_ALL: 'C', LC_MESSAGES: 'C' };
}

/** O erro de um programa do Postgres. Não traz o endereço, mas por garantia tira a senha se ela aparecer. */
export function erroDoComando(r, pg) {
  return String(r.stderr || r.error?.message || '').split(pg.PGPASSWORD || '\u0000').join('***').trim() || 'sem mensagem';
}

/** Uma consulta pelo psql, sem ler o psqlrc de quem roda. */
export function consultar(ambiente, sql) {
  return spawnSync('psql', ['--no-psqlrc', '--tuples-only', '--no-align', '--set', 'ON_ERROR_STOP=1', '--command', sql], { env: ambiente, encoding: 'utf8', maxBuffer: 1 << 26 });
}

/** Quantas contas, posts, curtidas etc. há no banco, numa linha, para comparar antes e depois. null se não der para contar. */
export function resumoDoBanco(ambiente) {
  // Só ASCII no SQL: no Windows o psql recebe os argumentos em outra codificação.
  const r = consultar(ambiente, `SELECT (SELECT count(*) FROM usuarios), (SELECT count(*) FROM posts),
    (SELECT count(*) FROM curtidas WHERE ativa = 1), (SELECT count(*) FROM comentarios),
    (SELECT coalesce(sum(total), 0) FROM placar_geral), (SELECT coalesce(max(versao), 0) FROM migracoes)`);
  if (r.status !== 0) return null;
  const [contas, posts, curtidas, comentarios, pontos, migration] = r.stdout.trim().split('|');
  return `${contas} contas, ${posts} posts, ${curtidas} curtidas, ${comentarios} comentários, ${pontos} pontos no placar geral, migration ${migration}`;
}

/**
 * Junta à lista da pasta as contas que o banco marca como excluídas: só o número e as datas, nada pessoal.
 * Se a lista não puder ser atualizada, o comando termina com erro: sem ela, restaurar traria de volta quem excluiu a conta.
 */
function guardarExcluidas({ env, ambiente, pg, pasta, agora }) {
  const falha = (porque) => ({ codigo: 1, mensagem: `ATENÇÃO: a lista de contas excluídas (${NOME_DA_LISTA}) não foi atualizada: ${porque}` });
  if (!temComando('psql', env)) return falha('não achei o psql neste computador. Ele vem com o cliente do Postgres.');
  // to_jsonb: um banco de antes da migration 9 não tem a coluna excluido_em, e aí ninguém está marcado.
  const r = consultar(ambiente, `SELECT json_build_object('id', id, 'criado_em', criado_em, 'excluido_em', (to_jsonb(u)->>'excluido_em')::bigint)
    FROM usuarios u WHERE to_jsonb(u)->>'excluido_em' IS NOT NULL`);
  if (r.status !== 0) return falha(erroDoComando(r, pg));
  const lista = join(pasta, NOME_DA_LISTA);
  try {
    const n = juntarNaLista(lista, r.stdout.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)), agora.getTime());
    return { codigo: 0, mensagem: `Contas excluídas na lista: ${n} (${lista}). Guarde a lista junto das cópias: ela não tem nome nem e-mail.` };
  } catch (e) {
    return falha(e.message);
  }
}

/** Roda o backup. Devolve { codigo, mensagem } (0 = ok) e nunca inclui o DATABASE_URL na mensagem. */
export function fazerBackup({ env = process.env, pasta = 'backups', agora = new Date(), semPrevias = false } = {}) {
  const url = env.DATABASE_URL;
  if (!url) return { codigo: 1, mensagem: 'Falta o DATABASE_URL (o endereço EXTERNO do banco, no painel da Render > engajadev-banco > Connections).' };
  let pg;
  try {
    pg = ambienteDoUrl(url);
  } catch (e) {
    return { codigo: 1, mensagem: e.message };
  }
  if (!temComando('pg_dump', env)) return { codigo: 1, mensagem: SEM_PG_DUMP };

  const ambiente = ambientePg(env, pg);
  mkdirSync(pasta, { recursive: true });
  const copia = gerarCopia({ env, ambiente, pg, pasta, agora, semPrevias });
  // Depois da cópia, para quem excluiu a conta enquanto ela era feita entrar na lista. E mesmo que a cópia falhe: num banco
  // estragado, a lista ainda pode sair.
  const lista = guardarExcluidas({ env, ambiente, pg, pasta, agora });
  return { codigo: copia.codigo || lista.codigo, mensagem: `${copia.mensagem}\n${lista.mensagem}` };
}

function gerarCopia({ env, ambiente, pg, pasta, agora, semPrevias }) {
  const arquivo = join(pasta, nomeDoArquivo(agora));
  const parcial = `${arquivo}.parcial`;
  try {
    // --no-owner/--no-privileges: o arquivo restaura em qualquer banco, sem depender do usuário da Render.
    const semDados = semPrevias ? TABELAS_DA_PREVIA.map((t) => `--exclude-table-data=public.${t}`) : [];
    const dump = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', ...semDados, '--file', parcial], { env: ambiente, encoding: 'utf8' });
    if (dump.status !== 0) {
      return { codigo: 1, mensagem: `O pg_dump falhou: ${erroDoComando(dump, pg)}` };
    }
    // Backup que não abre não serve: confere a lista de tabelas se o pg_restore existir.
    if (temComando('pg_restore', env)) {
      const lista = spawnSync('pg_restore', ['--list', parcial], { env: ambiente, stdio: 'ignore' });
      if (lista.status !== 0) return { codigo: 1, mensagem: 'O arquivo gerado não abre no pg_restore; não foi guardado.' };
    }
    renameSync(parcial, arquivo);
    try { chmodSync(arquivo, 0o600); } catch { /* Windows */ }
    const resumo = temComando('psql', env) ? resumoDoBanco(ambiente) : null;
    const contagem = resumo ? `\nNo banco: ${resumo}. Anote esta linha junto do arquivo: ela serve para conferir a restauração.` : '';
    return { codigo: 0, mensagem: `Backup pronto: ${arquivo} (${statSync(arquivo).size} bytes). Guarde uma cópia fora deste computador; o arquivo tem dados das contas.${semPrevias ? '\nSem as prévias dos links: depois de restaurar, a API busca de novo.' : ''}${contagem}` };
  } finally {
    if (existsSync(parcial)) rmSync(parcial, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const errada = args.find((a) => a.startsWith('-') && a !== '--sem-previas');
  if (errada) {
    console.error(`Não conheço a opção ${errada}. Uso: node scripts/backup.js [pasta] [--sem-previas]`);
    process.exit(2);
  }
  const r = fazerBackup({ pasta: args.find((a) => !a.startsWith('-')) ?? 'backups', semPrevias: args.includes('--sem-previas') });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exit(r.codigo);
}

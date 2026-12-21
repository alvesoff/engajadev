// Backup do Postgres do EngajaDev com o pg_dump, lendo o endereço do banco da variável DATABASE_URL.
// Uso:  DATABASE_URL='<endereço EXTERNO do banco, no painel da Render>' node scripts/backup.js [pasta]
//       (ou: npm run backup)
// A pasta padrão é ./backups (fora do git). Sai `engajadev-AAAAMMDD-HHMMSS.dump`, no formato custom do pg_dump.
// O endereço do banco é um segredo: nunca é mostrado, e a senha vai ao pg_dump por PGPASSWORD, nunca na linha de comando.
// Sem o pg_dump no PATH o script não faz nada e mostra o passo a passo do backup pela Render.
import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync, statSync, chmodSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SEM_PG_DUMP = `Não achei o pg_dump neste computador. Duas saídas:
  1. Instale o cliente do Postgres (postgresql-client, versão igual ou mais nova que a do banco) e rode este script de novo; ou
  2. Faça o backup pela Render (sem instalar nada): painel > engajadev-banco > Recovery > Export (ou Backups, no plano pago) >
     "Create export" e baixe o arquivo quando ficar pronto. No banco grátis não há essa opção: use a saída 1.
Passo a passo completo em docs/deploy.md, seção "Backup do banco".`;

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

function temComando(cmd, env) {
  return !spawnSync(cmd, ['--version'], { env, stdio: 'ignore' }).error;
}

/** Roda o backup. Devolve { codigo, mensagem } (0 = ok) e nunca inclui o DATABASE_URL na mensagem. */
export function fazerBackup({ env = process.env, pasta = 'backups', agora = new Date() } = {}) {
  const url = env.DATABASE_URL;
  if (!url) return { codigo: 1, mensagem: 'Falta o DATABASE_URL (o endereço EXTERNO do banco, no painel da Render > engajadev-banco > Connections).' };
  let pg;
  try {
    pg = ambienteDoUrl(url);
  } catch (e) {
    return { codigo: 1, mensagem: e.message };
  }
  if (!temComando('pg_dump', env)) return { codigo: 1, mensagem: SEM_PG_DUMP };

  const { DATABASE_URL: _segredo, ...base } = env;
  const ambiente = { ...base, ...pg };
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, nomeDoArquivo(agora));
  const parcial = `${arquivo}.parcial`;
  try {
    // --no-owner/--no-privileges: o arquivo restaura em qualquer banco, sem depender do usuário da Render.
    const dump = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', '--file', parcial], { env: ambiente, encoding: 'utf8' });
    if (dump.status !== 0) {
      // O stderr do pg_dump não traz o endereço, mas por garantia tira a senha se ela aparecer.
      const msg = String(dump.stderr || dump.error?.message || '').split(pg.PGPASSWORD ?? '\u0000').join('***').trim();
      return { codigo: 1, mensagem: `O pg_dump falhou: ${msg || 'sem mensagem'}` };
    }
    // Backup que não abre não serve: confere a lista de tabelas se o pg_restore existir.
    if (temComando('pg_restore', env)) {
      const lista = spawnSync('pg_restore', ['--list', parcial], { env: ambiente, stdio: 'ignore' });
      if (lista.status !== 0) return { codigo: 1, mensagem: 'O arquivo gerado não abre no pg_restore; não foi guardado.' };
    }
    renameSync(parcial, arquivo);
    try { chmodSync(arquivo, 0o600); } catch { /* Windows */ }
    return { codigo: 0, mensagem: `Backup pronto: ${arquivo} (${statSync(arquivo).size} bytes). Guarde uma cópia fora deste computador; o arquivo tem dados das contas.` };
  } finally {
    if (existsSync(parcial)) rmSync(parcial, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = fazerBackup({ pasta: process.argv[2] ?? 'backups' });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exit(r.codigo);
}

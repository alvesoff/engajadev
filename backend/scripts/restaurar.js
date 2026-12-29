// Restaura um backup (.dump do scripts/backup.js) num Postgres e mostra o que ficou no banco, para conferir.
// Uso:  DATABASE_URL='<endereço do banco de DESTINO>' node scripts/restaurar.js backups/engajadev-AAAAMMDD-HHMMSS.dump [--confirmar]
// Sem --confirmar só mostra o que há no destino e não muda nada.
// Com --confirmar troca as tabelas do destino pelas do backup, numa transação só: se algo falhar, o destino fica como estava.
// O endereço do banco é um segredo: nunca é mostrado, e a senha vai por PGPASSWORD, nunca na linha de comando.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ambienteDoUrl, ambientePg, consultar, erroDoComando, resumoDoBanco, temComando } from './backup.js';

/** Roda a restauração. Devolve { codigo, mensagem } (0 = ok) e nunca inclui o DATABASE_URL na mensagem. */
export function restaurar({ env = process.env, arquivo, confirmar = false } = {}) {
  const falha = (mensagem) => ({ codigo: 1, mensagem });
  if (!arquivo || !existsSync(arquivo)) return falha('Diga qual backup restaurar: node scripts/restaurar.js backups/engajadev-AAAAMMDD-HHMMSS.dump');
  if (!env.DATABASE_URL) return falha('Falta o DATABASE_URL do banco de DESTINO.');
  let pg;
  try {
    pg = ambienteDoUrl(env.DATABASE_URL);
  } catch (e) {
    return falha(e.message);
  }
  if (!pg.PGDATABASE) return falha('O DATABASE_URL não diz o nome do banco de destino (a parte depois da última barra).');
  for (const cmd of ['pg_restore', 'psql']) {
    if (!temComando(cmd, env)) return falha(`Não achei o ${cmd} neste computador. Instale o cliente do Postgres (postgresql-client).`);
  }
  const ambiente = ambientePg(env, pg);

  const lista = spawnSync('pg_restore', ['--list', arquivo], { env: ambiente, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (lista.status !== 0) return falha(`O arquivo não abre como backup do Postgres: ${erroDoComando(lista, pg)}`);
  const noBackup = new Set([...lista.stdout.matchAll(/^\d+; \d+ \d+ TABLE public (\S+)/gm)].map((m) => m[1]));

  const destino = consultar(ambiente, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1");
  if (destino.status !== 0) return falha(`Não deu para abrir o banco de destino: ${erroDoComando(destino, pg)}`);
  const noDestino = destino.stdout.split(/\r?\n/).filter(Boolean);
  const sobrando = noDestino.filter((t) => !noBackup.has(t));
  if (sobrando.length) {
    return falha(`Nada foi mudado. O destino tem tabelas que o backup não tem (${sobrando.join(', ')}): ele é mais novo que o backup, ou não é o banco do EngajaDev. Restaure num banco novo e vazio.`);
  }
  if (!confirmar) {
    const atual = noDestino.length ? `tem hoje: ${resumoDoBanco(ambiente) ?? noDestino.join(', ')}` : 'está vazio';
    return falha(`Nada foi mudado. O banco de destino ${atual}.\nPara trocar tudo pelo que está no backup, rode de novo com --confirmar no fim.`);
  }

  // O --dbname leva só o nome do banco: sem ele o pg_restore não conecta. O resto do endereço vai pelas variáveis PG*.
  const r = spawnSync(
    'pg_restore',
    ['--clean', '--if-exists', '--no-owner', '--no-privileges', '--single-transaction', '--exit-on-error', '--dbname', pg.PGDATABASE, arquivo],
    { env: ambiente, encoding: 'utf8' },
  );
  if (r.status !== 0) return falha(`A restauração falhou e o destino ficou como estava: ${erroDoComando(r, pg)}`);
  const resumo = resumoDoBanco(ambiente);
  if (!resumo) return falha('O backup foi restaurado, mas não deu para contar os dados. Este arquivo é mesmo do EngajaDev?');
  return { codigo: 0, mensagem: `Backup restaurado. O banco agora tem: ${resumo}.\nCompare com a linha "No banco:" que apareceu ao gerar o backup.\nFalta um passo: quem excluiu a conta depois desta cópia voltou com ela. Antes de religar a API, rode: node scripts/repetir-exclusoes.js` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const r = restaurar({ arquivo: args.find((a) => !a.startsWith('--')), confirmar: args.includes('--confirmar') });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exit(r.codigo);
}

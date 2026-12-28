// Depois de restaurar uma cópia, exclui de novo as contas que tinham sido excluídas depois dela (elas voltam inteiras com a cópia).
// Uso:  DATABASE_URL='<endereço do banco restaurado>' node scripts/repetir-exclusoes.js [lista]              só mostra
//       DATABASE_URL='<endereço do banco restaurado>' node scripts/repetir-exclusoes.js [lista] --confirmar  exclui de verdade
// A lista padrão é backups/excluidas.json, que o scripts/backup.js atualiza a cada cópia.
// Se o banco parecer o de produção, só roda com --producao junto.
// Usa a mesma função do botão "Excluir conta", numa transação só: se algo falhar, nada muda. Não manda e-mail.
// Nunca mostra o endereço do banco, a senha nem dado das contas, só o número delas. Detalhes em docs/operacao.md.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { abrirBanco, semBanco, transacao } from '../src/db.js';
import { MIGRACOES } from '../src/migracoes.js';
import { limparTexto } from '../src/registro.js';
import { excluirConta } from '../src/rotas/conta.js';
import { ambienteDoUrl } from './backup.js';
import { chave, lerLista, NOME_DA_LISTA } from './lista-de-excluidas.js';

const USO = `Uso: DATABASE_URL='<endereço do banco restaurado>' node scripts/repetir-exclusoes.js [lista] [--confirmar] [--producao]
  lista        o arquivo ${NOME_DA_LISTA} (padrão: backups/${NOME_DA_LISTA})
  --confirmar  exclui de verdade; sem ele, só mostra
  --producao   confirma que o banco é mesmo o de produção`;

const NOME_EM_PRODUCAO = 'engajadev'; // databaseName do render.yaml

/** O servidor e o banco em que o driver vai mesmo conectar (ele aceita ?host= no endereço e as variáveis PG*). */
const destinoDoUrl = (url) => new pg.Client({ connectionString: url });

/**
 * Parece o banco de produção? Tudo que não está neste computador parece. O nome do banco da Render também, mesmo em
 * localhost: pode ser um túnel até ela.
 */
export function pareceProducao(url) {
  const { host, database } = destinoDoUrl(url);
  const local = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?)$/i.test(host) || host.startsWith('/');
  return !local || String(database).toLowerCase() === NOME_EM_PRODUCAO;
}

/** O motivo da falha, sem nenhum pedaço do endereço do banco. */
function motivo(e, url) {
  if (semBanco(e)) return `o banco não respondeu (${e.code ?? 'sem conexão'})`;
  if (e?.code === '28P01' || e?.code === '28000') return 'o banco recusou o usuário ou a senha';
  if (e?.code === '3D000') return 'não existe banco com o nome que está no DATABASE_URL';
  const { host, user, database, password } = destinoDoUrl(url);
  let texto = String(e?.message || e?.code || 'sem mensagem');
  for (const pedaco of [password, host, user, database]) if (pedaco) texto = texto.split(pedaco).join('[removido]');
  return limparTexto(texto);
}

/**
 * Exclui de novo (confirmar: true) ou só aponta as contas da lista que estão ativas no banco.
 * Devolve { contas, jaExcluidas, foraDoBanco, naListaDeAdmins, semAdmin }: os números das contas, quantas da lista já estavam
 * excluídas, quantas não existem neste banco, quais das contas têm o e-mail em ADMIN_EMAILS (pelo que a API leu por último) e
 * se o site ficou sem ninguém na administração.
 */
export async function repetirExclusoes(db, lista, { confirmar = false } = {}) {
  return transacao(db, async (tx) => {
    // Só mostrando, o próprio Postgres recusa qualquer escrita.
    if (!confirmar) await tx.exec('SET TRANSACTION READ ONLY');
    // Código e banco na mesma versão: senão a exclusão poderia deixar para trás dados de uma tabela que um dos dois não conhece.
    const { tabela } = await tx.get("SELECT to_regclass('migracoes')::text AS tabela");
    if (!tabela) throw new Error('este banco não é o do EngajaDev, ou a cópia ainda não foi restaurada nele');
    const noBanco = new Set((await tx.all('SELECT versao FROM migracoes')).map((m) => m.versao));
    if (MIGRACOES.some((m) => !noBanco.has(m.versao))) throw new Error('a cópia é de uma versão antiga do banco. Rode "npm run migrar" com o mesmo DATABASE_URL e tente de novo');
    if (noBanco.size > MIGRACOES.length) throw new Error('o banco é mais novo que este código. Atualize o repositório e tente de novo');

    const linhas = await tx.all(
      `SELECT id, criado_em, excluido_em, senha_hash, lower(email) AS email FROM usuarios WHERE id = ANY(@ids::int[]) ORDER BY id${confirmar ? ' FOR NO KEY UPDATE' : ''}`,
      { ids: lista.map((c) => c.id) },
    );
    const naLista = new Map(lista.map((c) => [chave(c), c]));
    const daLista = linhas.filter((u) => naLista.has(chave(u)));
    const ativas = daLista.filter((u) => u.excluido_em === null);
    const vistos = new Set((await tx.all('SELECT email FROM admin_emails_vistos')).map((v) => v.email));
    const naListaDeAdmins = ativas.filter((u) => vistos.has(u.email));
    const admins = async () => (await tx.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n;
    const adminsAntes = await admins();
    if (confirmar) {
      // No site, este e-mail vira um resumo feito com o PROXY_SEGREDO. Aqui ele só sai, para o segredo não precisar vir para este
      // computador: o relatório manda tirar o e-mail de ADMIN_EMAILS, e sem ele na lista a API apagaria o resumo de todo jeito.
      for (const u of naListaDeAdmins) await tx.run('DELETE FROM admin_emails_vistos WHERE email = ?', [u.email]);
      // Com a data da primeira exclusão, e não a de hoje. Sem ehAdmin: a pessoa já passou pela trava do único admin quando excluiu no site.
      for (const u of ativas) await excluirConta({ db: tx, agora: () => naLista.get(chave(u)).excluido_em }, u);
    }
    return {
      contas: ativas.map((u) => u.id),
      jaExcluidas: daLista.length - ativas.length,
      foraDoBanco: lista.length - daLista.length,
      naListaDeAdmins: naListaDeAdmins.map((u) => u.id),
      semAdmin: confirmar && adminsAntes > 0 && (await admins()) === 0,
    };
  });
}

const emData = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export function relatorio({ contas, jaExcluidas, foraDoBanco, naListaDeAdmins, semAdmin }, lista, confirmar) {
  const linhas = [];
  if (lista.length) {
    linhas.push(`Contas na lista: ${lista.length}. A exclusão mais recente é de ${emData(Math.max(...lista.map((c) => c.excluido_em)))}: quem excluiu depois disso não está nela.`);
    linhas.push(`Já estavam excluídas neste banco: ${jaExcluidas}. Não existem neste banco: ${foraDoBanco}.`);
    if (foraDoBanco === lista.length) linhas.push('ATENÇÃO: nenhuma conta da lista existe neste banco. Confira se a lista e o banco são do mesmo site.');
  } else {
    linhas.push('A lista está vazia. Se alguém já excluiu a conta no site, ela não é a lista certa.');
  }
  linhas.push(`${confirmar ? 'Excluídas de novo' : 'Seriam excluídas de novo'}: ${contas.length}`);
  for (const id of contas) linhas.push(`  conta ${id}`);
  if (naListaDeAdmins.length) linhas.push(`ATENÇÃO: antes de religar a API, tire do ADMIN_EMAILS (Render) o e-mail de quem excluiu a conta: ${naListaDeAdmins.map((id) => `conta ${id}`).join(', ')}. Senão ele volta para o banco.`);
  if (semAdmin) linhas.push('ATENÇÃO: o site ficou sem ninguém na administração. Veja "Quem administra" em docs/deploy.md antes de religar a API.');
  if (!confirmar) linhas.push(contas.length ? 'Nada foi mudado. Para excluir, rode de novo com --confirmar no fim.' : 'Nada foi mudado.');
  return linhas.join('\n');
}

/** Roda o comando. Devolve { codigo, mensagem }: 0 = ok, 1 = falhou, 2 = uso errado ou falta de confirmação. */
export async function executar({ args = [], env = process.env } = {}) {
  const recusa = (texto) => ({ codigo: 2, mensagem: `${texto} Nada foi mudado.\n${USO}` });
  const arquivos = args.filter((a) => !a.startsWith('-'));
  if (arquivos.length > 1 || args.some((a) => a.startsWith('-') && a !== '--confirmar' && a !== '--producao')) return recusa('Opção desconhecida.');
  const url = env.DATABASE_URL;
  if (!url) return recusa('Falta o DATABASE_URL (o endereço do banco restaurado).');
  try {
    ambienteDoUrl(url);
    if (pareceProducao(url) && !args.includes('--producao')) {
      return { codigo: 2, mensagem: 'O banco do DATABASE_URL parece o de produção. Nada foi lido nem mudado.\nSe é nele mesmo que você quer repetir as exclusões, rode de novo com --producao no fim.' };
    }
  } catch {
    return recusa('O DATABASE_URL não é um endereço válido (postgres://usuario:senha@servidor:porta/banco).');
  }
  const confirmar = args.includes('--confirmar');
  let db;
  try {
    const lista = lerLista(arquivos[0] ?? `backups/${NOME_DA_LISTA}`);
    db = await abrirBanco({ url, migrar: false });
    return { codigo: 0, mensagem: relatorio(await repetirExclusoes(db, lista, { confirmar }), lista, confirmar) };
  } catch (e) {
    return { codigo: 1, mensagem: `Falhou, nada foi mudado: ${motivo(e, url)}` };
  } finally {
    await db?.fechar();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = await executar({ args: process.argv.slice(2) });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exitCode = r.codigo;
}

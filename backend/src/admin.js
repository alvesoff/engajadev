/**
 * Dá ou tira o papel de admin de uma conta que já existe.
 * Uso:
 *   npm run admin -- ana@exemplo.com            dá admin
 *   npm run admin -- --remover ana@exemplo.com  tira admin
 *   npm run admin -- --listar                   mostra quem administra
 * Só quem tem acesso ao servidor (e ao banco) consegue rodar. Confira o @usuário que aparece
 * antes de confiar: a conta precisa ser da pessoa certa.
 */
import { pathToFileURL } from 'node:url';
import { abrirBanco } from './db.js';

/** Marca (ou desmarca) a conta do e-mail como admin. Devolve { nome, usuario, email, admin }. */
export function definirAdmin(db, email, admin = true) {
  const alvo = String(email ?? '').trim().toLowerCase();
  if (!alvo) throw new Error('Informe o e-mail da conta.');
  const u = db.prepare('SELECT id, nome, usuario, email FROM usuarios WHERE email = ?').get(alvo);
  if (!u) throw new Error(`Não existe conta com o e-mail ${alvo}. A pessoa precisa se cadastrar antes.`);
  db.prepare('UPDATE usuarios SET admin = ? WHERE id = ?').run(admin ? 1 : 0, u.id);
  return { nome: u.nome, usuario: u.usuario, email: u.email, admin: Boolean(admin) };
}

/** Quem administra hoje. */
export function listarAdmins(db) {
  return db.prepare('SELECT nome, usuario, email FROM usuarios WHERE admin = 1 ORDER BY id').all();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const db = abrirBanco(process.env.DB_PATH || './data/engajadev.db');
  try {
    if (args[0] === '--listar') {
      const lista = listarAdmins(db);
      if (!lista.length) console.log('Ninguém administra ainda.');
      for (const a of lista) console.log(`${a.nome} (@${a.usuario}) <${a.email}>`);
    } else {
      const remover = args[0] === '--remover';
      const email = remover ? args[1] : args[0];
      const u = definirAdmin(db, email, !remover);
      console.log(`${u.nome} (@${u.usuario}) <${u.email}> ${remover ? 'não administra mais' : 'agora administra'}.`);
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

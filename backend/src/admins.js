/** Esconde o miolo do e-mail para ir ao log: "gustavo@exemplo.com" vira "g***@e***.com". */
export function mascararEmail(email) {
  const [local = '', dominio = ''] = String(email).split('@');
  const ponto = dominio.lastIndexOf('.');
  const nome = ponto > 0 ? dominio.slice(0, ponto) : dominio;
  const fim = ponto > 0 ? dominio.slice(ponto) : '';
  return `${local.slice(0, 1)}***@${nome.slice(0, 1)}***${fim}`;
}

/**
 * Confere ADMIN_EMAILS com o banco. Grava a concessão de admin para as contas que JÁ existem com e-mail da lista,
 * revoga a de quem saiu da lista (ou mudou de e-mail) e devolve os ids que são admin e os e-mails da lista sem conta.
 * E-mail sem conta (ou conta criada depois de o e-mail entrar na lista) não concede nada: a pessoa cria a conta primeiro, depois põe a lista e faz o Deploy.
 */
export async function sincronizarAdmins(db, lista, agora) {
  return db.transacao(async (tx) => {
    const emails = [...new Set(lista)];
    // E-mail que saiu da lista é esquecido: se voltar, conta como primeira vez.
    for (const v of await tx.all('SELECT email FROM admin_emails_vistos')) {
      if (!emails.includes(v.email)) await tx.run('DELETE FROM admin_emails_vistos WHERE email = ?', [v.email]);
    }
    const contas = [];
    for (const e of emails) {
      await tx.run('INSERT INTO admin_emails_vistos (email, visto_em) VALUES (?, ?) ON CONFLICT (email) DO NOTHING', [e, agora]);
      const visto = await tx.get('SELECT visto_em FROM admin_emails_vistos WHERE email = ?', [e]);
      const u = await tx.get('SELECT id, criado_em FROM usuarios WHERE lower(email) = ?', [e]);
      // Só conta que já existia quando o e-mail apareceu na lista; quem se cadastrou depois não ganha nada.
      if (u && Number(u.criado_em) <= Number(visto.visto_em)) contas.push({ email: e, id: u.id });
    }
    for (const c of contas) {
      await tx.run('INSERT INTO admins_concedidos (usuario_id, concedido_em) VALUES (?, ?) ON CONFLICT (usuario_id) DO NOTHING', [c.id, agora]);
    }
    const ids = new Set(contas.map((c) => c.id));
    for (const l of await tx.all('SELECT usuario_id FROM admins_concedidos')) {
      if (!ids.has(l.usuario_id)) await tx.run('DELETE FROM admins_concedidos WHERE usuario_id = ?', [l.usuario_id]);
    }
    const comConta = new Set(contas.map((c) => c.email));
    return { ids, pendentes: emails.filter((e) => !comConta.has(e)) };
  });
}

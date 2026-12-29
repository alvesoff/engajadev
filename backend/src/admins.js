import { createHmac, hkdfSync } from 'node:crypto';

/**
 * Chave só para os resumos de admin_emails_vistos, derivada do segredo que o servidor já tem (PROXY_SEGREDO, obrigatório em
 * produção). Com ela, quem lê o banco não descobre o e-mail testando endereços. Trocar o segredo invalida os resumos antigos.
 */
export const chaveDosResumos = (segredo) => Buffer.from(hkdfSync('sha256', segredo ?? '', '', 'engajadev:admin_emails_vistos', 32));

const resumoDoEmail = (email, chave) => `hmac:${createHmac('sha256', chave).update(email).digest('hex')}`;

/**
 * Tira de admin_emails_vistos o e-mail de quem excluiu a conta. Fica só um resumo com a hora em que ele entrou na lista, para
 * uma conta criada depois com o mesmo e-mail não contar como antiga. O resumo some quando o e-mail sai de ADMIN_EMAILS.
 */
export async function esquecerEmailVisto(tx, email, chave) {
  const e = String(email).toLowerCase();
  const visto = await tx.get('DELETE FROM admin_emails_vistos WHERE email = ? RETURNING visto_em', [e]);
  if (!visto) return;
  await tx.run('INSERT INTO admin_emails_vistos (email, visto_em) VALUES (?, ?) ON CONFLICT (email) DO NOTHING', [resumoDoEmail(e, chave), visto.visto_em]);
}

/**
 * Lê os itens de ADMIN_EMAILS: "e-mail=@usuario" (o @ da conta que vai administrar) ou só "e-mail", que vale para quem já é admin.
 * A posição na lista é o que vai para o log no lugar do e-mail. E-mail repetido conta uma vez.
 */
export function lerListaDeAdmins(itens) {
  const porEmail = new Map();
  itens.forEach((item, i) => {
    const texto = String(item).trim().toLowerCase();
    const igual = texto.indexOf('=', texto.indexOf('@')); // antes do @ o "=" faz parte do e-mail
    const email = (igual < 0 ? texto : texto.slice(0, igual)).trim();
    const usuario = igual < 0 ? null : texto.slice(igual + 1).trim().replace(/^@/, '') || null;
    if (!email) return;
    const antes = porEmail.get(email);
    if (!antes) porEmail.set(email, { posicao: i + 1, email, usuario });
    else antes.usuario ??= usuario;
  });
  return [...porEmail.values()];
}

/**
 * Confere ADMIN_EMAILS (já lida por lerListaDeAdmins) com o banco e devolve os ids que são admin e os avisos para o log.
 * - Quem já tem a concessão continua admin enquanto o e-mail da conta estiver na lista.
 * - Concessão nova pede o e-mail E o @ da mesma conta, e que ela já existisse quando o e-mail entrou na lista: o cadastro
 *   não confirma o e-mail, então só o e-mail não prova de quem é a conta.
 * - Quem saiu da lista (ou mudou de e-mail) perde a concessão.
 */
export async function sincronizarAdmins(db, lista, agora, chave) {
  return db.transacao(async (tx) => {
    const daLista = new Set(lista.flatMap((l) => [l.email, resumoDoEmail(l.email, chave)]));
    // E-mail que saiu da lista é esquecido: se voltar, conta como primeira vez.
    for (const v of await tx.all('SELECT email FROM admin_emails_vistos')) {
      if (!daLista.has(v.email)) await tx.run('DELETE FROM admin_emails_vistos WHERE email = ?', [v.email]);
    }
    const concedidos = new Set((await tx.all('SELECT usuario_id FROM admins_concedidos')).map((l) => l.usuario_id));
    const ids = new Set();
    const avisos = [];
    for (const { posicao, email, usuario } of lista) {
      // Já houve uma conta com este e-mail, excluída: vale a hora guardada no resumo, e o e-mail não volta para o banco.
      let visto = await tx.get('SELECT visto_em FROM admin_emails_vistos WHERE email = ?', [resumoDoEmail(email, chave)]);
      if (!visto) {
        await tx.run('INSERT INTO admin_emails_vistos (email, visto_em) VALUES (?, ?) ON CONFLICT (email) DO NOTHING', [email, agora]);
        visto = await tx.get('SELECT visto_em FROM admin_emails_vistos WHERE email = ?', [email]);
      }
      const u = await tx.get('SELECT id, lower(usuario) AS usuario, criado_em FROM usuarios WHERE lower(email) = ?', [email]);
      const avisar = (motivo) => avisos.push(`item ${posicao} (${motivo})`);
      if (!u) avisar('não há conta com este e-mail');
      else if (concedidos.has(u.id)) {
        ids.add(u.id);
        if (usuario && usuario !== u.usuario) avisar('continua admin, mas a conta tem outro @');
      } else if (!usuario) avisar('falta o @ da conta');
      else if (usuario !== u.usuario) avisar('o @ não é o da conta com este e-mail');
      else if (Number(u.criado_em) > Number(visto.visto_em)) avisar('a conta foi criada depois de o e-mail entrar na lista');
      else ids.add(u.id);
    }
    for (const id of ids) {
      if (!concedidos.has(id)) await tx.run('INSERT INTO admins_concedidos (usuario_id, concedido_em) VALUES (?, ?) ON CONFLICT (usuario_id) DO NOTHING', [id, agora]);
    }
    for (const id of concedidos) {
      if (!ids.has(id)) await tx.run('DELETE FROM admins_concedidos WHERE usuario_id = ?', [id]);
    }
    return { ids, avisos };
  });
}

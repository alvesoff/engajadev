/**
 * Posts tirados do ar pela moderação, e a volta de um que saiu por engano.
 *
 * Quem administra devolve só o que a moderação removeu: o post que a própria pessoa apagou é escolha dela.
 * Ao voltar, nada pontua de novo:
 * - os pontos que o autor perdeu na remoção voltam como eram, com o mesmo id e a mesma hora (contam no dia e na semana em
 *   que foram ganhos). Se depois da remoção ele ganhou mais naquele dia, volta só o que cabe no limite do dia;
 * - quem curtiu ou comentou já tinha mantido os seus, e as curtidas e os comentários nunca saíram do banco;
 * - o destaque que ainda valia na remoção ganha de volta o tempo em que o post ficou fora do ar;
 * - as denúncias que a remoção fechou passam a "mantido": a decisão final foi deixar o post.
 */
import { erro, paraId } from './erros.js';
import { transacao, travarPessoas } from './db.js';
import { inicioDoDia } from './tempo.js';
import { resolverDenuncias } from './denuncias.js';
import { auditar } from './auditoria.js';

/** Tira do livro-razão os pontos que o autor ganhou com o post e os guarda. Devolve quantos lançamentos saíram. */
export async function tirarPontosDoPost(t, post) {
  const { rows } = await t.db.run('DELETE FROM lancamentos WHERE post_id = ? AND usuario_id = ? RETURNING *', [post.id, post.usuario_id]);
  await t.db.run(
    `INSERT INTO posts_removidos (post_id, usuario_id, removido_em, lancamentos) VALUES (@post, @autor, @agora, @linhas::jsonb)
     ON CONFLICT (post_id) DO UPDATE SET removido_em = EXCLUDED.removido_em, lancamentos = EXCLUDED.lancamentos`,
    { post: post.id, autor: post.usuario_id, agora: t.agora(), linhas: JSON.stringify(rows) },
  );
  return rows.length;
}

/** Põe os lançamentos guardados de volta. Devolve quantos pontos voltaram. */
async function devolverPontos(t, autorId, linhas) {
  const { limites, periodo } = t.regras();
  const limite = Number(limites.pontosDiariosCriador) || 0;
  const dias = new Map();
  for (const l of linhas) {
    const dia = inicioDoDia(l.criado_em, periodo.fusoHorarioMinutos);
    dias.set(dia, [...(dias.get(dia) ?? []), l]);
  }
  let voltaram = 0;
  for (const [dia, doDia] of dias) {
    let cabe = Infinity;
    if (limite > 0) {
      const { s } = await t.db.get(
        `SELECT COALESCE(SUM(pontos), 0) AS s FROM lancamentos WHERE usuario_id = ? AND papel = 'criador' AND criado_em >= ? AND criado_em < ?`,
        [autorId, dia, dia + 864e5],
      );
      // Se o limite baixou desde aquele dia, vale o que a pessoa já tinha ganhado nele.
      cabe = Math.max(limite, doDia.reduce((n, l) => n + l.pontos, 0)) - s;
    }
    for (const l of doDia.sort((a, b) => a.id - b.id)) {
      const pontos = Math.min(l.pontos, cabe);
      if (pontos <= 0) break;
      await t.db.run(
        `INSERT INTO lancamentos (id, usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [l.id, l.usuario_id, l.tipo, l.papel, pontos, l.post_id, l.ref_tipo, l.ref_id, l.criado_em],
      );
      cabe -= pontos;
      voltaram += pontos;
    }
  }
  return voltaram;
}

/**
 * Devolve ao ar um post removido pela moderação. Resposta: { devolvido, pontos }; pontos = quantos voltaram para o autor,
 * ou null se a remoção é de antes de os pontos serem guardados.
 */
export function devolverPost(ctx, admin, postId) {
  const id = paraId(postId);
  return transacao(ctx.db, async (db) => {
    const t = { ...ctx, db };
    const achado = await db.get('SELECT usuario_id FROM posts WHERE id = ?', [id]);
    if (!achado) throw erro(404, 'Post não encontrado.');
    // Com o autor travado, nada muda no post nem nos pontos dele no meio (a remoção e a exclusão da conta travam igual).
    await travarPessoas(db, admin.id, achado.usuario_id);
    const post = await db.get('SELECT p.*, u.excluido_em FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ?', [id]);
    if (!post.removido_em) throw erro(409, 'Este post já está no ar.');
    if (post.excluido_em) throw erro(409, 'Quem postou excluiu a conta, então o post não pode voltar.');
    if (post.removido_motivo !== 'moderacao') throw erro(409, 'Quem postou apagou este post, então só fica fora do ar.');

    const agora = ctx.agora();
    await db.run('UPDATE posts SET removido_em = NULL, removido_por = NULL, removido_motivo = NULL WHERE id = ?', [id]);
    const { rows } = await db.run('DELETE FROM posts_removidos WHERE post_id = ? RETURNING *', [id]);
    // A hora confere se o que está guardado é desta remoção.
    const guardado = rows.find((r) => r.removido_em === post.removido_em);
    const pontos = guardado ? await devolverPontos(t, post.usuario_id, guardado.lancamentos) : null;
    await db.run(
      `UPDATE resgates SET destaque_ate = destaque_ate + @fora
        WHERE post_id = @id AND status <> 'cancelado' AND destaque_ate > @saiu`,
      { id, saiu: post.removido_em, fora: agora - post.removido_em },
    );
    await db.run(`UPDATE denuncias SET resultado = 'mantido', resolvida_por = ?, resolvida_em = ? WHERE post_id = ? AND resultado = 'removido'`, [admin.id, agora, id]);
    // Uma denúncia que entrou junto com a remoção também fecha.
    await resolverDenuncias(t, 'post', id, { por: admin.id, resultado: 'mantido' });
    await auditar(t, admin, 'post_devolvido', { alvoId: id });
    return { devolvido: true, pontos };
  });
}

/**
 * Posts fora do ar por decisão da moderação, o último removido primeiro. `proximo` é o `antes` da página seguinte:
 * a hora e o id, porque dois posts podem ter saído no mesmo instante.
 */
export async function listarRemovidos(ctx, { antes, limite } = {}) {
  const max = Math.min(Math.max(Math.trunc(Number(limite)) || 20, 1), 50);
  const cursor = antes ? /^(\d{1,15})-(\d{1,9})$/.exec(String(antes)) : null;
  if (antes && !cursor) throw erro(400, 'Página inválida. Recarregue a lista.');
  const linhas = await ctx.db.all(
    `SELECT p.id, p.titulo, p.url, p.rede, p.removido_em, a.id AS autor_id, a.nome AS autor_nome, a.usuario AS autor_usuario,
            q.nome AS quem_nome, q.usuario AS quem_usuario, g.lancamentos
       FROM posts p
       JOIN usuarios a ON a.id = p.usuario_id
       LEFT JOIN usuarios q ON q.id = p.removido_por
       LEFT JOIN posts_removidos g ON g.post_id = p.id AND g.removido_em = p.removido_em
      WHERE p.removido_motivo = 'moderacao' AND p.removido_em IS NOT NULL AND a.excluido_em IS NULL
        ${cursor ? 'AND (p.removido_em, p.id) < (@hora::bigint, @id::int)' : ''}
      ORDER BY p.removido_em DESC, p.id DESC LIMIT @max`,
    { max: max + 1, ...(cursor && { hora: Number(cursor[1]), id: Number(cursor[2]) }) },
  );
  const pagina = linhas.slice(0, max);
  const ultimo = pagina.at(-1);
  return {
    posts: pagina.map((l) => ({
      id: l.id,
      titulo: l.titulo,
      url: l.url,
      rede: l.rede,
      autor: { id: l.autor_id, nome: l.autor_nome, usuario: l.autor_usuario },
      removidoEm: l.removido_em,
      removidoPor: l.quem_nome ? { nome: l.quem_nome, usuario: l.quem_usuario } : null,
      pontos: l.lancamentos ? l.lancamentos.reduce((n, x) => n + x.pontos, 0) : null,
    })),
    proximo: linhas.length > max ? `${ultimo.removido_em}-${ultimo.id}` : null,
  };
}

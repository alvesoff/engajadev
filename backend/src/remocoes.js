/**
 * Posts tirados do ar pela moderação, e a volta de um que saiu por engano.
 *
 * Quem administra devolve só o que a moderação removeu: o post que a própria pessoa apagou é escolha dela.
 * Ao voltar, nada pontua de novo:
 * - os pontos que o autor perdeu na remoção voltam como eram, com o mesmo id e a mesma hora (contam no dia e na semana em
 *   que foram ganhos). Se depois da remoção ele ganhou mais naquele dia, volta só o que cabe no limite do dia, e o resto
 *   fica guardado até abrir lugar (outro post dele removido, uma curtida desfeita);
 * - quem curtiu ou comentou já tinha mantido os seus, e as curtidas e os comentários nunca saíram do banco;
 * - o destaque que ainda valia na remoção ganha de volta o tempo em que o post ficou fora do ar;
 * - as denúncias que a remoção fechou passam a "mantido": a decisão final foi deixar o post.
 */
import { erro, paraId } from './erros.js';
import { transacao, travarPessoas } from './db.js';
import { inicioDoDia } from './tempo.js';
import { avisarDecisao, resolverDenuncias } from './denuncias.js';
import { auditar } from './auditoria.js';

/** Tira do livro-razão os pontos que o autor ganhou com o post e os guarda. Devolve quantos lançamentos saíram. */
export async function tirarPontosDoPost(t, post) {
  const { rows } = await t.db.run('DELETE FROM lancamentos WHERE post_id = ? AND usuario_id = ? RETURNING *', [post.id, post.usuario_id]);
  // O que ainda estava guardado de uma volta em que nem tudo coube continua guardado.
  const antes = await t.db.get('SELECT lancamentos FROM posts_removidos WHERE post_id = ?', [post.id]);
  const guardar = new Map((antes?.lancamentos ?? []).map((l) => [l.id, l]));
  const outros = await t.db.all('SELECT post_id, lancamentos FROM posts_removidos WHERE usuario_id = ? AND post_id <> ?', [post.usuario_id, post.id]);
  const guardados = porDia(t, [...guardar.values(), ...outros.flatMap((g) => g.lancamentos)]);
  const mudou = new Set();
  for (const [dia, doDia] of porDia(t, rows)) {
    // O máximo que a pessoa chegou a ter no dia: na volta, serve de limite se o de hoje for menor. Vale igual para tudo o que
    // está guardado daquele dia; senão, o segundo post removido só contaria o que sobrou sem o primeiro.
    const mesmoDia = guardados.get(dia) ?? [];
    const noDia = Math.max((await somaDoDia(t, post.usuario_id, dia)) + soma(doDia), ...mesmoDia.map((l) => l.noDia));
    for (const l of mesmoDia.filter((x) => x.noDia < noDia)) {
      l.noDia = noDia;
      mudou.add(l.post_id);
    }
    for (const l of doDia) guardar.set(l.id, { ...l, pontos: l.pontos + (guardar.get(l.id)?.pontos ?? 0), noDia });
  }
  for (const g of outros.filter((x) => mudou.has(x.post_id))) {
    await t.db.run('UPDATE posts_removidos SET lancamentos = ?::jsonb WHERE post_id = ?', [JSON.stringify(g.lancamentos), g.post_id]);
  }
  // A hora é a gravada no post: é por ela que a volta reconhece a remoção.
  await t.db.run(
    `INSERT INTO posts_removidos (post_id, usuario_id, removido_em, lancamentos)
     SELECT id, usuario_id, removido_em, @linhas::jsonb FROM posts WHERE id = @post
     ON CONFLICT (post_id) DO UPDATE SET removido_em = EXCLUDED.removido_em, lancamentos = EXCLUDED.lancamentos`,
    { post: post.id, linhas: JSON.stringify([...guardar.values()]) },
  );
  // Abriu lugar no dia: entram os pontos de outro post que voltou e não tinham cabido.
  await acertarGuardados(t, post.usuario_id);
  return rows.length;
}

const soma = (linhas) => linhas.reduce((n, l) => n + l.pontos, 0);

/** Lançamentos separados pelo dia em que foram ganhos: Map de início do dia -> linhas. */
function porDia(t, linhas) {
  const dias = new Map();
  for (const l of linhas) {
    const dia = inicioDoDia(l.criado_em, t.regras().periodo.fusoHorarioMinutos);
    dias.set(dia, [...(dias.get(dia) ?? []), l]);
  }
  return dias;
}

async function somaDoDia(t, autorId, dia) {
  const { s } = await t.db.get(
    `SELECT COALESCE(SUM(pontos), 0) AS s FROM lancamentos WHERE usuario_id = ? AND papel = 'criador' AND criado_em >= ? AND criado_em < ?`,
    [autorId, dia, dia + 864e5],
  );
  return s;
}

/**
 * Põe de volta no livro-razão os pontos guardados dos posts do autor que não estão fora do ar pela moderação, até o limite
 * do dia em que foram ganhos. O que não cabe continua guardado e entra quando abrir lugar naquele dia.
 * Rode com o autor travado. Devolve um Map de post -> pontos que entraram.
 */
export async function acertarGuardados(t, autorId) {
  const guardados = await t.db.all(
    `SELECT g.post_id, g.lancamentos FROM posts_removidos g JOIN posts p ON p.id = g.post_id
      WHERE g.usuario_id = ? AND (p.removido_em IS NULL OR p.removido_motivo = 'autor')`,
    [autorId],
  );
  const entraram = new Map();
  const limite = Number(t.regras().limites.pontosDiariosCriador) || 0;
  for (const [dia, doDia] of porDia(t, guardados.flatMap((g) => g.lancamentos))) {
    let cabe = limite > 0 ? Math.max(limite, ...doDia.map((l) => l.noDia)) - (await somaDoDia(t, autorId, dia)) : Infinity;
    for (const l of doDia.sort((a, b) => a.id - b.id)) {
      const pontos = Math.min(l.pontos, cabe);
      if (pontos <= 0) continue;
      // Mesmo id: a parte que já tinha voltado está lá, e esta soma nela.
      await t.db.run(
        `INSERT INTO lancamentos (id, usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET pontos = lancamentos.pontos + EXCLUDED.pontos`,
        [l.id, l.usuario_id, l.tipo, l.papel, pontos, l.post_id, l.ref_tipo, l.ref_id, l.criado_em],
      );
      l.pontos -= pontos;
      cabe -= pontos;
      entraram.set(l.post_id, (entraram.get(l.post_id) ?? 0) + pontos);
    }
  }
  for (const g of guardados) {
    const resta = g.lancamentos.filter((l) => l.pontos > 0);
    if (!resta.length) await t.db.run('DELETE FROM posts_removidos WHERE post_id = ?', [g.post_id]);
    else if (entraram.has(g.post_id)) await t.db.run('UPDATE posts_removidos SET lancamentos = ?::jsonb WHERE post_id = ?', [JSON.stringify(resta), g.post_id]);
  }
  return entraram;
}

/** Curtida desfeita: o ponto dela que ainda estava guardado não volta mais. */
export async function esquecerCurtida(t, post, curtidaId) {
  const g = await t.db.get('SELECT lancamentos FROM posts_removidos WHERE post_id = ?', [post.id]);
  if (g) {
    const resta = g.lancamentos.filter((l) => l.ref_tipo !== 'curtida' || l.ref_id !== curtidaId);
    await t.db.run('UPDATE posts_removidos SET lancamentos = ?::jsonb WHERE post_id = ?', [JSON.stringify(resta), post.id]);
  }
  await acertarGuardados(t, post.usuario_id);
}

/**
 * Devolve ao ar um post removido pela moderação. Resposta: { devolvido, pontos }; pontos = quantos voltaram para o autor,
 * ou null se a remoção é de antes de os pontos serem guardados.
 */
export async function devolverPost(ctx, admin, postId) {
  const id = paraId(postId);
  let denunciaram = [];
  const feito = await transacao(ctx.db, async (db) => {
    const t = { ...ctx, db };
    const achado = await db.get('SELECT usuario_id FROM posts WHERE id = ?', [id]);
    if (!achado) throw erro(404, 'Post não encontrado.');
    if (achado.usuario_id === admin.id) throw erro(403, 'O post é seu: outra pessoa que administra precisa decidir.');
    // Com o autor travado, nada muda no post nem nos pontos dele no meio (a remoção e a exclusão da conta travam igual).
    await travarPessoas(db, admin.id, achado.usuario_id);
    const post = await db.get('SELECT p.*, u.excluido_em FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ?', [id]);
    if (!post.removido_em) throw erro(409, 'Este post já está no ar.');
    if (post.excluido_em) throw erro(409, 'Quem postou excluiu a conta, então o post não pode voltar.');
    if (post.removido_motivo !== 'moderacao') throw erro(409, 'Quem postou apagou este post, então só fica fora do ar.');

    const agora = ctx.agora();
    await db.run('UPDATE posts SET removido_em = NULL, removido_por = NULL, removido_motivo = NULL WHERE id = ?', [id]);
    // A hora confere se os pontos desta remoção foram guardados.
    const guardou = await db.get('SELECT 1 FROM posts_removidos WHERE post_id = ? AND removido_em = ?', [id, post.removido_em]);
    const entraram = await acertarGuardados(t, post.usuario_id);
    const pontos = guardou ? (entraram.get(id) ?? 0) : null;
    await db.run(
      `UPDATE resgates SET destaque_ate = destaque_ate + @fora
        WHERE post_id = @id AND status <> 'cancelado' AND destaque_ate > @saiu`,
      { id, saiu: post.removido_em, fora: agora - post.removido_em },
    );
    await db.run(`UPDATE denuncias SET resultado = 'mantido', resolvida_por = ?, resolvida_em = ? WHERE post_id = ? AND resultado = 'removido'`, [admin.id, agora, id]);
    // Uma denúncia que entrou junto com a remoção também fecha, e quem a fez recebe o aviso (os outros já receberam o deles).
    denunciaram = await resolverDenuncias(t, 'post', id, { por: admin.id, resultado: 'mantido' });
    await auditar(t, admin, 'post_devolvido', { alvoId: id });
    return { devolvido: true, pontos };
  });
  avisarDecisao(ctx, denunciaram, { por: admin.id, resultado: 'mantido' });
  return feito;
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

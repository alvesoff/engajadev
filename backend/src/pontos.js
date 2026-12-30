/**
 * Motor de pontuação. Cada ação vira lançamentos no livro-razão (tabela `lancamentos`):
 * um para quem engajou (papel "engajador") e um para o autor do post (papel "criador").
 *
 * Regras anti-gaming:
 * - limite diário de pontos, separado para engajador e criador;
 * - cooldown (tempo mínimo) entre duas curtidas ou comentários da mesma pessoa;
 * - comentar vale mais que curtir (nos valores padrão);
 * - curtir ou comentar o próprio post não pontua;
 * - comentário curto demais não pontua, e só os primeiros N comentários por post pontuam;
 * - quem apagou um comentário que pontuou não pontua mais comentando no mesmo post;
 * - limite de posts por dia.
 */
import { erro } from './erros.js';
import { inicioDoDia } from './tempo.js';

const LIMITE_POR_PAPEL = { engajador: 'pontosDiariosEngajador', criador: 'pontosDiariosCriador' };
const ZERO = { pontos: 0, cortado: false };

/** Pontos que a pessoa ainda pode ganhar hoje num papel (Infinity se não há limite). */
export async function restanteHoje(ctx, usuarioId, papel) {
  const r = ctx.regras();
  const limite = Number(r.limites[LIMITE_POR_PAPEL[papel]]) || 0;
  if (limite <= 0) return Infinity;
  const hoje = inicioDoDia(ctx.agora(), r.periodo.fusoHorarioMinutos);
  const { s } = await ctx.db.get(
    'SELECT COALESCE(SUM(pontos), 0) AS s FROM lancamentos WHERE usuario_id = ? AND papel = ? AND criado_em >= ?',
    [usuarioId, papel, hoje],
  );
  return Math.max(0, limite - s);
}

/** Grava um lançamento, cortado pelo limite diário do papel. Devolve { pontos, cortado }. */
export async function lancar(ctx, { usuarioId, tipo, papel, pontos, postId = null, refTipo = null, refId = null }) {
  const pedido = Math.max(0, Math.trunc(Number(pontos) || 0));
  if (pedido <= 0) return ZERO;
  const valor = Math.min(pedido, await restanteHoje(ctx, usuarioId, papel));
  if (valor > 0) {
    await ctx.db.run(
      `INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [usuarioId, tipo, papel, valor, postId, refTipo, refId, ctx.agora()],
    );
  }
  return { pontos: valor, cortado: valor < pedido };
}

/** Apaga os lançamentos de uma ação desfeita (ex.: descurtir). */
export async function estornar(ctx, refTipo, refId) {
  await ctx.db.run('DELETE FROM lancamentos WHERE ref_tipo = ? AND ref_id = ?', [refTipo, refId]);
}

/** Cooldown: barra uma curtida ou comentário antes do tempo mínimo desde a última ação. */
export async function conferirCooldown(ctx, usuarioId) {
  const r = ctx.regras();
  const espera = Math.max(0, Number(r.limites.cooldownSegundos) || 0) * 1000;
  if (!espera) return;
  const { ultima } = await ctx.db.get(
    `SELECT MAX(t) AS ultima FROM (
       SELECT MAX(criado_em) AS t FROM curtidas WHERE usuario_id = @id
       UNION ALL SELECT MAX(criado_em) FROM comentarios WHERE usuario_id = @id
       UNION ALL SELECT MAX(criado_em) FROM comentarios_apagados WHERE usuario_id = @id) AS ultimas`,
    { id: usuarioId },
  );
  const passou = ctx.agora() - (ultima ?? -Infinity);
  if (passou < espera) {
    const faltam = Math.ceil((espera - passou) / 1000);
    throw erro(429, `Calma! Espere ${faltam} ${faltam === 1 ? 'segundo' : 'segundos'} antes da próxima curtida ou comentário.`, {
      esperarSegundos: faltam,
      motivo: 'cooldown',
    });
  }
}

/** Quantos posts a pessoa publicou hoje. O removido também conta: apagar não abre vaga. */
export async function postsDeHoje(ctx, usuarioId) {
  const hoje = inicioDoDia(ctx.agora(), ctx.regras().periodo.fusoHorarioMinutos);
  const { n } = await ctx.db.get('SELECT COUNT(*) AS n FROM posts WHERE usuario_id = ? AND criado_em >= ?', [usuarioId, hoje]);
  return n;
}

/** Limite de posts por dia. */
export async function conferirLimitePosts(ctx, usuarioId) {
  const r = ctx.regras();
  const limite = Number(r.limites.postsPorDia) || 0;
  if (!limite) return;
  if ((await postsDeHoje(ctx, usuarioId)) >= limite) {
    throw erro(429, `Você já divulgou ${limite} ${limite === 1 ? 'post' : 'posts'} hoje. Volte amanhã!`, { motivo: 'limite_posts' });
  }
}

function resultado(eng, cri) {
  const out = { engajador: eng.pontos, criador: cri.pontos };
  if (eng.cortado) out.motivo = 'limite_diario_engajador';
  else if (cri.cortado) out.motivo = 'limite_diario_criador';
  return out;
}

// Se o limite diário de quem engajou zerou a ação, o autor também não ganha:
// evita usar contas que já bateram o limite só para alimentar o post de alguém.
const travadoPeloLimite = (eng) => eng.cortado && eng.pontos === 0;

/** Curtida: pontos para quem curtiu e para o autor do post. */
export async function pontuarCurtida(ctx, { curtida, post }) {
  const r = ctx.regras();
  if (curtida.usuario_id === post.usuario_id) return { engajador: 0, criador: 0, motivo: 'proprio_post' };
  const base = { postId: post.id, refTipo: 'curtida', refId: curtida.id };
  const eng = await lancar(ctx, { ...base, usuarioId: curtida.usuario_id, tipo: 'curtir', papel: 'engajador', pontos: r.pontos.curtir });
  const cri = travadoPeloLimite(eng)
    ? ZERO
    : await lancar(ctx, { ...base, usuarioId: post.usuario_id, tipo: 'curtida_recebida', papel: 'criador', pontos: r.pontos.curtidaRecebida });
  return resultado(eng, cri);
}

/** Comentário: pontos para quem comentou e para o autor do post. */
export async function pontuarComentario(ctx, { comentario, post }) {
  const r = ctx.regras();
  if (comentario.usuario_id === post.usuario_id) return { engajador: 0, criador: 0, motivo: 'proprio_post' };
  const minimo = Number(r.limites.comentarioMinCaracteres) || 0;
  if (comentario.texto.length < minimo) return { engajador: 0, criador: 0, motivo: 'comentario_curto' };
  // Apagar e comentar de novo não rende outra vez, seja qual for o limite por post.
  if (await ctx.db.get('SELECT 1 FROM comentarios_apagados WHERE usuario_id = ? AND post_id = ? AND pontuou = 1', [comentario.usuario_id, post.id])) {
    return { engajador: 0, criador: 0, motivo: 'limite_comentarios_post' };
  }
  const maxPorPost = Number(r.limites.comentariosPontuadosPorPost) || 0;
  if (maxPorPost) {
    const { n } = await ctx.db.get(
      `SELECT COUNT(*) AS n FROM lancamentos WHERE usuario_id = ? AND post_id = ? AND tipo = 'comentar'`,
      [comentario.usuario_id, post.id],
    );
    if (n >= maxPorPost) return { engajador: 0, criador: 0, motivo: 'limite_comentarios_post' };
  }
  const base = { postId: post.id, refTipo: 'comentario', refId: comentario.id };
  const eng = await lancar(ctx, { ...base, usuarioId: comentario.usuario_id, tipo: 'comentar', papel: 'engajador', pontos: r.pontos.comentar });
  const cri = travadoPeloLimite(eng)
    ? ZERO
    : await lancar(ctx, {
        ...base,
        usuarioId: post.usuario_id,
        tipo: 'comentario_recebido',
        papel: 'criador',
        pontos: r.pontos.comentarioRecebido,
      });
  return resultado(eng, cri);
}

/**
 * Quanto quem está vendo ainda ganha se comentar em cada post `p`, pelas mesmas regras de pontuarComentario; NULL para quem não entrou.
 * A conta entra na consulta que já traz os posts: nenhuma consulta a mais, nem por post nem por página. Parâmetros: quemVe(ctx, eu).
 * Só o número: o motivo do 0 não sai daqui (pode ser a moderação).
 */
export const PONTOS_AO_COMENTAR = `CASE WHEN @eu::int = 0 THEN NULL
      WHEN p.usuario_id = @eu
        OR EXISTS (SELECT 1 FROM comentarios_apagados a WHERE a.usuario_id = @eu AND a.post_id = p.id AND a.pontuou = 1)
        OR (@maxPorPost::int > 0 AND (SELECT COUNT(*) FROM lancamentos l WHERE l.post_id = p.id AND l.usuario_id = @eu AND l.tipo = 'comentar') >= @maxPorPost::int) THEN 0
      WHEN @porDia::int > 0 THEN LEAST(@comentar::int, GREATEST(0, @porDia::int - (
        SELECT COALESCE(SUM(l.pontos), 0)::int FROM lancamentos l WHERE l.usuario_id = @eu AND l.papel = 'engajador' AND l.criado_em >= @hoje)))
      ELSE @comentar::int END AS pontos_ao_comentar`;

/** Os parâmetros de PONTOS_AO_COMENTAR. As regras são lidas aqui, uma vez por consulta. */
export function quemVe(ctx, eu) {
  const { pontos, limites, periodo } = ctx.regras();
  const inteiro = (v) => Math.max(0, Math.trunc(Number(v) || 0));
  return {
    eu,
    hoje: inicioDoDia(ctx.agora(), periodo.fusoHorarioMinutos),
    comentar: inteiro(pontos.comentar),
    porDia: inteiro(limites.pontosDiariosEngajador),
    maxPorPost: inteiro(limites.comentariosPontuadosPorPost),
  };
}

/** O mesmo número para um post só, depois de comentar. */
export async function pontosAoComentarEm(ctx, postId, eu) {
  const p = await ctx.db.get(`SELECT ${PONTOS_AO_COMENTAR} FROM posts p WHERE p.id = @id`, { id: postId, ...quemVe(ctx, eu) });
  return p?.pontos_ao_comentar ?? undefined;
}

/** Os pontos que um comentário já gravado rendeu (0 se não pontuou). */
export async function pontosDoComentario(ctx, comentarioId) {
  const linhas = await ctx.db.all(`SELECT papel, SUM(pontos)::int AS pontos FROM lancamentos WHERE ref_tipo = 'comentario' AND ref_id = ? GROUP BY papel`, [comentarioId]);
  const de = (papel) => linhas.find((l) => l.papel === papel)?.pontos ?? 0;
  return { engajador: de('engajador'), criador: de('criador') };
}

/** Publicar um post (0 pontos por padrão). */
export async function pontuarPublicacao(ctx, { post }) {
  const r = ctx.regras();
  const cri = await lancar(ctx, {
    usuarioId: post.usuario_id,
    tipo: 'publicar',
    papel: 'criador',
    pontos: r.pontos.publicarPost,
    postId: post.id,
    refTipo: 'post',
    refId: post.id,
  });
  return resultado(ZERO, cri);
}

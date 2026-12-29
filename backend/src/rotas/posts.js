import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao, travarQuemAge } from '../db.js';
import { analisarLink, chaveDoPost, NOMES_REDES } from '../redes.js';
import { exigirLogin } from './auth.js';
import {
  pontuarCurtida, pontuarComentario, pontosDoComentario, pontuarPublicacao, estornar, conferirCooldown, conferirLimitePosts,
  PONTOS_AO_COMENTAR, quemVe, pontosAoComentarEm,
} from '../pontos.js';
import { inicioDoDia } from '../tempo.js';
import { idsEmDestaque } from '../premios.js';
import { avisarDecisao, resolverDenuncias } from '../denuncias.js';
import { escolherDestaque } from '../destaque.js';
import { auditar } from '../auditoria.js';
import { notificar } from '../notificacoes.js';
import { esquecerCurtida, tirarPontosDoPost } from '../remocoes.js';
import { FOTO, fotosDe } from '../fotos.js';
import { COLUNAS_DA_PREVIA, JUNTAR_PREVIA, previaDoPost } from '../previas.js';

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

const SELECT_POST = `
  SELECT p.*, u.nome AS autor_nome, u.usuario AS autor_usuario,
    ${COLUNAS_DA_PREVIA},
    EXISTS (SELECT 1 FROM curtidas c WHERE c.post_id = p.id AND c.usuario_id = @eu AND c.ativa = 1) AS curtiu,
    ${FOTO('p.usuario_id')} AS autor_foto,
    EXISTS (SELECT 1 FROM comentarios co WHERE co.post_id = p.id AND co.usuario_id = @eu) AS comentou,
    ${PONTOS_AO_COMENTAR}
  FROM posts p JOIN usuarios u ON u.id = p.usuario_id ${JUNTAR_PREVIA}`;

export function postPublico(ctx, p) {
  return {
    id: p.id,
    url: p.url,
    titulo: p.titulo,
    descricao: p.descricao,
    rede: p.rede,
    criadoEm: p.criado_em,
    editadoEm: p.editado_em ?? null,
    autor: { id: p.usuario_id, nome: p.autor_nome, usuario: p.autor_usuario, ...fotosDe(p.autor_foto) },
    curtidas: p.n_curtidas,
    comentarios: p.n_comentarios,
    curtiu: Boolean(p.curtiu),
    comentou: Boolean(p.comentou),
    ...(p.pontos_ao_comentar !== null && { pontosAoComentar: p.pontos_ao_comentar }), // quanto quem está vendo ainda ganha se comentar
    ...(ctx.previaNoAr && { previa: previaDoPost(p) }),
  };
}

/** Quantos comentários vêm junto do post, no máximo (o site pede em páginas). */
const COMENTARIOS_JUNTO = 100;
const limiteDaPagina = (limite) => Math.min(Math.max(Math.trunc(Number(limite)) || 20, 1), 50);

/** Feed: do mais novo para o mais antigo, paginado pelo id ("antes"). espiar = traz um a mais, para saber se há outra página. */
export async function listarPosts(ctx, { eu = 0, rede, autorId, antes, limite = 20, espiar = false }) {
  const where = ['p.removido_em IS NULL'];
  const params = { ...quemVe(ctx, eu), limite: limiteDaPagina(limite) + (espiar ? 1 : 0) };
  if (rede) {
    where.push('p.rede = @rede');
    params.rede = rede;
  }
  if (autorId) {
    where.push('p.usuario_id = @autor');
    params.autor = autorId;
  }
  if (antes) {
    where.push('p.id < @antes');
    params.antes = paraId(antes);
  }
  const sql = `${SELECT_POST} WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT @limite`;
  const linhas = await ctx.db.all(sql, params);
  ctx.previas.atualizar(linhas);
  return linhas.map((p) => postPublico(ctx, p));
}

/**
 * "Para engajar hoje": quantos posts de outras pessoas entraram hoje (no ar, de todas as redes) e em quantos deles a pessoa
 * já curtiu e comentou. O feed vem em páginas: o site não tem como contar sozinho.
 */
export async function engajarHoje(ctx, eu) {
  const { posts, engajados } = await ctx.db.get(
    `SELECT COUNT(*) AS posts, COUNT(*) FILTER (WHERE
         EXISTS (SELECT 1 FROM curtidas c WHERE c.post_id = p.id AND c.usuario_id = @eu AND c.ativa = 1)
         AND EXISTS (SELECT 1 FROM comentarios co WHERE co.post_id = p.id AND co.usuario_id = @eu)) AS engajados
       FROM posts p WHERE p.removido_em IS NULL AND p.criado_em >= @hoje AND p.usuario_id <> @eu`,
    { eu, hoje: inicioDoDia(ctx.agora(), ctx.regras().periodo.fusoHorarioMinutos) },
  );
  return { posts: Number(posts), engajados: Number(engajados) };
}

async function buscarPost(ctx, id, eu = 0) {
  const p = await ctx.db.get(`${SELECT_POST} WHERE p.id = @id`, { id: paraId(id), ...quemVe(ctx, eu) });
  if (!p) throw erro(404, 'Post não encontrado.');
  if (p.removido_em) throw erro(404, 'Este post foi removido.');
  ctx.previas.atualizar([p]);
  return p;
}

/**
 * Quanto o post rendeu a quem curtiu e a quem comentou, somado do livro-razão. Não é a contagem vezes o valor da regra:
 * comentário curto ou repetido, engajamento do próprio autor e o que passou do teto do dia não rendem.
 */
async function pontosGerados(ctx, postId) {
  return ctx.db.get(
    `SELECT COALESCE(SUM(CASE WHEN tipo = 'curtir' THEN pontos END), 0) AS curtidas,
            COALESCE(SUM(CASE WHEN tipo = 'comentar' THEN pontos END), 0) AS comentarios
       FROM lancamentos WHERE post_id = ?`,
    [postId],
  );
}

/** O post como a página dele mostra: com os pontos que gerou (as listas não trazem). */
const comPontos = async (ctx, p) => ({ ...postPublico(ctx, p), pontosGerados: await pontosGerados(ctx, p.id) });

/**
 * Confere de novo, com o autor já travado, se o post continua no ar. A remoção trava o autor antes de marcar o post:
 * sem isto, uma ação que leu o post antes e esperou a vez daria pontos ao autor de um post já removido.
 */
async function conferirNoAr(t, postId) {
  const p = await t.db.get('SELECT removido_em FROM posts WHERE id = ?', [postId]);
  if (!p) throw erro(404, 'Post não encontrado.');
  if (p.removido_em) throw erro(404, 'Este post foi removido.');
}

// `pontuou` só vem no comentário de quem está vendo: o site diz o que acontece com os pontos ao apagar.
const comentarioPublico = (c) => ({
  id: c.id,
  texto: c.texto,
  criadoEm: c.criado_em,
  autor: { id: c.usuario_id, nome: c.nome, usuario: c.usuario, ...fotosDe(c.foto) },
  ...(typeof c.pontuou === 'boolean' && { pontuou: c.pontuou }),
});

// Folga para o caminho do pedido repetido: a API que estava dormindo pode levar quase um minuto para responder.
const FOLGA_REPETIDO = 2 * 60_000;
/**
 * O comentário que o site está repetindo, se ele já foi gravado. repetindoHa = há quantos ms o site mandou este mesmo
 * texto e ficou sem resposta: só o que foi gravado de lá para cá é repetição. Sem ele, comentar duas vezes o mesmo texto
 * continua valendo. Quem chama já travou a pessoa: se o primeiro pedido ainda está gravando, este esperou por ele.
 */
async function comentarioRepetido(ctx, { post, usuarioId, conteudo, repetindoHa }) {
  if (typeof repetindoHa !== 'number' || !(repetindoHa >= 0)) return null;
  const desde = Math.floor(ctx.agora() - Math.min(repetindoHa, 86_400_000) - FOLGA_REPETIDO);
  return ctx.db.get('SELECT * FROM comentarios WHERE post_id = ? AND usuario_id = ? AND texto = ? AND criado_em >= ? ORDER BY id DESC LIMIT 1', [
    post.id,
    usuarioId,
    conteudo,
    desde,
  ]);
}

/**
 * Uma página dos comentários de um post, do mais novo para o mais antigo.
 * A ordem e o cursor são o id (nunca a data, que pode empatar): comentário novo ou apagado entre uma página e outra
 * não repete nem pula nenhum. `proximo` é o `antes` da página seguinte, ou null quando acabou.
 */
async function listarComentarios(ctx, post, eu, { antes, limite }) {
  const cursor = antes === undefined || antes === '' ? null : paraId(antes);
  if (cursor === 0) throw erro(400, 'Página de comentários inválida. Recarregue o post.');
  const porPagina = Math.min(Math.max(Math.trunc(Number(limite)) || 20, 1), 50);
  // Busca um a mais só para saber se existe outra página.
  const linhas = await ctx.db.all(
    `SELECT c.*, u.nome, u.usuario, ${FOTO('u.id')} AS foto,
            CASE WHEN c.usuario_id = @eu THEN EXISTS (SELECT 1 FROM lancamentos l WHERE l.ref_tipo = 'comentario' AND l.ref_id = c.id) END AS pontuou
       FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
     WHERE c.post_id = @post ${cursor ? 'AND c.id < @cursor' : ''} ORDER BY c.id DESC LIMIT @limite`,
    { post: post.id, eu, limite: porPagina + 1, ...(cursor && { cursor }) },
  );
  const pagina = linhas.slice(0, porPagina);
  return {
    comentarios: pagina.map(comentarioPublico),
    total: post.n_comentarios,
    proximo: linhas.length > porPagina ? pagina.at(-1).id : null,
  };
}

export function rotasPosts(ctx) {
  const r = Router();
  /** Roda fn numa transação, com um ctx que usa o banco da transação. */
  const emTransacao = (fn) => transacao(ctx.db, (db) => fn({ ...ctx, db }));

  r.get('/', async (req, res) => {
    const rede = NOMES_REDES.includes(req.query.rede) ? req.query.rede : undefined;
    const eu = req.usuario?.id ?? 0;
    const limite = limiteDaPagina(req.query.limite);
    const achados = await listarPosts(ctx, { eu, rede, antes: req.query.antes, limite, espiar: true });
    const posts = achados.slice(0, limite);
    // Posts em destaque (prêmio da 2ª fase) vêm à parte, só na primeira página, sem mexer na paginação.
    const destaques = [];
    if (!req.query.antes) {
      // Uma consulta só para todos os destaques (no máximo 5), na ordem em que vencem.
      const em = await idsEmDestaque(ctx);
      if (em.length) {
        const porId = new Map(
          (await ctx.db.all(`${SELECT_POST} WHERE p.id = ANY(@ids::int[]) AND p.removido_em IS NULL`, { ids: em.map((d) => d.post_id), ...quemVe(ctx, eu) })).map((p) => [p.id, p]),
        );
        for (const { post_id: id, ate } of em) {
          const p = porId.get(id);
          if (p && (!rede || p.rede === rede)) destaques.push({ ...postPublico(ctx, p), destaqueAte: ate });
        }
      }
    }
    const hoje = eu && !req.query.antes ? { engajarHoje: await engajarHoje(ctx, eu) } : {};
    res.json({ posts, proximo: achados.length > limite ? posts.at(-1).id : null, destaques, ...hoje });
  });

  /**
   * Post Destaque da tela principal: um post só, com o motivo ("premio" ou "semana") e até quando vale.
   * O critério está em src/destaque.js. Sem destaque: { destaque: null }.
   */
  r.get('/destaque', async (req, res) => {
    const escolhido = await escolherDestaque(ctx);
    const p = escolhido && (await ctx.db.get(`${SELECT_POST} WHERE p.id = @id AND p.removido_em IS NULL`, { id: escolhido.id, ...quemVe(ctx, req.usuario?.id ?? 0) }));
    res.json({ destaque: p ? { ...postPublico(ctx, p), motivo: escolhido.motivo, destaqueAte: escolhido.ate } : null });
  });

  /** Confere título e descrição (ao publicar e ao editar). */
  function validarTextos(corpo) {
    const regras = ctx.regras();
    const titulo = texto(corpo?.titulo);
    const descricao = texto(corpo?.descricao);
    if (titulo.length < 3 || titulo.length > regras.texto.tituloMax) {
      throw erro(400, `O título deve ter de 3 a ${regras.texto.tituloMax} caracteres.`, { campo: 'titulo' });
    }
    if (descricao.length > regras.texto.descricaoMax) {
      throw erro(400, `A descrição pode ter até ${regras.texto.descricaoMax} caracteres.`, { campo: 'descricao' });
    }
    return { titulo, descricao };
  }

  /** O post que já divulgou este link, mesmo por outro endereço (youtu.be e youtube.com, x.com e twitter.com, com e sem www). */
  async function jaDivulgado(db, link, chave) {
    const mesmo = await db.get('SELECT * FROM posts WHERE url = ?', [link.url]);
    if (mesmo || !chave) return mesmo;
    const candidatos = await db.all('SELECT * FROM posts WHERE rede = ? AND position(? in url) > 0 ORDER BY id', [link.rede, chave.trecho]);
    return candidatos.find((p) => chaveDoPost(p.url, p.rede)?.chave === chave.chave);
  }

  /**
   * O link já divulgado. Quem publicou pode cair aqui sem ter errado: o post foi salvo e a resposta se perdeu no caminho.
   * Se o post é da própria pessoa, está no ar e tem o mesmo título, é o mesmo envio: devolve esse post, sem pontuar nem
   * contar no limite outra vez, e a resposta diz repetido: true. Qualquer outro caso é link repetido (409).
   */
  const jaPublicado = (post, eu, titulo) => {
    const meu = post?.usuario_id === eu && !post.removido_em;
    if (meu && post.titulo === titulo) return { id: post.id, repetido: true, pontos: { engajador: 0, criador: 0 } };
    throw erro(409, `Este link já foi divulgado no EngajaDev.${meu ? ' Foi você quem publicou, e o post está no feed.' : ''}`, { campo: 'url' });
  };

  r.post('/', exigirLogin, async (req, res) => {
    const link = analisarLink(req.body?.url);
    if (!texto(req.body?.url)) throw erro(400, 'Cole o link do seu post.', { campo: 'url' });
    if (!link) throw erro(400, 'Este link não parece válido. Ele precisa começar com http:// ou https://.', { campo: 'url' });
    const { titulo, descricao } = validarTextos(req.body);
    const chave = chaveDoPost(link.url, link.rede);
    const repetido = await jaDivulgado(ctx.db, link, chave);
    const publicado = repetido && jaPublicado(repetido, req.usuario.id, titulo);
    const resultado = publicado || await emTransacao(async (t) => {
      await travarQuemAge(t.db, req.usuario.id);
      if (chave) {
        // Dois endereços do mesmo post enviados ao mesmo tempo: um espera o outro e confere de novo.
        await t.db.get('SELECT pg_advisory_xact_lock(hashtext(?))', [chave.chave]);
        const outro = await jaDivulgado(t.db, link, chave);
        if (outro) return jaPublicado(outro, req.usuario.id, titulo);
      }
      await conferirLimitePosts(t, req.usuario.id);
      // ON CONFLICT: o mesmo link enviado duas vezes ao mesmo tempo entra uma vez só.
      const { rows } = await t.db.run(
        `INSERT INTO posts (usuario_id, url, titulo, descricao, rede, criado_em) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (url) DO NOTHING RETURNING *`,
        [req.usuario.id, link.url, titulo, descricao, link.rede, ctx.agora()],
      );
      if (!rows.length) return jaPublicado(await jaDivulgado(t.db, link, chave), req.usuario.id, titulo);
      const post = rows[0];
      return { id: post.id, post, pontos: await pontuarPublicacao(t, { post }) };
    });
    // Prévia: só a que o próprio servidor buscou (o que vier no corpo é ignorado). O post já está publicado: se algo
    // falhar daqui em diante, ele só fica sem a prévia. O repetido já passou por aqui.
    if (ctx.previaNoAr && !resultado.repetido) await ctx.previas.aoPublicar(resultado.post).catch((e) => ctx.registrarFalha('previa', e));
    res.status(resultado.repetido ? 200 : 201).json({ post: postPublico(ctx, await buscarPost(ctx, resultado.id, req.usuario.id)), pontos: resultado.pontos, ...(resultado.repetido && { repetido: true }) });
  });

  /** O post com os COMENTARIOS_JUNTO comentários mais novos. Com ?comentarios=0 vem só o post: todos saem em páginas na rota abaixo. */
  r.get('/:id', async (req, res) => {
    const p = await buscarPost(ctx, req.params.id, req.usuario?.id ?? 0);
    const post = await comPontos(ctx, p);
    if (req.query.comentarios === '0') return res.json({ post });
    const comentarios = await ctx.db.all(
      `SELECT c.*, u.nome, u.usuario, ${FOTO('u.id')} AS foto FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
       WHERE c.post_id = ? ORDER BY c.id DESC LIMIT ?`,
      [p.id, COMENTARIOS_JUNTO],
    );
    res.json({ post, comentarios: comentarios.reverse().map(comentarioPublico) });
  });

  r.get('/:id/comentarios', async (req, res) => {
    const post = await buscarPost(ctx, req.params.id);
    res.json(await listarComentarios(ctx, post, req.usuario?.id ?? 0, req.query));
  });

  r.post('/:id/curtida', exigirLogin, async (req, res) => {
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    let nova = null; // só a primeira curtida da pessoa no post avisa o autor: descurtir e curtir de novo não toca o sino
    const pontos = await emTransacao(async (t) => {
      // Trava quem curte e o autor: os limites do dia dos dois são conferidos sem outra ação no meio.
      await travarQuemAge(t.db, req.usuario.id, post.usuario_id);
      await conferirNoAr(t, post.id);
      const existente = await t.db.get('SELECT * FROM curtidas WHERE post_id = ? AND usuario_id = ?', [post.id, req.usuario.id]);
      if (existente?.ativa) return { engajador: 0, criador: 0, motivo: 'ja_curtiu' };
      if (existente) {
        // Curtir de novo depois de descurtir volta a curtida, mas não pontua de novo.
        await t.db.run('UPDATE curtidas SET ativa = 1 WHERE id = ?', [existente.id]);
        return { engajador: 0, criador: 0, motivo: 'ja_pontuou' };
      }
      await conferirCooldown(t, req.usuario.id);
      const { rows } = await t.db.run('INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em) VALUES (?, ?, 1, ?) RETURNING *', [
        post.id,
        req.usuario.id,
        ctx.agora(),
      ]);
      nova = rows[0];
      return pontuarCurtida(t, { curtida: nova, post });
    });
    res.json({ post: await comPontos(ctx, await buscarPost(ctx, post.id, req.usuario.id)), pontos });
    if (nova) notificar(ctx, { para: post.usuario_id, por: req.usuario.id, tipo: 'curtida', postId: post.id, em: nova.criado_em });
  });

  r.delete('/:id/curtida', exigirLogin, async (req, res) => {
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    await emTransacao(async (t) => {
      await travarQuemAge(t.db, req.usuario.id, post.usuario_id);
      // Descurtir um post que acabou de sair do ar não acharia os pontos do autor, e eles voltariam com o post.
      await conferirNoAr(t, post.id);
      const curtida = await t.db.get('SELECT * FROM curtidas WHERE post_id = ? AND usuario_id = ? AND ativa = 1', [post.id, req.usuario.id]);
      if (!curtida) return;
      await t.db.run('UPDATE curtidas SET ativa = 0 WHERE id = ?', [curtida.id]);
      // Descurtir devolve os pontos de quem curtiu e do autor.
      await estornar(t, 'curtida', curtida.id);
      await esquecerCurtida(t, post, curtida.id);
    });
    res.json({ post: await comPontos(ctx, await buscarPost(ctx, post.id, req.usuario.id)) });
  });

  r.post('/:id/comentarios', exigirLogin, async (req, res) => {
    const regras = ctx.regras();
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    const conteudo = texto(req.body?.texto);
    if (!conteudo) throw erro(400, 'Escreva um comentário.', { campo: 'texto' });
    if (conteudo.length > regras.texto.comentarioMax) {
      throw erro(400, `O comentário pode ter até ${regras.texto.comentarioMax} caracteres.`, { campo: 'texto' });
    }
    const resultado = await emTransacao(async (t) => {
      await travarQuemAge(t.db, req.usuario.id, post.usuario_id);
      await conferirNoAr(t, post.id);
      const repetido = await comentarioRepetido(t, { post, usuarioId: req.usuario.id, conteudo, repetindoHa: req.body?.repetindoHa });
      if (repetido) return { comentario: repetido, pontos: await pontosDoComentario(t, repetido.id), repetido: true };
      await conferirCooldown(t, req.usuario.id);
      const { rows } = await t.db.run('INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (?, ?, ?, ?) RETURNING *', [
        post.id,
        req.usuario.id,
        conteudo,
        ctx.agora(),
      ]);
      const comentario = rows[0];
      return { comentario, pontos: await pontuarComentario(t, { comentario, post }) };
    });
    const c = resultado.comentario;
    const { foto: minhaFoto } = await ctx.db.get(`SELECT ${FOTO('?::int')} AS foto`, [req.usuario.id]);
    res.status(resultado.repetido ? 200 : 201).json({
      comentario: comentarioPublico({
        ...c,
        nome: req.usuario.nome,
        usuario: req.usuario.usuario,
        foto: minhaFoto,
        pontuou: resultado.pontos.engajador + resultado.pontos.criador > 0,
      }),
      pontos: resultado.pontos,
      pontosGerados: await pontosGerados(ctx, post.id),
      pontosAoComentar: await pontosAoComentarEm(ctx, post.id, req.usuario.id),
      ...(resultado.repetido && { repetido: true }),
    });
    if (!resultado.repetido) notificar(ctx, { para: post.usuario_id, por: req.usuario.id, tipo: 'comentario', postId: post.id, refId: c.id, em: c.criado_em });
  });

  /**
   * Editar título e descrição do próprio post. O link não muda: ele é o que identifica o post
   * (trocar o link seria divulgar outro conteúdo com as curtidas e comentários deste).
   * Editar não mexe em pontos.
   */
  r.put('/:id', exigirLogin, async (req, res) => {
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    if (post.usuario_id !== req.usuario.id) throw erro(403, 'Só quem publicou pode editar este post.');
    const enviado = analisarLink(req.body?.url);
    const chave = enviado && chaveDoPost(enviado.url, enviado.rede)?.chave;
    const mesmoLink = enviado?.url === post.url || (chave && chave === chaveDoPost(post.url, post.rede)?.chave);
    if (req.body?.url !== undefined && texto(req.body.url) !== post.url && !mesmoLink) {
      throw erro(400, 'O link do post não pode ser trocado. Para divulgar outro link, publique um post novo.', { campo: 'url' });
    }
    const { titulo, descricao } = validarTextos(req.body);
    if (titulo !== post.titulo || descricao !== post.descricao) {
      await ctx.db.run('UPDATE posts SET titulo = ?, descricao = ?, editado_em = ? WHERE id = ? AND removido_em IS NULL', [titulo, descricao, ctx.agora(), post.id]);
    }
    res.json({ post: postPublico(ctx, await buscarPost(ctx, post.id, req.usuario.id)) });
  });

  /**
   * Apagar um comentário. O texto sai do banco; fica só o registro de que ele existiu (comentarios_apagados).
   * Os pontos seguem a regra de remover um post:
   * - quem comentou apaga o próprio: os pontos de todos ficam (foram ganhos de verdade);
   * - o admin remove: quem comentou perde os pontos que ganhou com ele, e quem postou mantém os que recebeu.
   * Nos dois casos, comentar de novo no mesmo post não pontua outra vez (pontuarComentario).
   */
  r.delete('/:id/comentarios/:comentarioId', exigirLogin, async (req, res) => {
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    const naoExiste = () => erro(404, 'Este comentário não existe mais.');
    const id = paraId(req.params.comentarioId);
    const c = await ctx.db.get('SELECT usuario_id FROM comentarios WHERE id = ? AND post_id = ?', [id, post.id]);
    if (!c) throw naoExiste();
    const autor = c.usuario_id === req.usuario.id;
    if (!autor && !ctx.ehAdmin(req.usuario)) throw erro(403, 'Só quem comentou ou quem administra pode apagar este comentário.');
    let denunciaram = [];
    await emTransacao(async (t) => {
      await travarQuemAge(t.db, req.usuario.id, post.usuario_id, c.usuario_id);
      await conferirNoAr(t, post.id);
      const { rows } = await t.db.run('DELETE FROM comentarios WHERE id = ? RETURNING *', [id]);
      // Outro pedido apagou antes (dois cliques, dois aparelhos).
      if (!rows.length) throw naoExiste();
      await t.db.run(
        `INSERT INTO comentarios_apagados (comentario_id, post_id, usuario_id, criado_em, apagado_em, pontuou)
         VALUES (@id, @post, @quem, @criado, @agora,
           CASE WHEN EXISTS (SELECT 1 FROM lancamentos WHERE ref_tipo = 'comentario' AND ref_id = @id) THEN 1 ELSE 0 END)`,
        { id, post: post.id, quem: c.usuario_id, criado: rows[0].criado_em, agora: ctx.agora() },
      );
      denunciaram = await resolverDenuncias(t, 'comentario', id, { por: req.usuario.id, resultado: 'removido' });
      if (autor) return;
      await t.db.run("DELETE FROM lancamentos WHERE ref_tipo = 'comentario' AND ref_id = ? AND usuario_id = ?", [id, c.usuario_id]);
      await auditar(t, req.usuario, 'comentario_removido', { alvoId: id });
    });
    if (!autor) ctx.registrarAcao(req, 'comentario_removido');
    res.json({ motivo: autor ? 'autor' : 'moderacao', post: await comPontos(ctx, await buscarPost(ctx, post.id, req.usuario.id)) });
    // Como no post: quem apaga por conta própria não analisou denúncia nenhuma.
    if (ctx.ehAdmin(req.usuario)) avisarDecisao(ctx, denunciaram, { por: req.usuario.id, resultado: 'removido' });
  });

  /**
   * Remover um post. Ele some do feed, do perfil e dos destaques, mas a linha fica no banco.
   * - O autor apaga o próprio post: os pontos de todos ficam (foram ganhos de verdade).
   * - O admin remove (spam, link quebrado, fora do tema): os pontos que o AUTOR ganhou com o post
   *   saem do livro-razão e o link continua bloqueado. Ficam guardados: o admin pode devolver o post (src/remocoes.js). Quem curtiu ou comentou agiu de boa-fé e
   *   mantém os pontos (e o saldo de ninguém fica negativo por culpa de outra pessoa).
   * Nos dois casos o link continua bloqueado: apagar e divulgar de novo faria todos pontuarem
   * outra vez pelo mesmo post.
   */
  r.delete('/:id', exigirLogin, async (req, res) => {
    const post = await buscarPost(ctx, req.params.id, req.usuario.id);
    const autor = post.usuario_id === req.usuario.id;
    if (!autor && !ctx.ehAdmin(req.usuario)) throw erro(403, 'Só quem publicou ou quem administra pode remover este post.');
    const motivo = autor ? 'autor' : 'moderacao';
    let auditado = false;
    let denunciaram = [];
    const estornados = await emTransacao(async (t) => {
      // Mesma ordem de quem curte (pessoas, depois o post) e o autor travado: os pontos dele não mudam no meio do estorno.
      await travarQuemAge(t.db, req.usuario.id, post.usuario_id);
      const { changes } = await t.db.run(
        'UPDATE posts SET removido_em = ?, removido_por = ?, removido_motivo = ? WHERE id = ? AND removido_em IS NULL',
        [ctx.agora(), req.usuario.id, motivo, post.id],
      );
      // Outro pedido removeu antes (dois cliques): nada a fazer.
      if (!changes) return 0;
      denunciaram = await resolverDenuncias(t, 'post', post.id, { por: req.usuario.id, resultado: 'removido' });
      if (motivo === 'autor') return 0;
      await auditar(t, req.usuario, 'post_removido', { alvoId: post.id });
      auditado = true;
      return tirarPontosDoPost(t, post);
    });
    ctx.previas.limpar();
    if (auditado) ctx.registrarAcao(req, 'post_removido');
    res.json({ removido: true, motivo, lancamentosEstornados: estornados });
    if (auditado) notificar(ctx, { para: post.usuario_id, por: req.usuario.id, tipo: 'post_removido', postId: post.id });
    // Quem postou e apagou por conta própria não analisou denúncia nenhuma: só a remoção de quem administra avisa.
    if (ctx.ehAdmin(req.usuario)) avisarDecisao(ctx, denunciaram, { por: req.usuario.id, resultado: 'removido' });
  });

  return r;
}

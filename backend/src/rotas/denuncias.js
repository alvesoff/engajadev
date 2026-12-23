import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao } from '../db.js';
import { auditar } from '../auditoria.js';
import { exigirLogin, exigirAdmin } from './auth.js';
import { devolverPost, listarRemovidos } from '../remocoes.js';
import { denunciar, filaDeComentarios, filaDeDenuncias, motivosDe, resolverDenuncias, MOTIVOS } from '../denuncias.js';

export function rotasDenuncias(ctx) {
  const r = Router();
  const admin = exigirAdmin(ctx, 'Só quem administra vê as denúncias.');
  const postNoAr = async (id) => {
    const post = await ctx.db.get('SELECT * FROM posts WHERE id = ?', [paraId(id)]);
    if (!post) throw erro(404, 'Post não encontrado.');
    if (post.removido_em) throw erro(404, 'Este post foi removido.');
    return post;
  };
  /** O comentário, se ele e o post estão no ar. `postId` (do endereço) confere que ele é daquele post. */
  const comentarioNoAr = async (id, postId) => {
    const c = await ctx.db.get('SELECT * FROM comentarios WHERE id = ?', [paraId(id)]);
    if (!c || (postId !== undefined && c.post_id !== paraId(postId))) throw erro(404, 'Este comentário não existe mais.');
    await postNoAr(c.post_id);
    return c;
  };

  // ?de=comentario: os motivos que valem para um comentário.
  r.get('/denuncias/motivos', (req, res) => res.json({ motivos: motivosDe(req.query.de === 'comentario' ? 'comentario' : 'post') }));

  r.post('/posts/:id/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, 'post', await postNoAr(req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.post('/posts/:id/comentarios/:comentarioId/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, 'comentario', await comentarioNoAr(req.params.comentarioId, req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.get('/admin/denuncias', admin, async (_req, res) => {
    res.json({ fila: await filaDeDenuncias(ctx), comentarios: await filaDeComentarios(ctx), motivos: MOTIVOS });
  });

  // "Manter": a moderação olhou e o post ou comentário fica. Para remover, use o DELETE dele, em /api/posts
  // (as denúncias abertas são fechadas como "removido").
  const manter = (tipo, nome, acao, buscar) => async (req, res) => {
    const alvo = await buscar(req);
    const fechadas = await transacao(ctx.db, async (db) => {
      const t = { ...ctx, db };
      const n = await resolverDenuncias(t, tipo, alvo.id, { por: req.usuario.id, resultado: 'mantido' });
      if (!n) throw erro(404, `Este ${nome} não tem denúncias abertas.`);
      await auditar(t, req.usuario, acao, { alvoId: alvo.id });
      return n;
    });
    ctx.registrarAcao(req, acao);
    res.json({ fechadas });
  };
  r.post('/admin/denuncias/:postId/manter', admin, manter('post', 'post', 'denuncias_mantidas', (req) => postNoAr(req.params.postId)));
  r.post(
    '/admin/denuncias/comentarios/:comentarioId/manter',
    admin,
    manter('comentario', 'comentário', 'denuncias_de_comentario_mantidas', (req) => comentarioNoAr(req.params.comentarioId)),
  );

  // Posts que a moderação tirou do ar, e a volta de um que saiu por engano.
  r.get('/admin/posts-removidos', admin, async (req, res) => res.json(await listarRemovidos(ctx, req.query)));
  r.post('/admin/posts/:postId/devolver', admin, async (req, res) => {
    const feito = await devolverPost(ctx, req.usuario, req.params.postId);
    ctx.registrarAcao(req, 'post_devolvido');
    res.json(feito);
  });

  return r;
}

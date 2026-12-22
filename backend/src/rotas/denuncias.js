import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao } from '../db.js';
import { auditar } from '../auditoria.js';
import { exigirLogin, exigirAdmin } from './auth.js';
import { denunciar, filaDeDenuncias, resolverDenuncias, MOTIVOS } from '../denuncias.js';

export function rotasDenuncias(ctx) {
  const r = Router();
  const admin = exigirAdmin(ctx, 'Só quem administra vê as denúncias.');
  const postNoAr = async (id) => {
    const post = await ctx.db.get('SELECT * FROM posts WHERE id = ?', [paraId(id)]);
    if (!post) throw erro(404, 'Post não encontrado.');
    if (post.removido_em) throw erro(404, 'Este post foi removido.');
    return post;
  };

  r.get('/denuncias/motivos', (_req, res) => res.json({ motivos: MOTIVOS }));

  r.post('/posts/:id/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, await postNoAr(req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.get('/admin/denuncias', admin, async (_req, res) => {
    res.json({ fila: await filaDeDenuncias(ctx), motivos: MOTIVOS });
  });

  // "Manter": a moderação olhou e o post fica. Para remover, use DELETE /api/posts/:id
  // (as denúncias abertas do post são fechadas como "removido").
  r.post('/admin/denuncias/:postId/manter', admin, async (req, res) => {
    const post = await postNoAr(req.params.postId);
    const fechadas = await transacao(ctx.db, async (db) => {
      const t = { ...ctx, db };
      const n = await resolverDenuncias(t, post.id, { por: req.usuario.id, resultado: 'mantido' });
      if (!n) throw erro(404, 'Este post não tem denúncias abertas.');
      await auditar(t, req.usuario, 'denuncias_mantidas', { alvoId: post.id });
      return n;
    });
    ctx.registrarAcao(req, 'denuncias_mantidas');
    res.json({ fechadas });
  });

  return r;
}

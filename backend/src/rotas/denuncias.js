import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao, travarPessoas } from '../db.js';
import { auditar } from '../auditoria.js';
import { exigirLogin, exigirAdmin } from './auth.js';
import { devolverPost, listarRemovidos } from '../remocoes.js';
import { apagarFoto } from '../fotos.js';
import {
  avisarDecisao, denunciar, filaDeComentarios, filaDeDenuncias, filaDePerfis, motivosDe, resolverDenuncias, MOTIVOS, MOTIVOS_DE_PERFIL, NOME_NEUTRO,
} from '../denuncias.js';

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

  /** O perfil denunciado, no formato que denunciar() espera: o dono dele é a própria pessoa. */
  const comoAlvo = (u) => {
    if (!u) throw erro(404, 'Pessoa não encontrada.');
    return { id: u.id, usuario_id: u.id };
  };
  const perfilNoAr = async (id) => comoAlvo(await ctx.db.get('SELECT id FROM usuarios WHERE id = ? AND excluido_em IS NULL', [paraId(id)]));

  // ?de=comentario ou ?de=perfil: os motivos que valem para um comentário ou para um perfil.
  r.get('/denuncias/motivos', (req, res) => res.json({ motivos: motivosDe(['comentario', 'perfil'].includes(req.query.de) ? req.query.de : 'post') }));

  r.post('/posts/:id/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, 'post', await postNoAr(req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.post('/posts/:id/comentarios/:comentarioId/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, 'comentario', await comentarioNoAr(req.params.comentarioId, req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.post('/usuarios/:usuario/denuncias', exigirLogin, async (req, res) => {
    const u = await ctx.db.get('SELECT id FROM usuarios WHERE lower(usuario) = lower(?) AND excluido_em IS NULL', [req.params.usuario.replace(/^@/, '')]);
    await denunciar(ctx, req.usuario, 'perfil', comoAlvo(u), req.body);
    res.status(201).json({ ok: true });
  });

  r.get('/admin/denuncias', admin, async (req, res) => {
    const eu = req.usuario.id;
    res.json({
      fila: await filaDeDenuncias(ctx, eu),
      comentarios: await filaDeComentarios(ctx, eu),
      perfis: await filaDePerfis(ctx, eu),
      motivos: { ...MOTIVOS, ...MOTIVOS_DE_PERFIL },
    });
  });

  /**
   * Uma decisão da moderação: fecha as denúncias abertas, faz `mudar` (se houver) e guarda quem decidiu, tudo ou nada.
   * Só quem fechou alguma denúncia segue: com dois pedidos juntos, um decide e avisa; o outro leva 404.
   */
  const decidir = (tipo, nome, acao, resultado, buscar, mudar) => async (req, res) => {
    const alvo = await buscar(req);
    const por = req.usuario.id;
    // Quem administra e foi denunciado não decide o próprio caso.
    if (alvo.usuario_id === por) throw erro(403, `A denúncia é do seu ${nome}: outra pessoa que administra precisa decidir.`);
    const denunciaram = await transacao(ctx.db, async (db) => {
      const t = { ...ctx, db };
      // Na mesma ordem de excluir a conta: a pessoa, depois as denúncias dela.
      if (tipo === 'perfil') await travarPessoas(db, alvo.id);
      const quem = await resolverDenuncias(t, tipo, alvo.id, { por, resultado });
      if (!quem.length) throw erro(404, `Este ${nome} não tem denúncias abertas.`);
      await mudar?.(t, alvo);
      await auditar(t, req.usuario, acao, { alvoId: alvo.id });
      return quem;
    });
    ctx.registrarAcao(req, acao);
    if (mudar) ctx.cache.limpar(); // o nome e a foto aparecem no placar
    res.json({ fechadas: denunciaram.length });
    avisarDecisao(ctx, denunciaram, { por, resultado });
  };

  // "Manter": a moderação olhou e o post, comentário ou perfil fica como está. Para remover um post ou comentário, use o
  // DELETE dele, em /api/posts (as denúncias abertas são fechadas como "removido").
  r.post('/admin/denuncias/:postId/manter', admin, decidir('post', 'post', 'denuncias_mantidas', 'mantido', (req) => postNoAr(req.params.postId)));
  r.post(
    '/admin/denuncias/comentarios/:comentarioId/manter',
    admin,
    decidir('comentario', 'comentário', 'denuncias_de_comentario_mantidas', 'mantido', (req) => comentarioNoAr(req.params.comentarioId)),
  );
  r.post('/admin/denuncias/perfis/:perfilId/manter', admin, decidir('perfil', 'perfil', 'denuncias_de_perfil_mantidas', 'mantido', (req) => perfilNoAr(req.params.perfilId)));

  // "Limpar": o nome vira um texto neutro, a bio fica vazia e a foto é apagada. A conta, o @usuário, os posts e os pontos continuam, e a
  // pessoa pode escrever outro nome em Minha conta.
  r.post(
    '/admin/denuncias/perfis/:perfilId/limpar',
    admin,
    decidir('perfil', 'perfil', 'perfil_limpo', 'removido', (req) => perfilNoAr(req.params.perfilId), async (t, alvo) => {
      await t.db.run("UPDATE usuarios SET nome = ?, bio = '' WHERE id = ?", [NOME_NEUTRO, alvo.id]);
      await apagarFoto(t.db, alvo.id);
    }),
  );
  // Só a foto é o problema: ela sai, e o nome e a bio ficam.
  r.post(
    '/admin/denuncias/perfis/:perfilId/remover-foto',
    admin,
    decidir('perfil', 'perfil', 'foto_removida', 'removido', (req) => perfilNoAr(req.params.perfilId), async (t, alvo) => {
      if (!(await apagarFoto(t.db, alvo.id))) throw erro(404, 'Este perfil não tem mais foto.');
    }),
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

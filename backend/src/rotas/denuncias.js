import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao, travarPessoas } from '../db.js';
import { auditar } from '../auditoria.js';
import { exigirLogin, exigirAdmin } from './auth.js';
import { avisarDecisao, denunciar, filaDeDenuncias, filaDePerfis, motivosDe, resolverDenuncias, MOTIVOS, MOTIVOS_DE_PERFIL, NOME_NEUTRO } from '../denuncias.js';

export function rotasDenuncias(ctx) {
  const r = Router();
  const admin = exigirAdmin(ctx, 'Só quem administra vê as denúncias.');
  const postNoAr = async (id) => {
    const post = await ctx.db.get('SELECT * FROM posts WHERE id = ?', [paraId(id)]);
    if (!post) throw erro(404, 'Post não encontrado.');
    if (post.removido_em) throw erro(404, 'Este post foi removido.');
    return post;
  };
  /** O perfil denunciado, no formato que denunciar() espera: o dono dele é a própria pessoa. */
  const comoAlvo = (u) => {
    if (!u) throw erro(404, 'Pessoa não encontrada.');
    return { id: u.id, usuario_id: u.id };
  };
  // Quem administra e foi denunciado não decide o próprio caso.
  const perfilParaDecidir = async (req) => {
    const alvo = comoAlvo(await ctx.db.get('SELECT id FROM usuarios WHERE id = ? AND excluido_em IS NULL', [paraId(req.params.perfilId)]));
    if (alvo.id === req.usuario.id) throw erro(403, 'A denúncia é do seu perfil: outra pessoa que administra precisa decidir.');
    return alvo;
  };

  // ?de=perfil: os motivos que valem para um perfil.
  r.get('/denuncias/motivos', (req, res) => res.json({ motivos: motivosDe(req.query.de === 'perfil' ? 'perfil' : 'post') }));

  r.post('/posts/:id/denuncias', exigirLogin, async (req, res) => {
    await denunciar(ctx, req.usuario, 'post', await postNoAr(req.params.id), req.body);
    res.status(201).json({ ok: true });
  });

  r.post('/usuarios/:usuario/denuncias', exigirLogin, async (req, res) => {
    const u = await ctx.db.get('SELECT id FROM usuarios WHERE lower(usuario) = lower(?) AND excluido_em IS NULL', [req.params.usuario.replace(/^@/, '')]);
    await denunciar(ctx, req.usuario, 'perfil', comoAlvo(u), req.body);
    res.status(201).json({ ok: true });
  });

  r.get('/admin/denuncias', admin, async (req, res) => {
    const eu = req.usuario.id;
    res.json({ fila: await filaDeDenuncias(ctx, eu), perfis: await filaDePerfis(ctx, eu), motivos: { ...MOTIVOS, ...MOTIVOS_DE_PERFIL } });
  });

  /**
   * Uma decisão da moderação: fecha as denúncias abertas, faz `mudar` (se houver) e guarda quem decidiu, tudo ou nada.
   * Só quem fechou alguma denúncia segue: com dois pedidos juntos, um decide e avisa; o outro leva 404.
   */
  const decidir = (tipo, nome, acao, resultado, buscar, mudar) => async (req, res) => {
    const alvo = await buscar(req);
    const por = req.usuario.id;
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
    if (mudar) ctx.cache.limpar(); // o nome aparece no placar
    res.json({ fechadas: denunciaram.length });
    avisarDecisao(ctx, denunciaram, { por, resultado });
  };

  // "Manter": a moderação olhou e o post ou perfil fica como está. Para remover um post, use DELETE /api/posts/:id
  // (as denúncias abertas são fechadas como "removido").
  r.post('/admin/denuncias/:postId/manter', admin, decidir('post', 'post', 'denuncias_mantidas', 'mantido', (req) => postNoAr(req.params.postId)));
  r.post('/admin/denuncias/perfis/:perfilId/manter', admin, decidir('perfil', 'perfil', 'denuncias_de_perfil_mantidas', 'mantido', perfilParaDecidir));

  // "Limpar": o nome vira um texto neutro e a bio fica vazia. A conta, o @usuário, os posts e os pontos continuam, e a
  // pessoa pode escrever outro nome em Minha conta.
  r.post(
    '/admin/denuncias/perfis/:perfilId/limpar',
    admin,
    decidir('perfil', 'perfil', 'perfil_limpo', 'removido', perfilParaDecidir, (t, alvo) =>
      t.db.run("UPDATE usuarios SET nome = ?, bio = '' WHERE id = ?", [NOME_NEUTRO, alvo.id]),
    ),
  );

  return r;
}

import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { exigirLogin } from './auth.js';
import { premioPublico, resgatar, listarResgates, mudarStatus, validarPremio, STATUS } from '../premios.js';

export function rotasPremios(ctx) {
  const r = Router();
  const admin = (req, _res, next) => {
    if (!ctx.ehAdmin(req.usuario)) return next(erro(403, 'Só quem administra pode cuidar dos prêmios.'));
    next();
  };

  // Catálogo público: só os prêmios ativos, do mais barato para o mais caro.
  r.get('/premios', async (_req, res) => {
    const premios = (await ctx.db.all('SELECT * FROM premios WHERE ativo = 1 ORDER BY custo, id')).map(premioPublico);
    res.json({ premios });
  });

  r.post('/premios/:id/resgatar', exigirLogin, async (req, res) => {
    const resultado = await resgatar(ctx, req.usuario, req.params.id, { postId: req.body?.postId });
    res.status(201).json(resultado);
  });

  // ---- admin ----
  r.get('/admin/premios', exigirLogin, admin, async (_req, res) => {
    res.json({ premios: (await ctx.db.all('SELECT * FROM premios ORDER BY ativo DESC, custo, id')).map(premioPublico) });
  });

  r.post('/admin/premios', exigirLogin, admin, async (req, res) => {
    const p = validarPremio(req.body ?? {});
    const novo = await ctx.db.get(
      `INSERT INTO premios (nome, descricao, custo, estoque, tipo, dias_destaque, ativo, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      [p.nome, p.descricao, p.custo, p.estoque, p.tipo, p.diasDestaque, p.ativo ? 1 : 0, ctx.agora()],
    );
    res.status(201).json(premioPublico(novo));
  });

  r.put('/admin/premios/:id', exigirLogin, admin, async (req, res) => {
    const atual = await ctx.db.get('SELECT * FROM premios WHERE id = ?', [paraId(req.params.id)]);
    if (!atual) throw erro(404, 'Prêmio não encontrado.');
    const p = validarPremio(req.body ?? {}, premioPublico(atual));
    const novo = await ctx.db.get(
      'UPDATE premios SET nome = ?, descricao = ?, custo = ?, estoque = ?, tipo = ?, dias_destaque = ?, ativo = ? WHERE id = ? RETURNING *',
      [p.nome, p.descricao, p.custo, p.estoque, p.tipo, p.diasDestaque, p.ativo ? 1 : 0, atual.id],
    );
    res.json(premioPublico(novo));
  });

  r.get('/admin/resgates', exigirLogin, admin, async (req, res) => {
    const status = STATUS.includes(req.query.status) ? req.query.status : undefined;
    res.json({ resgates: await listarResgates(ctx, { status }) });
  });

  r.put('/admin/resgates/:id', exigirLogin, admin, async (req, res) => {
    res.json(await mudarStatus(ctx, req.params.id, req.body?.status));
  });

  return r;
}

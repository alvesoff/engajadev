import { Router } from 'express';
import { erro, paraId } from '../erros.js';
import { transacao } from '../db.js';
import { auditar } from '../auditoria.js';
import { notificar } from '../notificacoes.js';
import { exigirLogin, exigirAdmin } from './auth.js';
import { premioPublico, resgatar, listarResgates, mudarStatus, validarPremio, STATUS } from '../premios.js';

export function rotasPremios(ctx) {
  const r = Router();
  const admin = exigirAdmin(ctx, 'Só quem administra pode cuidar dos prêmios.');

  // Catálogo público: só os prêmios ativos, do mais barato para o mais caro.
  r.get('/premios', async (_req, res) => {
    const premios = (await ctx.db.all('SELECT * FROM premios WHERE ativo = 1 ORDER BY custo, id')).map(premioPublico);
    res.json({ premios });
  });

  r.post('/premios/:id/resgatar', exigirLogin, async (req, res) => {
    const resultado = await resgatar(ctx, req.usuario, req.params.id, { postId: req.body?.postId, chave: req.body?.chave, custo: req.body?.custo });
    res.status(resultado.repetido ? 200 : 201).json(resultado);
  });

  // ---- admin ----
  r.get('/admin/premios', admin, async (_req, res) => {
    res.json({ premios: (await ctx.db.all('SELECT * FROM premios ORDER BY ativo DESC, custo, id')).map(premioPublico) });
  });

  r.post('/admin/premios', admin, async (req, res) => {
    const p = validarPremio(req.body ?? {});
    const novo = await transacao(ctx.db, async (db) => {
      const criado = await db.get(
        `INSERT INTO premios (nome, descricao, custo, estoque, tipo, dias_destaque, ativo, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
        [p.nome, p.descricao, p.custo, p.estoque, p.tipo, p.diasDestaque, p.ativo ? 1 : 0, ctx.agora()],
      );
      await auditar({ ...ctx, db }, req.usuario, 'premio_criado', { alvoId: criado.id });
      return criado;
    });
    ctx.registrarAcao(req, 'premio_criado');
    res.status(201).json(premioPublico(novo));
  });

  r.put('/admin/premios/:id', admin, async (req, res) => {
    const { novo, campos } = await transacao(ctx.db, async (db) => {
      // FOR UPDATE: um resgate no meio da edição espera a vez. Sem isso, mudar só o preço regravaria o estoque antigo.
      const atual = await db.get('SELECT * FROM premios WHERE id = ? FOR UPDATE', [paraId(req.params.id)]);
      if (!atual) throw erro(404, 'Prêmio não encontrado.');
      const antes = premioPublico(atual);
      const p = validarPremio(req.body ?? {}, antes);
      const mudados = Object.keys(p).filter((c) => p[c] !== antes[c]);
      if (!mudados.length) return { novo: atual, campos: mudados };
      const editado = await db.get(
        'UPDATE premios SET nome = ?, descricao = ?, custo = ?, estoque = ?, tipo = ?, dias_destaque = ?, ativo = ? WHERE id = ? RETURNING *',
        [p.nome, p.descricao, p.custo, p.estoque, p.tipo, p.diasDestaque, p.ativo ? 1 : 0, atual.id],
      );
      await auditar({ ...ctx, db }, req.usuario, 'premio_editado', { alvoId: atual.id, campos: mudados });
      return { novo: editado, campos: mudados };
    });
    if (campos.length) ctx.registrarAcao(req, 'premio_editado');
    res.json(premioPublico(novo));
  });

  r.get('/admin/resgates', admin, async (req, res) => {
    const status = STATUS.includes(req.query.status) ? req.query.status : undefined;
    res.json(await listarResgates(ctx, { status, antes: req.query.antes, limite: req.query.limite }));
  });

  r.put('/admin/resgates/:id', admin, async (req, res) => {
    const resgate = await mudarStatus(ctx, req.params.id, req.body?.status, req.usuario);
    ctx.registrarAcao(req, `resgate_${resgate.status}`);
    res.json(resgate);
    notificar(ctx, { para: resgate.usuario.id, por: req.usuario.id, tipo: 'resgate', refId: resgate.id });
  });

  return r;
}

import { Router } from 'express';
import { exigirAdmin } from './auth.js';
import { listarAcoes } from '../auditoria.js';

export function rotasAuditoria(ctx) {
  const r = Router();
  r.get('/admin/auditoria', exigirAdmin(ctx, 'Só quem administra vê o histórico de ações.'), async (req, res) => {
    res.json(await listarAcoes(ctx, { antes: req.query.antes, limite: req.query.limite }));
  });
  return r;
}

import { Router } from 'express';
import { exigirLogin } from './auth.js';
import { resumoCarteira, extrato, postsRemovidos } from '../carteira.js';
import { resgatesDe } from '../premios.js';

export function rotasCarteira(ctx) {
  const r = Router();
  r.get('/', exigirLogin, async (req, res) => {
    const itens = await extrato(ctx, req.usuario.id, { antes: req.query.antes, limite: req.query.limite });
    res.json({
      ...(await resumoCarteira(ctx, req.usuario.id)),
      extrato: itens,
      proximo: itens.length ? itens.at(-1).id : null,
      resgates: await resgatesDe(ctx, req.usuario.id),
      removidos: await postsRemovidos(ctx, req.usuario.id),
    });
  });
  return r;
}

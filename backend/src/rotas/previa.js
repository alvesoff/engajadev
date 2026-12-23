import { Router } from 'express';
import { analisarLink } from '../redes.js';
import { exigirLogin } from './auth.js';

/**
 * POST /api/previa { url }: título e descrição que a rede informa para o link, enquanto a pessoa escreve o post.
 * Responde sempre 200, com { previa: null } quando não dá para buscar: a tela nunca fica presa por causa disto.
 */
export function rotasPrevia(ctx) {
  const r = Router();
  r.post('/', exigirLogin, async (req, res) => {
    const link = typeof req.body?.url === 'string' ? analisarLink(req.body.url) : null;
    res.json({ previa: link && (await ctx.previas.obter(link, req.usuario.id)) });
  });
  return r;
}

import { Router } from 'express';
import { analisarLink } from '../redes.js';
import { erro } from '../erros.js';
import { criarContadorJanela, redeDoIp } from '../limite.js';
import { lerImagem } from '../previas.js';
import { exigirLogin } from './auth.js';

/**
 * POST /api/previa { url }: o que a rede informa do link, enquanto a pessoa escreve o post.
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

/**
 * GET /api/previa/imagens/:nome: a capa guardada, tão pública quanto o feed. Fica fora do limite geral de leituras (uma
 * página do feed pede várias), com um teto próprio por IP. O nome é sorteado e muda quando a imagem muda, então ela pode ficar
 * guardada no navegador e na Vercel, que fica no meio (s-maxage): sai daqui uma vez para todo mundo, e não uma por pessoa. Só
 * meia hora em cada um, porque o post pode sair do ar: os tempos somam, e a capa some em até uma hora. A foto de
 * perfil não: precisa sumir na hora em que a pessoa a remove (fotos.js).
 */
export function rotasImagensDaPrevia(ctx, { porMinuto = 1500 } = {}) {
  const r = Router();
  const leituras = criarContadorJanela({ janelaMs: 60_000, agora: ctx.agora });
  r.get('/:nome', async (req, res) => {
    const { esperaSegundos } = leituras.reservar(redeDoIp(req.ip), porMinuto);
    if (esperaSegundos) {
      res.setHeader('Retry-After', String(esperaSegundos));
      throw erro(429, 'Muitos pedidos a partir desta rede. Espere um pouco e tente de novo.', { esperarSegundos: esperaSegundos });
    }
    const imagem = /^[\w-]{22}\.jpg$/.test(req.params.nome) ? await lerImagem(ctx.db, req.params.nome) : undefined;
    if (!imagem) throw erro(404, 'Imagem não encontrada.');
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=1800, s-maxage=1800, immutable' });
    res.send(Buffer.from(imagem.dados));
  });
  return r;
}

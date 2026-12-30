import { Router } from 'express';
import { analisarLink } from '../redes.js';
import { erro, naoConectado } from '../erros.js';
import { criarContadorJanela, redeDoIp } from '../limite.js';
import { exigirLogin, lerSessao } from './auth.js';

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
 * GET /api/previa/imagens/:nome: a capa guardada, para quem está conectado. Fica fora do limite geral de leituras (uma página
 * do feed pede várias), com um teto próprio por IP. A sessão e a imagem saem na mesma ida ao banco, e quem não está conectado
 * recebe sempre o mesmo 401, exista a capa ou não. Ela só fica guardada no navegador da pessoa (private), nunca na Vercel, que
 * a entregaria sem conferir a sessão. Por meia hora: o nome muda quando a imagem muda, mas o post pode sair do ar.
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
    const nome = /^[\w-]{22}\.jpg$/.test(req.params.nome) ? req.params.nome : null;
    const sessao = await lerSessao(ctx, req, { colunas: 'pi.dados', juntar: 'LEFT JOIN previa_imagens pi ON pi.nome = ?', valores: [nome] });
    if (!sessao) throw naoConectado();
    if (!sessao.dados) throw erro(404, 'Imagem não encontrada.');
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=1800, immutable' });
    res.send(Buffer.from(sessao.dados));
  });
  return r;
}

import express, { Router } from 'express';
import { erro } from '../erros.js';
import { criarContadorJanela, redeDoIp } from '../limite.js';
import { apagarFoto, CORPO_MAX, guardarFoto, lerFoto } from '../fotos.js';
import { exigirLogin } from './auth.js';

const HORA = 60 * 60_000;

/**
 * GET /api/fotos/:arquivo, a imagem. Uma tela mostra dezenas de fotos: elas não gastam o limite geral de leituras, têm um
 * teto próprio por IP. O navegador guarda cada uma por um dia ("private": nenhum servidor no caminho guarda).
 */
export function rotaDasFotos(ctx, { fotosPorMin = 1500 } = {}) {
  const r = Router();
  const vistas = criarContadorJanela({ janelaMs: 60_000, agora: ctx.agora });
  r.get('/:arquivo', async (req, res) => {
    const { esperaSegundos } = vistas.reservar(redeDoIp(req.ip), fotosPorMin);
    if (esperaSegundos) {
      res.setHeader('Retry-After', String(esperaSegundos));
      throw erro(429, 'Muitos pedidos a partir desta rede. Espere um pouco e tente de novo.');
    }
    const dados = await lerFoto(ctx.db, req.params.arquivo);
    if (!dados) throw erro(404, 'Foto não encontrada.');
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400, immutable', ETag: `"${req.params.arquivo}"` });
    res.send(dados);
  });
  return r;
}

/** O corpo do envio passa do limite geral: quem o lê é a rota abaixo, só depois de conferir a sessão e o limite de envios. */
export const ehEnvioDeFoto = (req) => req.method === 'PUT' && req.path === '/api/conta/foto';

/** PUT e DELETE /api/conta/foto: a pessoa põe, troca e remove a própria foto. As duas devolvem { foto, fotoGrande }. */
export function rotasDaMinhaFoto(ctx, { enviosPorHora = 10 } = {}) {
  const r = Router();
  const envios = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });
  const limitar = (req, res, next) => {
    const { esperaSegundos } = envios.reservar(req.usuario.id, enviosPorHora);
    if (!esperaSegundos) return next();
    const minutos = Math.ceil(esperaSegundos / 60);
    res.setHeader('Retry-After', String(esperaSegundos));
    next(erro(429, `Você trocou de foto muitas vezes. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, { esperarSegundos: esperaSegundos }));
  };
  r.put('/', exigirLogin, limitar, express.json({ limit: CORPO_MAX }), async (req, res) => {
    const fotos = await guardarFoto(ctx, req.usuario.id, req.body);
    ctx.cache.limpar(); // a foto aparece no placar
    res.json(fotos);
  });
  r.delete('/', exigirLogin, async (req, res) => {
    await apagarFoto(ctx.db, req.usuario.id);
    ctx.cache.limpar();
    res.json({ foto: null, fotoGrande: null });
  });
  return r;
}

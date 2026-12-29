import { Router } from 'express';
import { exigirLogin } from './auth.js';
import { contarNaoLidas, limparVencidas, listarNotificacoes, marcarLida, marcarTodasLidas } from '../notificacoes.js';
import { historico } from '../historico.js';

/** GET /api/historico, o que o coração abre: as mesmas notificações, juntas por pessoa e por post. */
export const rotaDoHistorico = (ctx) =>
  Router().get('/', exigirLogin, async (req, res) => {
    await limparVencidas(ctx);
    res.json(await historico(ctx, req.usuario.id));
  });

/** Só as da pessoa conectada: nenhuma rota aceita o id ou o @usuário de quem recebe. */
export function rotasNotificacoes(ctx) {
  const r = Router();
  r.use(exigirLogin);

  // A lista já traz a contagem: abrir o sino é um pedido só.
  r.get('/', async (req, res) => {
    await limparVencidas(ctx);
    const pagina = await listarNotificacoes(ctx, req.usuario.id, req.query);
    res.json({ ...pagina, naoLidas: await contarNaoLidas(ctx, req.usuario.id) });
  });

  r.get('/nao-lidas', async (req, res) => {
    res.json({ naoLidas: await contarNaoLidas(ctx, req.usuario.id) });
  });

  r.post('/lidas', async (req, res) => {
    await marcarTodasLidas(ctx, req.usuario.id, req.body?.ate);
    res.json({ naoLidas: await contarNaoLidas(ctx, req.usuario.id) });
  });

  r.post('/:id/lida', async (req, res) => {
    await marcarLida(ctx, req.usuario.id, req.params.id);
    res.json({ naoLidas: await contarNaoLidas(ctx, req.usuario.id) });
  });

  return r;
}

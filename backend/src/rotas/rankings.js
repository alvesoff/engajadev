import { Router } from 'express';
import { erro } from '../erros.js';
import { calcularRanking, voceNoRanking, PERIODOS, TIPOS, TOTAL } from '../rankings.js';

export function rotasRankings(ctx) {
  const r = Router();
  r.get('/', async (req, res) => {
    const periodo = req.query.periodo ?? 'semana';
    const tipo = req.query.tipo ?? 'engajador';
    if (!PERIODOS.includes(periodo)) throw erro(400, 'Período inválido. Use "semana" ou "geral".');
    if (!TIPOS.includes(tipo) && !(tipo === TOTAL && periodo === 'geral')) throw erro(400, 'Tipo inválido. Use "engajador" ou "criador".');
    const ranking = await calcularRanking(ctx, { periodo, tipo });
    // O placar é o mesmo para todos (e fica guardado): a linha de quem pediu entra só nesta resposta.
    const voce = req.usuario ? await voceNoRanking(ctx, req.usuario.id, { periodo, tipo }, ranking) : null;
    res.json({ ...ranking, voce });
  });
  return r;
}

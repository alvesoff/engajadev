import { inicioDoDia, janela } from './tempo.js';
import { totalResgatado } from './premios.js';
import { paraId } from './erros.js';

/**
 * Carteira de pontos de prêmio. É separada do ranking: a semana zera, a carteira não.
 * Saldo = tudo o que a pessoa já ganhou − o que ela já trocou por prêmios (resgates não cancelados), nunca menos que 0.
 * A moderação pode tirar pontos que já foram trocados (post ou comentário removido). O que falta para cobrir a troca vai em
 * aCobrir: os próximos pontos cobrem isso antes de virar saldo.
 */
export async function resumoCarteira(ctx, usuarioId) {
  const r = ctx.regras();
  const agora = ctx.agora();
  const hoje = inicioDoDia(agora, r.periodo.fusoHorarioMinutos);
  const semana = janela('semana', agora, r.periodo).inicio;
  // Totais de sempre vêm do resumo mantido pelo banco (placar_geral); só o que é de hoje e da semana soma o livro-razão,
  // e só a partir do início da semana (de quem tem milhares de lançamentos, lê poucas linhas).
  const totais = await ctx.db.all('SELECT papel, total FROM placar_geral WHERE usuario_id = @id', { id: usuarioId });
  const recentes = await ctx.db.get(
    `SELECT
         COALESCE(SUM(CASE WHEN criado_em >= @semana THEN pontos END), 0) AS semana,
         COALESCE(SUM(CASE WHEN criado_em >= @hoje AND papel = 'engajador' THEN pontos END), 0) AS hoje_engajador,
         COALESCE(SUM(CASE WHEN criado_em >= @hoje AND papel = 'criador' THEN pontos END), 0) AS hoje_criador
       FROM lancamentos WHERE usuario_id = @id AND criado_em >= @recorte`,
    { id: usuarioId, hoje, semana, recorte: Math.min(hoje, semana) },
  );
  const doPapel = (papel) => Number(totais.find((t) => t.papel === papel)?.total ?? 0);
  const l = { total_engajador: doPapel('engajador'), total_criador: doPapel('criador') };
  l.total = l.total_engajador + l.total_criador;
  l.semana = recentes.semana;
  l.hoje_engajador = recentes.hoje_engajador;
  l.hoje_criador = recentes.hoje_criador;
  const resgatado = await totalResgatado(ctx, usuarioId);
  return {
    saldo: Math.max(0, l.total - resgatado),
    aCobrir: Math.max(0, resgatado - l.total),
    totalGanho: l.total,
    resgatado,
    porPapel: { engajador: l.total_engajador, criador: l.total_criador },
    semana: l.semana,
    hoje: { engajador: l.hoje_engajador, criador: l.hoje_criador },
  };
}

/** Extrato: os lançamentos mais recentes primeiro, paginado pelo id ("antes"). */
export async function extrato(ctx, usuarioId, { antes, limite = 30 } = {}) {
  const linhas = await ctx.db.all(
    `SELECT l.id, l.tipo, l.papel, l.pontos, l.criado_em, l.post_id, p.titulo
     FROM lancamentos l LEFT JOIN posts p ON p.id = l.post_id
     WHERE l.usuario_id = @id AND (@antes::integer IS NULL OR l.id < @antes::integer)
     ORDER BY l.id DESC LIMIT @limite`,
    {
      id: usuarioId,
      antes: antes ? paraId(antes) : null,
      limite: Math.min(Math.max(Math.trunc(Number(limite)) || 30, 1), 100),
    },
  );
  return linhas.map((l) => ({
    id: l.id,
    tipo: l.tipo,
    papel: l.papel,
    pontos: l.pontos,
    criadoEm: l.criado_em,
    post: l.post_id ? { id: l.post_id, titulo: l.titulo } : null,
  }));
}

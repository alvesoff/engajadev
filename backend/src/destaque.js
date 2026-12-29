import { janela } from './tempo.js';
import { idsEmDestaque } from './premios.js';

/**
 * Post Destaque da tela principal (o bloco no topo do feed). Critério, nesta ordem:
 * 1. Destaque comprado: se alguém resgatou o prêmio "Post em destaque" e o prazo ainda vale, é esse post
 *    (o que vence por último, se houver mais de um). É a promessa do prêmio: "fixado no topo do feed".
 * 2. Post da semana: entre os posts publicados na semana do Placar (a mesma janela, que zera na virada de domingo
 *    para segunda), o que tem mais curtidas + comentários de outras pessoas. Empate: mais comentários de outras pessoas
 *    (dá mais trabalho que curtir), depois o publicado primeiro (chegou lá antes).
 *    Curtida e comentário do próprio autor não contam, como nos pontos (src/pontos.js). A contagem mostrada no post
 *    continua a real, com eles.
 * Só entra post no ar (não removido) de conta ativa (não excluída). Sem destaque comprado e sem post da semana com
 * pelo menos uma curtida ou um comentário de outra pessoa, não há destaque (null): a tela esconde o bloco.
 */
const DE_OUTROS = `CROSS JOIN LATERAL (SELECT
    p.n_curtidas - (SELECT COUNT(*) FROM curtidas c WHERE c.post_id = p.id AND c.usuario_id = p.usuario_id AND c.ativa = 1) AS curtidas,
    p.n_comentarios - (SELECT COUNT(*) FROM comentarios co WHERE co.post_id = p.id AND co.usuario_id = p.usuario_id) AS comentarios
    WHERE (SELECT u.excluido_em IS NULL FROM usuarios u WHERE u.id = p.usuario_id)
    OFFSET 0) outros`;
// Conferir a conta e descontar o que é do próprio autor custa três buscas por post, então só passa por isso quem ainda pode
// ganhar: `corte` é o melhor número entre os 20 posts com mais engajamento, e quem não chega a ele nem com tudo o que
// recebeu já perdeu.
const DA_SEMANA = `
  WITH semana AS MATERIALIZED (
    SELECT p.id, p.usuario_id, p.criado_em, p.n_curtidas, p.n_comentarios FROM posts p
    WHERE p.removido_em IS NULL AND p.criado_em >= @inicio AND p.criado_em < @fim AND p.n_curtidas + p.n_comentarios > 0
  ), corte AS MATERIALIZED (
    SELECT MAX(outros.curtidas + outros.comentarios) AS n
    FROM (SELECT * FROM semana ORDER BY n_curtidas + n_comentarios DESC LIMIT 20) p ${DE_OUTROS}
  )
  SELECT p.id FROM (SELECT * FROM semana WHERE n_curtidas + n_comentarios >= (SELECT COALESCE(n, 0) FROM corte)) p ${DE_OUTROS}
  WHERE outros.curtidas + outros.comentarios > 0
  ORDER BY outros.curtidas + outros.comentarios DESC, outros.comentarios DESC, p.criado_em ASC, p.id ASC
  LIMIT 1`;

/** Qual post é o destaque agora: { id, motivo: 'premio' | 'semana', ate } ou null. */
export async function escolherDestaque(ctx) {
  const agora = ctx.agora();
  const { inicio, fim } = janela('semana', agora, ctx.regras().periodo);
  return ctx.cache.obter(`destaque|${inicio}`, async () => {
    const comprados = await idsEmDestaque(ctx);
    if (comprados.length) {
      const ids = comprados.map((d) => d.post_id);
      const ativos = new Set(
        (await ctx.db.all('SELECT p.id FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ANY(@ids::int[]) AND u.excluido_em IS NULL', { ids })).map((l) => l.id),
      );
      const premio = comprados.find((d) => ativos.has(d.post_id));
      if (premio) return { id: premio.post_id, motivo: 'premio', ate: Number(premio.ate) };
    }
    const semana = await ctx.db.get(DA_SEMANA, { inicio, fim });
    return semana ? { id: semana.id, motivo: 'semana', ate: fim } : null;
  });
}

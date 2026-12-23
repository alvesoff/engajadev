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
 * pelo menos uma curtida ou um comentário de outra pessoa, não há destaque (lista vazia): a tela esconde o bloco.
 * Um destaque comprado não tira o da semana: os dois vêm na lista. Se são o mesmo post, ele vem uma vez, como prêmio.
 */
const DA_SEMANA = `
  SELECT p.id FROM posts p JOIN usuarios u ON u.id = p.usuario_id
  CROSS JOIN LATERAL (SELECT
    p.n_curtidas - (SELECT COUNT(*) FROM curtidas c WHERE c.post_id = p.id AND c.usuario_id = p.usuario_id AND c.ativa = 1) AS curtidas,
    p.n_comentarios - (SELECT COUNT(*) FROM comentarios co WHERE co.post_id = p.id AND co.usuario_id = p.usuario_id) AS comentarios
  ) outros
  WHERE p.removido_em IS NULL AND u.excluido_em IS NULL
    AND p.criado_em >= @inicio AND p.criado_em < @fim
    AND p.n_curtidas + p.n_comentarios > 0 AND outros.curtidas + outros.comentarios > 0
  ORDER BY outros.curtidas + outros.comentarios DESC, outros.comentarios DESC, p.criado_em ASC, p.id ASC
  LIMIT 1`;

/** Os destaques de agora, o principal primeiro: [{ id, motivo: 'premio' | 'semana', ate }]. */
export async function escolherDestaques(ctx) {
  const agora = ctx.agora();
  const { inicio, fim } = janela('semana', agora, ctx.regras().periodo);
  return ctx.cache.obter(`destaque|${inicio}`, async () => {
    const [comprados, semana] = await Promise.all([idsEmDestaque(ctx), ctx.db.get(DA_SEMANA, { inicio, fim })]);
    let lista = [];
    if (comprados.length) {
      const ids = comprados.map((d) => d.post_id);
      const ativos = new Set(
        (await ctx.db.all('SELECT p.id FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ANY(@ids::int[]) AND u.excluido_em IS NULL', { ids })).map((l) => l.id),
      );
      lista = comprados.filter((d) => ativos.has(d.post_id)).map((d) => ({ id: d.post_id, motivo: 'premio', ate: Number(d.ate) }));
    }
    if (semana && !lista.some((d) => d.id === semana.id)) lista.push({ id: semana.id, motivo: 'semana', ate: fim });
    return lista;
  });
}

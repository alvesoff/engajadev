/**
 * O histórico que o coração abre, num pedido só: quem começou a seguir, e, por post da pessoa, quem curtiu e comentou.
 * Lê os mesmos avisos do sino (src/notificacoes.js), com o mesmo prazo e as mesmas regras do que ainda vale. Assim a bolinha,
 * o "novo" de cada item e a lista nunca discordam.
 */
import { DE, NOVA, VALE, contarNaoLidas, filtro, listarNotificacoes } from './notificacoes.js';
import { FOTO, fotosDe } from './fotos.js';

/** Quantos itens de cada tipo vêm, no máximo, e quantas pessoas aparecem pelo nome nas curtidas de um post. */
const POR_TIPO = 50;
const NOMES_POR_POST = 3;

const pessoa = (l) => ({ id: l.id, nome: l.nome, usuario: l.usuario, ...fotosDe(l.foto) });
const PESSOA = `q.id, q.nome, q.usuario, ${FOTO('q.id')} AS foto`;
const POST = 'n.post_id, p.titulo, p.rede, p.url';

export async function historico(ctx, eu) {
  const params = { ...filtro(ctx, eu), limite: POR_TIPO };
  // Antes das listas: o aviso que chegar no meio aparece, mas continua novo na próxima vez.
  const { ate } = await ctx.db.get('SELECT MAX(id) AS ate FROM notificacoes WHERE usuario_id = ?', [eu]);
  const doTipo = (tipo, colunas, junta = '') =>
    ctx.db.all(`SELECT ${colunas}, ${NOVA} AS novo ${DE} ${junta} WHERE n.tipo = '${tipo}' AND ${VALE} ORDER BY n.id DESC LIMIT @limite`, params);

  const seguidores = await doTipo(
    'seguidor',
    `${PESSOA}, n.criado_em,
     (SELECT 1 FROM seguidores m WHERE m.seguidor_id = @eu AND m.seguido_id = q.id AND m.ativa = 1 LIMIT 1) IS NOT NULL AS sigo`,
    'JOIN usuarios q ON q.id = s.seguidor_id',
  );
  const curtidas = await doTipo(
    'curtida',
    `${POST}, ultima.criado_em AS quando,
     p.n_curtidas - (SELECT COUNT(*) FROM curtidas m WHERE m.post_id = n.post_id AND m.usuario_id = @eu AND m.ativa = 1) AS total`,
  );
  const comentarios = await doTipo('comentario', `${POST}, ${PESSOA}, c.id AS comentario_id, c.texto, c.criado_em AS quando`, 'JOIN usuarios q ON q.id = c.usuario_id');
  const nomes = await ctx.db.all(
    `SELECT x.post_id, ${PESSOA}
       FROM unnest(@posts::int[]) AS x(post_id)
       CROSS JOIN LATERAL (
         SELECT cu.id, cu.usuario_id, cu.criado_em FROM curtidas cu
         WHERE cu.post_id = x.post_id AND cu.ativa = 1 AND cu.usuario_id <> @eu
         ORDER BY cu.criado_em DESC, cu.id DESC LIMIT ${NOMES_POR_POST}
       ) c
       JOIN usuarios q ON q.id = c.usuario_id
      ORDER BY c.criado_em DESC, c.id DESC`,
    { eu, posts: curtidas.map((l) => l.post_id) },
  );

  const posts = new Map();
  const doPost = (l) => {
    if (!posts.has(l.post_id)) {
      posts.set(l.post_id, { post: { id: l.post_id, titulo: l.titulo, rede: l.rede, url: l.url }, novo: false, ultimo: 0, curtidas: null, comentarios: [] });
    }
    const p = posts.get(l.post_id);
    p.novo ||= l.novo;
    p.ultimo = Math.max(p.ultimo, l.quando);
    return p;
  };
  for (const l of curtidas) {
    doPost(l).curtidas = { total: l.total, quem: nomes.filter((n) => n.post_id === l.post_id).map(pessoa), ultimaEm: l.quando, novo: l.novo };
  }
  for (const l of comentarios) doPost(l).comentarios.push({ id: l.comentario_id, quem: pessoa(l), texto: l.texto, criadoEm: l.quando, novo: l.novo });

  return {
    seguidores: seguidores.map((l) => ({ quem: pessoa(l), criadoEm: l.criado_em, sigo: l.sigo, novo: l.novo })),
    posts: [...posts.values()].sort((a, b) => b.ultimo - a.ultimo).map(({ ultimo: _, ...p }) => p),
    // Prêmio, post removido e denúncia analisada: a bolinha também os conta.
    avisos: (await listarNotificacoes(ctx, eu, { limite: POR_TIPO }, { semPessoas: true })).notificacoes,
    naoLidas: await contarNaoLidas(ctx, eu),
    ate,
  };
}

/**
 * Notificações do sino: outra pessoa curtiu ou comentou no seu post, seu pedido de prêmio foi entregue ou cancelado,
 * a equipe removeu seu post, uma denúncia sua foi analisada.
 *
 * A tabela `notificacoes` só aponta para o que aconteceu (o post, o comentário, o resgate): não guarda nome, texto nem
 * quem agiu. Isso é lido na hora, das tabelas de sempre. Por isso descurtir ou excluir a conta de quem agiu tira a
 * pessoa da notificação sem nenhum passo a mais, e a notificação que ficou sem ninguém deixa de aparecer.
 * A de seguidor (alguém começou a seguir você) é a exceção: aponta para quem seguiu (é o que garante um aviso só por pessoa), e excluir a conta a apaga.
 *
 * A de denúncia analisada nem aponta: diz só se algo saiu do ar. Quem denunciou não fica sabendo de quem era, quem decidiu
 * nem se outras pessoas denunciaram também.
 *
 * Gravar uma notificação nunca derruba nem atrasa a ação que a causou: roda depois da resposta e engole a falha (vai
 * para o log).
 */
import { erro, paraId } from './erros.js';
import { FOTO, fotosDe } from './fotos.js';

const HORA = 60 * 60_000;
/** Por quanto tempo uma notificação fica guardada. */
export const GUARDA_MS = 30 * 24 * HORA;
const LIMPAR_A_CADA_MS = HORA;
const LIMPAR_POR_VEZ = 5000;

/**
 * Apaga as vencidas, no máximo uma vez por hora e em lotes. Pega carona no uso (gravar e listar) em vez de um relógio,
 * porque o servidor dorme quando ninguém usa. Se atrasar, ninguém vê: a lista e a contagem já ignoram as vencidas.
 */
export async function limparVencidas(ctx) {
  const agora = ctx.agora();
  if (agora < ctx.limpeza.proxima) return;
  ctx.limpeza.proxima = agora + LIMPAR_A_CADA_MS;
  try {
    await ctx.db.run('DELETE FROM notificacoes WHERE id IN (SELECT id FROM notificacoes WHERE criado_em < ? LIMIT ?)', [agora - GUARDA_MS, LIMPAR_POR_VEZ]);
  } catch (e) {
    ctx.registrarFalha('notificacao', e);
  }
}

/**
 * Avisa `para` do que `por` fez. Chame depois de responder ao pedido, com o ctx de fora da transação. Não espera a
 * gravação nem lança erro; quem precisa que ela termine (encerrar a API, os testes) usa terminarAvisos.
 * As curtidas do mesmo post dividem uma linha só, que volta ao topo (id novo) a cada curtida nova.
 * @param {object} n
 * @param {number} n.para quem recebe
 * @param {number} n.por quem agiu (agir no que é seu não avisa)
 * @param {'curtida'|'comentario'|'resgate'|'post_removido'|'denuncia_com_remocao'|'denuncia_sem_remocao'|'seguidor'} n.tipo
 * @param {number} [n.postId]
 * @param {number} [n.refId] id do comentário, do resgate ou de quem seguiu
 * @param {number} [n.em] quando aconteceu
 */
export function notificar(ctx, { para, por, tipo, postId = null, refId = null, em = ctx.agora() }) {
  if (para === por) return;
  const gravando = gravar(ctx, { para, tipo, post: postId, ref: refId, em }).finally(() => ctx.avisando.delete(gravando));
  ctx.avisando.add(gravando);
}

/** Espera as notificações que ainda estão sendo gravadas. */
export const terminarAvisos = (ctx) => Promise.all(ctx.avisando);

// Curtidas do mesmo post: uma linha só, que volta ao topo. Seguidor: um aviso por pessoa, e o primeiro vale.
const REPETIDA = `(post_id) WHERE tipo = 'curtida'
         DO UPDATE SET id = EXCLUDED.id, criado_em = GREATEST(notificacoes.criado_em, EXCLUDED.criado_em)`;
const REPETIDA_SEGUIDOR = "(ref_id, usuario_id) WHERE tipo = 'seguidor' DO NOTHING";

async function gravar(ctx, linha) {
  try {
    // A trava é a de travarPessoas: se a conta de quem recebe está sendo excluída, espera, e aí não há mais quem avisar.
    await ctx.db.run(
      `INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em)
         SELECT u.id, @tipo::text, @post::int, @ref::int, @em::bigint FROM usuarios u WHERE u.id = @para AND u.excluido_em IS NULL FOR NO KEY UPDATE
       ON CONFLICT ${linha.tipo === 'seguidor' ? REPETIDA_SEGUIDOR : REPETIDA}`,
      linha,
    );
  } catch (e) {
    ctx.registrarFalha('notificacao', e);
    return;
  }
  await limparVencidas(ctx);
}

// Cada aviso aponta para no máximo uma linha de cada tabela. LATERAL com LIMIT 1 faz o banco buscar só essa, pelo índice: num
// LEFT JOIN comum ele podia ler todos os posts e resgates do site para contar os avisos de uma pessoa.
const UMA = (tabela, onde) => `LEFT JOIN LATERAL (SELECT * FROM ${tabela} x WHERE ${onde} LIMIT 1)`;
// `ultima` = a curtida mais nova de outra pessoa que continua valendo.
export const DE = `
  FROM notificacoes n
  ${UMA('posts', 'x.id = n.post_id')} p ON true
  ${UMA('comentarios', "n.tipo = 'comentario' AND x.id = n.ref_id")} c ON true
  ${UMA('resgates', "n.tipo = 'resgate' AND x.id = n.ref_id")} r ON true
  LEFT JOIN premios pr ON pr.id = r.premio_id
  ${UMA('seguidores', "n.tipo = 'seguidor' AND x.seguidor_id = n.ref_id AND x.seguido_id = n.usuario_id AND x.ativa = 1")} s ON true
  LEFT JOIN LATERAL (
    SELECT cu.usuario_id, cu.criado_em FROM curtidas cu
    WHERE n.tipo = 'curtida' AND cu.post_id = n.post_id AND cu.ativa = 1 AND cu.usuario_id <> n.usuario_id
    ORDER BY cu.criado_em DESC, cu.id DESC LIMIT 1
  ) ultima ON true`;
// Só as da própria pessoa, dentro do prazo e que ainda apontam para algo que existe. O prazo vale também para a curtida:
// se a linha venceu e foi apagada, alguém curtir e desfazer não traz de volta uma curtida antiga, já lida ou não.
// Post removido: some quando a equipe devolve o post, e se ele sair de novo só vale o aviso novo.
export const VALE = `
  n.usuario_id = @eu AND n.criado_em >= @desde AND CASE n.tipo
    WHEN 'curtida' THEN p.removido_em IS NULL AND ultima.criado_em >= @desde
    WHEN 'comentario' THEN p.removido_em IS NULL AND c.id IS NOT NULL
    WHEN 'seguidor' THEN @seguir::boolean AND s.seguidor_id IS NOT NULL
    WHEN 'resgate' THEN r.id IS NOT NULL
    WHEN 'denuncia_com_remocao' THEN true
    WHEN 'denuncia_sem_remocao' THEN true
    ELSE p.removido_motivo = 'moderacao' AND n.criado_em >= p.removido_em
  END`;
// Curtida: já leu até `lida_ate`, então só volta a ser nova se há curtida valendo depois disso (a que foi desfeita não conta).
export const NOVA = `(n.lida_ate IS NULL OR (n.tipo = 'curtida' AND n.lida_ate < n.criado_em AND ultima.criado_em > n.lida_ate))`;

export const filtro = (ctx, eu) => ({ eu, desde: ctx.agora() - GUARDA_MS, seguir: ctx.seguirNoAr });

export async function contarNaoLidas(ctx, eu) {
  // O primeiro teste usa só a própria linha: o que já foi lido nem chega a procurar curtida.
  const { n } = await ctx.db.get(
    `SELECT COUNT(*) AS n ${DE} WHERE (n.lida_ate IS NULL OR n.lida_ate < n.criado_em) AND ${VALE} AND ${NOVA}`,
    filtro(ctx, eu),
  );
  return n;
}

const publica = (l) => ({
  id: l.id,
  tipo: l.tipo,
  criadoEm: l.quando,
  lida: !l.nova,
  // `sigo` só no aviso de seguidor: é o que deixa seguir de volta dali mesmo.
  quem: l.quem_id ? { id: l.quem_id, nome: l.quem_nome, usuario: l.quem_usuario, ...fotosDe(l.quem_foto), ...(l.tipo === 'seguidor' && { sigo: l.sigo }) } : null,
  // Quantas pessoas a linha junta (só a de curtidas junta mais de uma).
  pessoas: l.pessoas,
  post: l.post_id ? { id: l.post_id, titulo: l.titulo } : null,
  resgate: l.resgate_status ? { status: l.resgate_status, premio: l.premio_nome } : null,
});

/**
 * Uma página, da mais nova para a mais antiga. `proximo` é o `antes` da página seguinte, ou null quando acabou.
 * `semPessoas`: só as que não são de curtida, comentário nem seguidor (o histórico mostra essas de outro jeito).
 */
export async function listarNotificacoes(ctx, eu, { antes, limite } = {}, { semPessoas = false } = {}) {
  const cursor = antes === undefined || antes === '' ? null : paraId(antes);
  if (cursor === 0) throw erro(400, 'Página de notificações inválida. Recarregue a tela.');
  const porPagina = Math.min(Math.max(Math.trunc(Number(limite)) || 20, 1), 50);
  const linhas = await ctx.db.all(
    `SELECT n.id, n.tipo, n.post_id, p.titulo, COALESCE(ultima.criado_em, n.criado_em) AS quando, ${NOVA} AS nova,
            q.id AS quem_id, q.nome AS quem_nome, q.usuario AS quem_usuario, ${FOTO('q.id')} AS quem_foto,
            CASE n.tipo
              WHEN 'curtida' THEN p.n_curtidas - (SELECT COUNT(*) FROM curtidas m WHERE m.post_id = n.post_id AND m.usuario_id = n.usuario_id AND m.ativa = 1)
              WHEN 'comentario' THEN 1
              WHEN 'seguidor' THEN 1
              ELSE 0
            END AS pessoas,
            CASE WHEN n.tipo = 'seguidor' THEN
              (SELECT 1 FROM seguidores m WHERE m.seguidor_id = @eu AND m.seguido_id = s.seguidor_id AND m.ativa = 1 LIMIT 1) IS NOT NULL
            END AS sigo,
            r.status AS resgate_status, pr.nome AS premio_nome
     ${DE}
     LEFT JOIN usuarios q ON q.id = COALESCE(c.usuario_id, ultima.usuario_id, s.seguidor_id)
     WHERE ${VALE} ${semPessoas ? "AND n.tipo NOT IN ('curtida', 'comentario', 'seguidor')" : ''} ${cursor ? 'AND n.id < @cursor' : ''}
     ORDER BY n.id DESC LIMIT @limite`,
    { ...filtro(ctx, eu), limite: porPagina + 1, ...(cursor && { cursor }) },
  );
  const pagina = linhas.slice(0, porPagina);
  return { notificacoes: pagina.map(publica), proximo: linhas.length > porPagina ? pagina.at(-1).id : null };
}

/** Marca uma como lida. Se ela não é da pessoa (ou não existe), 404. */
export async function marcarLida(ctx, eu, id) {
  const { changes } = await ctx.db.run('UPDATE notificacoes SET lida_ate = criado_em WHERE id = ? AND usuario_id = ?', [paraId(id), eu]);
  if (!changes) throw erro(404, 'Notificação não encontrada.');
}

/**
 * Marca todas até a mais nova que a pessoa viu (`ate`, o maior id da lista dela). A que chegou depois tem id maior,
 * inclusive a linha de curtidas que voltou ao topo, e continua sem ler.
 */
export async function marcarTodasLidas(ctx, eu, ate) {
  const id = paraId(ate);
  if (!id) throw erro(400, 'Diga até qual notificação marcar como lida.', { campo: 'ate' });
  await ctx.db.run('UPDATE notificacoes SET lida_ate = criado_em WHERE usuario_id = ? AND id <= ? AND (lida_ate IS NULL OR lida_ate < criado_em)', [eu, id]);
}

/**
 * Auditoria das ações de quem administra: quem fez, o quê, em que registro e quando.
 * Guarda só números e nomes de campo. Nunca entram nome, @usuário, e-mail, título de post nem o detalhe de uma denúncia.
 */
import { paraId } from './erros.js';

/** Ação -> o que o `alvoId` identifica (null = a ação não tem um registro só). */
export const ACOES = {
  premio_criado: 'premio',
  premio_editado: 'premio',
  resgate_entregue: 'resgate',
  resgate_cancelado: 'resgate',
  denuncias_mantidas: 'post',
  post_removido: 'post',
  post_devolvido: 'post',
  denuncias_de_comentario_mantidas: 'comentario',
  comentario_removido: 'comentario',
  denuncias_de_perfil_mantidas: 'perfil',
  perfil_limpo: 'perfil',
  foto_removida: 'perfil',
  regras_mudadas: null,
};

/** Grava a ação. Chame com o ctx da transação que faz a mudança: ou as duas ficam gravadas, ou nenhuma. */
export async function auditar(ctx, admin, acao, { alvoId = null, campos = [] } = {}) {
  if (!Object.hasOwn(ACOES, acao)) throw new Error(`Ação de auditoria desconhecida: ${acao}`);
  await ctx.db.run('INSERT INTO admin_acoes (admin_id, acao, alvo_id, campos, criado_em) VALUES (?, ?, ?, ?, ?)', [
    admin.id,
    acao,
    alvoId,
    campos.join(','),
    ctx.agora(),
  ]);
}

/** Da ação mais nova para a mais antiga, paginada pelo id ("antes"). */
export async function listarAcoes(ctx, { antes, limite } = {}) {
  const max = Math.min(Math.max(Math.trunc(Number(limite)) || 50, 1), 100);
  const linhas = await ctx.db.all(
    `SELECT * FROM admin_acoes ${antes ? 'WHERE id < @antes' : ''} ORDER BY id DESC LIMIT @max`,
    { max: max + 1, ...(antes ? { antes: paraId(antes) } : {}) },
  );
  const acoes = linhas.slice(0, max).map((l) => ({
    id: l.id,
    acao: l.acao,
    alvo: l.alvo_id === null ? null : { tipo: ACOES[l.acao] ?? null, id: l.alvo_id },
    campos: l.campos ? l.campos.split(',') : [],
    adminId: l.admin_id,
    criadoEm: l.criado_em,
  }));
  return { acoes, proximo: linhas.length > max ? acoes.at(-1).id : null };
}

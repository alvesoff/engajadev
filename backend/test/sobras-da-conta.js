// O que ainda existe de uma conta no banco, em qualquer tabela. Usado pelos testes de exclusão: uma tabela nova que guarde algo da
// pessoa e fique de fora da exclusão aparece aqui sozinha, sem ninguém precisar lembrar dela.

/** O que fica de propósito (docs/excluir-conta.md): o link do post fora do ar e a denúncia, já fechada, contra o perfil. */
export const FICA = ['denuncias_perfis.perfil_id', 'posts.usuario_id'];

/** Colunas que guardam o número de quem administra, e não de quem usou o site. */
const DE_ADMIN = new Set(['admin_id', 'resolvida_por', 'removido_por']);

/**
 * Onde a conta `id` aparece: "tabela.coluna" para o número dela e "tabela: texto" para cada um dos `textos` (nome, e-mail).
 * Conta também a prévia e a capa dos posts dela, os avisos que ela causou e a denúncia aberta contra ela.
 */
export async function sobrasDaConta(db, id, textos = []) {
  const achados = new Set();
  const colunas = await db.all(
    `SELECT table_name AS t, column_name AS c FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type = 'integer' AND (column_name ~ '^(usuario|pessoa|perfil|seguid(or|o)|autor|admin)_id$' OR column_name ~ '_por$')`,
  );
  for (const { t, c } of colunas) {
    if (!DE_ADMIN.has(c) && (await db.get(`SELECT 1 FROM "${t}" WHERE "${c}" = ? LIMIT 1`, [id]))) achados.add(`${t}.${c}`);
  }
  for (const { t } of await db.all("SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'")) {
    for (const texto of textos) if (await db.get(`SELECT 1 FROM "${t}" x WHERE strpos(x::text, ?) > 0 LIMIT 1`, [texto])) achados.add(`${t}: ${texto}`);
  }
  const outras = {
    'prévia de post dela': 'SELECT 1 FROM previas r JOIN posts p ON p.id = r.post_id WHERE p.usuario_id = ?',
    'capa de post dela': 'SELECT 1 FROM previa_imagens i JOIN posts p ON p.id = i.post_id WHERE p.usuario_id = ?',
    'aviso de que ela seguiu alguém': "SELECT 1 FROM notificacoes WHERE tipo = 'seguidor' AND ref_id = ?",
    'post dela no ar': 'SELECT 1 FROM posts WHERE usuario_id = ? AND removido_em IS NULL',
    'denúncia aberta contra o perfil dela': 'SELECT 1 FROM denuncias_perfis WHERE perfil_id = ? AND resolvida_em IS NULL',
  };
  for (const [nome, sql] of Object.entries(outras)) if (await db.get(sql, [id])) achados.add(nome);
  return [...achados].sort();
}

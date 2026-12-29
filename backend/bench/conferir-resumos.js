/** Quantas linhas dos resumos mantidos pelo banco não batem com a fonte da verdade (0 em tudo = certo). */
export async function diferencasDosResumos(db) {
  const contar = async (sql) => (await db.get(`SELECT COUNT(*) AS n FROM (${sql}) d`)).n;
  const placar = (tabela, filtro) => `
    SELECT 1 FROM (SELECT usuario_id, papel, SUM(pontos) AS total, MAX(criado_em) AS ultimo FROM lancamentos ${filtro} GROUP BY 1, 2) l
    FULL JOIN ${tabela} t ON t.usuario_id = l.usuario_id AND t.papel = l.papel
    WHERE t.total IS DISTINCT FROM l.total OR t.ultimo IS DISTINCT FROM l.ultimo`;
  return {
    placarGeral: await contar(placar('placar_geral', '')),
    placarSemana: await contar(
      placar('placar_semana', 'WHERE criado_em >= (SELECT inicio FROM placar_semana_janela) AND criado_em < (SELECT fim FROM placar_semana_janela)'),
    ),
    curtidas: await contar('SELECT 1 FROM posts p WHERE n_curtidas <> (SELECT COUNT(*) FROM curtidas c WHERE c.post_id = p.id AND ativa = 1)'),
    comentarios: await contar('SELECT 1 FROM posts p WHERE n_comentarios <> (SELECT COUNT(*) FROM comentarios c WHERE c.post_id = p.id)'),
    seguir: await contar(`
      SELECT 1 FROM usuarios u LEFT JOIN seguir_numeros n ON n.usuario_id = u.id
      WHERE COALESCE(n.seguidores, 0) <> (SELECT COUNT(*) FROM seguidores s WHERE s.seguido_id = u.id AND s.ativa = 1)
         OR COALESCE(n.seguindo, 0) <> (SELECT COUNT(*) FROM seguidores s WHERE s.seguidor_id = u.id AND s.ativa = 1)`),
  };
}

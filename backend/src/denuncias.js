/**
 * Denúncias: a comunidade avisa a moderação sobre posts, comentários e perfis com problema.
 * Nada some sozinho depois de X denúncias: um grupo poderia derrubar o post, o comentário ou o nome de alguém.
 * Quem decide é uma pessoa da moderação (manter ou remover; no perfil, manter, tirar só a foto ou limpar tudo: nome, bio e foto).
 */
import { erro } from './erros.js';
import { transacao, travarQuemAge } from './db.js';
import { notificar } from './notificacoes.js';
import { inicioDoDia } from './tempo.js';
import { FOTO, fotosDe } from './fotos.js';
import { COLUNAS_DA_PREVIA, JUNTAR_PREVIA, previaDoPost } from './previas.js';

export const MOTIVOS = {
  spam: 'Spam ou propaganda',
  fora_do_tema: 'Não é sobre tecnologia',
  link_quebrado: 'Link quebrado ou não abre',
  ofensivo: 'Conteúdo ofensivo',
  outro: 'Outro motivo',
};
// O comentário não tem link para conferir.
const { link_quebrado: _soDePost, ...MOTIVOS_DE_COMENTARIO } = MOTIVOS;
// O que pode ofender no perfil: o nome, a bio e a foto.
export const MOTIVOS_DE_PERFIL = {
  nome_ofensivo: 'Nome, foto ou bio com ofensa',
  outra_pessoa: 'Se passa por outra pessoa',
  spam: 'Spam ou propaganda',
  outro: 'Outro motivo',
};
/** O nome que fica no perfil limpo pela moderação (a bio fica vazia e a foto é apagada). */
export const NOME_NEUTRO = 'Participante';

// O que muda entre denunciar um post, um comentário e um perfil. Tabela e coluna vão direto no SQL: só estes valores fixos.
const ALVOS = {
  post: { tabela: 'denuncias', coluna: 'post_id', nome: 'post', motivos: MOTIVOS },
  comentario: { tabela: 'denuncias_comentarios', coluna: 'comentario_id', nome: 'comentário', motivos: MOTIVOS_DE_COMENTARIO },
  // deNovo: depois de decidida, a mesma pessoa pode denunciar outra vez (o nome, a bio e a foto podem ter mudado)
  perfil: { tabela: 'denuncias_perfis', coluna: 'perfil_id', nome: 'perfil', motivos: MOTIVOS_DE_PERFIL, deNovo: true },
};

export const motivosDe = (tipo) => ALVOS[tipo].motivos;

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * Registra a denúncia de `usuario` contra um post, comentário ou perfil (`alvo` já conferido: existe e está no ar).
 * `alvo` = { id, usuario_id }; no perfil os dois são a própria pessoa.
 */
export async function denunciar(ctx, usuario, tipo, alvo, corpo) {
  if (alvo.usuario_id === usuario.id) throw erro(400, `Você não pode denunciar o seu próprio ${ALVOS[tipo].nome}.`);
  const motivo = corpo?.motivo;
  if (typeof motivo !== 'string' || !Object.hasOwn(motivosDe(tipo), motivo)) {
    throw erro(400, 'Escolha o motivo da denúncia.', { campo: 'motivo' });
  }
  const detalhe = texto(corpo?.detalhe);
  if (detalhe.length > 300) throw erro(400, 'O detalhe pode ter até 300 caracteres.', { campo: 'detalhe' });
  if (motivo === 'outro' && detalhe.length < 5) {
    throw erro(400, 'Conte em poucas palavras qual é o problema.', { campo: 'detalhe' });
  }

  // Numa transação com a pessoa travada: denúncias ao mesmo tempo (em alvos diferentes) não passam do limite do dia.
  await transacao(ctx.db, (tx) => gravarDenuncia({ ...ctx, db: tx }, usuario, tipo, alvo, motivo, detalhe));
}

async function gravarDenuncia(ctx, usuario, tipo, alvo, motivo, detalhe) {
  const { tabela, coluna, nome, deNovo } = ALVOS[tipo];
  // Já decidida como "mantido", ela não volta para a fila: a resposta diz isso, em vez de prometer outra análise.
  const repetida = (resultado) =>
    erro(409, `Você já denunciou este ${nome}. ${resultado === 'mantido' ? `A moderação já conferiu e decidiu manter o ${nome}.` : 'A moderação vai analisar.'}`);
  // O dono do perfil também: se a conta dele está sendo excluída agora, espera e não grava.
  await travarQuemAge(ctx.db, usuario.id, tipo === 'perfil' ? alvo.id : null);
  if (tipo === 'perfil' && !(await ctx.db.get('SELECT 1 FROM usuarios WHERE id = ? AND excluido_em IS NULL', [alvo.id]))) {
    throw erro(404, 'Pessoa não encontrada.');
  }
  // Segura o comentário até o fim: se ele está saindo agora, espera e não grava; se sai logo depois, quem o apaga já acha
  // esta denúncia e a fecha.
  if (tipo === 'comentario' && !(await ctx.db.get('SELECT 1 FROM comentarios WHERE id = ? FOR SHARE', [alvo.id]))) {
    throw erro(404, 'Este comentário não existe mais.');
  }
  const anterior = await ctx.db.get(`SELECT resultado FROM ${tabela} WHERE ${coluna} = ? AND usuario_id = ? ${deNovo ? 'AND resolvida_em IS NULL' : ''}`, [alvo.id, usuario.id]);
  if (anterior) throw repetida(anterior.resultado);
  const r = ctx.regras();
  const maximo = r.limites.denunciasPorDia;
  if (maximo > 0) {
    const hoje = inicioDoDia(ctx.agora(), r.periodo.fusoHorarioMinutos);
    // Um limite só, somando tudo o que dá para denunciar.
    const contas = Object.values(ALVOS).map((a) => `(SELECT COUNT(*) FROM ${a.tabela} WHERE usuario_id = @eu AND criado_em >= @hoje)`);
    const { n } = await ctx.db.get(`SELECT ${contas.join(' + ')} AS n`, { eu: usuario.id, hoje });
    if (n >= maximo) throw erro(429, `Você já fez ${maximo} denúncias hoje. Tente de novo amanhã.`);
  }
  // ON CONFLICT: dois toques ao mesmo tempo gravam uma denúncia só (a 2ª cai no aviso de "já denunciou").
  const { changes } = await ctx.db.run(
    `INSERT INTO ${tabela} (${coluna}, usuario_id, motivo, detalhe, criado_em) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    [alvo.id, usuario.id, motivo, detalhe, ctx.agora()],
  );
  if (!changes) throw repetida();
}

/** Fecha as denúncias abertas de um post, comentário ou perfil. Devolve os ids de quem denunciou (vazio = não havia denúncia aberta). */
export async function resolverDenuncias(ctx, tipo, id, { por, resultado }) {
  const { rows } = await ctx.db.run(
    `UPDATE ${ALVOS[tipo].tabela} SET resolvida_em = ?, resolvida_por = ?, resultado = ? WHERE ${ALVOS[tipo].coluna} = ? AND resolvida_em IS NULL RETURNING usuario_id`,
    [ctx.agora(), por, resultado, id],
  );
  return rows.map((l) => l.usuario_id);
}

/**
 * Avisa no sino quem denunciou que a denúncia foi analisada e se algo saiu do ar, e mais nada. Chame depois de responder,
 * com o que resolverDenuncias devolveu. Só quando quem administra decidiu: conta excluída e post apagado por quem postou
 * também fecham denúncias, mas ninguém as analisou.
 */
export function avisarDecisao(ctx, denunciaram, { por, resultado }) {
  for (const para of denunciaram) notificar(ctx, { para, por, tipo: resultado === 'removido' ? 'denuncia_com_remocao' : 'denuncia_sem_remocao' });
}

/**
 * A conta vai sair: fecha as denúncias abertas contra os posts, os comentários (`comentarios` = ids dos que acabaram de ser
 * apagados) e o perfil dela, sem avisar quem denunciou, e apaga as que ela fez. Roda na transação que exclui a conta, depois de
 * travar os posts, como a moderação faz.
 * As duas partes de cada tabela são travadas juntas, em ordem: duas contas que se denunciaram, saindo juntas, não travam uma à outra.
 */
export async function apagarDenuncias(tx, id, { comentarios, agora }) {
  const contraEla = { post: 'post_id IN (SELECT id FROM posts WHERE usuario_id = @id)', comentario: 'comentario_id = ANY(@comentarios::int[])', perfil: 'perfil_id = @id' };
  for (const [tipo, contra] of Object.entries(contraEla)) {
    const { tabela } = ALVOS[tipo];
    const alvo = { id, ...(tipo === 'comentario' && { comentarios }) };
    await tx.all(`SELECT id FROM ${tabela} WHERE usuario_id = @id OR (resolvida_em IS NULL AND ${contra}) ORDER BY id FOR UPDATE`, alvo);
    await tx.run(`DELETE FROM ${tabela} WHERE usuario_id = ?`, [id]);
    await tx.run(`UPDATE ${tabela} SET resolvida_em = @agora, resolvida_por = NULL, resultado = 'removido' WHERE resolvida_em IS NULL AND ${contra}`, { ...alvo, agora });
  }
}

/**
 * Ao subir: acerta as denúncias de perfil de contas excluídas por uma versão da API sem esta parte (depois de um Rollback, por
 * exemplo), como a exclusão faz: saem as que a conta fez e fecham as abertas contra ela. No dia a dia não acha nada.
 */
export async function varrerDenunciasDePerfil(db) {
  await db.run('DELETE FROM denuncias_perfis d WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = d.usuario_id AND u.excluido_em IS NULL)');
  // A conta nem está mais no banco (limpeza das contas de teste): não há o que guardar.
  await db.run('DELETE FROM denuncias_perfis d WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = d.perfil_id)');
  await db.run(
    `UPDATE denuncias_perfis d SET resolvida_em = u.excluido_em, resolvida_por = NULL, resultado = 'removido'
       FROM usuarios u WHERE u.id = d.perfil_id AND u.excluido_em IS NOT NULL AND d.resolvida_em IS NULL`,
  );
}

/** Fila da moderação: posts no ar com denúncias abertas, os mais denunciados primeiro. `eu` = quem está vendo. */
export async function filaDeDenuncias(ctx, eu) {
  const linhas = await ctx.db.all(
    `SELECT d.*, u.nome AS quem_nome, u.usuario AS quem_usuario,
              p.titulo, p.url, p.rede, p.criado_em AS post_criado_em,
              ${COLUNAS_DA_PREVIA},
              a.id AS autor_id, a.nome AS autor_nome, a.usuario AS autor_usuario
       FROM denuncias d
       JOIN posts p ON p.id = d.post_id
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN usuarios a ON a.id = p.usuario_id
       ${JUNTAR_PREVIA}
       WHERE d.resolvida_em IS NULL AND p.removido_em IS NULL
       ORDER BY d.id`,
  );
  return agrupar(linhas, 'post_id', eu, (l) => ({
    post: {
      id: l.post_id,
      titulo: l.titulo,
      url: l.url,
      rede: l.rede,
      criadoEm: l.post_criado_em,
      autor: { id: l.autor_id, nome: l.autor_nome, usuario: l.autor_usuario },
      ...(ctx.previaNoAr && { previa: previaDoPost(l) }),
    },
  }));
}

/** A mesma fila, dos comentários. O de um post fora do ar espera: ninguém o vê, e ele volta à fila se o post voltar. */
export async function filaDeComentarios(ctx, eu) {
  const linhas = await ctx.db.all(
    `SELECT d.*, u.nome AS quem_nome, u.usuario AS quem_usuario,
              c.texto, c.criado_em AS comentario_criado_em,
              EXISTS (SELECT 1 FROM lancamentos l WHERE l.ref_tipo = 'comentario' AND l.ref_id = c.id) AS pontuou, p.id AS post_id, p.titulo,
              a.id AS autor_id, a.nome AS autor_nome, a.usuario AS autor_usuario
       FROM denuncias_comentarios d
       JOIN comentarios c ON c.id = d.comentario_id
       JOIN posts p ON p.id = c.post_id
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN usuarios a ON a.id = c.usuario_id
       WHERE d.resolvida_em IS NULL AND p.removido_em IS NULL
       ORDER BY d.id`,
  );
  return agrupar(linhas, 'comentario_id', eu, (l) => ({
    comentario: {
      id: l.comentario_id,
      texto: l.texto,
      criadoEm: l.comentario_criado_em,
      pontuou: l.pontuou,
      autor: { id: l.autor_id, nome: l.autor_nome, usuario: l.autor_usuario },
    },
    post: { id: l.post_id, titulo: l.titulo },
  }));
}

/** A mesma fila, dos perfis: o que o perfil mostra hoje, há quanto tempo a conta existe e quantos posts tem no ar. */
export async function filaDePerfis(ctx, eu) {
  const linhas = await ctx.db.all(
    `SELECT d.*, u.nome AS quem_nome, u.usuario AS quem_usuario,
              a.id AS autor_id, a.nome, a.usuario, a.bio, a.criado_em AS conta_criada_em, ${FOTO('a.id')} AS foto,
              (SELECT COUNT(*) FROM posts p WHERE p.usuario_id = a.id AND p.removido_em IS NULL) AS posts
       FROM denuncias_perfis d
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN usuarios a ON a.id = d.perfil_id
       WHERE d.resolvida_em IS NULL AND a.excluido_em IS NULL
       ORDER BY d.id`,
  );
  return agrupar(linhas, 'perfil_id', eu, (l) => ({
    perfil: { id: l.perfil_id, nome: l.nome, usuario: l.usuario, bio: l.bio ?? '', criadoEm: l.conta_criada_em, posts: l.posts, ...fotosDe(l.foto) },
  }));
}

/**
 * Uma linha por denúncia -> um item por post, comentário ou perfil, os mais denunciados primeiro.
 * Quem administra também pode ser denunciado: no que é dele (`eu` = autor_id), quem denunciou e o que escreveu não vão.
 */
function agrupar(linhas, chave, eu, alvo) {
  const itens = new Map();
  for (const l of linhas) {
    if (!itens.has(l[chave])) itens.set(l[chave], { ...alvo(l), total: 0, motivos: {}, ultima: 0, denuncias: [] });
    const g = itens.get(l[chave]);
    const meu = l.autor_id === eu;
    g.total += 1;
    g.motivos[l.motivo] = (g.motivos[l.motivo] ?? 0) + 1;
    g.ultima = Math.max(g.ultima, l.criado_em);
    g.denuncias.push({
      id: l.id,
      motivo: l.motivo,
      detalhe: meu ? '' : l.detalhe,
      criadoEm: l.criado_em,
      quem: meu ? null : { nome: l.quem_nome, usuario: l.quem_usuario },
    });
  }
  return [...itens.values()].sort((a, b) => b.total - a.total || b.ultima - a.ultima);
}

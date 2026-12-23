/**
 * Denúncias: a comunidade avisa a moderação sobre posts e comentários com problema.
 * Nada some sozinho depois de X denúncias: um grupo poderia derrubar o post ou o comentário de alguém.
 * Quem decide é uma pessoa da moderação (manter ou remover).
 */
import { erro } from './erros.js';
import { transacao, travarQuemAge } from './db.js';
import { inicioDoDia } from './tempo.js';

export const MOTIVOS = {
  spam: 'Spam ou propaganda',
  fora_do_tema: 'Não é sobre tecnologia',
  link_quebrado: 'Link quebrado ou não abre',
  ofensivo: 'Conteúdo ofensivo',
  outro: 'Outro motivo',
};
// O comentário não tem link para conferir.
const { link_quebrado: _soDePost, ...MOTIVOS_DE_COMENTARIO } = MOTIVOS;

// O que muda entre denunciar um post e um comentário. Tabela e coluna vão direto no SQL: só estes valores fixos.
const ALVOS = {
  post: { tabela: 'denuncias', coluna: 'post_id', nome: 'post', motivos: MOTIVOS },
  comentario: { tabela: 'denuncias_comentarios', coluna: 'comentario_id', nome: 'comentário', motivos: MOTIVOS_DE_COMENTARIO },
};

export const motivosDe = (tipo) => ALVOS[tipo].motivos;

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

/** Registra a denúncia de `usuario` contra um post ou comentário (`alvo` já conferido: existe e está no ar). */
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

  // Numa transação com a pessoa travada: denúncias ao mesmo tempo (em posts ou comentários diferentes) não passam do limite do dia.
  await transacao(ctx.db, (tx) => gravarDenuncia({ ...ctx, db: tx }, usuario, tipo, alvo, motivo, detalhe));
}

async function gravarDenuncia(ctx, usuario, tipo, alvo, motivo, detalhe) {
  const { tabela, coluna, nome } = ALVOS[tipo];
  // Já decidida como "mantido", ela não volta para a fila: a resposta diz isso, em vez de prometer outra análise.
  const repetida = (feita) => erro(409, `Você já denunciou este ${nome}. ${feita?.resultado === 'mantido' ? `A moderação já conferiu e decidiu manter o ${nome}.` : 'A moderação vai analisar.'}`);
  await travarQuemAge(ctx.db, usuario.id);
  // Segura o comentário até o fim: se ele está saindo agora, espera e não grava; se sai logo depois, quem o apaga já acha
  // esta denúncia e a fecha.
  if (tipo === 'comentario' && !(await ctx.db.get('SELECT 1 FROM comentarios WHERE id = ? FOR SHARE', [alvo.id]))) {
    throw erro(404, 'Este comentário não existe mais.');
  }
  const feita = await ctx.db.get(`SELECT resultado FROM ${tabela} WHERE ${coluna} = ? AND usuario_id = ?`, [alvo.id, usuario.id]);
  if (feita) throw repetida(feita);
  const r = ctx.regras();
  const maximo = r.limites.denunciasPorDia;
  if (maximo > 0) {
    const hoje = inicioDoDia(ctx.agora(), r.periodo.fusoHorarioMinutos);
    // Um limite só, somando posts e comentários.
    const { n } = await ctx.db.get(
      `SELECT (SELECT COUNT(*) FROM denuncias WHERE usuario_id = @eu AND criado_em >= @hoje)
            + (SELECT COUNT(*) FROM denuncias_comentarios WHERE usuario_id = @eu AND criado_em >= @hoje) AS n`,
      { eu: usuario.id, hoje },
    );
    if (n >= maximo) throw erro(429, `Você já fez ${maximo} denúncias hoje. Tente de novo amanhã.`);
  }
  // ON CONFLICT: dois toques ao mesmo tempo gravam uma denúncia só (a 2ª cai no aviso de "já denunciou").
  const { changes } = await ctx.db.run(
    `INSERT INTO ${tabela} (${coluna}, usuario_id, motivo, detalhe, criado_em) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (${coluna}, usuario_id) DO NOTHING`,
    [alvo.id, usuario.id, motivo, detalhe, ctx.agora()],
  );
  if (!changes) throw repetida();
}

/** Fecha as denúncias abertas de um post ou comentário. Devolve quantas foram fechadas. */
export async function resolverDenuncias(ctx, tipo, id, { por, resultado }) {
  const { changes } = await ctx.db.run(
    `UPDATE ${ALVOS[tipo].tabela} SET resolvida_em = ?, resolvida_por = ?, resultado = ? WHERE ${ALVOS[tipo].coluna} = ? AND resolvida_em IS NULL`,
    [ctx.agora(), por, resultado, id],
  );
  return changes;
}

/** Fila da moderação: posts no ar com denúncias abertas, os mais denunciados primeiro. */
export async function filaDeDenuncias(ctx) {
  const linhas = await ctx.db.all(
    `SELECT d.*, u.nome AS quem_nome, u.usuario AS quem_usuario,
              p.titulo, p.url, p.rede, p.criado_em AS post_criado_em,
              a.id AS autor_id, a.nome AS autor_nome, a.usuario AS autor_usuario
       FROM denuncias d
       JOIN posts p ON p.id = d.post_id
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN usuarios a ON a.id = p.usuario_id
       WHERE d.resolvida_em IS NULL AND p.removido_em IS NULL
       ORDER BY d.id`,
  );
  return agrupar(linhas, 'post_id', (l) => ({
    post: {
      id: l.post_id,
      titulo: l.titulo,
      url: l.url,
      rede: l.rede,
      criadoEm: l.post_criado_em,
      autor: { id: l.autor_id, nome: l.autor_nome, usuario: l.autor_usuario },
    },
  }));
}

/** A mesma fila, dos comentários. O de um post fora do ar espera: ninguém o vê, e ele volta à fila se o post voltar. */
export async function filaDeComentarios(ctx) {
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
  return agrupar(linhas, 'comentario_id', (l) => ({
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

/** Uma linha por denúncia -> um item por post ou comentário, os mais denunciados primeiro. */
function agrupar(linhas, chave, alvo) {
  const itens = new Map();
  for (const l of linhas) {
    if (!itens.has(l[chave])) itens.set(l[chave], { ...alvo(l), total: 0, motivos: {}, ultima: 0, denuncias: [] });
    const g = itens.get(l[chave]);
    g.total += 1;
    g.motivos[l.motivo] = (g.motivos[l.motivo] ?? 0) + 1;
    g.ultima = Math.max(g.ultima, l.criado_em);
    g.denuncias.push({
      id: l.id,
      motivo: l.motivo,
      detalhe: l.detalhe,
      criadoEm: l.criado_em,
      quem: { nome: l.quem_nome, usuario: l.quem_usuario },
    });
  }
  return [...itens.values()].sort((a, b) => b.total - a.total || b.ultima - a.ultima);
}

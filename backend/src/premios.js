/**
 * Prêmios (2ª fase): catálogo e resgate.
 * O saldo da carteira = tudo o que a pessoa ganhou − resgates não cancelados.
 * Resgatar não mexe no livro-razão de pontos, então rankings e limites diários não mudam.
 */
import { erro, paraId } from './erros.js';
import { transacao, travarQuemAge } from './db.js';
import { auditar } from './auditoria.js';

const DIA = 86_400_000;
export const TIPOS_PREMIO = ['brinde', 'destaque'];
export const STATUS = ['pendente', 'entregue', 'cancelado'];
const CHAVE = /^[\w-]{8,100}$/;

export const premioPublico = (p) => ({
  id: p.id,
  nome: p.nome,
  descricao: p.descricao,
  custo: p.custo,
  estoque: p.estoque, // null = sem limite
  tipo: p.tipo,
  diasDestaque: p.dias_destaque,
  ativo: Boolean(p.ativo),
});

// Quanto tempo um pedido de criar igual ao anterior conta como o mesmo pedido, e o número fixo da trava de quem cria.
const MESMO_PEDIDO = 10 * 60_000;
const TRAVA_CRIAR = 7_340_023;

/**
 * Cria o prêmio. O mesmo pedido de novo (a resposta se perdeu e a pessoa tentou outra vez, dois toques) devolve o que já
 * foi criado, com `repetido: true`: igual em tudo e criado há menos de 10 minutos. A trava faz o segundo esperar o primeiro.
 * No estoque conta o que já saiu em resgates, para um resgate no meio não esconder a repetição.
 */
export async function criarPremio(ctx, p, admin) {
  return transacao(ctx.db, async (db) => {
    await db.get(`SELECT pg_advisory_xact_lock(${TRAVA_CRIAR})`);
    const agora = ctx.agora();
    const igual = await db.get(
      `SELECT * FROM premios p
       WHERE nome = ? AND descricao = ? AND custo = ? AND tipo = ? AND ativo = ? AND criado_em > ?
         AND dias_destaque IS NOT DISTINCT FROM ?::bigint
         AND estoque + (SELECT COUNT(*) FROM resgates r WHERE r.premio_id = p.id AND r.status <> 'cancelado') IS NOT DISTINCT FROM ?::bigint
       ORDER BY id DESC LIMIT 1`,
      [p.nome, p.descricao, p.custo, p.tipo, p.ativo ? 1 : 0, agora - MESMO_PEDIDO, p.diasDestaque, p.estoque],
    );
    if (igual) return { premio: igual, repetido: true };
    const criado = await db.get(
      `INSERT INTO premios (nome, descricao, custo, estoque, tipo, dias_destaque, ativo, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      [p.nome, p.descricao, p.custo, p.estoque, p.tipo, p.diasDestaque, p.ativo ? 1 : 0, agora],
    );
    await auditar({ ...ctx, db }, admin, 'premio_criado', { alvoId: criado.id });
    return { premio: criado, repetido: false };
  });
}

/** Total já gasto em resgates (pendentes e entregues; cancelados voltam para o saldo). */
export async function totalResgatado(ctx, usuarioId) {
  const { s } = await ctx.db.get(`SELECT COALESCE(SUM(custo), 0) AS s FROM resgates WHERE usuario_id = ? AND status <> 'cancelado'`, [usuarioId]);
  return s;
}

async function saldoAtual(ctx, usuarioId) {
  const { ganho } = await ctx.db.get('SELECT COALESCE(SUM(pontos), 0) AS ganho FROM lancamentos WHERE usuario_id = ?', [usuarioId]);
  return ganho - (await totalResgatado(ctx, usuarioId));
}

/**
 * Troca pontos por um prêmio. Tudo numa transação só, com a conta da pessoa travada até o fim:
 * confere o saldo, baixa o estoque e grava o resgate. Assim os mesmos pontos não são gastos duas vezes.
 *
 * chave: o nome único que o site dá a cada tentativa. O mesmo pedido de novo (a resposta se perdeu, dois toques) devolve
 * o resgate já feito, com `repetido: true`, sem cobrar outra vez.
 * custo: o preço que a pessoa viu na tela. Se o prêmio mudou de preço no meio, recusa em vez de cobrar outro valor.
 * Os dois são opcionais: o site antigo não manda.
 */
export function resgatar(contexto, usuario, premioId, { postId, chave = null, custo = null } = {}) {
  if (chave !== null && !(typeof chave === 'string' && CHAVE.test(chave))) throw erro(400, 'Pedido de resgate inválido. Recarregue a página e tente de novo.', { campo: 'chave' });
  return transacao(contexto.db, async (db) => {
    const ctx = { ...contexto, db };
    await travarQuemAge(db, usuario.id);
    // Com a pessoa travada, o pedido repetido espera o primeiro terminar e encontra o resgate dele.
    const feito = chave && (await db.get('SELECT id, premio_id FROM resgates WHERE usuario_id = ? AND chave = ?', [usuario.id, chave]));
    if (feito) {
      if (feito.premio_id !== paraId(premioId)) throw erro(409, 'Este pedido já foi usado em outro prêmio. Recarregue a página e tente de novo.');
      return { resgate: await buscarResgate(ctx, feito.id), saldo: await saldoAtual(ctx, usuario.id), repetido: true };
    }
    const premio = await db.get('SELECT * FROM premios WHERE id = ?', [paraId(premioId)]);
    if (!premio || !premio.ativo) throw erro(404, 'Prêmio não encontrado.');

    if (custo !== null && paraId(custo) !== premio.custo) {
      const agora = `${premio.custo} ${premio.custo === 1 ? 'ponto' : 'pontos'}`;
      throw erro(409, `O preço mudou: agora ${premio.custo === 1 ? 'é' : 'são'} ${agora}. Confira antes de confirmar.`, { campo: 'custo', custo: premio.custo });
    }

    let post = null;
    if (premio.tipo === 'destaque') {
      if (!postId) throw erro(400, 'Escolha qual dos seus posts vai ficar em destaque.', { campo: 'postId' });
      post = await db.get('SELECT * FROM posts WHERE id = ?', [paraId(postId)]);
      if (!post || post.removido_em || post.usuario_id !== usuario.id) {
        throw erro(400, 'Você só pode destacar um post seu.', { campo: 'postId' });
      }
      const ativo = await db.get(
        `SELECT destaque_ate FROM resgates WHERE post_id = ? AND status <> 'cancelado' AND destaque_ate > ?`,
        [post.id, ctx.agora()],
      );
      if (ativo) throw erro(409, 'Este post já está em destaque.', { campo: 'postId' });
    }

    const saldo = await saldoAtual(ctx, usuario.id);
    if (saldo < premio.custo) {
      const faltam = premio.custo - saldo;
      throw erro(400, `Faltam ${faltam} ${faltam === 1 ? 'ponto' : 'pontos'} para este prêmio.`, { faltam });
    }

    const { changes } = await db.run('UPDATE premios SET estoque = estoque - 1 WHERE id = ? AND estoque IS NOT NULL AND estoque > 0', [
      premio.id,
    ]);
    if (premio.estoque !== null && changes === 0) throw erro(409, 'Este prêmio acabou. Escolha outro.');

    const agora = ctx.agora();
    // O destaque é entregue na hora; o brinde fica pendente até a organização entregar.
    const status = premio.tipo === 'destaque' ? 'entregue' : 'pendente';
    const destaqueAte = premio.tipo === 'destaque' ? agora + premio.dias_destaque * DIA : null;
    const { rows } = await db.run(
      `INSERT INTO resgates (usuario_id, premio_id, custo, status, post_id, destaque_ate, criado_em, atualizado_em, chave)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [usuario.id, premio.id, premio.custo, status, post?.id ?? null, destaqueAte, agora, agora, chave],
    );
    return { resgate: await buscarResgate(ctx, rows[0].id), saldo: saldo - premio.custo };
  });
}

const SELECT_RESGATE = `
  SELECT r.*, p.nome AS premio_nome, p.tipo AS premio_tipo, u.nome AS usuario_nome, u.usuario AS usuario_usuario,
         u.email AS usuario_email, po.titulo AS post_titulo
  FROM resgates r
  JOIN premios p ON p.id = r.premio_id
  JOIN usuarios u ON u.id = r.usuario_id
  LEFT JOIN posts po ON po.id = r.post_id`;

function resgatePublico(r, { comEmail = false } = {}) {
  return {
    id: r.id,
    premio: { id: r.premio_id, nome: r.premio_nome, tipo: r.premio_tipo },
    custo: r.custo,
    status: r.status,
    post: r.post_id ? { id: r.post_id, titulo: r.post_titulo } : null,
    destaqueAte: r.destaque_ate,
    criadoEm: r.criado_em,
    atualizadoEm: r.atualizado_em,
    usuario: {
      id: r.usuario_id,
      nome: r.usuario_nome,
      usuario: r.usuario_usuario,
      ...(comEmail ? { email: r.usuario_email } : {}),
    },
    // só para a própria pessoa: o site confere por ela se a tentativa dele foi feita
    ...(comEmail ? {} : { chave: r.chave }),
  };
}

async function buscarResgate(ctx, id, opcoes) {
  const r = await ctx.db.get(`${SELECT_RESGATE} WHERE r.id = ?`, [id]);
  return r ? resgatePublico(r, opcoes) : null;
}

export async function resgatesDe(ctx, usuarioId) {
  const linhas = await ctx.db.all(`${SELECT_RESGATE} WHERE r.usuario_id = ? ORDER BY r.id DESC LIMIT 50`, [usuarioId]);
  return linhas.map((r) => resgatePublico(r));
}

// Pendentes primeiro, depois do mais novo para o mais antigo.
const FILA = "r.status = 'pendente' DESC, r.id DESC";
// Os mais novos de cada situação saem do índice, e só eles são ordenados: a tabela inteira nunca é lida.
const DA_SITUACAO = (s) => `(SELECT id, status FROM resgates WHERE status = '${s}' ORDER BY id DESC LIMIT @max)`;
const COMECO_DA_FILA = `r.id = ANY(ARRAY(SELECT r.id FROM (${STATUS.map(DA_SITUACAO).join(' UNION ALL ')}) r ORDER BY ${FILA} LIMIT @max))`;

/**
 * Lista para o admin (com e-mail, para combinar a entrega). Pendentes primeiro, depois do mais novo para o mais antigo.
 * `proximo` é o "antes" da página seguinte. Só existe com `status`: sem ele a ordem mistura situações e o id não serve
 * de marcador. `pendentes` é o total que falta atender, para o aviso no menu.
 */
export async function listarResgates(ctx, { status, antes, limite } = {}) {
  if (antes && !status) throw erro(400, 'Para ver mais resgates, escolha a situação: pendente, entregue ou cancelado.', { campo: 'status' });
  const max = Math.min(Math.max(Math.trunc(Number(limite)) || 200, 1), 200);
  const where = [];
  const params = { max: max + 1 };
  if (status) {
    where.push('r.status = @status');
    params.status = status;
  } else {
    where.push(COMECO_DA_FILA);
  }
  if (antes) {
    where.push('r.id < @antes');
    params.antes = paraId(antes);
  }
  const linhas = await ctx.db.all(
    // Numa situação só, a ordem é a do índice (status, id): repetir a FILA aqui faria o banco ler e ordenar todos.
    `${SELECT_RESGATE} WHERE ${where.join(' AND ')} ORDER BY ${status ? 'r.id DESC' : FILA} LIMIT @max`,
    params,
  );
  const { n } = await ctx.db.get("SELECT COUNT(*) AS n FROM resgates WHERE status = 'pendente'");
  const resgates = linhas.slice(0, max).map((r) => resgatePublico(r, { comEmail: true }));
  return { resgates, proximo: status && linhas.length > max ? resgates.at(-1).id : null, pendentes: n };
}

/**
 * Apaga os resgates destas pessoas (a conta vai sair) e devolve ao estoque os que estavam pendentes: ninguém vai entregá-los.
 * Apagar vem primeiro: a linha que o admin está atendendo espera por ele e volta com a situação final, então o que ele acabou de
 * cancelar ou entregar não conta outra vez. Resgate antes de prêmio, e os prêmios pelo id, é a mesma ordem de mudarStatus: não
 * há impasse. Rode com as pessoas travadas. Devolve quantos resgates saíram.
 */
export async function apagarResgates(tx, pessoas) {
  const { rows, changes } = await tx.run('DELETE FROM resgates WHERE usuario_id = ANY(?::int[]) RETURNING premio_id, status', [pessoas]);
  const voltam = new Map();
  for (const r of rows) if (r.status === 'pendente') voltam.set(r.premio_id, (voltam.get(r.premio_id) ?? 0) + 1);
  for (const [premio, quantos] of [...voltam].sort(([a], [b]) => a - b)) {
    await tx.run('UPDATE premios SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL', [quantos, premio]);
  }
  return changes;
}

/** Admin marca como entregue ou cancela. Só sai de "pendente"; cancelar devolve os pontos e o estoque uma vez só. */
export async function mudarStatus(contexto, id, novo, admin) {
  if (!['entregue', 'cancelado'].includes(novo)) throw erro(400, 'Status inválido. Use "entregue" ou "cancelado".');
  return transacao(contexto.db, async (db) => {
    const ctx = { ...contexto, db };
    // FOR UPDATE: dois cliques em "cancelar" ao mesmo tempo não devolvem os pontos e o estoque duas vezes, nem quando a pessoa
    // exclui a conta no mesmo instante (apagarResgates). Primeiro o resgate, depois o prêmio.
    const r = await db.get('SELECT * FROM resgates WHERE id = ? FOR UPDATE', [paraId(id)]);
    if (!r) throw erro(404, 'Resgate não encontrado.');
    if (r.status !== 'pendente') throw erro(409, `Este resgate já está ${r.status === 'entregue' ? 'entregue' : 'cancelado'}.`);
    await db.run('UPDATE resgates SET status = ?, atualizado_em = ? WHERE id = ?', [novo, ctx.agora(), r.id]);
    if (novo === 'cancelado') {
      await db.run('UPDATE premios SET estoque = estoque + 1 WHERE id = ? AND estoque IS NOT NULL', [r.premio_id]);
    }
    await auditar(ctx, admin, `resgate_${novo}`, { alvoId: r.id });
    return buscarResgate(ctx, r.id, { comEmail: true });
  });
}

/** Confere os campos de um prêmio criado ou editado pelo admin. */
export function validarPremio(corpo, atual) {
  const v = { ...atual, ...corpo };
  const nome = typeof v.nome === 'string' ? v.nome.trim() : '';
  const descricao = typeof v.descricao === 'string' ? v.descricao.trim() : '';
  const inteiro = (x) => (typeof x === 'string' && x.trim() !== '' ? Number(x) : x);
  const custo = inteiro(v.custo);
  const estoque = v.estoque === null || v.estoque === '' || v.estoque === undefined ? null : inteiro(v.estoque);
  const tipo = v.tipo ?? 'brinde';
  const dias = v.diasDestaque === null || v.diasDestaque === '' || v.diasDestaque === undefined ? null : inteiro(v.diasDestaque);

  if (nome.length < 3 || nome.length > 80) throw erro(400, 'O nome do prêmio deve ter de 3 a 80 caracteres.', { campo: 'nome' });
  if (descricao.length > 300) throw erro(400, 'A descrição pode ter até 300 caracteres.', { campo: 'descricao' });
  if (!Number.isInteger(custo) || custo < 1 || custo > 1_000_000) {
    throw erro(400, 'O custo deve ser um número inteiro de 1 a 1000000 pontos.', { campo: 'custo' });
  }
  if (estoque !== null && (!Number.isInteger(estoque) || estoque < 0 || estoque > 1_000_000)) {
    throw erro(400, 'O estoque deve ser um número inteiro de 0 a 1000000, ou vazio para sem limite.', { campo: 'estoque' });
  }
  if (!TIPOS_PREMIO.includes(tipo)) throw erro(400, 'Tipo inválido. Use "brinde" ou "destaque".', { campo: 'tipo' });
  if (tipo === 'destaque' && (!Number.isInteger(dias) || dias < 1 || dias > 30)) {
    throw erro(400, 'Diga por quantos dias o post fica em destaque (de 1 a 30).', { campo: 'diasDestaque' });
  }
  return {
    nome,
    descricao,
    custo,
    estoque,
    tipo,
    diasDestaque: tipo === 'destaque' ? dias : null,
    ativo: v.ativo === undefined ? true : Boolean(v.ativo),
  };
}

/** Posts em destaque agora (resgate de destaque que ainda não venceu). */
export function idsEmDestaque(ctx) {
  return ctx.db.all(
    `SELECT r.post_id, MAX(r.destaque_ate) AS ate FROM resgates r JOIN posts p ON p.id = r.post_id
     WHERE p.removido_em IS NULL AND r.status <> 'cancelado' AND r.destaque_ate > ?
     GROUP BY r.post_id ORDER BY ate DESC LIMIT 5`,
    [ctx.agora()],
  );
}

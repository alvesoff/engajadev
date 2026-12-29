import { TRABALHO_LONGO } from './db.js';
import { janela } from './tempo.js';
import { FOTO, fotosDe } from './fotos.js';

export const PERIODOS = ['semana', 'geral'];
export const TIPOS = ['engajador', 'criador'];
export const TOTAL = 'total'; // só no Top Geral: os dois papéis juntos, uma linha por pessoa

// Top Geral: lê os totais já somados (tabela placar_geral, mantida pelo banco) em vez de somar o livro-razão inteiro.
const TOP_GERAL = `
  SELECT u.id, u.nome, u.usuario, ${FOTO('u.id')} AS foto, g.total, g.ultimo
  FROM placar_geral g JOIN usuarios u ON u.id = g.usuario_id
  WHERE g.papel = @tipo AND g.total >= @minimo
  ORDER BY g.total DESC, g.ultimo ASC, g.usuario_id ASC
  LIMIT @limite`;

// Os dois papéis somados ANTES do mínimo e do limite: quem tem 9 + 9 entra com 18, e ninguém aparece com metade dos pontos.
const TOP_GERAL_TOTAL = `
  SELECT u.id, u.nome, u.usuario, ${FOTO('u.id')} AS foto, t.total, t.ultimo
  FROM (SELECT usuario_id, SUM(total)::bigint AS total, MAX(ultimo) AS ultimo FROM placar_geral
        GROUP BY usuario_id HAVING SUM(total) >= @minimo
        ORDER BY 2 DESC, 3 ASC, 1 ASC
        LIMIT @limite) t
  JOIN usuarios u ON u.id = t.usuario_id
  ORDER BY t.total DESC, t.ultimo ASC, u.id ASC`;

// Semana: lê o resumo da semana corrente (tabela placar_semana, mantida pelo banco), igual ao Top Geral;
// o LIMIT vem antes de juntar com as pessoas, para a ordem sair do índice e só as linhas finais buscarem o nome.
const TOP_SEMANA = `
  SELECT u.id, u.nome, u.usuario, ${FOTO('u.id')} AS foto, t.total, t.ultimo
  FROM (SELECT usuario_id, total, ultimo FROM placar_semana
        WHERE papel = @tipo AND total >= @minimo
        ORDER BY total DESC, ultimo ASC, usuario_id ASC
        LIMIT @limite) t
  JOIN usuarios u ON u.id = t.usuario_id
  ORDER BY t.total DESC, t.ultimo ASC, u.id ASC`;

/** Quem está à frente de (total, ultimo, id) na ordem do placar: mais pontos, quem chegou lá primeiro, menor id. */
const A_FRENTE = `(t.total > @total OR (t.total = @total AND (t.ultimo < @ultimo OR (t.ultimo = @ultimo AND t.usuario_id < @id))))`;
/** O contrário de A_FRENTE: menos pontos, quem chegou lá depois, maior id. */
const ATRAS = `(t.total < @total OR (t.total = @total AND (t.ultimo > @ultimo OR (t.ultimo = @ultimo AND t.usuario_id > @id))))`;

/** Uma linha por pessoa no placar pedido. No total, os dois papéis somados. */
const linhasDoPlacar = (periodo, tipo) =>
  tipo === TOTAL
    ? 'SELECT usuario_id, SUM(total)::bigint AS total, MAX(ultimo) AS ultimo FROM placar_geral GROUP BY usuario_id'
    : `SELECT usuario_id, total, ultimo FROM ${periodo === 'geral' ? 'placar_geral' : 'placar_semana'} WHERE papel = @tipo`;

const linhaDaPessoa = (l, posicao) => ({ posicao, id: l.id, nome: l.nome, usuario: l.usuario, ...fotosDe(l.foto), pontos: l.total });
const VIZINHOS = 2; // de cada lado, em "Perto de você"

function janelaDoPeriodo(ctx, periodo) {
  const r = ctx.regras();
  const { inicio, fim } = janela(periodo, ctx.agora(), r.periodo);
  const minimo = periodo === 'geral' ? Math.max(1, r.ranking.limiarTopGeral) : 1;
  return { inicio, fim, minimo, tamanho: r.ranking.tamanho };
}

// Número fixo da trava de quem remonta o resumo da semana.
const TRAVA_SEMANA = 7_340_022;

/**
 * Garante que o resumo da semana (placar_semana) é o da janela pedida. Se a janela é outra (virou a semana, as regras
 * de dia/hora mudaram), o banco refaz o resumo do livro-razão (placar_semana_montar); do contrário não custa nada além
 * de uma leitura de uma linha. Depois disso os gatilhos de lancamentos mantêm o resumo em dia.
 */
async function resumoDaSemana(ctx, { inicio, fim }) {
  const j = await ctx.db.get('SELECT 1 AS ok FROM placar_semana_janela WHERE id = 1 AND inicio = @inicio AND fim = @fim', { inicio, fim });
  if (j) return;
  await ctx.db.transacao(async (tx) => {
    // Um de cada vez: na virada todo mundo pede o placar junto, e só o primeiro monta. Os outros esperam aqui e, ao
    // conferir de novo, já o acham pronto (sem a trava, cada um refaria tudo, travando a escrita a cada vez).
    await tx.get(`SELECT pg_advisory_xact_lock(${TRAVA_SEMANA})`);
    const deNovo = await tx.get('SELECT 1 AS ok FROM placar_semana_janela WHERE id = 1 AND inicio = @inicio AND fim = @fim', { inicio, fim });
    if (!deNovo) await tx.get('SELECT placar_semana_montar(@inicio::bigint, @fim::bigint)', { inicio, fim });
  }, TRABALHO_LONGO);
}

/**
 * Ranking de um tipo (engajador ou criador; no geral, também o total dos dois) num período (semana ou geral).
 * "Zerar a semana" é só a janela de tempo andar: nenhum ponto é apagado.
 * O Top Geral só lista quem tem pelo menos o limiar de pontos (10 por padrão).
 * O resultado fica guardado por alguns segundos (RANKING_CACHE_SEGUNDOS): uma consulta por placar, não uma por visita.
 */
export async function calcularRanking(ctx, { periodo, tipo, limite }) {
  const { inicio, fim, minimo, tamanho } = janelaDoPeriodo(ctx, periodo);
  // limite negativo = sem limite (LIMIT NULL no Postgres)
  const quantos = limite ?? tamanho;
  return ctx.cache.obter(`ranking|${periodo}|${tipo}|${inicio}|${minimo}|${quantos}`, async () => {
    if (periodo === 'semana') await resumoDaSemana(ctx, { inicio, fim });
    const linhas = await ctx.db.all(periodo === 'semana' ? TOP_SEMANA : tipo === TOTAL ? TOP_GERAL_TOTAL : TOP_GERAL, {
      tipo,
      inicio,
      fim,
      minimo,
      limite: quantos < 0 ? null : quantos,
    });
    return {
      periodo,
      tipo,
      inicio,
      fim,
      minimo,
      pessoas: linhas.map((l, i) => linhaDaPessoa(l, i + 1)),
    };
  });
}

/**
 * Posição e pontos de uma pessoa num ranking, ou null se ela não aparece nele.
 * Conta no banco quantas pessoas estão à frente, em vez de montar o placar inteiro só para achar uma linha.
 */
export async function posicaoNoRanking(ctx, usuarioId, { periodo, tipo }) {
  const { inicio, fim, minimo } = janelaDoPeriodo(ctx, periodo);
  return ctx.cache.obterDaPessoa(`posicao|${periodo}|${tipo}|${inicio}|${minimo}|${usuarioId}`, async () => {
    if (periodo === 'semana') await resumoDaSemana(ctx, { inicio, fim });
    const geral = periodo === 'geral';
    const eu = await ctx.db.get(
      geral
        ? 'SELECT total, ultimo FROM placar_geral WHERE usuario_id = @id AND papel = @tipo'
        : 'SELECT total, ultimo FROM placar_semana WHERE usuario_id = @id AND papel = @tipo',
      { id: usuarioId, tipo, inicio, fim },
    );
    if (!eu || eu.total === null || eu.total < minimo) return null;
    // O corte por total (já dito em A_FRENTE) deixa o banco ler só o pedaço do índice acima da pessoa.
    const { n } = await ctx.db.get(
      geral
        ? `SELECT COUNT(*) AS n FROM placar_geral t WHERE t.papel = @tipo AND t.total >= @total AND ${A_FRENTE}`
        : `SELECT COUNT(*) AS n FROM placar_semana t WHERE t.papel = @tipo AND t.total >= @total AND ${A_FRENTE}`,
      { id: usuarioId, tipo, total: eu.total, ultimo: eu.ultimo },
    );
    return { posicao: n + 1, pontos: eu.total };
  });
}

/**
 * A linha de quem está logado, para quem ficou fora da lista também se achar: posição, pontos e até 2 vizinhos de cada
 * lado, ou null se a pessoa não aparece no placar. `ranking` é a resposta de calcularRanking para o mesmo placar.
 * Fica guardada por pessoa, separada do placar, que é o mesmo para todos: a linha de uma nunca vai na resposta de outra.
 */
export async function voceNoRanking(ctx, usuarioId, { periodo, tipo }, ranking) {
  const { pessoas, minimo, inicio, fim } = ranking;
  // Com os vizinhos já na lista, a resposta sai dela, sem outra consulta e sem poder discordar dela.
  const i = pessoas.findIndex((p) => p.id === usuarioId);
  const { tamanho } = janelaDoPeriodo(ctx, periodo);
  if (i >= 0 && (i + VIZINHOS < pessoas.length || pessoas.length < tamanho)) {
    const { posicao, pontos } = pessoas[i];
    return { posicao, pontos, vizinhos: [...pessoas.slice(Math.max(0, i - VIZINHOS), i), ...pessoas.slice(i + 1, i + 1 + VIZINHOS)] };
  }
  return ctx.cache.obterDaPessoa(`voce|${periodo}|${tipo}|${inicio}|${minimo}|${usuarioId}`, async () => {
    const placar = linhasDoPlacar(periodo, tipo);
    const chaves = { id: usuarioId, tipo, inicio, fim, minimo };
    const eu = await ctx.db.get(`SELECT t.total, t.ultimo FROM (${placar}) t WHERE t.usuario_id = @id AND t.total >= @minimo`, chaves);
    if (!eu) return null;
    // Uma consulta só: a contagem e os vizinhos saem do mesmo instante. O corte por total deixa o banco começar o índice
    // na altura da pessoa; a ordem dos vizinhos de cima é a do placar ao contrário, do mais perto para o mais longe.
    const linhas = await ctx.db.all(
      `WITH placar AS ${tipo === TOTAL ? 'MATERIALIZED' : 'NOT MATERIALIZED'} (${placar}),
        acima AS (SELECT t.* FROM placar t WHERE t.total >= @total AND ${A_FRENTE}
                  ORDER BY t.total ASC, t.ultimo DESC, t.usuario_id DESC LIMIT ${VIZINHOS}),
        abaixo AS (SELECT t.* FROM placar t WHERE t.total <= @total AND t.total >= @minimo AND ${ATRAS}
                   ORDER BY t.total DESC, t.ultimo ASC, t.usuario_id ASC LIMIT ${VIZINHOS}),
        frente AS (SELECT COUNT(*) AS n FROM placar t WHERE t.total >= @total AND ${A_FRENTE})
      SELECT v.lado, frente.n, u.id, u.nome, u.usuario, ${FOTO('u.id')} AS foto, v.total
      FROM frente
      LEFT JOIN (SELECT 0 AS lado, * FROM acima UNION ALL SELECT 1, * FROM abaixo) v ON true
      LEFT JOIN usuarios u ON u.id = v.usuario_id
      ORDER BY v.total DESC, v.ultimo ASC, v.usuario_id ASC`,
      { ...chaves, total: eu.total, ultimo: eu.ultimo },
    );
    const posicao = linhas[0].n + 1;
    const acima = linhas.filter((l) => l.lado === 0);
    const abaixo = linhas.filter((l) => l.lado === 1);
    return {
      posicao,
      pontos: eu.total,
      vizinhos: [...acima.map((l, k) => linhaDaPessoa(l, posicao - acima.length + k)), ...abaixo.map((l, k) => linhaDaPessoa(l, posicao + 1 + k))],
    };
  });
}

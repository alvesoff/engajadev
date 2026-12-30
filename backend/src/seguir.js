/**
 * Seguir pessoas. Não dá pontos e não mexe em placar, carteira nem na ordem do feed.
 *
 * - `seguidores`: uma linha por par. Deixar de seguir só a desliga (`ativa = 0`, como a curtida): é o que impede um segundo
 *   aviso para quem deixa de seguir e segue de novo. Seguir de novo dá à linha um id novo, e ela volta ao começo da lista.
 * - `seguir_numeros`: quantos seguem e quantos são seguidos, mantido pelo banco (gatilhos da migration 22). O perfil lê uma
 *   linha, tenha a pessoa dez seguidores ou 50 mil.
 */
import { erro, paraId } from './erros.js';
import { transacao, travarPessoas } from './db.js';
import { notificar } from './notificacoes.js';
import { FOTO, fotosDe } from './fotos.js';

/**
 * Seguir está no ar? Com false, as rotas de seguir respondem 404, ninguém segue ninguém e o sino não lista nem conta
 * aviso de seguidor (o número subiria sem nada na lista). Só vai ao ar junto com as telas de seguir.
 */
export const SEGUIR_NO_AR = true;

export async function numerosDeSeguir(db, id) {
  const n = await db.get('SELECT seguidores, seguindo FROM seguir_numeros WHERE usuario_id = ?', [id]);
  return { seguidores: n?.seguidores ?? 0, seguindo: n?.seguindo ?? 0 };
}

/** `eu` segue `id`? null quando é a própria pessoa. */
export async function sigo(db, eu, id) {
  if (eu === id) return null;
  return Boolean(await db.get('SELECT 1 FROM seguidores WHERE seguidor_id = ? AND seguido_id = ? AND ativa = 1', [eu, id]));
}

/** Passa a seguir (`seguir` = true) ou deixa de seguir. Repetir não muda nada. Devolve o que a tela mostra depois. */
export async function mudarSeguir(ctx, eu, pessoa, seguir) {
  if (eu === pessoa.id) throw erro(400, 'Você não pode seguir a si mesmo.');
  const em = ctx.agora();
  const { primeira, numeros } = await transacao(ctx.db, async (db) => {
    // Com as duas travadas, dois pedidos iguais entram um de cada vez, e nenhum entra no meio da exclusão de uma das contas.
    await travarPessoas(db, eu, pessoa.id);
    const vivas = await db.all('SELECT id FROM usuarios WHERE id IN (?, ?) AND excluido_em IS NULL', [eu, pessoa.id]);
    if (!vivas.some((u) => u.id === pessoa.id)) throw erro(404, 'Pessoa não encontrada.');
    if (!vivas.some((u) => u.id === eu)) throw erro(401, 'Você não está conectado. Entre para continuar.');
    const par = await db.get('SELECT ativa FROM seguidores WHERE seguidor_id = ? AND seguido_id = ?', [eu, pessoa.id]);
    if (seguir && !par?.ativa) {
      await db.run(
        `INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (?, ?, ?)
         ON CONFLICT (seguidor_id, seguido_id) DO UPDATE SET id = EXCLUDED.id, ativa = 1, criado_em = EXCLUDED.criado_em`,
        [eu, pessoa.id, em],
      );
    } else if (!seguir && par?.ativa) {
      await db.run('UPDATE seguidores SET ativa = 0 WHERE seguidor_id = ? AND seguido_id = ?', [eu, pessoa.id]);
    }
    return { primeira: seguir && !par, numeros: await numerosDeSeguir(db, pessoa.id) };
  });
  return {
    resposta: { seguindo: seguir, numeros },
    /** Chame depois de responder. Só a primeira vez avisa; desfazer esconde o aviso (src/notificacoes.js). */
    avisar: () => primeira && notificar(ctx, { para: pessoa.id, por: eu, tipo: 'seguidor', refId: eu, em }),
  };
}

const LISTAS = {
  seguidores: { dono: 'seguido_id', outra: 'seguidor_id' },
  seguindo: { dono: 'seguidor_id', outra: 'seguido_id' },
};

/**
 * Uma página de quem segue `pessoa` (`seguidores`) ou de quem ela segue (`seguindo`), do mais novo para o mais antigo.
 * Cursor pelo id, como nos comentários. Só nome, @usuário e foto: nem e-mail, nem id, nem a data.
 */
export async function listarSeguir(ctx, lista, pessoa, { eu = 0, antes, limite }) {
  const { dono, outra } = LISTAS[lista];
  const cursor = antes === undefined || antes === '' ? null : paraId(antes);
  if (cursor === 0) throw erro(400, 'Página da lista inválida. Recarregue a tela.');
  const porPagina = Math.min(Math.max(Math.trunc(Number(limite)) || 20, 1), 50);
  // `sigo` com LIMIT 1 em vez de EXISTS: com EXISTS o Postgres podia ler de uma vez todo mundo que `eu` segue.
  const linhas = await ctx.db.all(
    `SELECT s.id, u.id AS pessoa_id, u.usuario, u.nome, ${FOTO('u.id')} AS foto,
            (SELECT 1 FROM seguidores m WHERE m.seguidor_id = @eu AND m.seguido_id = u.id AND m.ativa = 1 LIMIT 1) IS NOT NULL AS sigo
       FROM seguidores s JOIN usuarios u ON u.id = s.${outra} AND u.excluido_em IS NULL
      WHERE s.${dono} = @pessoa AND s.ativa = 1 ${cursor ? 'AND s.id < @cursor' : ''}
      ORDER BY s.id DESC LIMIT @limite`,
    { pessoa: pessoa.id, eu, limite: porPagina + 1, ...(cursor && { cursor }) },
  );
  const pagina = linhas.slice(0, porPagina);
  return {
    pessoas: pagina.map((l) => ({ usuario: l.usuario, nome: l.nome, ...fotosDe(l.foto), sigo: l.pessoa_id === eu ? null : l.sigo, eu: l.pessoa_id === eu })),
    total: (await numerosDeSeguir(ctx.db, pessoa.id))[lista],
    proximo: linhas.length > porPagina ? pagina.at(-1).id : null,
  };
}

/**
 * Apaga tudo de seguir de uma conta, dos dois lados, e os avisos que ela causou. Roda na transação que exclui a conta, antes de
 * apagar os avisos que ela recebeu. As linhas são travadas em ordem: de duas contas que se seguem, saindo juntas, a segunda espera
 * aqui, antes de tocar nos avisos da outra.
 */
export async function apagarSeguir(tx, id) {
  await tx.all('SELECT id FROM seguidores WHERE seguidor_id = @id OR seguido_id = @id ORDER BY seguidor_id, seguido_id FOR UPDATE', { id });
  await tx.run('DELETE FROM seguidores WHERE seguidor_id = @id OR seguido_id = @id', { id });
  await tx.run('DELETE FROM seguir_numeros WHERE usuario_id = ?', [id]);
  await tx.run("DELETE FROM notificacoes WHERE tipo = 'seguidor' AND ref_id = ?", [id]);
}

/**
 * Ao subir: apaga o que sobrou de contas excluídas por uma versão da API sem esta parte (depois de um Rollback, por exemplo),
 * que não sabe apagar estas linhas. No dia a dia não acha nada.
 */
export async function varrerSeguir(db) {
  const semConta = (coluna) => `NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = ${coluna} AND u.excluido_em IS NULL)`;
  await db.run(`DELETE FROM seguidores WHERE ${semConta('seguidor_id')}`);
  await db.run(`DELETE FROM seguidores WHERE ${semConta('seguido_id')}`);
  await db.run(`DELETE FROM seguir_numeros WHERE ${semConta('usuario_id')}`);
  await db.run(`DELETE FROM notificacoes WHERE tipo = 'seguidor' AND ${semConta('ref_id')}`);
}

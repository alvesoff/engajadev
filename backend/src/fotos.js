/**
 * Foto de perfil. O navegador corta, reduz e manda dois JPEGs quadrados; o servidor confere e refaz cada um (src/jpeg.js).
 * Ficam no próprio banco, na tabela fotos_perfil, uma linha por pessoa:
 * - `pequena`: a do avatar, em todo lugar;
 * - `grande`: a da capa do Feed. Só existe quando a original tinha tamanho para isso; sem ela, a API manda null.
 *
 * O endereço tem um nome sorteado a cada envio. Trocar, remover, a moderação tirar ou a conta ser excluída apaga a linha, e o
 * endereço antigo passa a dar 404.
 */
import { randomBytes } from 'node:crypto';
import { erro } from './erros.js';
import { transacao, travarPessoas } from './db.js';
import { refazerJpeg } from './jpeg.js';

export const TAMANHOS = {
  pequena: { ladoMin: 64, ladoMax: 192, bytesMax: 40_000 },
  grande: { ladoMin: 320, ladoMax: 720, bytesMax: 200_000 },
};
/** O maior corpo de um envio: as duas em base64 e a folga do JSON. */
export const CORPO_MAX = Math.ceil((TAMANHOS.pequena.bytesMax + TAMANHOS.grande.bytesMax) * (4 / 3)) + 1000;

/**
 * SQL da foto de uma pessoa, para pôr numa consulta que já existe: uma coluna só, com o nome (e "+" quando há a grande).
 * `id` é a coluna com o id da pessoa. Não lê os bytes. Passe o valor por fotosDe().
 */
export const FOTO = (id) => `(SELECT f.nome || CASE WHEN f.grande IS NULL THEN '' ELSE '+' END FROM fotos_perfil f WHERE f.usuario_id = ${id})`;

const endereco = (nome, grande) => `/api/fotos/${nome}${grande ? '-grande' : ''}.jpg`;
/** O valor de FOTO(...) como a API mostra: { foto, fotoGrande }, com null no que não existe. */
export function fotosDe(valor) {
  if (!valor) return { foto: null, fotoGrande: null };
  const nome = valor.replace('+', '');
  return { foto: endereco(nome), fotoGrande: nome === valor ? null : endereco(nome, true) };
}
export const fotosDaPessoa = async (db, id) => fotosDe((await db.get(`SELECT ${FOTO('?::int')} AS foto`, [id])).foto);

function conferir(base64, qual) {
  const { ladoMin, ladoMax, bytesMax } = TAMANHOS[qual];
  const recusar = (mensagem) => erro(400, mensagem, { campo: 'foto' });
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw recusar('Não recebemos a foto. Escolha a imagem de novo.');
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > bytesMax) throw recusar('A foto ficou grande demais. Tente outra imagem.');
  const imagem = refazerJpeg(bytes);
  if (!imagem) throw recusar('Este arquivo não é uma imagem que dá para abrir. Tente outra foto.');
  const { largura, altura, dados } = imagem;
  if (largura !== altura || largura < ladoMin || largura > ladoMax) throw recusar('A foto não está no tamanho esperado. Escolha a imagem de novo.');
  return dados;
}

/** Guarda a foto de `eu` no lugar da que houver. `corpo` = { pequena, grande? } em base64. Devolve { foto, fotoGrande }. */
export async function guardarFoto(ctx, eu, corpo) {
  const pequena = conferir(corpo?.pequena, 'pequena');
  const grande = corpo.grande === undefined || corpo.grande === null ? null : conferir(corpo.grande, 'grande');
  const nome = randomBytes(16).toString('hex');
  await transacao(ctx.db, async (db) => {
    // Se a conta está sendo excluída agora, espera e não grava.
    await travarPessoas(db, eu);
    if (!(await db.get('SELECT 1 FROM usuarios WHERE id = ? AND excluido_em IS NULL', [eu]))) throw erro(401, 'Você não está conectado. Entre para continuar.');
    await db.run(
      `INSERT INTO fotos_perfil (usuario_id, nome, pequena, grande, enviada_em) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (usuario_id) DO UPDATE SET nome = EXCLUDED.nome, pequena = EXCLUDED.pequena, grande = EXCLUDED.grande, enviada_em = EXCLUDED.enviada_em`,
      [eu, nome, pequena, grande, ctx.agora()],
    );
  });
  return fotosDaPessoa(ctx.db, eu);
}

/** Apaga a foto de uma pessoa. Devolve se havia uma. */
export async function apagarFoto(db, id) {
  return (await db.run('DELETE FROM fotos_perfil WHERE usuario_id = ?', [id])).changes > 0;
}

/** Os bytes de um endereço de foto, ou null. */
export async function lerFoto(db, arquivo) {
  const [, nome, grande] = /^([0-9a-f]{32})(-grande)?\.jpg$/.exec(arquivo) ?? [];
  if (!nome) return null;
  const l = await db.get(`SELECT ${grande ? 'grande' : 'pequena'} AS dados FROM fotos_perfil WHERE nome = ?`, [nome]);
  return l?.dados ? Buffer.from(l.dados) : null;
}

/** Ao subir: apaga as fotos de contas excluídas por uma versão da API sem esta parte (depois de um Rollback, por exemplo). */
export async function varrerFotos(db) {
  await db.run('DELETE FROM fotos_perfil f WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = f.usuario_id AND u.excluido_em IS NULL)');
}

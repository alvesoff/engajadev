// Denunciar e remover um post, apagar um comentário. Modo api: vão ao backend (servidor, de fonte-api.js). Modo exemplo: só na memória da página.
import { API, servidor } from './fonte.js';
import { COMENTARIOS, EU, POSTS } from './dados.js';
import { esperaRede } from './estado.jsx';

// Os motivos do backend (backend/src/denuncias.js), para o modo exemplo. No modo api vêm de GET /api/denuncias/motivos.
export const MOTIVOS_DENUNCIA = API ? {} : { spam: 'Spam ou propaganda', fora_do_tema: 'Não é sobre tecnologia', link_quebrado: 'Link quebrado ou não abre', ofensivo: 'Conteúdo ofensivo', outro: 'Outro motivo' };

const simular = (chave) => esperaRede(chave) || Promise.resolve();
const tirarDoExemplo = (postId, id) => {
  if (COMENTARIOS[postId]) COMENTARIOS[postId] = COMENTARIOS[postId].filter((c) => c.id !== id);
};
const simulado = {
  motivosDenuncia: async () => MOTIVOS_DENUNCIA,
  denunciar: (id) => simular(`denunciar:${id}`),
  removerPost: (id) => simular(`remover:${id}`),
  apagarComentario: (postId, id) => simular(`apagar-comentario:${id}`).then(() => tirarDoExemplo(postId, id)),
};
const acoes = () => (API ? servidor : simulado);

export const motivosDenuncia = () => acoes().motivosDenuncia();
// Posts que a pessoa denunciou nesta visita: o botão vira "Denunciado" em todas as telas do post.
export const denunciados = new Set();
export async function denunciar(id, corpo) {
  await acoes().denunciar(id, corpo);
  denunciados.add(id);
}
export async function removerPost(id) {
  await acoes().removerPost(id);
  const i = POSTS.findIndex((p) => p.id === String(id));
  if (i >= 0) POSTS.splice(i, 1);
}
export const apagarComentario = (postId, id) => acoes().apagarComentario(postId, id);
export const podeRemover = (meu) => meu || !!EU.admin;

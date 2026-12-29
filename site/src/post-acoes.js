// Denunciar um post, um comentário ou um perfil e remover um post ou um comentário. Modo api: vão ao backend (servidor, de
// fonte-api.js). Modo exemplo: só na memória da página.
import { API, servidor } from './fonte.js';
import { AGORA, COMENTARIOS, EU, POSTS } from './dados.js';
import { esperaRede } from './estado.jsx';

// Os motivos do backend (backend/src/denuncias.js), para o modo exemplo. No modo api vêm de GET /api/denuncias/motivos.
export const MOTIVOS_DENUNCIA = API ? {} : { spam: 'Spam ou propaganda', fora_do_tema: 'Não é sobre tecnologia', link_quebrado: 'Link quebrado ou não abre', ofensivo: 'Conteúdo ofensivo', outro: 'Outro motivo' };
export const MOTIVOS_PERFIL = API ? {} : { nome_ofensivo: 'Nome, foto ou bio com ofensa', outra_pessoa: 'Se passa por outra pessoa', spam: 'Spam ou propaganda', outro: 'Outro motivo' };

const simular = (chave) => esperaRede(chave) || Promise.resolve();
const tirarDoExemplo = (postId, id) => {
  if (COMENTARIOS[postId]) COMENTARIOS[postId] = COMENTARIOS[postId].filter((c) => c.id !== id);
};
// O que a moderação removeu no modo exemplo, para a aba "Posts removidos" do Admin: { post, em }.
export const removidosDeExemplo = [];
const simulado = {
  motivosDenuncia: async (de) => {
    if (de === 'perfil') return MOTIVOS_PERFIL;
    // o comentário não tem link para conferir
    const { link_quebrado: _soDePost, ...outros } = MOTIVOS_DENUNCIA;
    return de === 'comentario' ? outros : MOTIVOS_DENUNCIA;
  },
  denunciar: (id, corpo, comentarioId) => simular(`denunciar:${comentarioId || id}`),
  denunciarPerfil: (usuario) => simular(`denunciar:${chavePerfil(usuario)}`),
  removerPost: (id) => simular(`remover:${id}`),
  apagarComentario: (postId, id) => simular(`apagar-comentario:${id}`).then(() => tirarDoExemplo(postId, id)),
};
const acoes = () => (API ? servidor : simulado);

// de: 'comentario' ou 'perfil', ou nada para os de post
export const motivosDenuncia = (de) => acoes().motivosDenuncia(de);
// O que a pessoa denunciou nesta visita: o botão vira "Denunciado" em todas as telas do post. Um comentário e um perfil
// entram com a chave de chaveComentario e de chavePerfil, para não se confundirem com o post de mesmo número.
export const denunciados = new Set();
export const chaveComentario = (id) => `comentario:${id}`;
export async function denunciar(id, corpo, comentarioId) {
  await acoes().denunciar(id, corpo, comentarioId);
  denunciados.add(comentarioId ? chaveComentario(comentarioId) : id);
}
export const chavePerfil = (usuario) => `perfil:${usuario}`;
export async function denunciarPerfil(usuario, corpo) {
  await acoes().denunciarPerfil(usuario, corpo);
  denunciados.add(chavePerfil(usuario));
}
export async function removerPost(id) {
  await acoes().removerPost(id);
  const i = POSTS.findIndex((p) => p.id === String(id));
  if (i < 0) return;
  const [post] = POSTS.splice(i, 1);
  if (!API && post.autor !== 'eu' && post.autor !== EU.usuario) removidosDeExemplo.unshift({ post, em: AGORA.getTime() });
}
export const apagarComentario = (postId, id) => acoes().apagarComentario(postId, id);
export const podeRemover = (meu) => meu || !!EU.admin;

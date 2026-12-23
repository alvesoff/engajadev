// Denunciar um post ou um perfil e remover um post. Modo api: vão ao backend (servidor, de fonte-api.js). Modo exemplo: só na memória da página.
import { API, servidor } from './fonte.js';
import { EU, POSTS } from './dados.js';
import { esperaRede } from './estado.jsx';

// Os motivos do backend (backend/src/denuncias.js), para o modo exemplo. No modo api vêm de GET /api/denuncias/motivos.
export const MOTIVOS_DENUNCIA = API ? {} : { spam: 'Spam ou propaganda', fora_do_tema: 'Não é sobre tecnologia', link_quebrado: 'Link quebrado ou não abre', ofensivo: 'Conteúdo ofensivo', outro: 'Outro motivo' };
export const MOTIVOS_PERFIL = API ? {} : { nome_ofensivo: 'Nome ou bio com ofensa', outra_pessoa: 'Se passa por outra pessoa', spam: 'Spam ou propaganda', outro: 'Outro motivo' };

const simular = (chave) => esperaRede(chave) || Promise.resolve();
const simulado = {
  motivosDenuncia: async (de) => (de === 'perfil' ? MOTIVOS_PERFIL : MOTIVOS_DENUNCIA),
  denunciar: (id) => simular(`denunciar:${id}`),
  denunciarPerfil: (usuario) => simular(`denunciar:${chavePerfil(usuario)}`),
  removerPost: (id) => simular(`remover:${id}`),
};
const acoes = () => (API ? servidor : simulado);

// de: 'perfil', ou nada para os de post
export const motivosDenuncia = (de) => acoes().motivosDenuncia(de);
// O que a pessoa denunciou nesta visita: o botão vira "Denunciado" em todas as telas do post. Um perfil entra com a chave de
// chavePerfil, para não se confundir com um post.
export const denunciados = new Set();
export async function denunciar(id, corpo) {
  await acoes().denunciar(id, corpo);
  denunciados.add(id);
}
export const chavePerfil = (usuario) => `perfil:${usuario}`;
export async function denunciarPerfil(usuario, corpo) {
  await acoes().denunciarPerfil(usuario, corpo);
  denunciados.add(chavePerfil(usuario));
}
export async function removerPost(id) {
  await acoes().removerPost(id);
  const i = POSTS.findIndex((p) => p.id === String(id));
  if (i >= 0) POSTS.splice(i, 1);
}
export const podeRemover = (meu) => meu || !!EU.admin;

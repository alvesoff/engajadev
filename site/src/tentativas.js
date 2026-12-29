// O que foi enviado e pode já estar gravado, por conta: o resgate de cada prêmio e o comentário em cada post.
//
// A tentativa de resgate de cada prêmio: { chave, incerta }. É a chave que impede a cobrança em dobro (repetir com a mesma
// devolve o resgate já feito), então ela precisa durar mais que a tela: o pedido pode chegar ao servidor segundos depois de a
// conexão cair, com a pessoa já em outra página ou com o site recarregado. Fica no sessionStorage, separada por conta, e vale
// até o servidor confirmar ou recusar. Se o navegador não deixa guardar, vale a memória da página.
//
// O comentário: quando cada texto foi enviado pela primeira vez, guardado antes de enviar e pelo mesmo motivo. Enviar o mesmo texto outra vez diz ao servidor
// desde quando ele vem sendo enviado, e o que já foi gravado volta em vez de sair repetido.
import { EU } from './dados.js';

const PREFIXO = 'engajadev:resgate:';
const PREFIXO_COMENTARIO = 'engajadev:comentario:';
const memoria = new Map();
const nome = (premioId) => `${PREFIXO}${EU.id}:${premioId}`;
const nomeDoComentario = (postId, texto) => `${PREFIXO_COMENTARIO}${EU.id}:${postId}:${texto}`;
const noNavegador = (fazer) => {
  try {
    return fazer(window.sessionStorage);
  } catch {
    return null; // armazenamento bloqueado, cheio ou com um valor que não dá para ler
  }
};

const ler = (n) => memoria.get(n) || noNavegador((s) => JSON.parse(s.getItem(n)));
const guardar = (n, valor) => {
  memoria.set(n, valor);
  noNavegador((s) => s.setItem(n, JSON.stringify(valor)));
};
const apagar = (n) => {
  memoria.delete(n);
  noNavegador((s) => s.removeItem(n));
};

export const lerTentativa = (premioId) => ler(nome(premioId));
export const guardarTentativa = (premioId, tentativa) => guardar(nome(premioId), tentativa);
export const apagarTentativa = (premioId) => apagar(nome(premioId));

/** Desde quando este texto vem sendo enviado neste post, se ainda não se sabe o que houve com ele. */
export const comentarioSemResposta = (postId, texto) => ler(nomeDoComentario(postId, texto)) || undefined;
export const guardarComentario = (postId, texto, desde) => guardar(nomeDoComentario(postId, texto), desde);
export const apagarComentario = (postId, texto) => apagar(nomeDoComentario(postId, texto));

// Sair da conta (ou excluir) não deixa nada para quem usar a aba depois.
export function limparTentativas() {
  memoria.clear();
  noNavegador((s) => Object.keys(s).filter((k) => k.startsWith(PREFIXO) || k.startsWith(PREFIXO_COMENTARIO)).forEach((k) => s.removeItem(k)));
}

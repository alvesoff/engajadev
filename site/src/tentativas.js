// A tentativa de resgate de cada prêmio: { chave, incerta }. É a chave que impede a cobrança em dobro (repetir com a mesma
// devolve o resgate já feito), então ela precisa durar mais que a tela: o pedido pode chegar ao servidor segundos depois de a
// conexão cair, com a pessoa já em outra página ou com o site recarregado. Fica no sessionStorage, separada por conta, e vale
// até o servidor confirmar ou recusar. Se o navegador não deixa guardar, vale a memória da página.
import { EU } from './dados.js';

const PREFIXO = 'engajadev:resgate:';
const memoria = new Map();
const nome = (premioId) => `${PREFIXO}${EU.id}:${premioId}`;
const noNavegador = (fazer) => {
  try {
    return fazer(window.sessionStorage);
  } catch {
    return null; // armazenamento bloqueado, cheio ou com um valor que não dá para ler
  }
};

export function lerTentativa(premioId) {
  const n = nome(premioId);
  return memoria.get(n) || noNavegador((s) => JSON.parse(s.getItem(n)));
}
export function guardarTentativa(premioId, tentativa) {
  const n = nome(premioId);
  memoria.set(n, tentativa);
  noNavegador((s) => s.setItem(n, JSON.stringify(tentativa)));
}
export function apagarTentativa(premioId) {
  const n = nome(premioId);
  memoria.delete(n);
  noNavegador((s) => s.removeItem(n));
}
// Sair da conta (ou excluir) não deixa nada para quem usar a aba depois.
export function limparTentativas() {
  memoria.clear();
  noNavegador((s) => Object.keys(s).filter((k) => k.startsWith(PREFIXO)).forEach((k) => s.removeItem(k)));
}

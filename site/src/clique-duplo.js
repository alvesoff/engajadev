// Clique duplo num botão que liga e desliga (Curtir, Seguir) ou que muda de sentido (o aviso do comentário curto): se o
// servidor responde entre um toque e o outro, o segundo desfaria o primeiro. O segundo toque não conta.
export const INTERVALO = 350; // ms: o de quem toca duas vezes sem querer. Desfazer de propósito leva mais que isso

const toques = new WeakMap(); // botão -> quando foi o último toque

/** Este clique é o segundo (ou terceiro) de um clique duplo no mesmo botão? Só mouse e dedo: pelo teclado (detail 0) cada vez é de propósito. */
export function segundoToque(e) {
  const botao = e.currentTarget;
  const antes = toques.get(botao);
  toques.set(botao, e.timeStamp);
  return e.detail > 1 || (e.detail === 1 && e.timeStamp - antes < INTERVALO);
}

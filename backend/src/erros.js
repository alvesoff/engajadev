export class ErroHttp extends Error {
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export const erro = (status, mensagem, extra) => new ErroHttp(status, mensagem, extra);

/** Quem pediu não está (ou não está mais) conectado. */
export const naoConectado = () => erro(401, 'Você não está conectado. Entre para continuar.');

/**
 * Id vindo de fora (endereço, corpo do pedido) como inteiro válido para o banco, ou 0 (que não acha nada).
 * Evita erro do Postgres com "1.5", "abc" ou números maiores que a coluna, e do JavaScript com um objeto que não vira número.
 */
export function paraId(valor) {
  const n = typeof valor === 'string' || typeof valor === 'number' ? Number(valor) : 0;
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : 0;
}

/** A API não subiu, com um texto feito para o registro: sai sem a pilha (src/partida.js). */
export class FalhaNaPartida extends Error {}

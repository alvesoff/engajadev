export class ErroHttp extends Error {
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export const erro = (status, mensagem, extra) => new ErroHttp(status, mensagem, extra);

/**
 * Id vindo de fora (endereço, corpo do pedido) como inteiro válido para o banco, ou 0 (que não acha nada).
 * Evita erro do Postgres com "1.5", "abc" ou números maiores que a coluna.
 */
export function paraId(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : 0;
}

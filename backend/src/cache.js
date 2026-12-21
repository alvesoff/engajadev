/**
 * Cache curto em memória, só para respostas que podem ficar alguns segundos desatualizadas (placar e posição no placar).
 * Com ttlMs = 0 (padrão, e nos testes) não guarda nada: cada chamada vai ao banco.
 * Guarda no máximo `maximo` itens; ao encher, descarta os mais antigos. Vale por instância da API.
 */
export function criarCache({ ttlMs = 0, maximo = 2000, agora = () => Date.now() } = {}) {
  const itens = new Map();
  return {
    ttlMs,
    /** Devolve o valor guardado para `chave` (ainda dentro do prazo) ou chama `calcular` e guarda o resultado. */
    async obter(chave, calcular) {
      if (ttlMs <= 0) return calcular();
      const t = agora();
      const achou = itens.get(chave);
      if (achou && achou.ate > t) return achou.valor;
      // O mesmo pedido que chega de novo enquanto o primeiro calcula espera a mesma consulta, em vez de repetir.
      if (achou?.pendente) return achou.pendente;
      const pendente = calcular().then(
        (valor) => {
          itens.set(chave, { valor, ate: agora() + ttlMs });
          while (itens.size > maximo) itens.delete(itens.keys().next().value);
          return valor;
        },
        (e) => {
          itens.delete(chave);
          throw e;
        },
      );
      itens.set(chave, { ate: 0, pendente });
      return pendente;
    },
    limpar: () => itens.clear(),
  };
}

/**
 * Cache curto em memória, só para respostas que podem ficar alguns segundos desatualizadas (placar e posição no placar).
 * Com ttlMs = 0 (padrão, e nos testes) não guarda nada: cada chamada vai ao banco.
 * Guarda no máximo `maximo` itens; ao encher, descarta os mais antigos. Vale por instância da API.
 * O que é de uma pessoa (a linha dela no placar) fica à parte, com o limite `maximoPessoas`: por mais gente que entre, o
 * placar, que é o mesmo para todos, não sai da memória por causa disso.
 */
export function criarCache({ ttlMs = 0, maximo = 2000, maximoPessoas = 2000, agora = () => Date.now() } = {}) {
  const deTodos = new Map();
  const dePessoas = new Map();
  const guardarEm = (itens, limite) =>
    async function obter(chave, calcular) {
      if (ttlMs <= 0) return calcular();
      const t = agora();
      const achou = itens.get(chave);
      if (achou && achou.ate > t) return achou.valor;
      // O mesmo pedido que chega de novo enquanto o primeiro calcula espera a mesma consulta, em vez de repetir.
      if (achou?.pendente) return achou.pendente;
      // Se a memória foi limpa no meio do cálculo, o que ele traz é de antes (ainda tem quem excluiu a conta): não entra.
      const aindaVale = () => itens.get(chave)?.pendente === pendente;
      const pendente = calcular().then(
        (valor) => {
          if (!aindaVale()) return valor;
          itens.set(chave, { valor, ate: agora() + ttlMs });
          while (itens.size > limite) itens.delete(itens.keys().next().value);
          return valor;
        },
        (e) => {
          if (aindaVale()) itens.delete(chave);
          throw e;
        },
      );
      itens.set(chave, { ate: 0, pendente });
      return pendente;
    };
  return {
    ttlMs,
    /** Devolve o valor guardado para `chave` (ainda dentro do prazo) ou chama `calcular` e guarda o resultado. */
    obter: guardarEm(deTodos, maximo),
    /** O mesmo, para o que é de uma pessoa só. */
    obterDaPessoa: guardarEm(dePessoas, maximoPessoas),
    limpar() {
      deTodos.clear();
      dePessoas.clear();
    },
  };
}

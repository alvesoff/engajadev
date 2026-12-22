/**
 * Por quanto tempo uma conexão parada continua aberta. O balanceador da hospedagem reaproveita conexões: com o padrão do
 * Node (5 s), a API pode fechar a conexão bem quando ele manda outro pedido por ela, e a pessoa vê um 502 sem motivo.
 */
const CONEXAO_PARADA_MS = 120_000;

export function manterConexoes(servidor) {
  servidor.keepAliveTimeout = CONEXAO_PARADA_MS;
  // Precisa ser maior que o de cima.
  servidor.headersTimeout = CONEXAO_PARADA_MS + 5_000;
}

/** Para de aceitar pedidos e espera os que estão no meio. As conexões que vão ficando paradas são fechadas na hora. */
export function fecharServidor(servidor) {
  return new Promise((ok) => {
    const paradas = setInterval(() => servidor.closeIdleConnections(), 100);
    servidor.close(() => {
      clearInterval(paradas);
      ok();
    });
  });
}

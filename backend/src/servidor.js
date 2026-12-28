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

/**
 * Atende a porta enquanto a API ainda sobe: quem chega ouve alguma coisa, em vez de porta fechada ou silêncio.
 * - /api/saude responde 503 na hora: a hospedagem só passa os acessos para a versão nova quando ele dá 200.
 * - Os outros pedidos esperam até `esperaMs` a API ficar pronta; passou disso, 503.
 */
export function criarPorteiro({ esperaMs = 20_000, maximo = 500 } = {}) {
  let api = null;
  let desistiu = false;
  const fila = new Map(); // resposta -> { req, relogio }

  function recusar(res) {
    const espera = fila.get(res);
    if (espera) clearTimeout(espera.relogio);
    fila.delete(res);
    if (res.headersSent || res.destroyed) return;
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '5' });
    res.end(JSON.stringify({ ok: false, erro: 'O servidor está iniciando. Tente de novo em instantes.' }));
  }

  return {
    atender(req, res) {
      if (api) return api(req, res);
      if (desistiu || fila.size >= maximo || /^\/api\/saude\/?(\?|$)/.test(req.url)) return recusar(res);
      fila.set(res, { req, relogio: setTimeout(recusar, esperaMs, res) });
      res.once('close', () => {
        clearTimeout(fila.get(res)?.relogio);
        fila.delete(res);
      });
    },
    /** A API ficou pronta: recebe quem esperava, na ordem de chegada, e tudo o que vier. */
    entregar(app) {
      api = app;
      for (const [res, { req, relogio }] of fila) {
        clearTimeout(relogio);
        fila.delete(res);
        app(req, res);
      }
    },
    /** A API não vai ficar pronta: responde 503 a quem espera. */
    desistir() {
      desistiu = true;
      for (const res of [...fila.keys()]) recusar(res);
    },
  };
}

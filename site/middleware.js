// Vercel: repassa /api/* para a API na Render, no mesmo endereço do site.
// Assim o cookie da sessão é do próprio site (sem cookie de terceiros, que os navegadores bloqueiam)
// e a API não precisa de CORS. O endereço da API vem da variável ENGAJADEV_API_URL (ex.: https://engajadev-api.onrender.com).
// Todo pedido repassado leva o segredo ENGAJADEV_PROXY_SEGREDO (o mesmo PROXY_SEGREDO da API): a API recusa quem a
// chama direto, sem passar pelo site (quem fizesse isso poderia inventar o IP e burlar os limites por IP).
// Só roda na Vercel: no desenvolvimento quem repassa /api é o proxy do Vite (vite.config.js).
export const config = { matcher: '/api/:path*' };

function destinoDaApi(pedido, base) {
  if (!base) return null;
  const origem = new URL(pedido);
  const destino = new URL(origem.pathname + origem.search, base.replace(/\/+$/, '') + '/');
  return destino.toString();
}

export const CABECALHO_PROXY = 'x-engajadev-proxy';

const faltando = (variavel, oque) =>
  new Response(JSON.stringify({ erro: `O site está sem ${oque} (${variavel}).` }), {
    status: 503,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export default function middleware(request) {
  const destino = destinoDaApi(request.url, process.env.ENGAJADEV_API_URL);
  if (!destino) return faltando('ENGAJADEV_API_URL', 'o endereço da API');
  const segredo = process.env.ENGAJADEV_PROXY_SEGREDO;
  if (!segredo) return faltando('ENGAJADEV_PROXY_SEGREDO', 'o segredo da API');

  // O mesmo que rewrite(destino, { request: { headers } }) de @vercel/functions faz: a Vercel busca o destino e
  // devolve a resposta dele. x-middleware-override-headers lista todos os cabeçalhos que o pedido repassado leva
  // (os do navegador mais o segredo; um segredo mandado pelo navegador é trocado pelo certo).
  const saida = new Headers({ 'x-middleware-rewrite': destino });
  const nomes = [];
  for (const [nome, valor] of request.headers) {
    if (nome === CABECALHO_PROXY) continue;
    nomes.push(nome);
    saida.set(`x-middleware-request-${nome}`, valor);
  }
  nomes.push(CABECALHO_PROXY);
  saida.set(`x-middleware-request-${CABECALHO_PROXY}`, segredo);
  saida.set('x-middleware-override-headers', nomes.join(','));
  return new Response(null, { headers: saida });
}

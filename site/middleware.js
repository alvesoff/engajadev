// Vercel: repassa /api/* para a API na Render, no mesmo endereço do site.
// Assim o cookie da sessão é do próprio site (sem cookie de terceiros, que os navegadores bloqueiam)
// e a API não precisa de CORS. O endereço da API vem da variável ENGAJADEV_API_URL (ex.: https://engajadev-api.onrender.com).
// Só roda na Vercel: no desenvolvimento quem repassa /api é o proxy do Vite (vite.config.js).
export const config = { matcher: '/api/:path*' };

function destinoDaApi(pedido, base) {
  if (!base) return null;
  const origem = new URL(pedido);
  const destino = new URL(origem.pathname + origem.search, base.replace(/\/+$/, '') + '/');
  return destino.toString();
}

export default function middleware(request) {
  const destino = destinoDaApi(request.url, process.env.ENGAJADEV_API_URL);
  if (!destino) {
    return new Response(JSON.stringify({ erro: 'O site está sem o endereço da API (ENGAJADEV_API_URL).' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  // O mesmo que rewrite() de @vercel/functions faz: a Vercel busca o destino e devolve a resposta dele.
  return new Response(null, { headers: { 'x-middleware-rewrite': destino } });
}

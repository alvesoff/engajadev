// Carregado com --import antes da API: o pedido ao Resend é gravado num arquivo e nunca sai do computador.
import { appendFileSync } from 'node:fs';

const buscar = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.resend.com/')) return buscar(url, init);
  appendFileSync(process.env.RESEND_FALSO_ARQUIVO, `${JSON.stringify({ url, autorizacao: init.headers.authorization, ...JSON.parse(init.body) })}\n`);
  return process.env.RESEND_FALSO_RECUSA
    ? new Response(JSON.stringify({ message: `API key ${init.headers.authorization} is invalid` }), { status: 401 })
    : new Response('{"id":"falso"}', { status: 200 });
};

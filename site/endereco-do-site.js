// Endereço público do site, decidido no build. É a única fonte do canonical, do og:url, do og:image, do sitemap.xml e do
// robots.txt: nenhum domínio fica escrito no código, então trocar de domínio é só trocar a variável (docs/deploy.md).
//   1. VITE_SITE_URL: o endereço principal, definido por quem publica;
//   2. VERCEL_PROJECT_PRODUCTION_URL: o domínio de produção do projeto, que a própria Vercel informa (vem sem https://);
//   3. fora da Vercel, o endereço local.

// O que está escrito no index.html, no robots.txt e no sitemap.xml no lugar do endereço.
export const MARCADOR = '__SITE_URL__';

export function enderecoPublico(env, porta) {
  const naVercel = Boolean(env.VERCEL);
  const definido = env.VITE_SITE_URL?.trim();
  const daVercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const endereco = definido || (daVercel ? `https://${daVercel}` : '');
  if (!endereco) {
    if (naVercel) throw new Error('VITE_SITE_URL não foi definida e a Vercel não informou o domínio do projeto. Preencha com o endereço do site (docs/deploy.md).');
    return `http://localhost:${porta}`;
  }
  const limpo = endereco.replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s?#]+$/.test(limpo)) throw new Error(`VITE_SITE_URL precisa ser um endereço como https://seu-dominio.com.br, sem caminho. Veio: ${endereco}`);
  if (naVercel && !limpo.startsWith('https://')) throw new Error(`VITE_SITE_URL precisa começar com https:// no site publicado. Veio: ${endereco}`);
  return limpo;
}

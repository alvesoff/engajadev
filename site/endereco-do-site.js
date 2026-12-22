// Endereço público do site, decidido no build. É a única fonte do canonical, do og:url, do og:image, do sitemap.xml e do
// robots.txt: nenhum domínio fica escrito no código, então trocar de domínio é só trocar a variável (docs/deploy.md).
//   1. VITE_SITE_URL: o endereço principal, definido por quem publica;
//   2. VERCEL_PROJECT_PRODUCTION_URL: o domínio de produção do projeto, que a própria Vercel informa (vem sem https://);
//   3. só no servidor de desenvolvimento, no preview e nos testes: o endereço local.
// O build nunca inventa endereço: sem um domínio https válido ele para, em qualquer máquina e com ou sem as variáveis da
// Vercel. Só `vite build --mode development` ou `--mode test`, fora da Vercel, aceita localhost, e escrito em VITE_SITE_URL.

// O que está escrito no index.html, no robots.txt e no sitemap.xml no lugar do endereço.
export const MARCADOR = '__SITE_URL__';

const COMO_PREENCHER = 'Preencha VITE_SITE_URL com o endereço do site, como https://seu-dominio.com.br (na Vercel: Settings > Environment Variables; docs/deploy.md).';

// Domínio de verdade: com ponto e terminação que não é número. Deixa de fora localhost, nomes da rede local e IP.
const dominioPublico = (nome) => /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(nome) && !/\.(localhost|local)$/.test(nome);

// `command` e `mode` são os do Vite: 'build' ou 'serve' (dev, preview e testes); 'production', 'development', 'test' etc.
export function enderecoPublico(env, { command, mode, porta }) {
  const build = command === 'build';
  const definido = env.VITE_SITE_URL?.trim();
  const daVercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const endereco = definido || (daVercel ? `https://${daVercel}` : '');
  if (!endereco) {
    if (build) throw new Error(`Build parado: VITE_SITE_URL não foi definida e a Vercel não informou o domínio do projeto (VERCEL_PROJECT_PRODUCTION_URL). ${COMO_PREENCHER}`);
    return `http://localhost:${porta}`;
  }
  const origem = definido ? 'VITE_SITE_URL' : 'VERCEL_PROJECT_PRODUCTION_URL';
  const limpo = endereco.replace(/\/+$/, '');
  const url = /^https?:\/\/[^/\s?#@\\]+$/i.test(limpo) && URL.canParse(limpo) ? new URL(limpo) : null;
  if (!url) throw new Error(`${origem} precisa ser um endereço como https://seu-dominio.com.br, sem caminho. Veio: ${endereco}. ${COMO_PREENCHER}`);
  const publicado = build && (Boolean(env.VERCEL) || !['development', 'test'].includes(mode));
  if (publicado && url.protocol !== 'https:') throw new Error(`Build parado: ${origem} precisa começar com https:// no site publicado. Veio: ${endereco}. ${COMO_PREENCHER}`);
  if (publicado && !dominioPublico(url.hostname)) throw new Error(`Build parado: ${origem} precisa ser um domínio público, não localhost nem IP. Veio: ${endereco}. ${COMO_PREENCHER}`);
  return url.origin;
}

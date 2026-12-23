// Os dois valores que quem publica preenche na Vercel, lidos no build: o endereço do site e o e-mail de contato.
//
// Endereço público do site (enderecoPublico). É a única fonte do canonical, do og:url, do og:image, do sitemap.xml e do
// robots.txt. Vale o primeiro que existir:
//   1. VITE_SITE_URL: o endereço principal, definido por quem publica;
//   2. VERCEL_PROJECT_PRODUCTION_URL: o domínio de produção do projeto, que a própria Vercel informa (vem sem https://);
//   3. ENDERECO_PADRAO, logo abaixo. No servidor local (dev e preview) e nos testes, o endereço local.
// Para trocar de domínio não se mexe aqui: preencha VITE_SITE_URL na Vercel e SITE_URL na Render (docs/deploy.md).
// Falta de variável nunca para o build. VITE_SITE_URL preenchida errado para, com o motivo no log: é erro de configuração.
// Só `vite build --mode development` ou `--mode test`, fora da Vercel, aceita localhost, e escrito em VITE_SITE_URL.
//
// E-mail de contato (contatoPublico): VITE_CONTATO_EMAIL, que aparece nos Termos e na Privacidade (src/contato.js).
// Opcional: sem ela as páginas ficam como estão. Preenchida errado, o build para com o motivo.

// Domínio de produção atual. É o único lugar do código em que ele está escrito (um teste confere).
export const ENDERECO_PADRAO = 'https://engajadev.vercel.app';

// O que está escrito no index.html, no robots.txt e no sitemap.xml no lugar do endereço.
export const MARCADOR = '__SITE_URL__';

const COMO_PREENCHER = 'Preencha VITE_SITE_URL com o endereço do site, como https://seu-dominio.com.br, ou apague a variável para usar o endereço padrão (na Vercel: Settings > Environment Variables; docs/deploy.md).';

// Domínio de verdade: com ponto e terminação que não é número. Deixa de fora localhost, nomes da rede local e IP.
const dominioPublico = (nome) => /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(nome) && !/\.(localhost|local)$/.test(nome);

// Endereço sem caminho, consulta nem usuário; null se estiver malformado.
function lerEndereco(texto) {
  const limpo = texto.replace(/\/+$/, '');
  return /^https?:\/\/[^/\s?#@\\]+$/i.test(limpo) && URL.canParse(limpo) ? new URL(limpo) : null;
}

// `command` e `mode` são os do Vite: 'build' ou 'serve' (dev, preview e testes); 'production', 'development', 'test' etc.
export function enderecoPublico(env, { command, mode, porta }) {
  const build = command === 'build';
  const definido = env.VITE_SITE_URL?.trim();
  if (!definido) {
    // Ninguém preenche o valor da Vercel à mão: se ele não servir, conta como ausente.
    const daVercel = lerEndereco(`https://${env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || ''}`);
    if (daVercel && dominioPublico(daVercel.hostname)) return daVercel.origin;
    return build ? ENDERECO_PADRAO : `http://localhost:${porta}`;
  }
  // Os erros não mostram o valor: se for uma chave colada no campo errado, ela não vai para o log do build.
  const url = lerEndereco(definido);
  if (!url) throw new Error(`${build ? 'Build parado: ' : ''}VITE_SITE_URL precisa ser um endereço como https://seu-dominio.com.br, sem caminho. ${COMO_PREENCHER}`);
  const publicado = build && (Boolean(env.VERCEL) || !['development', 'test'].includes(mode));
  if (publicado && url.protocol !== 'https:') throw new Error(`Build parado: VITE_SITE_URL precisa começar com https:// no site publicado. ${COMO_PREENCHER}`);
  if (publicado && !dominioPublico(url.hostname)) throw new Error(`Build parado: VITE_SITE_URL precisa ser um domínio público, não localhost nem IP. ${COMO_PREENCHER}`);
  return url.origin;
}

export function contatoPublico(env) {
  const contato = env.VITE_CONTATO_EMAIL?.trim() || '';
  // Sem mostrar o valor: se for uma chave colada no campo errado, ela não vai para o log do build.
  if (contato && !/^[^\s@<>"',;:()]+@([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(contato)) {
    throw new Error('VITE_CONTATO_EMAIL precisa ser só um e-mail, como contato@seu-dominio.com.br. Corrija ou apague a variável (na Vercel: Settings > Environment Variables; docs/deploy.md).');
  }
  return contato;
}

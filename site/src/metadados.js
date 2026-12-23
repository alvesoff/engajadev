// Metadados da aba por tela: descrição, Open Graph e se os buscadores podem indexar. O index.html traz os valores
// do site todo (o que um robô que não roda JS enxerga); ao trocar de tela o App chama aplicarMetadados() para
// acertar o que muda por rota (título, descrição, endereço da página, indexação).
const SITE = 'EngajaDev';
const DESCRICAO_PADRAO = 'EngajaDev: divulgue seus posts de tecnologia, engaje nos posts da comunidade e suba no placar.';

// Só as páginas públicas entram nos buscadores (e no sitemap.xml); o resto exige conta.
export const PAGINAS_PUBLICAS = ['/', '/entrar', '/cadastro', '/termos', '/privacidade'];

const DESCRICOES = {
  '/': 'No EngajaDev, a comunidade AceleraDev divulga posts de tecnologia. Curtir e comentar rende pontos para quem engaja e para quem escreve, com um placar novo toda semana.',
  '/entrar': 'Entre no EngajaDev para divulgar seus posts de tecnologia, engajar nos posts da comunidade e subir no placar da semana.',
  '/cadastro': 'Crie sua conta no EngajaDev: poste seus links de tecnologia, ganhe pontos engajando e suba no placar da semana.',
  '/termos': 'Termos de uso do EngajaDev: como funcionam os posts, os pontos, o placar e os prêmios.',
  '/privacidade': 'Política de privacidade do EngajaDev: quais dados guardamos, para que servem e como você os controla.',
  '/feed': 'Os posts de tecnologia da comunidade, para você engajar e ganhar pontos.',
  '/postar': 'Divulgue seu post de tecnologia para a comunidade do EngajaDev.',
  '/placar': 'O placar da semana do EngajaDev: quem mais engajou e quem mais apareceu.',
  '/notificacoes': 'Seus avisos de pontos, prêmios e engajamento no EngajaDev.',
  '/premios': 'Os prêmios do EngajaDev e quanto custa cada um em pontos.',
  '/carteira': 'Seu saldo de pontos e o histórico do que você ganhou e gastou no EngajaDev.',
  '/como-pontuar': 'Quanto vale cada ação no EngajaDev, os limites do dia, o que zera e o que fica.',
  '/conta': 'Os dados e a segurança da sua conta no EngajaDev.',
};

function descricaoDaRota(pathname) {
  const base = Object.keys(DESCRICOES).find((k) => pathname === k || pathname.startsWith(`${k}/`));
  return base ? DESCRICOES[base] : DESCRICAO_PADRAO;
}

export const indexavel = (pathname) => PAGINAS_PUBLICAS.includes(pathname.replace(/\/+$/, '') || '/');

function meta(doc, seletor, atributo, nome) {
  let el = doc.head.querySelector(seletor);
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute(atributo, nome);
    doc.head.appendChild(el);
  }
  return el;
}

// Endereço público do site, definido no build (endereco-do-site.js): canonical e og:url não dependem do
// endereço em que a página foi aberta (preview da Vercel, por exemplo).
export function aplicarMetadados(titulo, pathname, doc = document, origem = __SITE_URL__) {
  const completo = `${titulo} · ${SITE}`;
  const descricao = descricaoDaRota(pathname);
  const url = origem + pathname;
  doc.title = completo;
  meta(doc, 'meta[name="description"]', 'name', 'description').setAttribute('content', descricao);
  meta(doc, 'meta[property="og:title"]', 'property', 'og:title').setAttribute('content', completo);
  meta(doc, 'meta[property="og:description"]', 'property', 'og:description').setAttribute('content', descricao);
  meta(doc, 'meta[property="og:url"]', 'property', 'og:url').setAttribute('content', url);
  meta(doc, 'meta[name="robots"]', 'name', 'robots').setAttribute('content', indexavel(pathname) ? 'index,follow' : 'noindex,nofollow');
  let canonica = doc.head.querySelector('link[rel="canonical"]');
  if (!canonica) {
    canonica = doc.createElement('link');
    canonica.setAttribute('rel', 'canonical');
    doc.head.appendChild(canonica);
  }
  canonica.setAttribute('href', url);
}

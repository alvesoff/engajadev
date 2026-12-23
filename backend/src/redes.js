// Rede de cada link, descoberta pelo endereço (domínio).
const REDES = [
  ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/],
  ['instagram', /(^|\.)instagram\.com$/],
  ['devto', /(^|\.)dev\.to$/],
  ['x', /(^|\.)(x\.com|twitter\.com)$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['medium', /(^|\.)medium\.com$/],
  ['github', /(^|\.)github\.com$/],
  ['tabnews', /(^|\.)tabnews\.com\.br$/],
];

/** Tamanho máximo do link (o mesmo limite prático dos navegadores e buscadores). */
export const URL_MAX = 2048;

export const NOMES_REDES = [...REDES.map(([n]) => n), 'outra'];

// Parâmetros que só dizem de onde a pessoa veio (rastreio). Não mudam o post.
const RASTREIO = new Set(['fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'igshid', 'igsh', 'mc_cid', 'mc_eid', '_hsenc', '_hsmi', 'mkt_tok']);
// Rastreio que só alguns sites usam (em outros o mesmo nome pode ser parte do endereço).
const RASTREIO_DA_REDE = {
  youtube: new Set(['si', 'feature', 'pp', 't']),
  linkedin: new Set(['trk', 'trackingid', 'lipi', 'rcm', 'originalsubdomain']),
  x: new Set(['s', 't', 'ref_src', 'ref_url']),
  instagram: new Set(['img_index']),
  medium: new Set(['source', 'sk']),
};

const ehRastreio = (nome, rede) => {
  const n = nome.toLowerCase();
  return n.startsWith('utm_') || RASTREIO.has(n) || Boolean(RASTREIO_DA_REDE[rede]?.has(n));
};

/**
 * O link dentro do que foi colado. O aplicativo do celular compartilha o link com texto antes, depois e em outras linhas
 * ("Confira este post: https://lnkd.in/abc Vale a leitura!"): vale o primeiro link, até o primeiro espaço, sem a pontuação
 * da frase no fim. Sem http(s) no texto, devolve o texto como veio.
 */
export function acharLink(bruto) {
  const texto = String(bruto ?? '').trim();
  let link = texto.match(/https?:\/\/[^\s<>"“”«»]+/i)?.[0];
  if (!link) return texto;
  for (;;) {
    const fim = link.at(-1);
    // O parêntese só sai se foi aberto antes do link: em /wiki/Node_(rede) ele faz parte do endereço.
    const sobra = /[.,;:!?…'’*]/.test(fim) || (fim === ')' && !link.includes('(')) || (fim === ']' && !link.includes('['));
    if (!sobra) return link;
    link = link.slice(0, -1);
  }
}

/**
 * Confere e arruma o link (o que veio colado junto com ele sai: acharLink). Devolve { url, rede } ou null se não for um link válido.
 * O link sai sempre do mesmo jeito, para o mesmo post não entrar duas vezes:
 * https, host em minúsculas e sem "www.", sem porta padrão, sem barra no fim, sem #âncora,
 * sem parâmetros de rastreio (utm_*, fbclid...) e com os outros parâmetros em ordem.
 */
export function analisarLink(bruto) {
  let u;
  const texto = acharLink(bruto);
  if (texto.length > URL_MAX) return null;
  try {
    u = new URL(texto);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!u.hostname.includes('.') || u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  if (!host.includes('.')) return null;
  const rede = REDES.find(([, re]) => re.test(host))?.[0] ?? 'outra';

  u.protocol = 'https:';
  u.hostname = host;
  u.port = '';
  u.hash = '';
  const params = [...u.searchParams].filter(([nome]) => !ehRastreio(nome, rede));
  params.sort(([a, va], [b, vb]) => (a < b ? -1 : a > b ? 1 : va < vb ? -1 : va > vb ? 1 : 0));
  u.search = new URLSearchParams(params).toString();
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '') || '/';
  return { url: u.toString(), rede };
}

/**
 * Como a rede identifica o post, quando o mesmo post tem mais de um endereço: { chave, trecho } ou null.
 * Ex.: youtu.be/ID, /shorts/ID e /watch?v=ID; /posts/...-activity-ID-... e /feed/update/urn:li:activity:ID; x.com e
 * twitter.com. `chave` é igual em todos os endereços do post; `trecho` é o pedaço que aparece em qualquer um deles (é por
 * ele que a busca no banco acha os candidatos). Link curto (lnkd.in) não diz qual é o post: o servidor não o abre.
 */
export function chaveDoPost(url, rede) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  let caminho = u.pathname;
  try {
    caminho = decodeURIComponent(caminho);
  } catch {
    // caminho com % solto: usa como veio
  }
  const com = (tipo, trecho) => (trecho ? { chave: `${rede}:${tipo}:${trecho}`, trecho } : null);
  if (rede === 'linkedin') {
    const post = caminho.match(/(activity|share|ugcPost)[-:](\d{10,})/i);
    if (post) return com(post[1].toLowerCase(), post[2]);
    // br.linkedin.com e linkedin.com mostram o mesmo artigo
    return com('artigo', caminho.match(/^\/pulse\/([^/]+)/)?.[1]);
  }
  if (rede === 'x') return com('post', caminho.match(/\/status(?:es)?\/(\d+)/)?.[1]);
  if (rede === 'instagram') return com('post', caminho.match(/^\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/)?.[1]);
  if (rede === 'youtube') {
    const curto = /(^|\.)youtu\.be$/.test(u.hostname) && caminho.match(/^\/([\w-]+)/)?.[1];
    return com('video', curto || caminho.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1] || (caminho === '/watch' && u.searchParams.get('v')));
  }
  // medium.com/@ana/titulo-1a2b3c4d5e6f, ana.medium.com/titulo-1a2b3c4d5e6f e medium.com/p/1a2b3c4d5e6f
  if (rede === 'medium') return com('texto', caminho.match(/(?:-|^\/p\/)([0-9a-f]{10,12})$/)?.[1]);
  return null;
}

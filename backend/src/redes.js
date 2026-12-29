import { hostInterno } from './endereco.js';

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
  devto: new Set(['ref', 'comments_sort']), // de onde veio e a ordem dos comentários
};

const ehRastreio = (nome, rede) => {
  const n = nome.toLowerCase();
  return n.startsWith('utm_') || RASTREIO.has(n) || Boolean(RASTREIO_DA_REDE[rede]?.has(n));
};

/**
 * O link dentro do que foi colado. O aplicativo do celular compartilha o link com texto antes, depois e em outras linhas
 * ("Confira este post: https://lnkd.in/abc Vale a leitura!"): vale o primeiro link, até o primeiro espaço, sem a pontuação
 * da frase no fim. Colado sozinho, o link fica inteiro. Sem http(s) no texto, devolve o texto como veio.
 */
export function acharLink(bruto) {
  const texto = typeof bruto === 'string' ? bruto.trim() : '';
  if (/^https?:\/\/\w\S*$/i.test(texto)) return texto; // só o link: nada a tirar (o ! de /wiki/Yahoo! faz parte dele)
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
 * https, host em minúsculas, sem porta padrão, sem barra no fim, sem #âncora, sem parâmetros de rastreio (utm_*, fbclid...)
 * e com os outros parâmetros em ordem. Nas redes conhecidas sai também o "www."; em site comum ele fica, porque há blog que
 * só abre com www (com e sem www continua sendo o mesmo post: chaveDoPost).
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
  if (hostInterno(host)) return null;
  const rede = REDES.find(([, re]) => re.test(host))?.[0] ?? 'outra';

  u.protocol = 'https:';
  if (rede === 'outra') {
    u.hostname = u.hostname.replace(/\.$/, '');
    // site.dev:8443 e app.dev/#/post/1: a porta e a rota depois do # fazem parte do endereço
    if (!/^#!?\/./.test(u.hash)) u.hash = '';
  } else {
    u.hostname = host;
    u.port = '';
    u.hash = '';
  }
  const params = [...u.searchParams].filter(([nome]) => !ehRastreio(nome, rede));
  params.sort(([a, va], [b, vb]) => (a < b ? -1 : a > b ? 1 : va < vb ? -1 : va > vb ? 1 : 0));
  u.search = new URLSearchParams(params).toString();
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '') || '/';
  // Letra de outra escrita vira %E6%97%A5: o endereço cresce até 9 vezes, e é ele que o banco guarda e indexa.
  const url = u.toString();
  return url.length > URL_MAX ? null : { url, rede };
}

/**
 * Como reconhecer o mesmo post em mais de um endereço: { chave, trecho } ou null (só o link igual é repetido).
 * Ex.: youtu.be/ID, /shorts/ID e /watch?v=ID; /posts/...-activity-ID-abcd e /feed/update/urn:li:activity:ID; x.com e
 * twitter.com; dev.to/Ana/titulo e dev.to/ana/titulo; blog com e sem www. `chave` é igual em todos os endereços do post;
 * `trecho` é o pedaço que aparece em qualquer um deles (é por ele que a busca no banco acha os candidatos).
 * Só vale o endereço inteiro no formato que a rede usa para um post. Na dúvida é null: barrar o post de alguém por engano
 * é pior do que deixar passar um repetido. Link curto (lnkd.in) não diz qual é o post, e o servidor não o abre.
 */
export function chaveDoPost(url, rede) {
  let u;
  let caminho;
  try {
    u = new URL(url);
    caminho = decodeURIComponent(u.pathname).replace(/\/+$/, '');
  } catch {
    return null; // endereço inválido ou com % solto
  }
  const host = u.hostname.replace(/^www\./, '');
  const com = (tipo, trecho) => (trecho ? { chave: `${rede}:${tipo}:${trecho}`, trecho } : null);

  if (rede === 'linkedin' && /^(?:[a-z]{2}\.|m\.)?linkedin\.com$/.test(host)) {
    // O número do post tem 19 dígitos e vem no fim, antes do código de 4 letras. No meio, "share-2024" é texto do título.
    const post = caminho.match(/^\/posts\/[^/]+-(activity|share|ugcPost)-(\d{19})-[\w-]{4}$/i) ?? caminho.match(/^(?:\/embed)?\/feed\/update\/urn:li:(activity|share|ugcPost):(\d{19})$/i);
    if (post) return com(post[1].toLowerCase(), post[2]);
    // br.linkedin.com e linkedin.com mostram o mesmo artigo
    return com('artigo', u.pathname.match(/^\/pulse\/([^/]+)\/*$/)?.[1]);
  }
  if (rede === 'x' && /^(?:mobile\.|m\.)?(?:x|twitter)\.com$/.test(host)) {
    // /ana/article/ID é o artigo publicado no post ID. Em /i/article/ID o número é outro, só do artigo.
    const post = caminho.match(/^\/(?:i\/web|\w+)\/status(?:es)?\/(\d+)(?:\/(?:photo|video)\/\d+)?$/) ?? caminho.match(/^\/(?!i\/)\w+\/article\/(\d+)$/i);
    return com('post', post?.[1]);
  }
  if (rede === 'instagram' && /^(?:m\.)?instagram\.com$/.test(host)) {
    // /reels/audio/123 é uma música, e /share/p/abc tem outro código, que não é o do post
    const post = caminho.match(/^(?:\/([\w.]+))?\/(?:p|reel|reels|tv)\/([\w-]{8,})(?:\/embed(?:\/captioned)?)?$/);
    return post && post[1] !== 'share' ? com('post', post[2]) : null;
  }
  if (rede === 'youtube') {
    // Com list= e um vídeo no endereço, o que abre é o vídeo. Playlist sozinha não tem código de vídeo: fica fora daqui.
    const curto = host === 'youtu.be';
    if (!curto && !/^(?:m\.|music\.)?youtube\.com$/.test(host)) return null;
    const id = curto ? caminho.slice(1) : caminho === '/watch' ? u.searchParams.get('v') : caminho.match(/^\/(?:shorts|live|embed)\/([^/]+)$/)?.[1];
    // Código de vídeo tem 11 letras; estas duas palavras também têm, mas são a transmissão de um canal e uma playlist.
    return /^[\w-]{11}$/.test(id ?? '') && id !== 'live_stream' && id !== 'videoseries' ? com('video', id) : null;
  }
  if (rede === 'devto' && host === 'dev.to') {
    // dev.to/usuario/titulo-1a2b: maiúscula no usuário não muda o post. /t/node é uma página de assunto, e um parâmetro que não
    // se conhece pode mudar o que abre.
    const post = caminho.match(/^\/(\w+)\/([\w-]+)$/);
    if (!post || post[1].toLowerCase() === 't' || [...u.searchParams.keys()].some((nome) => !ehRastreio(nome, rede))) return null;
    return { chave: `devto:post:${post[1].toLowerCase()}/${post[2]}`, trecho: post[2] };
  }
  // medium.com/@ana/titulo-1a2b3c4d5e6f, ana.medium.com/titulo-1a2b3c4d5e6f e medium.com/p/1a2b3c4d5e6f
  if (rede === 'medium') return caminho.includes('/list/') ? null : com('texto', caminho.match(/(?:-|^\/p\/)([0-9a-f]{12})$/)?.[1]);
  // O www fica no link salvo (há blog que só abre com ele), mas com e sem www é o mesmo post.
  if (rede === 'outra') return com('site', url.replace(/^https?:\/\/(?:www\.)?/, ''));
  return null;
}

/**
 * De onde sai a prévia de cada rede. O servidor NUNCA abre o link que a pessoa colou: ele tira do link o código do post
 * (o id do vídeo, o dono e o repositório...), confere o formato e monta um endereço fixo da API pública da rede.
 * O servidor só fala com os hosts desta lista.
 *
 * Ficam sem busca, de propósito: LinkedIn e Instagram (proíbem robôs), Medium e os outros sites.
 */
const MIN = 60_000;
const HORA = 60 * MIN;

/** Nome de cada rede no cartão. As outras mostram o domínio do link. */
const SITES = { linkedin: 'LinkedIn', instagram: 'Instagram', devto: 'Dev.to', x: 'X', youtube: 'YouTube', medium: 'Medium', github: 'GitHub', tabnews: 'TabNews' };

export function siteDoLink(url, rede) {
  if (Object.hasOwn(SITES, rede)) return SITES[rede];
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

// Fora dos emojis (que usam o U+200D), nenhum destes tem o que fazer num título: caracteres de controle, marcas que
// invertem a direção do texto e espaços invisíveis.
const INVISIVEIS = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;

/** Texto vindo de fora como texto puro: uma linha só, sem caractere de controle, com tamanho limitado. Vazio vira null. */
export function textoPuro(valor, max) {
  if (typeof valor !== 'string') return null;
  // Corta antes de limpar (um texto enorme não gasta tempo à toa) e depois no tamanho certo, sem partir um emoji.
  const limpo = valor.slice(0, max * 8).toWellFormed().replace(INVISIVEIS, ' ').replace(/\s+/g, ' ').trim();
  if (!limpo) return null;
  const letras = [...limpo];
  return letras.length <= max ? limpo : `${letras.slice(0, max - 1).join('').trimEnd()}…`;
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…' };
/** Troca as entidades do HTML pelo caractere, uma vez só ("&amp;lt;" vira "&lt;", não "<"). */
function semEntidades(texto) {
  return texto.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi, (tudo, dec, hex, nome) => {
    if (nome) return ENTIDADES[nome.toLowerCase()] ?? tudo;
    const n = dec ? Number(dec) : parseInt(hex, 16);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
}

/** O texto do post dentro do HTML de incorporação do X: o primeiro parágrafo, sem as marcas. */
function textoDoTweet(html) {
  if (typeof html !== 'string' || html.length > 20_000) return null;
  const inicio = html.indexOf('<p');
  const abre = inicio < 0 ? -1 : html.indexOf('>', inicio);
  const fim = abre < 0 ? -1 : html.indexOf('</p>', abre);
  if (fim < 0) return null;
  return semEntidades(html.slice(abre + 1, fim).replace(/<[^>]*>/g, ' ')).replace(/\s*pic\.(twitter|x)\.com\/\w+\s*$/, '');
}

/** O começo de um texto em Markdown, sem as marcas mais comuns. É só um resumo: o que sobrar aparece como texto. */
function semMarkdown(texto) {
  if (typeof texto !== 'string') return null;
  return texto
    .slice(0, 4000)
    .replace(/```[^`]*```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+])[ \t]+/gm, '')
    .replace(/\*\*|__|`/g, '');
}

const casa = (re, texto) => typeof texto === 'string' && re.test(texto);
const partes = (u) => u.pathname.split('/').filter(Boolean);
const comUrl = (base, alvo) => `${base}${encodeURIComponent(alvo)}`;

/**
 * Por rede: `endereco(u)` monta o endereço fixo a partir do link (ou null, se o link não é de um post que dá para
 * buscar), `ler(json)` tira título e descrição da resposta e `limite` diz quantos pedidos fazemos por janela, abaixo do
 * que a rede aceita. `recusaCom403`: ali o 403 quer dizer que a rede recusou o servidor. Nas outras é só um post
 * fechado (vídeo privado, por exemplo), e não pode parar a busca de todo mundo.
 */
export const FONTES = {
  youtube: {
    limite: { maximo: 60, janelaMs: MIN },
    endereco(u) {
      const p = partes(u);
      let id;
      if (u.hostname === 'youtu.be') id = p[0];
      else if (/^(m\.|music\.)?youtube\.com$/.test(u.hostname)) id = p[0] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(p[0]) ? p[1] : null;
      return casa(/^[\w-]{11}$/, id) ? comUrl('https://www.youtube.com/oembed?format=json&url=', `https://www.youtube.com/watch?v=${id}`) : null;
    },
    ler: (d) => ({ titulo: d.title }),
  },
  x: {
    limite: { maximo: 60, janelaMs: MIN },
    endereco(u) {
      const p = partes(u);
      if (!/^(mobile\.)?(x|twitter)\.com$/.test(u.hostname) || p[1] !== 'status') return null;
      return casa(/^\w{1,15}$/, p[0]) && casa(/^\d{1,19}$/, p[2])
        ? comUrl('https://publish.x.com/oembed?omit_script=1&dnt=true&url=', `https://x.com/${p[0]}/status/${p[2]}`)
        : null;
    },
    // O X não dá título: quem publica escreve o seu. O cartão mostra o autor e o texto do post.
    ler(d) {
      const autor = textoPuro(d.author_name, 60);
      const texto = textoDoTweet(d.html);
      return { descricao: texto?.trim() ? (autor ? `${autor}: ${texto}` : texto) : null };
    },
  },
  devto: {
    limite: { maximo: 20, janelaMs: MIN },
    endereco(u) {
      const p = partes(u);
      return u.hostname === 'dev.to' && p.length === 2 && casa(/^[\w-]{1,50}$/, p[0]) && casa(/^[a-z0-9-]{1,200}$/i, p[1]) ? `https://dev.to/api/articles/${p[0]}/${p[1]}` : null;
    },
    ler: (d) => ({ titulo: d.title, descricao: d.description }),
  },
  github: {
    // A API sem chave aceita 60 por hora por IP, e o IP de saída da hospedagem é dividido com outros sites.
    limite: { maximo: 40, janelaMs: HORA },
    recusaCom403: true,
    endereco(u) {
      const [dono, repo, tipo, numero, ...resto] = partes(u);
      if (u.hostname !== 'github.com' || !casa(/^[a-z0-9-]{1,39}$/i, dono) || !casa(/^[\w.-]{1,100}$/, repo) || /^\.+$/.test(repo) || resto.length) return null;
      const base = `https://api.github.com/repos/${dono}/${repo}`;
      if (tipo === undefined) return base;
      return (tipo === 'issues' || tipo === 'pull') && casa(/^\d{1,9}$/, numero) ? `${base}/issues/${numero}` : null;
    },
    ler: (d) => (typeof d.full_name === 'string' ? { titulo: d.full_name, descricao: d.description } : { titulo: d.title }),
  },
  tabnews: {
    limite: { maximo: 30, janelaMs: MIN },
    recusaCom403: true,
    endereco(u) {
      const p = partes(u);
      return u.hostname === 'tabnews.com.br' && p.length === 2 && casa(/^[a-z0-9]{1,30}$/i, p[0]) && casa(/^[a-z0-9-]{1,300}$/i, p[1])
        ? `https://www.tabnews.com.br/api/v1/contents/${p[0]}/${p[1]}`
        : null;
    },
    ler: (d) => ({ titulo: d.title, descricao: textoPuro(semMarkdown(d.body), 200) }),
  },
};

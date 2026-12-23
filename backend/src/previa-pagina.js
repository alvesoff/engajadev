/**
 * Prévia de um site comum: lê o título, a descrição e a imagem que a própria página oferece para cartões de link
 * (Open Graph, com <title> e description de reserva). Só lê quem deixa: respeita o robots.txt e o <meta name="robots">.
 */
import { Falha } from './busca-segura.js';

const HORA = 3_600_000;
const NOME_DO_ROBO = 'engajadev';

// Redes que proíbem a leitura por robôs. O link curto de outro site pode levar até elas: o pedido para aqui.
const NAO_LER = /(^|\.)(linkedin\.com|lnkd\.in|licdn\.com|instagram\.com|instagr\.am|cdninstagram\.com|x\.com|twitter\.com|t\.co|twimg\.com|facebook\.com|fb\.com|fb\.me|fb\.watch|fbcdn\.net|threads\.(net|com))$/;
// Redes de onde não guardamos cópia de imagem, por causa dos termos.
const SEM_IMAGEM = /(^|\.)(youtube\.com|youtu\.be|ytimg\.com|ggpht\.com|dev\.to|dev-to-uploads\.s3\.amazonaws\.com)$/;

export const podeLer = (host) => !NAO_LER.test(host);
export const podeGuardarImagem = (host) => podeLer(host) && !SEM_IMAGEM.test(host);

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…' };
/** Troca as entidades do HTML pelo caractere, uma vez só ("&amp;lt;" vira "&lt;", não "<"). */
function semEntidades(texto) {
  return texto.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi, (tudo, dec, hex, nome) => {
    if (nome) return ENTIDADES[nome.toLowerCase()] ?? tudo;
    const n = dec ? Number(dec) : parseInt(hex, 16);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
}

/**
 * As tags <meta> e o <title> de um HTML, numa passada só (nunca volta atrás: página feita para travar não trava).
 * Pula comentários, scripts e estilos, onde um "<meta" é só texto.
 */
export function lerCabeca(html) {
  const baixo = html.toLowerCase();
  const metas = new Map();
  let titulo = null;
  let i = 0;
  const pular = (ate) => {
    const fim = baixo.indexOf(ate, i);
    i = fim < 0 ? html.length : fim + ate.length;
  };
  while ((i = baixo.indexOf('<', i)) >= 0 && i < html.length) {
    if (baixo.startsWith('<!--', i)) pular('-->');
    else if (/^<(script|style|template|svg)[\s>/]/.test(baixo.slice(i, i + 11))) pular(`</${/[a-z]+/.exec(baixo.slice(i, i + 11))[0]}`);
    else if (/^<title[\s>]/.test(baixo.slice(i, i + 7))) {
      const abre = html.indexOf('>', i);
      const fecha = abre < 0 ? -1 : baixo.indexOf('</title', abre);
      if (fecha < 0) break;
      titulo ??= html.slice(abre + 1, Math.min(fecha, abre + 2000));
      i = fecha + 7;
    } else if (/^<meta[\s/]/.test(baixo.slice(i, i + 6))) {
      const { atributos, fim } = lerAtributos(html, i + 5);
      i = fim;
      const nome = (atributos.property ?? atributos.name)?.trim().toLowerCase();
      if (nome && atributos.content && !metas.has(nome) && metas.size < 200) metas.set(nome, atributos.content);
      else if (nome === 'robots' && atributos.content) metas.set(nome, `${metas.get(nome)},${atributos.content}`);
    } else i += 1;
  }
  return { metas, titulo };
}

/** Lê os atributos de uma tag a partir de `i`, entendendo aspas (o conteúdo pode ter ">"). */
function lerAtributos(html, i) {
  const atributos = {};
  const branco = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f' || c === '/';
  while (i < html.length) {
    while (branco(html[i])) i += 1;
    if (i >= html.length || html[i] === '>') break;
    const inicio = i;
    i += 1; // um "=" perdido no começo conta como parte do nome, como no navegador
    while (i < html.length && !branco(html[i]) && html[i] !== '>' && html[i] !== '=') i += 1;
    const nome = html.slice(inicio, Math.min(i, inicio + 40)).toLowerCase();
    while (branco(html[i]) && html[i] !== '/') i += 1;
    if (html[i] !== '=') continue;
    i += 1;
    while (branco(html[i]) && html[i] !== '/') i += 1;
    const aspas = html[i] === '"' || html[i] === "'" ? html[i] : null;
    let fim;
    if (aspas) {
      i += 1;
      fim = html.indexOf(aspas, i);
      if (fim < 0) fim = html.length;
    } else {
      fim = i;
      while (fim < html.length && !branco(html[fim]) && html[fim] !== '>') fim += 1;
    }
    if (['property', 'name', 'content'].includes(nome)) atributos[nome] ??= html.slice(i, Math.min(fim, i + 5000));
    i = aspas ? fim + 1 : fim;
  }
  return { atributos, fim: Math.min(i + 1, html.length) };
}

/** O texto da página na codificação dela: a do cabeçalho, a do <meta charset> ou UTF-8. */
function emTexto(corpo, tipo) {
  const doCabecalho = /charset\s*=\s*["']?([\w-]{1,40})/i.exec(tipo)?.[1];
  const daPagina = () => /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(corpo.subarray(0, 2048).toString('latin1'))?.[1];
  try {
    return new TextDecoder(doCabecalho ?? daPagina() ?? 'utf-8').decode(corpo);
  } catch {
    return new TextDecoder().decode(corpo);
  }
}

/** As regras do robots.txt que valem para nós: as do grupo com o nosso nome ou, sem ele, as do grupo "*". */
export function regrasDoRobots(texto) {
  const grupos = new Map();
  let atuais = [];
  let lendoNomes = false;
  for (const linha of texto.split(/\r\n|\r|\n/, 5000)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:([^#]*)/i.exec(linha);
    if (!m) continue;
    const valor = m[2].trim();
    if (m[1].toLowerCase() === 'user-agent') {
      if (!lendoNomes) atuais = [];
      lendoNomes = true;
      const nome = valor.toLowerCase();
      if (!grupos.has(nome)) grupos.set(nome, []);
      atuais.push(grupos.get(nome));
    } else {
      lendoNomes = false;
      if (valor && valor.length <= 500) for (const g of atuais) g.push({ deixa: m[1].toLowerCase() === 'allow', caminho: valor });
    }
  }
  return grupos.get(NOME_DO_ROBO) ?? grupos.get('*') ?? [];
}

/** Compara um caminho com a regra ("*" vale qualquer coisa, "$" é o fim), sem expressão regular: a regra vem de fora. */
function regraCasa(regra, caminho) {
  const noFim = regra.endsWith('$');
  const pedacos = (noFim ? regra.slice(0, -1) : regra).split('*');
  if (!caminho.startsWith(pedacos[0])) return false;
  let i = pedacos[0].length;
  for (let n = 1; n < pedacos.length; n++) {
    if (noFim && n === pedacos.length - 1) return caminho.length - pedacos[n].length >= i && caminho.endsWith(pedacos[n]);
    const achou = caminho.indexOf(pedacos[n], i);
    if (achou < 0) return false;
    i = achou + pedacos[n].length;
  }
  return !noFim || i === caminho.length;
}

/** Ganha a regra mais comprida que casa; no empate, a que deixa. Nenhuma: pode. */
export function robotsDeixa(regras, caminho) {
  let melhor = null;
  for (const r of regras) {
    if (melhor && (r.caminho.length < melhor.caminho.length || (r.caminho.length === melhor.caminho.length && melhor.deixa))) continue;
    if (regraCasa(r.caminho, caminho)) melhor = r;
  }
  return melhor?.deixa ?? true;
}

export function criarLeitorDePagina({ buscar, agora }) {
  const robots = new Map(); // origem -> { regras, ate }

  async function regrasDe(origem, sinal) {
    const guardado = robots.get(origem);
    if (guardado && guardado.ate > agora()) return guardado.regras;
    let regras;
    try {
      const { corpo } = await buscar(`${origem}/robots.txt`, {
        sinal,
        tipos: /^text\/plain\b/i,
        aceita: 'text/plain',
        maxBytes: 100 * 1024,
        cortar: true,
        conferir: (u) => {
          if (!podeLer(u.hostname)) throw new Falha('proibido');
        },
      });
      regras = regrasDoRobots(corpo.toString('utf8'));
    } catch (e) {
      // Sem robots.txt (404, ou uma página no lugar dele), o site não proíbe nada. Se o servidor recusou ou falhou, não lê.
      if (!/^(status_4(?!01|03|29)\d\d|formato)$/.test(e.motivo)) throw e;
      regras = [];
    }
    robots.delete(origem);
    robots.set(origem, { regras, ate: agora() + HORA });
    if (robots.size > 500) robots.delete(robots.keys().next().value);
    return regras;
  }

  /** Recusa, antes de cada pedido, o que a rede ou o robots.txt não deixam ler. */
  const conferir = (sinal) => async (u) => {
    if (!podeLer(u.hostname)) throw new Falha('proibido');
    if (!robotsDeixa(await regrasDe(u.origin, sinal), u.pathname + u.search)) throw new Falha('robots');
  };

  return {
    conferir,
    /** Título, descrição e endereço da imagem da página (os dois primeiros ainda como vieram). */
    async ler(endereco, sinal) {
      const { url, tipo, corpo } = await buscar(endereco, {
        sinal,
        tipos: /^(text\/html|application\/xhtml\+xml)\b/i,
        aceita: 'text/html, application/xhtml+xml',
        maxBytes: 512 * 1024,
        cortar: true,
        ateTexto: '</head',
        conferir: conferir(sinal),
      });
      const { metas, titulo } = lerCabeca(emTexto(corpo, tipo));
      const robo = `${metas.get('robots') ?? ''},${metas.get(NOME_DO_ROBO) ?? ''}`.toLowerCase();
      const pegar = (...nomes) => {
        const nome = nomes.find((n) => metas.get(n)?.trim());
        return nome ? semEntidades(metas.get(nome)) : null;
      };
      const semTrecho = /\b(nosnippet|none)\b|max-snippet:\s*0\b/.test(robo);
      const semImagem = /\b(noimageindex|none)\b|max-image-preview:\s*none/.test(robo);
      const imagem = semImagem ? null : pegar('og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image');
      return {
        titulo: pegar('og:title', 'twitter:title') ?? (titulo === null ? null : semEntidades(titulo)),
        descricao: semTrecho ? null : pegar('og:description', 'twitter:description', 'description'),
        imagem: imagem && URL.canParse(imagem.trim(), url) ? new URL(imagem.trim(), url).href : null,
      };
    },
  };
}

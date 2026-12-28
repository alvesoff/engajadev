/**
 * De onde sai a prévia de cada rede. O servidor NUNCA abre o link que a pessoa colou: ele tira do link o código do post
 * (o id do vídeo, o dono e o repositório...), confere o formato e monta um endereço fixo da API pública da rede.
 * O servidor só fala com os hosts desta lista.
 *
 * Ficam sem busca, de propósito: LinkedIn e Instagram (proíbem robôs), X (quem guarda o texto de um post precisa apagá-lo
 * quando ele muda lá), Medium e os outros sites.
 */
const MIN = 60_000;
const HORA = 60 * MIN;

/** Domínio de cada rede na capa, mesmo que o link seja o curto (lnkd.in, youtu.be). As outras mostram o domínio do link. */
const SITES = { linkedin: 'linkedin.com', instagram: 'instagram.com', devto: 'dev.to', x: 'x.com', youtube: 'youtube.com', medium: 'medium.com', github: 'github.com', tabnews: 'tabnews.com.br' };

export function siteDoLink(url, rede) {
  if (Object.hasOwn(SITES, rede)) return SITES[rede];
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

// Limpeza do texto que vem de fora. Sai o que engana ou quebra a tela; fica o que faz parte da escrita: o hindi, o persa, o
// tailandês, o mongol, os ideogramas e os emojis usam caracteres invisíveis de propósito.

// scx, e não sc: assim entram também as marcas que várias escritas dividem, como as vogais do árabe.
const classe = (...escritas) => escritas.map((e) => `\\p{scx=${e}}`).join('');
/** Escritas em que os juntores (U+200C e U+200D) mudam a forma da letra. */
const COM_JUNTOR = classe(
  'Arabic', 'Syriac', 'Mandaic', 'Nko', 'Adlam', 'Hanifi_Rohingya', 'Mongolian', 'Phags_Pa', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati',
  'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Meetei_Mayek', 'Tibetan', 'Myanmar', 'Khmer', 'Balinese', 'Javanese', 'Sundanese',
);
/** Escritas sem espaço entre as palavras: o U+200B diz onde a linha pode quebrar. */
const SEM_ESPACO = classe('Thai', 'Lao', 'Khmer', 'Myanmar', 'Tibetan', 'Javanese', 'Balinese', 'Tai_Le', 'New_Tai_Lue', 'Tai_Tham', 'Tai_Viet', 'Han', 'Hiragana', 'Katakana');
const DA_DIREITA = /(?=\p{L})[\p{sc=Arabic}\p{sc=Hebrew}\p{sc=Syriac}\p{sc=Thaana}\p{sc=Nko}\p{sc=Adlam}]/u;

/** Saem sem deixar nada no lugar: hífen e ligações invisíveis, vogais mudas do khmer e as marcas que embutem outra direção. */
const SEM_EFEITO = /[\u00ad\u17b4\u17b5\u202a-\u202c\u2060-\u206f\ufeff]/gu;
/** U+200E, U+200F e U+061C só ajeitam a pontuação ao lado de letras da direita para a esquerda. */
const MARCAS_DE_DIRECAO = /[\u061c\u200e\u200f]/gu;
/** Uma marca de direção ou um juntor basta: a fila deles só serve para esconder dados. */
const REPETIDOS = /([\u061c\u200e\u200f])[\u061c\u200e\u200f]+|([\u200c\u200d])[\u200c\u200d]+/gu;

// Viram espaço: controles, inversão de direção, letras em branco, etiquetas escondidas e, fora do lugar deles, os
// invisíveis que cada escrita usa.
const EMOJI = '\\p{Extended_Pictographic}[\\ufe0f\\u{1f3fb}-\\u{1f3ff}]?';
const LIGA = `(?!\\u061c)[${COM_JUNTOR}]`; // o U+061C é do árabe, mas não é letra
const etiquetas = (regiao) => [...regiao, '\x7f'].map((l) => `\\u{${(0xe0000 + l.charCodeAt(0)).toString(16)}}`).join('');
const VIRA_ESPACO = new RegExp(
  [
    // Bandeiras da Inglaterra, da Escócia e de Gales: o emoji é feito de etiquetas, e é o único uso delas que fica.
    `(?<bandeira>\\u{1f3f4}(?:${['gbeng', 'gbsct', 'gbwls'].map(etiquetas).join('|')}))`,
    '[\\u0000-\\u001f\\u007f-\\u009f\\u115f\\u1160\\u2028\\u2029\\u202d\\u202e\\u2800\\u3164\\uffa0\\ufff0-\\ufffb\\u{1bca0}-\\u{1bca3}\\u{1d173}-\\u{1d17a}\\u{e0000}-\\u{e00ff}\\u{e01f0}-\\u{e0fff}]',
    // Juntor ao lado de letra que se junta, ou entre dois emojis (só o U+200D).
    `(?<!${LIGA})\\u200c(?!${LIGA})`,
    `(?<!${LIGA})(?<!${EMOJI})\\u200d(?!${LIGA})`,
    `(?<!${LIGA})\\u200d(?!${LIGA}|\\p{Extended_Pictographic})`,
    `(?<![${SEM_ESPACO}])\\u200b`,
    '\\u200b(?!\\p{L})',
    '[\\u061c\\u200e\\u200f](?=\\p{M})',
    // Seletores que escolhem o desenho da letra: um por letra do mongol ou por ideograma.
    '(?<!(?=\\p{L})\\p{sc=Mongolian}[\\u180b-\\u180d\\u180f]?)[\\u180b-\\u180f]',
    '(?<!\\p{sc=Han})[\\u{e0100}-\\u{e01ef}]',
  ].join('|'),
  'gu',
);

/**
 * Quantas marcas sem largura própria (acentos, vogais, tons) cabem numa letra. Passou disso é texto que invade as linhas
 * de cima e de baixo. O tibetano escreve as consoantes de baixo como marcas, e por isso tem mais.
 */
const MARCAS_POR_LETRA = [
  [/\p{scx=Tibetan}/u, 9],
  [/[\p{scx=Thai}\p{scx=Lao}]/u, 3],
  [new RegExp(`[${COM_JUNTOR}\\p{scx=Hebrew}]`, 'u'), 5],
];
const LETRA_COM_MARCAS = /(\P{M}?)((?:\p{M}|(?<=\p{M})[\u200c\u200d](?=\p{M})){3,})/gu;
const EMPILHA = /[\p{Mn}\p{Me}]/u;

function semMarcasDemais(texto) {
  return texto.replace(LETRA_COM_MARCAS, (_tudo, letra, marcas) => {
    let cabem = MARCAS_POR_LETRA.find(([escrita]) => escrita.test(letra))?.[1] ?? 2;
    return letra + [...marcas].filter((m) => !EMPILHA.test(m) || cabem-- > 0).join('');
  });
}

const VISIVEL = /[\p{L}\p{N}\p{P}\p{S}]/u;
const LETRAS = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

/** O começo do texto com até `max` unidades do JavaScript, sem a última letra, que pode ter ficado pela metade. */
function comeco(texto, max) {
  if (texto.length <= max) return texto;
  const parte = texto.slice(0, max);
  return parte.slice(0, LETRAS.segment(parte).containing(max - 1).index || max);
}

/** Corta em `max` caracteres, contando as reticências, sem separar a letra das marcas dela nem partir um emoji. */
function cortar(texto, max) {
  let fim = 0;
  let conta = 0;
  for (const { segment, index } of LETRAS.segment(texto)) {
    conta += [...segment].length;
    if (conta > max - 1) break;
    fim = index + segment.length;
  }
  return fim ? `${texto.slice(0, fim).trimEnd()}…` : null;
}

/** Texto vindo de fora como texto puro: uma linha só, sem caractere de controle, com tamanho limitado. Sem nada visível vira null. */
export function textoPuro(valor, max) {
  if (typeof valor !== 'string') return null;
  // Corta antes de limpar (um texto enorme não gasta tempo à toa) e depois no tamanho certo.
  const parte = comeco(valor, max * 8);
  let limpo = parte.toWellFormed().replace(SEM_EFEITO, '');
  if (!DA_DIREITA.test(limpo)) limpo = limpo.replace(MARCAS_DE_DIRECAO, '');
  limpo = limpo.replace(REPETIDOS, '$1$2').replace(VIRA_ESPACO, (_tudo, bandeira) => bandeira ?? ' ').normalize('NFC');
  limpo = semMarcasDemais(limpo).replace(/\s+/g, ' ').trim();
  if (!VISIVEL.test(limpo)) return null;
  const faltou = parte.length < valor.length;
  if ([...limpo].length <= max - (faltou ? 1 : 0)) return faltou ? `${limpo}…` : limpo;
  return cortar(limpo, max);
}

/** O começo de um texto em Markdown, sem as marcas mais comuns. É só um resumo: o que sobrar aparece como texto. */
function semMarkdown(texto) {
  if (typeof texto !== 'string') return null;
  return comeco(texto, 4000)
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
 * que a rede aceita (`porPessoa`: quantos deles uma pessoa só pode gastar). `recusaCom403`: ali o 403 quer dizer que a rede recusou o servidor. Nas outras é só um post
 * fechado (vídeo privado, por exemplo), e não pode parar a busca de todo mundo.
 *
 * `imagens(json, u)`: endereços fixos da capa, já no tamanho reduzido que a própria rede oferece, na ordem em que se tenta.
 * `raiz(u)`: no GitHub, de onde sai a lista de arquivos do repositório. A duração do vídeo não vem em nenhuma API sem chave.
 */
const NUMERO = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
/** Capa do Dev.to: só a que está no servidor de imagens deles, pedida em JPEG com 960 px de largura. */
const CAPA_DEVTO = /^https:\/\/media2\.dev\.to\/dynamic\/image\/[^/?#]+\/(https%3A%2F%2F[\w%.~-]{1,600})$/;
const ARQUIVOS_MAX = 6;

/** Os primeiros arquivos da raiz: pastas primeiro, e os que começam com ponto (configuração) depois dos outros. */
export function primeirosArquivos(lista) {
  const ordem = (a) => (a.pasta ? 0 : 2) + (a.nome.startsWith('.') ? 1 : 0);
  return lista
    .map((a) => ({ nome: textoPuro(a?.name, 80), pasta: a?.type === 'dir' }))
    .filter((a) => a.nome)
    .sort((a, b) => ordem(a) - ordem(b)) // o sort mantém a ordem do GitHub dentro de cada grupo
    .slice(0, ARQUIVOS_MAX);
}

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
    // Só a capa grande: as outras são pequenas ou têm tarjas pretas, e o site não as mostra. O vídeo recém-publicado ganha a dele
    // algum tempo depois, e as novas tentativas a encontram.
    imagens(_d, u) {
      const id = new URL(this.endereco(u)).searchParams.get('url').slice(-11);
      return [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`];
    },
  },
  devto: {
    limite: { maximo: 20, janelaMs: MIN },
    endereco(u) {
      const p = partes(u);
      return u.hostname === 'dev.to' && p.length === 2 && casa(/^[\w-]{1,50}$/, p[0]) && casa(/^[a-z0-9-]{1,200}$/i, p[1]) ? `https://dev.to/api/articles/${p[0]}/${p[1]}` : null;
    },
    ler: (d) => ({ titulo: d.title, descricao: d.description }),
    imagens(d) {
      const capa = typeof d.cover_image === 'string' && CAPA_DEVTO.exec(d.cover_image);
      return capa ? [`https://media2.dev.to/dynamic/image/width=960,format=jpeg,quality=75/${capa[1]}`] : [];
    },
  },
  github: {
    // A API sem chave aceita 60 pedidos por hora por IP, e o IP de saída da hospedagem é dividido com outros sites.
    // Um repositório gasta dois: os dados dele e a lista de arquivos.
    limite: { maximo: 25, porPessoa: 5, janelaMs: HORA },
    recusaCom403: true,
    endereco(u) {
      const [dono, repo, tipo, numero, ...resto] = partes(u);
      if (u.hostname !== 'github.com' || !casa(/^[a-z0-9-]{1,39}$/i, dono) || !casa(/^[\w.-]{1,100}$/, repo) || /^\.+$/.test(repo) || resto.length) return null;
      const base = `https://api.github.com/repos/${dono}/${repo}`;
      if (tipo === undefined) return base;
      return (tipo === 'issues' || tipo === 'pull') && casa(/^\d{1,9}$/, numero) ? `${base}/issues/${numero}` : null;
    },
    raiz(u) {
      const base = this.endereco(u);
      return base && !base.includes('/issues/') ? `${base}/contents/` : null;
    },
    ler(d) {
      const nome = textoPuro(d.full_name, 140);
      if (!nome) return { titulo: d.title };
      const repositorio = { nome, linguagem: textoPuro(d.language, 40), estrelas: NUMERO(d.stargazers_count), forks: NUMERO(d.forks_count), arquivos: [] };
      return { titulo: nome, descricao: d.description, repositorio };
    },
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

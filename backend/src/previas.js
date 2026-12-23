import { FONTES, siteDoLink, textoPuro } from './previa-fontes.js';
import { criarContadorJanela } from './limite.js';

/**
 * Prévia do link: título e descrição que a própria rede informa, para o cartão do post.
 *
 * O formato que sai na API é sempre { titulo, descricao, imagem, site }, com cada campo podendo ser null.
 * A busca é um favor, nunca uma condição: falhou, demorou ou passou do limite, o post é publicado do mesmo jeito.
 * De onde vem cada rede e por que algumas ficam sem busca: src/previa-fontes.js.
 */

/**
 * A prévia do link está no ar? Enquanto o site não tem as telas, false: POST /api/previa responde 404, os posts saem sem o
 * campo `previa` e nenhum pedido sai para a internet, mesmo com PREVIA_BUSCA=1. As telas ligam isto no mesmo deploy.
 */
export const PREVIA_NO_AR = false;

const MIN = 60_000;
const HORA = 60 * MIN;

const AGENTE = 'EngajaDev/1.0 (previa de link)';
const HOSTS = new Set(['www.youtube.com', 'dev.to', 'api.github.com', 'www.tabnews.com.br']);

const PADRAO = {
  /** Tempo total de um pedido, da conexão ao último byte. */
  prazoMs: 4000,
  /** Tamanho máximo da resposta, contado depois de descompactar. */
  maxBytes: 512 * 1024,
  /** Pedidos que uma pessoa pode provocar (o que já está guardado não conta). */
  porPessoaMin: 10,
  porPessoaHora: 60,
  /** Pedidos do servidor inteiro ao mesmo tempo. */
  simultaneos: 8,
  /** Quanto tempo o resultado fica na memória: dá para escrever o post com calma. A falha some logo, para tentar de novo. */
  guardaMs: 30 * MIN,
  guardaFalhaMs: MIN,
  maxGuardadas: 500,
  /** A rede respondeu que estamos pedindo demais (429, ou 403 onde ele quer dizer isso): para de pedir por um tempo. */
  pausaMs: 10 * MIN,
};

const TITULO_MAX = 200;
const DESCRICAO_MAX = 300;

/** Por que uma busca não deu certo. O motivo vai para o log, sem o link. */
class Falha extends Error {
  constructor(motivo) {
    super(motivo);
    this.motivo = motivo;
  }
}

/** Lê o corpo até `maxBytes`. Quando o prazo acaba, cancela a leitura e fecha a conexão. */
async function lerCorpo(corpo, prazo, maxBytes) {
  const leitor = corpo.getReader();
  const cancelar = () => void leitor.cancel().catch(() => {});
  prazo.addEventListener('abort', cancelar);
  try {
    const pedacos = [];
    let bytes = 0;
    for (;;) {
      if (prazo.aborted) throw new Falha('tempo');
      const { done, value } = await leitor.read();
      // A leitura cancelada termina como se o corpo tivesse acabado: confere o prazo antes de acreditar nela.
      if (prazo.aborted) throw new Falha('tempo');
      if (done) return Buffer.concat(pedacos).toString('utf8');
      bytes += value.length; // o fetch já entrega descompactado
      if (bytes > maxBytes) throw new Falha('grande');
      pedacos.push(value);
    }
  } finally {
    prazo.removeEventListener('abort', cancelar);
    cancelar();
  }
}

/**
 * Busca um endereço fixo e devolve o JSON. Não segue redirecionamento, não manda cookie e não lê além do limite.
 *
 * O prazo não depende do fetch: o relógio (setTimeout) segura o controlador enquanto a busca vive, a leitura do corpo é
 * cancelada aqui, e a função termina no prazo mesmo que o pedido não termine. Quem chama sempre recebe a vaga de volta.
 */
async function pedirJson(endereco, { buscar, prazoMs, maxBytes }) {
  const { protocol, host } = new URL(endereco);
  if (protocol !== 'https:' || !HOSTS.has(host)) throw new Falha('host');
  const controlador = new AbortController();
  const prazo = controlador.signal;
  let relogio;
  const acabou = new Promise((_ok, falha) => {
    relogio = setTimeout(() => {
      falha(new Falha('tempo'));
      controlador.abort();
    }, prazoMs);
  });

  async function pedir() {
    const r = await buscar(endereco, {
      redirect: 'error',
      credentials: 'omit',
      signal: prazo,
      headers: { accept: 'application/json', 'user-agent': AGENTE },
    });
    const tipo = r.headers.get('content-type') ?? '';
    const serve = r.status === 200 && /^application\/([\w.+-]+\+)?json\s*(;|$)/i.test(tipo) && r.body;
    if (!serve || prazo.aborted) {
      r.body?.cancel().catch(() => {});
      if (prazo.aborted) throw new Falha('tempo');
      throw new Falha(r.status === 200 ? 'formato' : `status_${r.status}`);
    }
    const dados = JSON.parse(await lerCorpo(r.body, prazo, maxBytes));
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Falha('formato');
    return dados;
  }

  try {
    return await Promise.race([pedir(), acabou]);
  } catch (e) {
    if (e instanceof Falha) throw e;
    throw new Falha(e instanceof SyntaxError ? 'formato' : 'conexao');
  } finally {
    clearTimeout(relogio);
  }
}

/** O endereço fixo de onde sai a prévia deste link, ou null se não há de onde buscar. */
function enderecoDaPrevia({ url, rede }) {
  if (!Object.hasOwn(FONTES, rede) || !URL.canParse(url)) return null;
  return FONTES[rede].endereco(new URL(url));
}

const soComSite = ({ url, rede }) => ({ titulo: null, descricao: null, imagem: null, site: siteDoLink(url, rede) });

/** A prévia de um post vindo do banco (colunas previa_titulo e previa_descricao, do LEFT JOIN com `previas`). */
export const previaDoPost = (p) => ({ ...soComSite(p), titulo: p.previa_titulo ?? null, descricao: p.previa_descricao ?? null });

/**
 * Guarda a prévia de um post que está no ar. O FOR UPDATE espera uma remoção em andamento e olha de novo: a prévia de
 * um post que acabou de ser removido não volta para o banco.
 */
async function salvarPrevia(db, postId, previa, agora) {
  if (!previa.titulo && !previa.descricao) return;
  await db.run(
    `INSERT INTO previas (post_id, titulo, descricao, buscada_em)
     SELECT id, ?::text, ?::text, ?::bigint FROM posts WHERE id = ? AND removido_em IS NULL FOR UPDATE
     ON CONFLICT (post_id) DO UPDATE SET titulo = EXCLUDED.titulo, descricao = EXCLUDED.descricao, buscada_em = EXCLUDED.buscada_em`,
    [previa.titulo, previa.descricao, agora, postId],
  );
}

/**
 * @param {object} opcoes
 * @param {object} opcoes.db
 * @param {() => number} opcoes.agora
 * @param {typeof fetch} [opcoes.buscar] quem faz o pedido. Sem ele nada sai para a internet (testes e desenvolvimento)
 * @param {(rede: string, resultado: string) => void} [opcoes.anotar] recebe a rede e o resultado de cada busca, sem o link
 */
export function criarPrevias({ db, agora, buscar, anotar = () => {}, ...ajustes }) {
  const c = { ...PADRAO, ...ajustes };
  const guardadas = new Map(); // url -> { previa (null = falhou), ate }
  const andando = new Map(); // url -> promessa
  const pausas = new Map(); // rede -> até quando
  const porMinuto = criarContadorJanela({ janelaMs: MIN, agora });
  const porHora = criarContadorJanela({ janelaMs: HORA, agora });
  const porRede = Object.fromEntries(Object.entries(FONTES).map(([rede, f]) => [rede, criarContadorJanela({ janelaMs: f.limite.janelaMs, agora })]));

  function guardar(url, previa) {
    guardadas.delete(url);
    guardadas.set(url, { previa, ate: agora() + (previa ? c.guardaMs : c.guardaFalhaMs) });
    while (guardadas.size > c.maxGuardadas) guardadas.delete(guardadas.keys().next().value);
  }

  /** undefined = nada guardado; null = a última tentativa falhou há pouco. */
  function guardada(url) {
    const g = guardadas.get(url);
    if (!g) return undefined;
    if (g.ate > agora()) return g.previa;
    guardadas.delete(url);
    return undefined;
  }

  /** Confere os limites e já conta o pedido. Devolve o motivo da recusa, ou null. */
  function semVaga(rede, pessoaId) {
    if ((pausas.get(rede) ?? 0) > agora()) return 'pausa';
    if (andando.size >= c.simultaneos) return 'cheio';
    const minuto = porMinuto.reservar(pessoaId, c.porPessoaMin);
    if (minuto.esperaSegundos) return 'limite_pessoa';
    const hora = porHora.reservar(pessoaId, c.porPessoaHora);
    if (hora.esperaSegundos) {
      minuto.desfazer();
      return 'limite_pessoa';
    }
    const { maximo, porPessoa = 0 } = FONTES[rede].limite;
    const naRede = porRede[rede].reservar(`pessoa:${pessoaId}`, porPessoa);
    if (naRede.esperaSegundos) {
      minuto.desfazer();
      hora.desfazer();
      return 'limite_pessoa';
    }
    if (porRede[rede].reservar('todos', maximo).esperaSegundos) {
      minuto.desfazer();
      hora.desfazer();
      naRede.desfazer();
      return 'limite_rede';
    }
    return null;
  }

  async function buscarNaRede(link, endereco) {
    try {
      const lido = FONTES[link.rede].ler(await pedirJson(endereco, { ...c, buscar }));
      const previa = { ...soComSite(link), titulo: textoPuro(lido.titulo, TITULO_MAX), descricao: textoPuro(lido.descricao, DESCRICAO_MAX) };
      if (!previa.titulo) throw new Falha('vazia');
      guardar(link.url, previa);
      anotar(link.rede, 'ok');
      return previa;
    } catch (e) {
      const motivo = e instanceof Falha ? e.motivo : 'erro';
      if (motivo === 'status_429' || (motivo === 'status_403' && FONTES[link.rede].recusaCom403)) pausas.set(link.rede, agora() + c.pausaMs);
      guardar(link.url, null);
      anotar(link.rede, motivo);
      return null;
    }
  }

  /**
   * A prévia de um link já conferido por analisarLink, pedida por uma pessoa. Nunca lança erro.
   * Rede sem busca: só o nome do site. Não deu para buscar: null.
   */
  async function obter(link, pessoaId) {
    const endereco = enderecoDaPrevia(link);
    if (!endereco) return soComSite(link);
    const pronta = guardada(link.url);
    if (pronta !== undefined) return pronta;
    if (andando.has(link.url)) return andando.get(link.url);
    if (!buscar) return null;
    const recusa = semVaga(link.rede, pessoaId);
    if (recusa) {
      anotar(link.rede, recusa);
      return null;
    }
    const promessa = buscarNaRede(link, endereco).finally(() => andando.delete(link.url));
    andando.set(link.url, promessa);
    return promessa;
  }

  return {
    obter,
    /** Põe no post a prévia que o servidor já buscou para este link, se houver. Devolve se falta buscar. */
    async usarGuardada(post) {
      const pronta = guardada(post.url);
      if (pronta) await salvarPrevia(db, post.id, pronta, agora());
      return pronta === undefined && enderecoDaPrevia(post) !== null;
    },
    /** Busca e grava a prévia de um post recém-publicado (quem publicou sem esperar a prévia). */
    async completar(post) {
      const previa = await obter(post, post.usuario_id);
      if (previa) await salvarPrevia(db, post.id, previa, agora());
    },
    limpar: () => guardadas.clear(),
  };
}

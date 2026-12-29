import { randomBytes } from 'node:crypto';
import { FONTES, primeirosArquivos, siteDoLink, textoPuro } from './previa-fontes.js';
import { criarContadorJanela } from './limite.js';
import { transacao } from './db.js';
import { tamanhoDoJpeg } from './jpeg.js';

/**
 * Prévia do link: o que a própria rede informa (título, descrição, capa e dados do repositório), para a capa do post.
 *
 * O formato que sai na API é sempre o de `montar`, com null no que a rede não informa: nada é inventado.
 * O feed já traz a prévia guardada no banco e nunca espera a rede. O que falta (post antigo, busca que falhou, números do
 * GitHub de ontem) é buscado aos poucos, depois da resposta, só dos posts que alguém abriu.
 * A busca é um favor, nunca uma condição: falhou, demorou ou passou do limite, o post é publicado do mesmo jeito.
 * De onde vem cada rede e por que algumas ficam sem busca: src/previa-fontes.js.
 */

/**
 * A prévia do link está no ar? O Feed Retrato depende dela. Com false, as rotas de /api/previa respondem 404, os posts saem
 * sem o campo `previa` e nenhum pedido sai para a internet, mesmo com PREVIA_BUSCA=1.
 */
export const PREVIA_NO_AR = true;

const MIN = 60_000;
const HORA = 60 * MIN;

const AGENTE = 'EngajaDev/1.0 (previa de link)';
const HOSTS = new Set(['www.youtube.com', 'dev.to', 'api.github.com', 'www.tabnews.com.br']);
/** Os servidores de imagem do YouTube e do Dev.to. Só deles sai a capa, e o navegador de quem vê o feed nunca fala com eles. */
const HOSTS_DE_IMAGEM = new Set(['i.ytimg.com', 'media2.dev.to']);

const PADRAO = {
  /** Tempo total de um pedido, da conexão ao último byte. */
  prazoMs: 4000,
  /** Tamanho máximo da resposta, contado depois de descompactar. */
  maxBytes: 512 * 1024,
  maxBytesImagem: 600 * 1024,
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
  /** Busca depois da resposta (post publicado e o que falta no feed): quantos posts ao mesmo tempo, quantos esperam e o teto. */
  filaSimultaneos: 3,
  filaMax: 200,
  filaPorMin: 30,
  filaPorHora: 600,
  /** Falhou: tenta de novo em 1 h, 4 h, 16 h e 64 h, e desiste. */
  tentativasMax: 5,
  tentarDeNovoMs: HORA,
  /** Estrelas e forks mudam: o repositório que alguém está vendo é lido de novo depois disto. */
  repositorioMs: 24 * HORA,
  /**
   * Quanto as capas de todos os posts podem somar no banco. O grátis da Render tem 1 GB, e a Render suspende o banco que
   * passa do limite: o site inteiro pararia por causa de capas. Quando não cabe mais uma do tamanho máximo, o post novo sai sem
   * capa e o resto não muda.
   */
  capasMaxBytes: 400 * 1024 * 1024,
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

/**
 * O repositório que mudou de nome ou de dono: a API do GitHub responde com o endereço dele pelo número. É o único
 * redirecionamento seguido, uma vez só, e o destino tem de ser exatamente este, letra por letra.
 */
const GITHUB = 'https://api.github.com';
const REPOSITORIO_PELO_NUMERO = /^https:\/\/api\.github\.com\/repositories\/\d{1,15}$/;
const MUDOU = new Set([301, 302, 307, 308]);

/** Quem gasta a busca que não foi pedida por ninguém: divide com as pessoas, sem tomar mais da metade do que a rede aceita. */
const FUNDO = 'fundo';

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
      if (done) return Buffer.concat(pedacos);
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
 * Busca um endereço fixo e devolve o corpo. Não segue redirecionamento (menos o de REPOSITORIO_PELO_NUMERO), não manda cookie e não lê além do limite.
 *
 * O prazo não depende do fetch: o relógio (setTimeout) segura o controlador enquanto a busca vive, a leitura do corpo é
 * cancelada aqui, e a função termina no prazo mesmo que o pedido não termine. Quem chama sempre recebe a vaga de volta.
 */
async function pedir(endereco, { buscar, prazoMs, maxBytes, hosts, aceita, tipoCerto }) {
  const conferir = (e) => {
    const { protocol, host, origin } = new URL(e);
    if (protocol !== 'https:' || !hosts.has(host)) throw new Falha('host');
    return origin;
  };
  const doGithub = conferir(endereco) === GITHUB;
  const controlador = new AbortController();
  const prazo = controlador.signal;
  let relogio;
  const acabou = new Promise((_ok, falha) => {
    relogio = setTimeout(() => {
      falha(new Falha('tempo'));
      controlador.abort();
    }, prazoMs);
  });

  async function mandar(alvo = endereco, podeMudar = doGithub) {
    const r = await buscar(alvo, {
      redirect: podeMudar ? 'manual' : 'error',
      credentials: 'omit',
      signal: prazo,
      headers: { accept: aceita, 'user-agent': AGENTE },
    });
    const destino = podeMudar && MUDOU.has(r.status) ? (r.headers.get('location') ?? '') : '';
    if (REPOSITORIO_PELO_NUMERO.test(destino) && !prazo.aborted) {
      r.body?.cancel().catch(() => {});
      conferir(destino);
      return mandar(destino, false);
    }
    const tipo = r.headers.get('content-type') ?? '';
    const serve = r.status === 200 && tipoCerto.test(tipo) && r.body;
    if (!serve || prazo.aborted) {
      r.body?.cancel().catch(() => {});
      if (prazo.aborted) throw new Falha('tempo');
      throw new Falha(r.status === 200 ? 'formato' : `status_${r.status}`);
    }
    return lerCorpo(r.body, prazo, maxBytes);
  }

  try {
    return await Promise.race([mandar(), acabou]);
  } catch (e) {
    if (e instanceof Falha) throw e;
    throw new Falha('conexao');
  } finally {
    clearTimeout(relogio);
  }
}

const JSON_CERTO = { hosts: HOSTS, aceita: 'application/json', tipoCerto: /^application\/([\w.+-]+\+)?json\s*(;|$)/i };
/** Busca um JSON: um objeto ou, com `lista`, uma lista. */
async function pedirJson(endereco, { lista = false, ...opcoes }) {
  const corpo = await pedir(endereco, { ...opcoes, ...JSON_CERTO });
  let dados;
  try {
    dados = JSON.parse(corpo.toString('utf8'));
  } catch {
    throw new Falha('formato');
  }
  if (!dados || typeof dados !== 'object' || Array.isArray(dados) !== lista) throw new Falha('formato');
  return dados;
}

/** Busca uma capa. Só JPEG de verdade, com o tamanho escrito no próprio arquivo, serve. */
async function pedirImagem(endereco, { maxBytesImagem, ...opcoes }) {
  const dados = await pedir(endereco, { ...opcoes, maxBytes: maxBytesImagem, hosts: HOSTS_DE_IMAGEM, aceita: 'image/jpeg', tipoCerto: /^image\/jpeg\s*(;|$)/i });
  const tamanho = tamanhoDoJpeg(dados);
  if (!tamanho) throw new Falha('formato');
  return { dados, ...tamanho };
}

/** O endereço fixo de onde sai a prévia deste link, ou null se não há de onde buscar. */
function enderecoDaPrevia({ url, rede }) {
  if (!Object.hasOwn(FONTES, rede) || !URL.canParse(url)) return null;
  return FONTES[rede].endereco(new URL(url));
}

/** A prévia como sai na API. `duracao`: nenhuma API sem chave informa a do vídeo, então por enquanto é sempre null. */
const montar = ({ url, rede }, { titulo, descricao, imagem, imagemLargura, imagemAltura, repositorio } = {}) => ({
  site: siteDoLink(url, rede),
  titulo: titulo ?? null,
  descricao: descricao ?? null,
  imagem: imagem ?? null,
  imagemLargura: imagemLargura ?? null,
  imagemAltura: imagemAltura ?? null,
  duracao: null,
  repositorio: repositorio ?? null,
});

/** O que toda consulta de posts traz da prévia (`p` é o post). A imagem vem só pelo nome: os bytes saem na rota dela. */
export const COLUNAS_DA_PREVIA = `pr.titulo AS previa_titulo, pr.descricao AS previa_descricao, pr.repositorio AS previa_repositorio,
    pr.tentativas AS previa_tentativas, pr.buscada_em AS previa_buscada_em,
    pi.nome AS previa_imagem, pi.largura AS previa_largura, pi.altura AS previa_altura`;
export const JUNTAR_PREVIA = 'LEFT JOIN previas pr ON pr.post_id = p.id LEFT JOIN previa_imagens pi ON pi.post_id = p.id';
const CAMINHO_DA_IMAGEM = '/api/previa/imagens/';

/** A prévia de um post vindo do banco, com as colunas de COLUNAS_DA_PREVIA. */
export const previaDoPost = (p) =>
  montar(p, {
    titulo: p.previa_titulo,
    descricao: p.previa_descricao,
    imagem: p.previa_imagem && CAMINHO_DA_IMAGEM + p.previa_imagem,
    imagemLargura: p.previa_largura,
    imagemAltura: p.previa_altura,
    repositorio: p.previa_repositorio,
  });

/** Quanto as capas guardadas somam. O tamanho está ao lado de cada uma: a conta não abre as imagens. */
const SOMA_DAS_CAPAS = 'SELECT COALESCE(SUM(octet_length(dados)), 0)::float8 AS bytes FROM previa_imagens';
const TRAVA_DAS_CAPAS = 7_340_022; // uma capa por vez confere o teto e entra: juntas, elas passariam dele

/**
 * Guarda a prévia de um post que está no ar. O FOR UPDATE espera uma remoção em andamento e olha de novo: a prévia de
 * um post que acabou de ser removido não volta para o banco. `falta`: ainda há o que buscar (capa ou arquivos).
 * Devolve false se a capa ficou de fora porque passaria do teto `capasMaxBytes`; o texto é guardado do mesmo jeito.
 */
async function salvarPrevia(db, postId, { titulo, descricao, repositorio, semArquivos }, { imagem, falta, agora, capasMaxBytes }) {
  return transacao(db, async (tx) => {
    const { rows } = await tx.run(
      `INSERT INTO previas (post_id, titulo, descricao, repositorio, tentativas, buscada_em)
       SELECT id, @titulo::text, @descricao::text, @repositorio::text::jsonb, @falta::int, @agora::bigint FROM posts WHERE id = @post AND removido_em IS NULL FOR UPDATE
       ON CONFLICT (post_id) DO UPDATE SET titulo = EXCLUDED.titulo, descricao = EXCLUDED.descricao, buscada_em = EXCLUDED.buscada_em,
         -- Desta vez a lista de arquivos não veio: fica a que já estava.
         repositorio = CASE WHEN @semArquivos::int = 1 THEN EXCLUDED.repositorio || jsonb_build_object('arquivos', COALESCE(previas.repositorio->'arquivos', '[]'::jsonb)) ELSE EXCLUDED.repositorio END,
         tentativas = CASE WHEN @falta::int = 1 THEN previas.tentativas + 1 ELSE 0 END
       RETURNING post_id`,
      { titulo, descricao, repositorio: repositorio ? JSON.stringify(repositorio) : null, falta: falta ? 1 : 0, semArquivos: semArquivos ? 1 : 0, agora, post: postId },
    );
    if (!rows.length || !imagem) return true;
    await tx.get(`SELECT pg_advisory_xact_lock(${TRAVA_DAS_CAPAS})`);
    const { bytes } = await tx.get(`${SOMA_DAS_CAPAS} WHERE post_id <> ?`, [postId]);
    if (bytes + imagem.dados.length > capasMaxBytes) return false;
    await tx.run(
      `INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (post_id) DO UPDATE SET nome = EXCLUDED.nome, dados = EXCLUDED.dados, largura = EXCLUDED.largura, altura = EXCLUDED.altura`,
      [`${randomBytes(16).toString('base64url')}.jpg`, postId, imagem.dados, imagem.largura, imagem.altura],
    );
    return true;
  });
}

/** A busca falhou: conta a tentativa, para não repetir a cada vez que alguém abre o feed. O que já estava guardado fica. */
const contarFalha = (db, postId, agora) =>
  db.run(
    `INSERT INTO previas (post_id, tentativas, buscada_em) SELECT id, 1, ?::bigint FROM posts WHERE id = ? AND removido_em IS NULL FOR UPDATE
     ON CONFLICT (post_id) DO UPDATE SET tentativas = previas.tentativas + 1, buscada_em = EXCLUDED.buscada_em`,
    [agora, postId],
  );

/** Uma capa guardada, pelo nome: { dados } ou undefined. */
export const lerImagem = (db, nome) => db.get('SELECT dados FROM previa_imagens WHERE nome = ?', [nome]);

/**
 * @param {object} opcoes
 * @param {object} opcoes.db
 * @param {() => number} opcoes.agora
 * @param {typeof fetch} [opcoes.buscar] quem faz o pedido. Sem ele nada sai para a internet (testes e desenvolvimento)
 * @param {(rede: string, resultado: string) => void} [opcoes.anotar] recebe a rede e o resultado de cada busca, sem o link
 * @param {(e: Error) => void} [opcoes.aoFalhar] recebe o erro (do banco, por exemplo) de uma busca feita depois da resposta
 */
export function criarPrevias({ db, agora, buscar, anotar = () => {}, aoFalhar = () => {}, ...ajustes }) {
  const c = { ...PADRAO, ...ajustes };
  const guardadas = new Map(); // url -> { achado (null = falhou), ate }
  const andando = new Map(); // url -> promessa
  const pausas = new Map(); // rede -> até quando
  const porMinuto = criarContadorJanela({ janelaMs: MIN, agora });
  const porHora = criarContadorJanela({ janelaMs: HORA, agora });
  const porRede = Object.fromEntries(Object.entries(FONTES).map(([rede, f]) => [rede, criarContadorJanela({ janelaMs: f.limite.janelaMs, agora })]));

  function guardar(url, achado) {
    guardadas.delete(url);
    guardadas.set(url, { achado, ate: agora() + (achado ? c.guardaMs : c.guardaFalhaMs) });
    while (guardadas.size > c.maxGuardadas) guardadas.delete(guardadas.keys().next().value);
  }

  /** undefined = nada guardado; null = a última tentativa falhou há pouco. */
  function guardada(url) {
    const g = guardadas.get(url);
    if (!g) return undefined;
    if (g.ate > agora()) return g.achado;
    guardadas.delete(url);
    return undefined;
  }

  /** Confere os limites e já conta o pedido. Devolve o motivo da recusa, ou null. */
  function semVaga(rede, pessoaId) {
    const doFundo = pessoaId === FUNDO;
    if ((pausas.get(rede) ?? 0) > agora()) return 'pausa';
    if (andando.size >= c.simultaneos) return 'cheio';
    const minuto = porMinuto.reservar(pessoaId, doFundo ? c.filaPorMin : c.porPessoaMin);
    if (minuto.esperaSegundos) return 'limite_pessoa';
    const hora = porHora.reservar(pessoaId, doFundo ? c.filaPorHora : c.porPessoaHora);
    if (hora.esperaSegundos) {
      minuto.desfazer();
      return 'limite_pessoa';
    }
    const { maximo, porPessoa = 0 } = FONTES[rede].limite;
    const naRede = porRede[rede].reservar(`pessoa:${pessoaId}`, doFundo ? Math.floor(maximo / 2) : porPessoa);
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

  /** Devolve o que a rede informou, ou a palavra que diz por que não deu: 'recusou' (a rede ou o nosso limite) ou 'falhou'. */
  async function buscarNaRede(link, endereco) {
    const fonte = FONTES[link.rede];
    const u = new URL(link.url);
    const opcoes = { ...c, buscar };
    const recusou = (e) => e.motivo === 'status_429' || (e.motivo === 'status_403' && fonte.recusaCom403);
    const motivoDe = (e) => (e instanceof Falha ? e.motivo : 'erro');
    try {
      const raiz = fonte.raiz?.(u);
      const [dados, arquivos] = await Promise.all([
        pedirJson(endereco, opcoes),
        // Sem a lista de arquivos o repositório ainda serve: ela é tentada de novo depois.
        raiz && pedirJson(raiz, { ...opcoes, lista: true }).then(primeirosArquivos, (e) => {
          if (recusou(e)) pausas.set(link.rede, agora() + c.pausaMs);
          anotar(link.rede, `arquivos_${motivoDe(e)}`);
          return null;
        }),
      ]);
      const { titulo, descricao, repositorio = null } = fonte.ler(dados);
      const achado = {
        titulo: textoPuro(titulo, TITULO_MAX),
        descricao: textoPuro(descricao, DESCRICAO_MAX),
        repositorio: repositorio && { ...repositorio, arquivos: arquivos ?? [] },
        semArquivos: Boolean(repositorio && !arquivos),
        imagens: fonte.imagens?.(dados, u) ?? [],
      };
      if (!achado.titulo) throw new Falha('vazia');
      guardar(link.url, achado);
      anotar(link.rede, 'ok');
      return achado;
    } catch (e) {
      anotar(link.rede, motivoDe(e));
      if (recusou(e)) {
        pausas.set(link.rede, agora() + c.pausaMs);
        return 'recusou'; // a culpa não é do link: ele não conta como falha
      }
      guardar(link.url, null);
      return 'falhou';
    }
  }

  /** O que a rede informa deste link, do guardado ou de uma busca nova dentro dos limites. Nunca lança erro. */
  async function achar(link, endereco, pessoaId) {
    const pronto = guardada(link.url);
    if (pronto !== undefined) return pronto ?? 'falhou';
    if (andando.has(link.url)) return andando.get(link.url);
    if (!buscar) return 'recusou';
    const recusa = semVaga(link.rede, pessoaId);
    if (recusa) {
      if (pessoaId !== FUNDO) anotar(link.rede, recusa);
      return 'recusou';
    }
    const promessa = buscarNaRede(link, endereco).finally(() => andando.delete(link.url));
    andando.set(link.url, promessa);
    return promessa;
  }

  /** A primeira capa que servir, null se a rede não tem nenhuma, ou undefined se a busca falhou. */
  async function acharImagem(rede, imagens) {
    if (!imagens.length) return null;
    for (const endereco of imagens) {
      try {
        return await pedirImagem(endereco, { ...c, buscar });
      } catch (e) {
        anotar(rede, `imagem_${e instanceof Falha ? e.motivo : 'erro'}`);
      }
    }
    return undefined;
  }

  // Posts cuja prévia é buscada depois da resposta. Quem publicou agora passa na frente.
  const fila = new Map(); // id -> { post, pessoaId }
  const fazendo = new Set();
  let capasACaminho = 0; // cada uma já ocupa o espaço de uma do tamanho máximo, até entrar no banco
  async function completarUm({ post, pessoaId }) {
    const achado = await achar(post, enderecoDaPrevia(post), pessoaId);
    if (achado === 'recusou') return; // nada foi perguntado sobre este post: a próxima visita tenta de novo
    if (achado === 'falhou') return void (await contarFalha(db, post.id, agora()));
    const temCapa = achado.imagens.length > 0;
    if (temCapa) capasACaminho += 1;
    const reservado = capasACaminho * c.maxBytesImagem;
    try {
      // Só baixa a capa que com certeza cabe. Sem espaço, o post fica completo sem ela, e não é tentado de novo.
      const cheio = temCapa && (await db.get(SOMA_DAS_CAPAS)).bytes + reservado > c.capasMaxBytes;
      const imagem = cheio ? null : await acharImagem(post.rede, achado.imagens);
      const coube = await salvarPrevia(db, post.id, achado, { imagem, falta: imagem === undefined || achado.semArquivos, agora: agora(), capasMaxBytes: c.capasMaxBytes });
      if (cheio || !coube) anotar(post.rede, 'imagem_sem_espaco');
    } finally {
      if (temCapa) capasACaminho -= 1;
    }
  }
  function andarFila() {
    while (fazendo.size < c.filaSimultaneos && fila.size) {
      const [id, item] = fila.entries().next().value;
      fila.delete(id);
      fazendo.add(id);
      completarUm(item)
        .catch(aoFalhar)
        .finally(() => {
          fazendo.delete(id);
          andarFila();
        });
    }
  }

  /** Falta buscar a prévia deste post, ou já passou da hora de buscar de novo? */
  function precisa(p) {
    const buscadaEm = p.previa_buscada_em ?? null;
    if (buscadaEm === null) return enderecoDaPrevia(p) !== null;
    const passou = agora() - Number(buscadaEm);
    const n = p.previa_tentativas;
    if (n > 0) return n < c.tentativasMax && passou >= c.tentarDeNovoMs * 4 ** (n - 1);
    return Boolean(p.previa_repositorio) && passou >= c.repositorioMs;
  }

  return {
    /**
     * A prévia de um link já conferido por analisarLink, pedida por uma pessoa que está escrevendo o post. Nunca lança erro.
     * Rede sem busca: só o domínio do site. Não deu para buscar: null. A capa só vem depois de publicar.
     */
    async obter(link, pessoaId) {
      const endereco = enderecoDaPrevia(link);
      if (!endereco) return montar(link);
      const achado = await achar(link, endereco, pessoaId);
      return typeof achado === 'string' ? null : montar(link, achado);
    },
    /** Põe no post recém-publicado o que o servidor já sabe do link e busca o resto depois da resposta. */
    async aoPublicar(post) {
      if (!buscar || !enderecoDaPrevia(post)) return;
      const pronto = guardada(post.url);
      if (pronto === null) return; // falhou há menos de um minuto
      const falta = !pronto || pronto.imagens.length > 0 || pronto.semArquivos;
      if (pronto) await salvarPrevia(db, post.id, pronto, { falta, agora: agora() });
      if (!falta) return;
      const outros = [...fila];
      fila.clear();
      fila.set(post.id, { post, pessoaId: post.usuario_id });
      for (const [id, item] of outros) fila.set(id, item);
      setImmediate(andarFila);
    },
    /** Posts que alguém está vendo: põe na fila os que estão sem prévia. Não espera nada. */
    atualizar(posts) {
      if (!buscar) return;
      for (const p of posts) {
        if (fila.size >= c.filaMax) break;
        if (p.removido_em || fila.has(p.id) || fazendo.has(p.id) || !precisa(p)) continue;
        fila.set(p.id, { post: { id: p.id, url: p.url, rede: p.rede }, pessoaId: FUNDO });
      }
      setImmediate(andarFila);
    },
    limpar: () => guardadas.clear(),
  };
}

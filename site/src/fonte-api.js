// Modo api (VITE_FONTE=api): liga as telas ao backend do EngajaDev. Carregado só nesse modo (main.jsx), antes da
// primeira tela: busca a sessão e o que as telas leem de dados.js, troca o conteúdo daquelas estruturas pelo que o
// servidor devolveu (as telas continuam lendo de lá) e preenche `servidor` com as ações que vão ao backend.
// Regra da casa: o que o backend não manda não é inventado. Fica vazio ou a tela esconde a parte.
import { api, conferirEnvio, enviarConferindo, ouvirContaTrocada, ouvirSessaoVencida } from './api.js';
import { matchPath } from 'react-router-dom';
import { servidor } from './fonte.js';
import { COM_CONTA } from './rotas-telas.js';
import { apagarRascunhos, contaConectada, esquecerConta, guardarVolta, lembrarConta, recuperarTextos, rotaDeVolta, saiuEmOutraAba, vigiarOutrasAbas } from './sessao.js';
import { apagarComentario, comentarioSemResposta, guardarComentario, limparComentarios, limparTentativas } from './tentativas.js';
import {
  EU, PESSOAS, PLATAFORMAS, POSTS, COMENTARIOS, RANKING, FORA_DA_LISTA, PONTOS_SEMANA, PREMIOS, RESGATES,
  AGORA, EXTRATO, NOTIFICACOES, REGRAS, DESTAQUE, RANKING_GERAL, PONTOS_GERAL, USUARIOS_EM_USO, comTetos, diaCurto, iniciaisDe, plural,
} from './dados.js';

// Redes que o backend reconhece (backend/src/redes.js); o que não for nenhuma delas é "outra".
Object.assign(PLATAFORMAS, {
  youtube: { nome: 'YouTube' },
  medium: { nome: 'Medium' },
  github: { nome: 'GitHub' },
  tabnews: { nome: 'TabNews' },
  outra: { nome: 'Link', nomeLongo: 'Blog ou site' },
});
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
// As redes em que o servidor busca a prévia: as mesmas de FONTES, em backend/src/previa-fontes.js (os testes comparam). Nas outras nem se pergunta.
// true: a rede tem imagem, que o servidor só baixa depois de publicar.
const COM_PREVIA = { youtube: true, devto: true, github: false, tabnews: false };
const PUBLICAS = ['/', '/entrar', '/cadastro', '/termos', '/privacidade', '/esqueci-senha', '/redefinir-senha', '/confirmar-email'];

// ---------- Formatos ----------

// O link dentro do que foi colado: o mesmo de acharLink, em backend/src/redes.js (os testes comparam os dois), e mais o link
// sem http(s) no meio do texto ("veja linkedin.com/posts/ana").
function acharLink(bruto) {
  const texto = String(bruto ?? '').trim();
  if (/^https?:\/\/\w\S*$/i.test(texto)) return texto; // só o link: nada a tirar (o ! de /wiki/Yahoo! faz parte dele)
  let link = texto.match(/https?:\/\/[^\s<>"“”«»]+/i)?.[0];
  if (!link && /\s/.test(texto)) link = texto.match(/(?:^|[\s(])((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?\/[^\s<>"“”«»]+)/i)?.[1];
  if (!link) return texto;
  for (;;) {
    const fim = link.at(-1);
    const sobra = /[.,;:!?…'’*]/.test(fim) || (fim === ')' && !link.includes('(')) || (fim === ']' && !link.includes('['));
    if (!sobra) return link;
    link = link.slice(0, -1);
  }
}
// Link como a pessoa colou: sem http(s) ganha https:// (o backend exige o esquema).
const comEsquema = (texto) => {
  const t = acharLink(texto);
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
};
const semEsquema = (url) => String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');

const doisDigitos = (n) => String(n).padStart(2, '0');
const horaDe = (ms) => {
  const d = new Date(ms);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
};
const inicioDoDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
// Quantos dias de calendário antes de AGORA (0 = hoje).
const diasAtras = (ms) => Math.round((inicioDoDia(AGORA) - inicioDoDia(new Date(ms))) / 86400000);

// "agora", "há 5 min", "há 2 h", "ontem", "há 3 dias", "há 2 semanas": os mesmos textos dos dados de exemplo
// (idadeMin, em dados.js, sabe ler). Do 2º dia em diante vai junto a hora do post.
function quandoPost(ms) {
  const min = Math.max(0, Math.floor((AGORA.getTime() - ms) / 60000));
  if (min < 1) return { quando: 'agora' };
  if (min < 60) return { quando: `há ${min} min` };
  if (min < 1440) return { quando: `há ${Math.floor(min / 60)} h` };
  const dias = Math.max(1, diasAtras(ms));
  const hora = horaDe(ms);
  if (dias === 1) return { quando: 'ontem', hora };
  if (dias < 14) return { quando: `há ${dias} dias`, hora };
  const semanas = Math.floor(dias / 7);
  return { quando: semanas === 1 ? 'há 1 semana' : `há ${semanas} semanas`, hora };
}
// Comentário: "há 5 min", "ontem, 18:20", "sex, 09:40", "6 dez".
function quandoComentario(ms) {
  const { quando } = quandoPost(ms);
  if (!quando.startsWith('há') || quando.endsWith('min') || quando.endsWith(' h') || quando === 'agora') return quando === 'ontem' ? `ontem, ${horaDe(ms)}` : quando;
  const dias = diasAtras(ms);
  const [semana, data] = diaCurto(dias).split(', ');
  return dias < 7 ? `${semana}, ${horaDe(ms)}` : data;
}
const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const desdeDe = (ms) => {
  const d = new Date(ms);
  return `${MESES[d.getMonth()]} ${d.getFullYear()}`;
};

// A aba fica aberta por horas: a cada resposta do servidor o relógio volta a ser o de agora, e o "há 5 min" dos posts que já
// estavam na tela é refeito junto.
function acertarRelogio() {
  AGORA.setTime(Date.now());
  for (const p of POSTS) if (p.criadoEm) Object.assign(p, { hora: undefined }, quandoPost(p.criadoEm));
}

// Pessoa como as telas esperam: iniciais e uma das 6 cores de avatar (sempre a mesma para o mesmo @).
const iniciais = (nome) => iniciaisDe(nome) || '?';
const corDe = (usuario) => ([...String(usuario)].reduce((s, c) => s + c.charCodeAt(0), 0) % 6) + 1;
const ehEu = (usuario) => !!EU.usuario && usuario === EU.usuario;

// Garante a pessoa em PESSOAS (sem apagar o que já se sabe dela). Para você, os dados ficam em EU.
// foto e fotoGrande: undefined = esta resposta não fala da foto (API anterior); null = sem foto.
function garantirPessoa({ usuario, nome, foto, fotoGrande }) {
  const fotos = foto === undefined ? {} : { foto, fotoGrande: fotoGrande ?? null };
  if (ehEu(usuario)) return Object.assign(EU, fotos);
  const p = PESSOAS[usuario] || (PESSOAS[usuario] = { usuario, engajador: null, criador: null });
  Object.assign(p, { nome, iniciais: iniciais(nome), cor: corDe(usuario), ...fotos });
  return p;
}

function rotuloRede(url) {
  try {
    const host = new URL(comEsquema(url)).hostname.toLowerCase().replace(/\.$/, '');
    return REDES.find(([, re]) => re.test(host))?.[0] ?? 'outra';
  } catch {
    return 'outra';
  }
}

// Post do backend (postPublico) → post das telas; entra em POSTS (ou atualiza o que já estava lá).
function guardarPost(b) {
  garantirPessoa(b.autor);
  const post = {
    id: String(b.id),
    autor: b.autor.usuario,
    plataforma: PLATAFORMAS[b.rede] ? b.rede : 'outra',
    ...quandoPost(b.criadoEm),
    titulo: b.titulo,
    resumo: b.descricao || '',
    previa: b.previa ?? null, // o que o servidor leu do link (backend/README.md)
    url: semEsquema(b.url),
    curtidas: b.curtidas,
    comentarios: b.comentarios,
    curtiu: !!b.curtiu,
    comentou: !!b.comentou,
    pontosGerados: b.pontosGerados, // só a página do post pede; nas listas não vem
    pontosAoComentar: b.pontosAoComentar, // quanto a pessoa ainda ganha comentando ali; a API anterior não manda
    criadoEm: b.criadoEm,
  };
  const i = POSTS.findIndex((p) => p.id === post.id);
  if (i >= 0) POSTS[i] = post;
  else POSTS.push(post);
  return post;
}
// Depois de guardar posts, a contagem e o coração de cada um voltam a ser os do servidor (estado.jsx ouve isto).
function avisarPosts(lista) {
  servidor.aoCarregarPosts?.(lista);
}
const ordenarPosts = () => POSTS.sort((a, b) => Number(b.id) - Number(a.id));

// Comentário do backend → comentário das telas ('eu' marca os seus, como nos dados de exemplo).
function comentarioDe(c) {
  garantirPessoa(c.autor);
  return { id: String(c.id), autor: ehEu(c.autor.usuario) ? 'eu' : c.autor.usuario, quando: quandoComentario(c.criadoEm), texto: c.texto, pontuou: c.pontuou };
}

// Esvazia uma estrutura sem trocar a referência (as telas já importaram ela).
const esvaziarLista = (l) => l.splice(0, l.length);
const esvaziarObjeto = (o) => Object.keys(o).forEach((k) => delete o[k]);

// ---------- Regras ----------

// A abertura e a página inicial pedem as regras: um pedido só. Se falhar, o próximo tenta de novo.
let regrasPedidas = null;
function carregarRegras() {
  regrasPedidas ||= api('/regras').then(aplicarRegras).catch((e) => {
    regrasPedidas = null;
    throw e;
  });
  return regrasPedidas;
}
function aplicarRegras(r) {
  for (const grupo of ['pontos', 'limites', 'ranking', 'periodo', 'texto']) if (r?.[grupo]) Object.assign(REGRAS[grupo], r[grupo]);
  comTetos(EU.limites);
}
// GET /api/admin/regras devolve uma lista { chave: 'pontos.curtir', valor, min, max, ... }: vira as regras em grupos
// (o mesmo formato de REGRAS) e as faixas por chave.
function regrasDoDetalhe(detalhe) {
  const regras = {};
  const faixas = {};
  for (const d of detalhe) {
    const [grupo, nome] = d.chave.split('.');
    (regras[grupo] ||= {})[nome] = d.valor;
    faixas[d.chave] = [d.min, d.max];
  }
  return { regras, faixas };
}

// ---------- Conta, carteira e extrato ----------

const TEXTO_EXTRATO = {
  curtir: (t) => ({ tipo: 'curtida', texto: t ? `Curtiu “${t}”` : 'Curtiu um post', meta: 'Curtida' }),
  comentar: (t) => ({ tipo: 'comentario', texto: t ? `Comentou em “${t}”` : 'Comentou em um post', meta: 'Comentário' }),
  curtida_recebida: (t) => ({ tipo: 'recebido', icone: 'coracao', texto: t ? `Seu post “${t}” recebeu uma curtida` : 'Seu post recebeu uma curtida', meta: 'Curtida recebida' }),
  comentario_recebido: (t) => ({ tipo: 'recebido', icone: 'comentario', texto: t ? `Seu post “${t}” recebeu um comentário` : 'Seu post recebeu um comentário', meta: 'Comentário recebido' }),
  publicar: (t) => ({ tipo: 'post', texto: t ? `Publicou “${t}”` : 'Publicou um post', meta: 'Post publicado' }),
};
const PAGINA_EXTRATO = 30; // o padrão do backend: com menos que isso, o extrato está inteiro
// O extrato junta tudo o que mexe no saldo, do mais novo ao mais antigo: os lançamentos, os resgates (o cancelado sai e
// volta) e o aviso do post removido pela moderação (o backend não guarda quantos pontos eram: pts null). soCarteira = não é
// atividade da pessoa no Perfil.
function aplicarExtrato({ extrato, resgates, removidos = [] }) {
  const resgate = (id, quando, texto, meta, pts) => ({ id, quando, soCarteira: true, tipo: 'resgate', icone: 'premio', texto, meta, pts });
  const outros = [
    ...resgates.map((r) => resgate(`r${r.id}`, r.criadoEm, `Resgatou ${r.premio.nome}`, 'Resgate', -r.custo)),
    ...resgates.filter((r) => r.status === 'cancelado').map((r) => resgate(`c${r.id}`, r.atualizadoEm, `Resgate de ${r.premio.nome} cancelado`, 'Pontos de volta', r.custo)),
    ...removidos.map((p) => ({ id: `p${p.id}`, quando: p.removidoEm, soCarteira: true, tipo: 'recebido', icone: 'lixeira', texto: `Seu post “${p.titulo}” foi removido pela moderação`, meta: 'Os pontos que ele rendeu saíram do saldo', pts: null })),
  ];
  // Com o extrato cortado, um resgate mais antigo que o último lançamento da lista apareceria fora do lugar.
  servidor.extratoCortado = extrato.length >= PAGINA_EXTRATO;
  const desde = servidor.extratoCortado ? extrato.at(-1).criadoEm : 0;
  servidor.extratoDesde = desde;
  const linhas = [
    ...extrato.map((l) => ({ ...(TEXTO_EXTRATO[l.tipo] || TEXTO_EXTRATO.publicar)(l.post?.titulo), id: l.id, post: l.post ? String(l.post.id) : undefined, quando: l.criadoEm, pts: l.pontos })),
    ...outros.filter((o) => o.quando >= desde),
  ].sort((a, b) => b.quando - a.quando);
  const dias = new Map();
  for (const { quando, ...l } of linhas) {
    const n = Math.max(0, diasAtras(quando));
    const dia = n === 0 ? `Hoje · ${diaCurto(0)}` : n === 1 ? `Ontem · ${diaCurto(1)}` : diaCurto(n);
    if (!dias.has(dia)) dias.set(dia, []);
    dias.get(dia).push({ ...l, meta: `${l.meta} · ${horaDe(quando)}` });
  }
  esvaziarLista(EXTRATO);
  for (const [dia, itens] of dias) EXTRATO.push({ dia, itens, total: itens.reduce((s, i) => s + i.pts, 0) });
}
const STATUS_RESGATE = { pendente: 'Pedido feito', entregue: 'Entregue', cancelado: 'Cancelado' };
function aplicarResgates(resgates) {
  esvaziarLista(RESGATES);
  for (const r of resgates) RESGATES.push({ id: String(r.id), premio: String(r.premio.id), nome: r.premio.nome, pts: r.custo, status: STATUS_RESGATE[r.status] || r.status, chave: r.chave, post: r.post, destaqueAte: r.destaqueAte, criadoEm: r.criadoEm, quando: quandoComentario(r.criadoEm) });
}
// Números da conta: vão para EU e para o estado do site (estado.jsx ouve por aoCarregarConta), venha o pedido de onde vier.
function numerosConta(c) {
  // os posts de hoje são os do limite do servidor (o removido conta). A API anterior não manda: vale a conta do feed.
  const hojePosts = c.hoje.posts ?? POSTS.filter((p) => ehEu(p.autor) && p.criadoEm && diasAtras(p.criadoEm) === 0).length;
  Object.assign(EU, { saldo: c.saldo, semana: c.semana, hoje: c.hoje.engajador + c.hoje.criador, pontos: c.totalGanho, pontosTotais: c.totalGanho });
  Object.assign(EU.limites, { engajador: c.hoje.engajador, criador: c.hoje.criador, posts: hojePosts });
  return { saldo: EU.saldo, semana: EU.semana, hoje: EU.hoje, limites: { engajador: c.hoje.engajador, criador: c.hoje.criador, posts: hojePosts } };
}
// servidor.contaPedidaEm = quando a conta foi buscada pela última vez (0 = falhou): quem volta para a aba não busca à toa.
let pedidosConta = 0;
let contaNaTela = 0;
let numeros;
async function carregarCarteira() {
  pedidosConta += 1;
  const vez = pedidosConta;
  servidor.contaPedidaEm = Date.now();
  let c;
  try {
    c = await api('/carteira');
  } catch (e) {
    servidor.contaPedidaEm = 0;
    throw e;
  }
  if (vez < contaNaTela) return numeros; // resposta atrasada: a tela já tem uma mais nova
  contaNaTela = vez;
  acertarRelogio(); // "Hoje" do extrato e os posts de hoje, depois da meia-noite
  servidor.contaDe = Date.now(); // de quando são os números da tela (estado.jsx troca na virada do dia)
  aplicarExtrato(c);
  aplicarResgates(c.resgates);
  numeros = numerosConta(c);
  servidor.aoCarregarConta?.(numeros);
  return numeros;
}

// ---------- Placar ----------

// Pedidos ao mesmo tempo (a abertura e o pódio da Login) dividem a mesma busca. servidor.placarPronto = já há placar
// de verdade: sem ele, lista vazia quer dizer "não carregou", e não "ninguém pontuou".
let buscandoPlacar = null;
function carregarPlacar() {
  buscandoPlacar ||= buscarPlacar()
    .then(() => {
      servidor.placarPronto = true;
    })
    .finally(() => {
      buscandoPlacar = null;
    });
  return buscandoPlacar;
}
// O Top geral, com os dois papéis já somados pelo servidor. A API anterior recusa tipo=total com 400: enquanto ela não é
// trocada, o placar abre com a soma das duas listas dela.
const topGeral = () =>
  api('/rankings?periodo=geral&tipo=total').catch(async (e) => {
    if (e.status !== 400) throw e;
    const listas = await Promise.all(['engajador', 'criador'].map((t) => api(`/rankings?periodo=geral&tipo=${t}`)));
    const somas = new Map();
    for (const l of listas.flatMap((r) => r.pessoas)) somas.set(l.usuario, { ...l, pontos: l.pontos + (somas.get(l.usuario)?.pontos || 0) });
    return { pessoas: [...somas.values()].sort((a, b) => b.pontos - a.pontos).map((l, i) => ({ ...l, posicao: i + 1 })) };
  });
// voce = a sua linha, que o servidor manda à parte (a API anterior não manda). Só serve a quem ficou fora da lista.
function guardarForaDaLista(tipo, voce, lista, pontos) {
  FORA_DA_LISTA[tipo] = null;
  if (!voce || lista.includes('eu')) return;
  const acima = voce.vizinhos.filter((v) => v.posicao < voce.posicao);
  for (const v of voce.vizinhos) {
    garantirPessoa(v);
    pontos[v.usuario] = v.pontos;
  }
  pontos.eu = voce.pontos;
  const abaixo = voce.vizinhos.slice(acima.length);
  FORA_DA_LISTA[tipo] = { inicio: voce.posicao - 1 - acima.length, ordem: [...acima.map((v) => v.usuario), 'eu', ...abaixo.map((v) => v.usuario)] };
}
async function buscarPlacar() {
  const [se, sc, geral] = await Promise.all([
    api('/rankings?periodo=semana&tipo=engajador'),
    api('/rankings?periodo=semana&tipo=criador'),
    topGeral(),
  ]);
  if (![se, sc, geral].every((r) => Array.isArray(r?.pessoas))) throw new Error('Resposta sem as pessoas do placar.');
  for (const p of Object.values(PESSOAS)) Object.assign(p, { engajador: null, criador: null, topGeral: undefined });
  EU.engajador = null;
  EU.criador = null;
  for (const [tipo, r] of [['engajador', se], ['criador', sc]]) {
    esvaziarLista(RANKING.semana[tipo]);
    esvaziarObjeto(PONTOS_SEMANA[tipo]);
    for (const l of r.pessoas) {
      const quem = ehEu(l.usuario) ? 'eu' : l.usuario;
      garantirPessoa(l)[tipo] = { lugar: l.posicao, pts: l.pontos };
      RANKING.semana[tipo].push(quem);
      PONTOS_SEMANA[tipo][quem] = l.pontos;
    }
    guardarForaDaLista(tipo, r.voce, RANKING.semana[tipo], PONTOS_SEMANA[tipo]);
  }
  EU.lugar = EU.engajador?.lugar;
  // O backend não manda quantas pessoas pontuaram na semana: o placar mostra quantas estão na lista.
  RANKING.pontuaram = undefined;
  // Top geral: os dois papéis somados pelo servidor, já com o mínimo de REGRAS.ranking.limiarTopGeral.
  esvaziarLista(RANKING_GERAL);
  esvaziarObjeto(PONTOS_GERAL);
  for (const l of geral.pessoas) {
    const p = garantirPessoa(l);
    const quem = p === EU ? 'eu' : l.usuario;
    p.topGeral = l.posicao;
    if (p !== EU) p.pontos = l.pontos;
    RANKING_GERAL.push(quem);
    PONTOS_GERAL[quem] = l.pontos;
  }
  if (!RANKING_GERAL.includes('eu')) EU.topGeral = undefined;
  guardarForaDaLista('geral', geral.voce, RANKING_GERAL, PONTOS_GERAL);
}

// ---------- Feed, post e perfil ----------

// Até onde o feed já veio: proximo = o cursor da próxima página (null = acabou); vez = muda quando o feed recarrega (a página
// pedida antes disso não vale mais); pedido = a página que está a caminho.
const paginas = { proximo: null, vez: 0, pedido: null };
// Posts buscados pelo id e em que momento (contador): o feed que já estava a caminho não os apaga.
const buscadosPorId = new Map();
let contador = 0;

async function carregarFeed() {
  contador += 1;
  const inicio = contador;
  // O destaque vem junto, mas falhar nele não derruba o feed: só some o bloco.
  const [r, d] = await Promise.all([api('/posts?limite=50'), api('/posts/destaque').catch(() => ({ falhou: true }))]);
  acertarRelogio();
  const abertos = POSTS.filter((p) => buscadosPorId.get(p.id) > inicio || postsCarregando.has(p.id));
  esvaziarLista(POSTS);
  POSTS.push(...abertos);
  const lista = r.posts.map(guardarPost);
  Object.assign(paginas, { proximo: r.proximo ?? null, vez: paginas.vez + 1, pedido: null });
  // O destaque pode ser mais antigo que os 50 do feed: entra em POSTS do mesmo jeito (a gaveta e o painel o acham).
  const destaque = d.destaque && guardarPost(d.destaque);
  if (destaque && !lista.some((p) => p.id === destaque.id)) lista.push(destaque);
  Object.assign(DESTAQUE, { id: destaque?.id ?? null, motivo: d.destaque?.motivo ?? 'semana', falhou: !!d.falhou });
  ordenarPosts();
  const todos = [...lista, ...abertos.filter((p) => !lista.some((l) => l.id === p.id))];
  EU.curtidos = todos.filter((p) => p.curtiu).map((p) => p.id);
  EU.comentados = todos.filter((p) => p.comentou).map((p) => p.id);
  avisarPosts(lista);
}

// Há posts mais antigos para trazer?
const temMaisPosts = () => paginas.proximo !== null;
// O post já faz parte das páginas trazidas? Um post antigo aberto pelo id, ou vindo de um perfil, também fica em POSTS, mas o
// lugar dele na lista do feed é mais adiante.
const jaNoFeed = (post) => paginas.proximo === null || Number(post.id) >= paginas.proximo;
// Traz a próxima página (50 posts mais antigos) e junta a POSTS. Devolve { novos, temMais }. Dois toques = um pedido só.
function carregarMaisPosts() {
  const { proximo, vez } = paginas;
  if (proximo === null) return Promise.resolve({ novos: 0, temMais: false });
  if (!paginas.pedido) {
    const pedido = api(`/posts?limite=50&antes=${encodeURIComponent(proximo)}`)
      .then((r) => {
        if (vez !== paginas.vez) return { novos: 0, temMais: temMaisPosts() }; // o feed recarregou no meio
        acertarRelogio();
        const tinha = new Set(POSTS.map((p) => p.id));
        const lista = r.posts.map(guardarPost);
        ordenarPosts();
        paginas.proximo = r.proximo ?? null;
        avisarPosts(lista);
        return { novos: lista.filter((p) => !tinha.has(p.id)).length, temMais: temMaisPosts() };
      })
      .finally(() => paginas.pedido === pedido && (paginas.pedido = null));
    paginas.pedido = pedido;
  }
  return paginas.pedido;
}
// O post saiu do ar: sai também do que as telas já tinham guardado.
function esquecerPost(id) {
  const i = POSTS.findIndex((p) => p.id === String(id));
  if (i >= 0) POSTS.splice(i, 1);
  delete COMENTARIOS[id];
  if (DESTAQUE.id === String(id)) DESTAQUE.id = null;
}

const postsCarregando = new Map();
// Uma página dos comentários, dos mais novos para os mais antigos; antes = o cursor (proximo) da página anterior.
async function pedirComentarios(id, antes) {
  const r = await api(`/posts/${encodeURIComponent(id)}/comentarios?limite=20${antes ? `&antes=${encodeURIComponent(antes)}` : ''}`);
  acertarRelogio();
  const comentarios = r.comentarios.map(comentarioDe);
  const ja = (antes && COMENTARIOS[id]) || [];
  COMENTARIOS[id] = [...ja, ...comentarios.filter((c) => !ja.some((x) => x.id === c.id))]; // o perfil lê daqui
  return { comentarios, total: r.total, proximo: r.proximo };
}
// A página do post pede a primeira página de comentários junto com o post; quem mostra os comentários usa esse pedido uma vez.
let adiantada = null;
function carregarComentarios(id, antes) {
  const pronta = !antes && adiantada?.id === id && adiantada.pedido;
  if (!antes) adiantada = null;
  return pronta || pedirComentarios(id, antes);
}
// Busca um post pelo id, esteja ele no feed ou não (post antigo aberto pelo perfil). null = não existe ou saiu do ar.
// soPost = sem adiantar os comentários (no feed, o bloco deles pede quando aparece).
function carregarPost(id, { soPost = false } = {}) {
  if (!postsCarregando.has(id)) {
    if (!soPost) {
      adiantada = { id, pedido: pedirComentarios(id) };
      adiantada.pedido.catch(() => {}); // a falha aparece no bloco dos comentários, não no post
    }
    const p = api(`/posts/${encodeURIComponent(id)}?comentarios=0`)
      .then((r) => {
        acertarRelogio();
        const post = guardarPost(r.post);
        contador += 1;
        buscadosPorId.set(post.id, contador);
        ordenarPosts();
        avisarPosts([post]);
        return post;
      })
      .catch((e) => {
        if (e.status === 404) {
          esquecerPost(id);
          return null;
        }
        throw e;
      })
      .finally(() => setTimeout(() => postsCarregando.delete(id), 0));
    postsCarregando.set(id, p);
  }
  return postsCarregando.get(id);
}

// Quantas vezes a pessoa seguiu ou deixou de seguir (na saída e na volta do pedido). Uma leitura que estava a caminho nesse
// meio-tempo pode ser de antes: o que ela diz sobre seguir não troca o que a tela já mostra.
let mexeuEmSeguir = 0;
let seguirACaminho = 0;
const leituraVale = (desde) => desde === mexeuEmSeguir && !seguirACaminho;
function acertarSeguir(p, dados, desde) {
  if (p.sigo === undefined || leituraVale(desde)) Object.assign(p, dados);
}
// Uma página de quem segue a pessoa (lista = 'seguidores') ou de quem ela segue ('seguindo'); antes = o cursor da página anterior.
async function carregarSeguir(usuario, lista, antes) {
  const desde = mexeuEmSeguir;
  const r = await api(`/usuarios/${encodeURIComponent(usuario)}/${lista}?limite=20${antes ? `&antes=${encodeURIComponent(antes)}` : ''}`);
  for (const x of r.pessoas) acertarSeguir(garantirPessoa(x), { sigo: x.sigo }, desde);
  if (leituraVale(desde)) (ehEu(usuario) ? EU : PESSOAS[usuario])[lista] = r.total;
  return { pessoas: r.pessoas.map((x) => x.usuario), proximo: r.proximo };
}

async function carregarPerfil(usuario) {
  const desde = mexeuEmSeguir;
  let r;
  try {
    r = await api(`/usuarios/${encodeURIComponent(usuario)}`);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  acertarRelogio();
  const u = r.usuario;
  const p = garantirPessoa(u);
  const lugar = (x) => (x ? { lugar: x.posicao, pts: x.pontos } : null);
  Object.assign(p, {
    bio: u.bio || '',
    desde: desdeDe(u.criadoEm),
    posts: r.numeros.posts,
    pontos: r.pontos.total,
    engajador: lugar(r.posicoes.semana.engajador),
    criador: lugar(r.posicoes.semana.criador),
  });
  // Site e API são publicados em tempos diferentes: a API sem esta parte não manda nada disto, e a tela esconde o botão e os números.
  acertarSeguir(p, { sigo: r.sigo, seguidores: r.numeros.seguidores, seguindo: r.numeros.seguindo }, desde);
  if (p === EU) EU.lugar = EU.engajador?.lugar;
  // Posição no Top geral só quando o placar geral já foi carregado (o perfil devolve um lugar por papel).
  const lista = r.posts.map(guardarPost);
  ordenarPosts();
  avisarPosts(lista);
  return p;
}

// ---------- Notificações ----------

// Os avisos que não são de gente, no fim do histórico: tipo do backend (backend/src/notificacoes.js) → a frase e para onde leva.
const AVISOS = {
  resgate: (n) => ({ texto: `Seu pedido “${n.resgate.premio}” foi ${n.resgate.status === 'cancelado' ? 'cancelado e os pontos voltaram' : 'entregue'}`, para: '/premios' }),
  // Leva aos Termos: é lá que está o que não pode.
  post_removido: (n) => ({ texto: `A equipe removeu seu post “${n.post.titulo}”`, para: '/termos' }),
  // Só o resultado: a API não diz de que post ou pessoa era a denúncia.
  denuncia_com_remocao: () => ({ texto: 'Sua denúncia foi analisada. O que você apontou saiu do ar.', para: '/termos' }),
  denuncia_sem_remocao: () => ({ texto: 'Sua denúncia foi analisada. Nada saiu do ar.', para: '/termos' }),
};

// ---------- Histórico (o coração) ----------

// "40 min", "3 h", "2 dias": nos seus posts a hora vem depois do verbo ("comentou 12 min"). Os seguidores levam o "há".
const haQuanto = (ms) => quandoPost(ms).quando;
const quantoTempo = (ms) => haQuanto(ms).replace(/^há /, '');
const usuarioDe = (p) => garantirPessoa(p).usuario;

// GET /api/historico → como a tela espera. Quem segue volta com `sigo`, para seguir de volta dali mesmo.
function historicoDe(r, desde) {
  return {
    seguidores: r.seguidores.map((s) => {
      const p = garantirPessoa(s.quem);
      if (typeof s.sigo === 'boolean') acertarSeguir(p, { sigo: s.sigo }, desde);
      return { quem: p.usuario, quando: haQuanto(s.criadoEm) };
    }),
    posts: r.posts.map((i) => ({
      post: { id: String(i.post.id), titulo: i.post.titulo, plataforma: PLATAFORMAS[i.post.rede] ? i.post.rede : 'outra', url: semEsquema(i.post.url || '') },
      curtidas: i.curtidas && { total: i.curtidas.total, quem: i.curtidas.quem.map(usuarioDe), quando: quantoTempo(i.curtidas.ultimaEm) },
      comentarios: i.comentarios.map((c) => ({ id: c.id, quem: usuarioDe(c.quem), texto: c.texto, quando: quantoTempo(c.criadoEm) })),
    })),
    avisos: r.avisos.filter((n) => AVISOS[n.tipo]).map((n) => ({ id: n.id, ...AVISOS[n.tipo](n), quando: haQuanto(n.criadoEm) })),
    naoLidas: r.naoLidas,
    ate: r.ate,
  };
}
// A API anterior ainda não tem /historico: o mesmo desenho sai da lista do sino (sem o texto dos comentários).
function historicoDoSino({ notificacoes, naoLidas }) {
  const posts = new Map();
  const doPost = (n) => {
    if (!posts.has(n.post.id)) posts.set(n.post.id, { post: n.post, curtidas: null, comentarios: [] });
    return posts.get(n.post.id);
  };
  for (const n of notificacoes) {
    if (n.tipo === 'curtida') doPost(n).curtidas ??= { total: n.pessoas || 1, quem: [n.quem], ultimaEm: n.criadoEm };
    if (n.tipo === 'comentario') doPost(n).comentarios.push({ id: n.id, quem: n.quem, texto: null, criadoEm: n.criadoEm });
  }
  return {
    seguidores: notificacoes.filter((n) => n.tipo === 'seguidor').map((n) => ({ quem: n.quem, criadoEm: n.criadoEm, sigo: n.quem.sigo })),
    posts: [...posts.values()],
    avisos: notificacoes.filter((n) => AVISOS[n.tipo]),
    naoLidas,
    ate: notificacoes[0]?.id ?? null,
  };
}
async function carregarHistorico() {
  const desde = mexeuEmSeguir;
  const semRota = (valor) => (e) => {
    if (e.status !== 404) throw e;
    return valor;
  };
  const r = (await api('/historico').catch(semRota(null))) ?? historicoDoSino(await api('/notificacoes').catch(semRota({ notificacoes: [], naoLidas: 0 })));
  acertarRelogio(); // a aba pode estar aberta há horas: "há 5 min" conta de agora
  return historicoDe(r, desde);
}

// ---------- Ações ----------

// O resgate de uma tentativa, na carteira recém-buscada (null = não foi feito). API anterior à migração 21 não devolve a
// chave: vale o pedido do mesmo prêmio que não existia antes da tentativa.
const resgatesAntes = new Map();
async function procurarResgate(premioId, chave) {
  await carregarCarteira();
  const r = RESGATES.find((x) => (x.chave === undefined ? x.premio === String(premioId) && !resgatesAntes.get(chave)?.has(x.id) : x.chave === chave));
  return r ? { resgate: r, saldo: EU.saldo, conferido: true } : null;
}

// A tela do link que trouxe alguém sem sessão (o post que mandaram): em vez do feed, quem entra ou cria a conta vai para ela.
let telaPedida = null;

Object.assign(servidor, {
  recomecar(rota) {
    servidor.recomecando = true; // é o site que recarrega: ninguém precisa confirmar que quer sair da página
    window.location.assign((rota === '/feed' && telaPedida) || rota);
  },
  // Versão em vigor dos Termos (GET /api/termos): a tela de Termos mostra e, se ela não vier, oferece "Tentar de novo"; o aviso de
  // termos atualizados mostra a frase do erro, e o toque em "Li e aceito" busca de novo antes de aceitar.
  async versaoTermos() {
    const r = await api('/termos');
    if (!r?.versao) throw new Error('Não deu para conferir a versão dos termos. Tente de novo.');
    return r.versao;
  },
  // Devolve a tela para onde ir: a de antes, se a sessão desta conta venceu nesta aba; senão, o feed.
  async entrar(email, senha) {
    const eu = await api('/auth/entrar', { metodo: 'POST', corpo: { email, senha } });
    return rotaDeVolta(eu?.id) || '/feed';
  },
  // aceitouTermos: a caixa "Li e aceito" da etapa 1. O backend guarda a versão aceita e quando.
  // "Já existe uma conta com este e-mail" pode ser a que este cadastro acabou de criar: a resposta de uma tentativa se perdeu, ou
  // o navegador reenviou sozinho e a que chegou é a do segundo pedido. A recusa só vale se não der para entrar nela.
  async cadastrar({ nome, usuario, email, senha, aceitouTermos }) {
    const eu = await api('/auth/cadastro', { metodo: 'POST', corpo: { nome, usuario, email, senha, aceitouTermos } }).catch(async (e) => {
      if (ficouSemResposta(e)) {
        duvidarDoCadastro(email);
        throw e;
      }
      const criada = cadastroIncerto === email || e.campo === 'email' ? await contaCriada({ usuario, email, senha }) : null;
      if (!criada) throw e;
      return criada;
    });
    cadastroIncerto = null;
    aplicarEu(eu);
    return eu;
  },
  // Pede o link de senha nova. Devolve a frase do servidor (a mesma com ou sem conta).
  async esqueciSenha(email) {
    return (await api('/auth/esqueci-senha', { metodo: 'POST', corpo: { email } })).mensagem;
  },
  async redefinirSenha(token, senhaNova) {
    await api('/auth/redefinir-senha', { metodo: 'POST', corpo: { token, senhaNova } });
    await conferirSessao();
  },
  // Só sai da tela depois que o servidor encerrou a sessão. Se ele não respondeu, avisa: a conta continua aberta aqui.
  // Quem chama não precisa tratar a falha (devolve false). Cliques repetidos esperam o mesmo pedido.
  sair() {
    saida ||= api('/auth/sair', { metodo: 'POST' }).then(
      () => {
        esquecerConta();
        limparTentativas();
        servidor.recomecar('/entrar');
        return true;
      },
      (e) => {
        saida = null;
        const texto = e.status ? 'Não deu para sair agora. Sua conta continua aberta neste aparelho.' : 'Não deu para sair: a conexão falhou. Sua conta continua aberta neste aparelho.';
        servidor.avisar?.(texto, null, { erro: true, acao: { rotulo: 'Tentar de novo', descricao: 'sair', onClick: () => servidor.sair() } });
        return false;
      },
    );
    return saida;
  },
  conta: carregarCarteira,
  // Só para a API anterior, que não manda pontosAoComentar: quantos comentários da pessoa já pontuaram neste post, contando o que ela
  // apagou (os pontos ficam no extrato). null = não dá para saber: a conta não chegou, ou o extrato não vai até a data do post. O que a
  // moderação removeu não aparece no extrato.
  comentariosPontuados({ id, criadoEm }) {
    if (servidor.extratoDesde === undefined || (servidor.extratoDesde && !(servidor.extratoDesde < criadoEm))) return null;
    return EXTRATO.flatMap((d) => d.itens).filter((i) => i.tipo === 'comentario' && i.post === id).length;
  },
  // Minha conta: perfil, senha e aparelhos conectados (backend/src/rotas/auth.js)
  async salvarPerfil({ nome, bio }) {
    const eu = await api('/auth/perfil', { metodo: 'PUT', corpo: { nome, bio } });
    aplicarEu(eu);
    return eu;
  },
  // Trocar a senha derruba a sessão desta tela e abre outra, que vem na resposta. Se ela se perde e a sessão caiu, a pessoa entra
  // de novo, com o Entrar explicando: a senha digitada não fica guardada, e a tela não entra sozinha com ela.
  async trocarSenha({ senhaAtual, senhaNova }) {
    trocaIncerta = true; // antes de enviar: se o navegador reenviar sozinho, o segundo pedido já encontra a sessão caída
    try {
      const r = await api('/auth/senha', { metodo: 'PUT', corpo: { senhaAtual, senhaNova } });
      trocaIncerta = false;
      return { encerradas: r.outrasSessoesEncerradas || 0 };
    } catch (e) {
      if (e.aceito || !ficouSemResposta(e)) trocaIncerta = false;
      if (e.aceito) return { encerradas: 0 }; // trocou, e a sessão nova veio no começo da resposta; a contagem se perdeu
      if (!trocaIncerta) throw e;
      const { eu, semResposta } = await buscarSessao();
      if (eu) trocaIncerta = false; // a sessão ainda é a de antes: nada foi trocado
      else if (!semResposta && (await sessaoVencida())) return new Promise(() => {}); // a página vai ser trocada
      throw e;
    }
  },
  // Trocar o e-mail (backend/src/rotas/auth.js): pede o link ao e-mail novo e o confirma pelo link. Telas: Conta.jsx e ConfirmarEmail.jsx.
  async mudarEmail({ senhaAtual, emailNovo }) {
    const r = await api('/auth/mudar-email', { metodo: 'POST', corpo: { senhaAtual, emailNovo } });
    EU.emailPendente = r?.emailNovo || emailNovo;
    return { emailNovo: EU.emailPendente };
  },
  async confirmarEmail({ token }) {
    const r = await api('/auth/confirmar-email', { metodo: 'POST', corpo: { token } });
    // Só mexe na sessão aberta se o link é dela (o link pode ser aberto num navegador com outra conta conectada).
    if (r?.email && EU.emailPendente === r.email) {
      EU.email = r.email;
      EU.emailPendente = null;
    }
    await conferirSessao();
    return { email: r?.email || '' };
  },
  // Aceite dos termos: vai a versão que a tela leu.
  async aceitarTermos(versao) {
    aplicarEu(await api('/auth/termos', { metodo: 'POST', corpo: { versao } }));
  },
  async cancelarTrocaEmail() {
    await api('/auth/cancelar-email', { metodo: 'POST' });
    EU.emailPendente = null;
  },
  // Excluir a própria conta (DELETE /api/conta, confirmada com a senha). O servidor apaga os dados pessoais e derruba as sessões.
  // Se a resposta se perde, ou o navegador reenvia sozinho e o segundo pedido encontra a sessão caída, o perfil que não existe
  // mais diz que a conta já foi excluída.
  async excluirConta({ senha }) {
    if (!(await conferirExclusao())) {
      exclusaoIncerta = true;
      try {
        await api('/conta', { metodo: 'DELETE', corpo: { senha } });
      } catch (e) {
        if (!ficouSemResposta(e)) exclusaoIncerta = false;
        if (!(await conferirExclusao())) throw e;
      }
    }
    contaExcluida();
  },
  // Cópia dos próprios dados (POST /api/conta/copia, confirmada com a senha): { blob, nome } do arquivo JSON.
  async baixarCopia({ senha }) {
    return api('/conta/copia', { metodo: 'POST', corpo: { senha }, arquivo: true });
  },
  async aparelhos() {
    const r = await api('/auth/sessoes');
    return { outras: r?.outras || 0 };
  },
  async sairDosOutros() {
    const r = await api('/auth/sair-dos-outros', { metodo: 'POST' });
    return { encerradas: r?.encerradas || 0 };
  },
  acertarRelogio,
  carregarHistorico,
  async contarNaoLidas() {
    return (await api('/notificacoes/nao-lidas', { quieto: true })).naoLidas;
  },
  // Devolve quantas sobraram. ate = a mais nova que o histórico mostrou: o que chegou depois continua sem ler.
  async marcarNotificacoesLidas(ate) {
    return (await api('/notificacoes/lidas', { metodo: 'POST', corpo: { ate } })).naoLidas;
  },
  carregarCarteira,
  carregarPlacar,
  carregarRegras,
  carregarFeed,
  carregarMaisPosts,
  temMaisPosts,
  jaNoFeed,
  carregarPost,
  carregarComentarios,
  carregarPerfil,
  carregarSeguir,
  async seguir(usuario, marcar) {
    mexeuEmSeguir += 1;
    seguirACaminho += 1;
    try {
      return await api(`/usuarios/${encodeURIComponent(usuario)}/seguir`, { metodo: marcar ? 'POST' : 'DELETE' });
    } finally {
      mexeuEmSeguir += 1;
      seguirACaminho -= 1;
    }
  },
  async carregarPremios() {
    await Promise.all([carregarCatalogo(), carregarCarteira()]);
  },
  carregarCatalogo,
  async curtir(id, marcar) {
    const r = await api(`/posts/${encodeURIComponent(id)}/curtida`, { metodo: marcar ? 'POST' : 'DELETE' });
    const post = guardarPost(r.post);
    return { curtidas: post.curtidas, pontosGerados: post.pontosGerados, pontos: { pts: r.pontos?.engajador || 0, motivo: r.pontos?.motivo } };
  },
  // Enquanto não chega uma resposta inteira, o mesmo comentário de novo diz ao servidor há quanto tempo ele vem tentando
  // (repetindoHa): se já foi gravado, volta o que está lá, e não outro igual. Vale para a resposta que se perdeu, para a página
  // recarregada no meio e para a espera entre comentários (429): o navegador pode ter reenviado sozinho, e o 429 ser do segundo.
  async comentar(id, texto) {
    const desde = comentarioSemResposta(id, texto);
    guardarComentario(id, texto, desde ?? Date.now());
    let r;
    try {
      r = await api(`/posts/${encodeURIComponent(id)}/comentarios`, { metodo: 'POST', corpo: { texto, repetindoHa: desde && Date.now() - desde } });
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) apagarComentario(id, texto); // recusado de vez: nada foi gravado
      throw e;
    }
    const novo = comentarioDe(r.comentario);
    apagarComentario(id, texto); // só com a resposta inteira na mão
    // Repetido que já estava na página de comentários: a contagem da tela já o tem.
    r.jaContado = (COMENTARIOS[id] || []).some((c) => c.id === novo.id);
    const post = POSTS.find((p) => p.id === String(id));
    if (post) post.pontosAoComentar = r.pontosAoComentar;
    COMENTARIOS[id] = [novo, ...(COMENTARIOS[id] || []).filter((c) => c.id !== novo.id)];
    return r;
  },
  async postar({ url, titulo, descricao }) {
    const r = await api('/posts', { metodo: 'POST', corpo: { url: comEsquema(url), titulo, descricao } });
    const post = guardarPost(r.post);
    ordenarPosts();
    avisarPosts([post]);
    return { post, pontos: r.pontos, repetido: !!r.repetido };
  },
  async editarPost(id, { titulo, descricao }) {
    const post = guardarPost((await api(`/posts/${encodeURIComponent(id)}`, { metodo: 'PUT', corpo: { titulo, descricao } })).post);
    ordenarPosts();
    avisarPosts([post]);
    return post;
  },
  // O post volta com a contagem e o "você comentou" já sem o comentário.
  async apagarComentario(postId, id) {
    const r = await api(`/posts/${encodeURIComponent(postId)}/comentarios/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
    COMENTARIOS[postId] = (COMENTARIOS[postId] || []).filter((c) => c.id !== id);
    avisarPosts([guardarPost(r.post)]);
  },
  // Moderação no post, no comentário e no perfil (backend/src/rotas/denuncias.js e posts.js)
  async motivosDenuncia(de) {
    return (await api(`/denuncias/motivos${de ? `?de=${de}` : ''}`)).motivos;
  },
  async denunciar(id, corpo, comentarioId) {
    await api(`/posts/${encodeURIComponent(id)}${comentarioId ? `/comentarios/${encodeURIComponent(comentarioId)}` : ''}/denuncias`, { metodo: 'POST', corpo });
  },
  async denunciarPerfil(usuario, corpo) {
    await api(`/usuarios/${encodeURIComponent(usuario)}/denuncias`, { metodo: 'POST', corpo });
  },
  async removerPost(id) {
    await api(`/posts/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
  },
  // Os posts que a pessoa pode pôr em destaque: os dela que estão no ar (o perfil traz os 50 mais novos). destaqueAte = já
  // está em destaque até lá, e o backend recusa de novo (resgatar(), em backend/src/premios.js).
  async meusPosts() {
    const [perfil, carteira] = await Promise.all([api(`/usuarios/${encodeURIComponent(EU.usuario)}`), api('/carteira')]);
    const prazos = new Map(carteira.resgates.filter((r) => r.post && r.status !== 'cancelado' && r.destaqueAte > Date.now()).map((r) => [r.post.id, r.destaqueAte]));
    return { posts: perfil.posts.map((p) => ({ id: String(p.id), titulo: p.titulo, destaqueAte: prazos.get(p.id) || null })), total: perfil.numeros.posts };
  },
  // postId só no prêmio de destaque. custo = o preço que a pessoa viu: se mudou, o servidor recusa. chave = o nome desta
  // tentativa: repetir com a mesma chave devolve o resgate já feito, sem cobrar de novo.
  async resgatar(premioId, { postId, custo, chave }) {
    if (!resgatesAntes.has(chave)) resgatesAntes.set(chave, new Set(RESGATES.map((x) => x.id)));
    const corpo = { custo, chave, ...(postId ? { postId: Number(postId) } : {}) };
    const enviar = () => api(`/premios/${encodeURIComponent(premioId)}/resgatar`, { metodo: 'POST', corpo }).then((r) => r?.resgate && r);
    const r = await enviarConferindo(enviar, () => procurarResgate(premioId, chave)).catch(async (e) => {
      // recusado (o saldo não cobre, por exemplo): o saldo que estava na tela era antigo. Sem resposta, conferir já buscou.
      if (e.status && e.status < 500) await carregarCarteira().catch(() => {});
      throw e;
    });
    const catalogo = carregarCatalogo().catch(() => {}); // pode ter sido o último do estoque
    if (!r.conferido) {
      await carregarCarteira().catch(() => {
        EU.saldo = r.saldo;
        servidor.aoCarregarConta?.({ saldo: r.saldo });
      });
    }
    await catalogo;
    return r;
  },
  acharLink,
  // O que a rede informa do link, para o Postar: { titulo, descricao, repositorio... }, ou null se não deu para buscar.
  temPrevia: (rede) => rede in COM_PREVIA,
  imagemDepois: (rede) => COM_PREVIA[rede] === true,
  previaDoLink: async (url) => (await api('/previa', { metodo: 'POST', corpo: { url: comEsquema(url) }, quieto: true })).previa,
  conferirResgate: (premioId, chave, causa) => conferirEnvio(() => procurarResgate(premioId, chave), causa),
  redeDoLink(texto) {
    const t = String(texto || '').trim();
    if (!t) return null;
    try {
      const u = new URL(comEsquema(t));
      if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !u.hostname.includes('.') || u.username || u.password) return null;
    } catch {
      return null;
    }
    const id = rotuloRede(t);
    return { id, ...PLATAFORMAS[id] };
  },
  async regrasAdmin() {
    const r = await api('/admin/regras');
    return regrasDoDetalhe(r.regras);
  },
  async salvarRegrasAdmin(corpo) {
    const r = await api('/admin/regras', { metodo: 'PUT', corpo });
    const { regras } = regrasDoDetalhe(r.regras);
    aplicarRegras(regras);
    return regras;
  },
});

// ---------- Início ----------

function aplicarEu(eu) {
  lembrarConta(eu.id);
  Object.assign(EU, {
    id: eu.id,
    usuario: eu.usuario,
    nome: eu.nome,
    iniciais: iniciais(eu.nome),
    bio: eu.bio || '',
    email: eu.email || '',
    emailPendente: eu.emailPendente || null,
    // Aceitou uma versão antiga dos termos (ou nenhuma): a moldura mostra o aviso para aceitar a atual.
    termosPendente: Boolean(eu.termos?.pendente),
    desde: desdeDe(eu.criadoEm),
    admin: !!eu.admin,
    foto: eu.foto ?? null,
    fotoGrande: eu.fotoGrande ?? null,
  });
}

async function carregarCatalogo() {
  aplicarPremios((await api('/premios')).premios);
}
function aplicarPremios(premios) {
  esvaziarLista(PREMIOS);
  for (const p of premios) {
    if (p.ativo === false) continue;
    PREMIOS.push({
      id: String(p.id),
      tipo: p.tipo === 'destaque' ? 'Destaques' : 'Brindes',
      nome: p.nome,
      descricao: p.descricao || '',
      pts: p.custo,
      icone: p.tipo === 'destaque' ? 'raio' : 'premio',
      ...(p.estoque === 0 ? { selo: 'Esgotado' } : {}),
    });
  }
}

// Tira os dados de exemplo: no modo api nada do que aparece é inventado. saldo null = ainda não chegou (não é 0).
function limparExemplo() {
  esvaziarLista(POSTS);
  esvaziarObjeto(PESSOAS);
  esvaziarObjeto(COMENTARIOS);
  esvaziarLista(PREMIOS);
  esvaziarLista(NOTIFICACOES); // as de verdade são buscadas quando o sino ou a tela abre
  esvaziarLista(RANKING_GERAL);
  esvaziarObjeto(PONTOS_GERAL);
  esvaziarLista(USUARIOS_EM_USO); // quem diz se o @ está em uso é o servidor
  for (const tipo of ['engajador', 'criador']) {
    esvaziarLista(RANKING.semana[tipo]);
    esvaziarObjeto(PONTOS_SEMANA[tipo]);
  }
  RANKING.pontuaram = undefined;
  limparConta();
}
function limparConta() {
  esvaziarLista(RESGATES);
  esvaziarLista(EXTRATO);
  servidor.extratoDesde = undefined;
  Object.assign(FORA_DA_LISTA, { engajador: null, criador: null, geral: null });
  for (const k of ['id', 'email', 'emailPendente', 'admin', 'cidade', 'stack', 'lugar', 'topGeral', 'engajador', 'criador']) delete EU[k];
  Object.assign(EU, { usuario: '', nome: '', iniciais: '', bio: '', saldo: null, semana: 0, criadorSemana: 0, hoje: 0, posts: 0, pontos: 0, pontosTotais: 0, curtidos: [] });
  Object.assign(EU.limites, { engajador: 0, criador: 0, posts: 0 });
}

// Quem está na sessão. semResposta = o servidor não respondeu, ou respondeu algo que não é a conta (ex.: página de erro do proxy).
async function buscarSessao() {
  try {
    const eu = await api('/auth/eu');
    return eu?.usuario ? { eu } : { eu: null, semResposta: true };
  } catch (e) {
    if (e.status === 401) return { eu: null };
    servidor.falhaInicial = e;
    return { eu: null, semResposta: true };
  }
}

// ---------- Envio que mexe na própria conta e ficou sem resposta ----------
// O servidor pode ter feito tudo, e a sessão desta tela já não valer. Aqui só fica a dúvida, nunca a senha.

const ficouSemResposta = (e) => !e.status || e.status >= 500;
let trocaIncerta = false; // a troca de senha
let exclusaoIncerta = false;
let cadastroIncerto = null; // o e-mail do cadastro
let esquecerCadastro;
const CADASTRO_INCERTO_MS = 2 * 60_000;
function duvidarDoCadastro(email) {
  clearTimeout(esquecerCadastro);
  cadastroIncerto = email;
  esquecerCadastro = setTimeout(() => (cadastroIncerto = null), CADASTRO_INCERTO_MS);
}

/**
 * A conta que este cadastro criou, ou null: entra com o e-mail e a senha que a pessoa acabou de enviar no formulário. Se ela já
 * tinha outra conta com os dois, sai dela.
 */
async function contaCriada({ usuario, email, senha }) {
  const desteCadastro = cadastroIncerto === email;
  cadastroIncerto = null;
  const eu = await api('/auth/entrar', { metodo: 'POST', corpo: { email, senha } }).catch(() => null);
  if (!eu || desteCadastro || eu.usuario.toLowerCase() === usuario.toLowerCase()) return eu;
  await api('/auth/sair', { metodo: 'POST' }).catch(() => {});
  return null;
}
/**
 * A exclusão sem resposta aconteceu? Só com a certeza: a sessão desta tela caiu e o perfil da pessoa, que é público, não existe
 * mais. Quem diz é o nosso servidor: com ele fora do ar, a hospedagem também responde 404.
 */
async function conferirExclusao() {
  if (!exclusaoIncerta || saiuEmOutraAba()) return false;
  const { eu, semResposta } = await buscarSessao();
  if (eu || semResposta) return false;
  try {
    await api(`/usuarios/${encodeURIComponent(EU.usuario)}`);
    return false;
  } catch (e) {
    return e.status === 404 && Boolean(e.dados?.erro);
  }
}
function contaExcluida() {
  exclusaoIncerta = false;
  indoAoEntrar = true;
  esquecerConta();
  limparTentativas();
  servidor.recomecar('/entrar?conta=excluida');
}

// ---------- Fim da sessão ----------

let saida = null; // o pedido de Sair em andamento (ou que já deu certo)
let indoAoEntrar = false;

// Criar a senha nova e confirmar o e-mail encerram as sessões da conta, mas quem abriu o link pode estar em outra: pergunta ao
// servidor, para o Entrar não mandar ao feed uma pessoa que já não está conectada.
async function conferirSessao() {
  if (!EU.usuario) return;
  const { eu, semResposta } = await buscarSessao();
  if (eu || semResposta) return;
  esquecerConta();
  limparConta();
}

/**
 * O servidor respondeu 401 a quem estava na conta. Confere antes de sair da tela: se a sessão ainda vale, ou se ele não
 * respondeu, devolve false e a tela mostra o erro dela (assim não há como ficar indo e voltando do Entrar).
 */
async function sessaoVencida() {
  if (saida && (await saida)) return true; // foi a própria pessoa que saiu
  if (indoAoEntrar) return true;
  if (!EU.usuario) return false;
  const { eu, semResposta } = await buscarSessao();
  if (eu || semResposta) return false;
  if (await conferirExclusao()) {
    contaExcluida();
    return true;
  }
  if (!indoAoEntrar) {
    indoAoEntrar = true;
    const saiu = saiuEmOutraAba();
    if (saiu) limparComentarios();
    else guardarVolta(EU.id, window.location.pathname + window.location.search);
    servidor.recomecar(saiu ? '/entrar' : trocaIncerta ? '/entrar?sessao=senha' : '/entrar?sessao=vencida');
  }
  return true;
}

// Outra aba entrou com outra conta: esta recomeça já na conta nova, sem levar o que a anterior escrevia.
function contaTrocada() {
  if (indoAoEntrar || saida) return;
  indoAoEntrar = true;
  apagarRascunhos();
  limparComentarios();
  servidor.recomecar('/feed');
}

// Voltar do navegador: ele pode mostrar a página de antes do jeito que estava, sem carregar de novo. Por isso ela é guardada
// escondida, e só reaparece se a conta dela ainda é a conectada neste navegador; depois confere com o servidor.
const esconderPagina = (sim) => {
  const raiz = document.getElementById('raiz');
  if (raiz) raiz.style.visibility = sim ? 'hidden' : '';
};
function vigiarVoltar() {
  window.addEventListener('pagehide', (e) => {
    if (e.persisted && EU.usuario) esconderPagina(true);
  });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    const { pathname, search } = window.location;
    // o Entrar guardado teria a senha digitada e o botão parado em "Entrando"; a tela de quem saía, um botão que não responde
    if (saida || indoAoEntrar || ehLogin(pathname) || (EU.usuario && contaConectada() !== String(EU.id))) {
      servidor.recomecar(pathname + search);
      return;
    }
    esconderPagina(false);
    sessaoVencida();
  });
}

// O que cada tela precisa ter para aparecer; o resto dos dados chega com ela já aberta (o saldo entra por aoCarregarConta, em
// estado.jsx). O post busca o dele, e as telas sem conta não usam nada daqui. Quem não está na lista espera tudo.
const PRECISA = [
  ['/feed', ['regras', 'feed', 'aviso']],
  ['/p', ['regras', 'aviso']],
];
const eDaTela = (tela, caminho) => caminho === tela || caminho.startsWith(`${tela}/`);
const ehPublica = (caminho) => PUBLICAS.some((p) => eDaTela(p, caminho));

// O que falhar aqui deixa a tela vazia (e cada tela tenta de novo quando abre), nunca com dados de exemplo.
// servidor.abertura = o que já chegou, para a primeira tela não pedir de novo (useEstadoTela, em estado.jsx).
async function carregarDados(eu) {
  const caminho = window.location.pathname;
  const prontas = new Set();
  servidor.abertura = { caminho, prontas };
  const pedidos = { regras: carregarRegras() };
  if (eu || !ehLogin(caminho)) pedidos.placar = carregarPlacar(); // Entrar mostra só o pódio de exemplo
  if (eu) {
    pedidos.feed = carregarFeed();
    pedidos.carteira = carregarCarteira();
    pedidos.premios = carregarCatalogo();
    pedidos.perfil = pedidos.feed.then(() => carregarPerfil(eu.usuario)); // depois do feed: junta os seus posts aos dele
    // o aviso dos termos fica no alto da tela: já baixado, nasce junto com ela e não empurra o conteúdo depois
    if (EU.termosPendente) pedidos.aviso = import('./componentes/AvisoTermos.jsx').then((m) => (servidor.AvisoTermos = m.default));
  }
  for (const nome of Object.keys(pedidos)) pedidos[nome] = pedidos[nome].then(() => prontas.add(nome));
  const tudo = Promise.allSettled(Object.values(pedidos)).then((resultados) => {
    const falha = resultados.find((r) => r.status === 'rejected');
    if (falha && !servidor.falhaInicial) servidor.falhaInicial = falha.reason;
    comTetos(EU.limites);
  });
  if (!eu || ehPublica(caminho)) return;
  const precisa = PRECISA.find(([tela]) => eDaTela(tela, caminho))?.[1];
  await (precisa ? Promise.allSettled(precisa.map((nome) => pedidos[nome])) : tudo);
}

// A Login, o Cadastro, os Termos e a Privacidade não precisam de dado nenhum para abrir: com a API dormindo (até ~50 s), esperam
// a sessão só este tempo e aparecem. Se depois a resposta disser que já há sessão, a Login
// e o Cadastro vão para o feed. A raiz (/) não espera nada: quem já entrou neste navegador nem chega aqui por ela (raiz.js).
const ESPERA_LOGIN_MS = 1000;
const ehLogin = (caminho) => caminho === '/' || caminho === '/entrar';
const ehEntrada = (caminho) => ehLogin(caminho) || caminho === '/cadastro'; // telas de quem não tem sessão
const abreSemServidor = (caminho) => ehEntrada(caminho) || caminho === '/termos' || caminho === '/privacidade';

// Há sessão: a conta entra na tela e o que ela tinha escrito e não enviou volta, chegue a resposta na hora ou atrasada.
const entrou = (eu) => {
  aplicarEu(eu);
  recuperarTextos(eu.id);
};

export default async function iniciar() {
  AGORA.setTime(Date.now());
  limparExemplo();
  ouvirSessaoVencida(sessaoVencida);
  vigiarVoltar();
  vigiarOutrasAbas(contaTrocada);
  ouvirContaTrocada(() => EU.id, contaTrocada);
  const caminho = window.location.pathname;
  const publica = ehPublica(caminho);
  const sessao = buscarSessao();
  const limite = abreSemServidor(caminho) && new Promise((ok) => setTimeout(ok, caminho === '/' ? 0 : ESPERA_LOGIN_MS));
  const resposta = await (limite ? Promise.race([sessao, limite]) : sessao);
  if (!resposta) {
    sessao.then(({ eu }) => {
      if (eu && ehEntrada(window.location.pathname)) return servidor.recomecar(rotaDeVolta(eu.id) || '/feed');
      if (eu) entrou(eu);
      return carregarDados(eu);
    });
    return;
  }
  const { eu, semResposta = false } = resposta;
  // Servidor fora do ar não é sessão vencida: a pessoa fica onde está, com aviso, e continua logada (o cookie não é tocado).
  servidor.foraDoAr = semResposta && !publica;
  if (servidor.foraDoAr) return; // o aviso não precisa dos dados: esperar por eles dobrava o tempo até ele aparecer
  // Só as telas que pedem conta levam ao login: endereço que não existe mostra a página não encontrada (App.jsx).
  const pedeConta = COM_CONTA.some((rota) => matchPath(rota, caminho));
  if (!eu && pedeConta && !semResposta) {
    // quem já esteve conectado neste navegador fica sabendo que a sessão terminou, e volta para a tela que abriu
    const antes = !ehLogin(caminho) && contaConectada();
    if (antes) guardarVolta(antes, caminho + window.location.search);
    window.history.replaceState(null, '', antes ? '/entrar?sessao=vencida' : '/entrar');
  }
  if (eu && ehEntrada(caminho)) window.history.replaceState(null, '', rotaDeVolta(eu.id) || '/feed');
  if (eu) entrou(eu);
  await carregarDados(eu);
  if (!eu && pedeConta && !semResposta && !ehLogin(caminho)) telaPedida = caminho;
}

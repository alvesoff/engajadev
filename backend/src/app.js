import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { ErroHttp, naoConectado } from './erros.js';
import { criarLeitorRegras } from './regras.js';
import { criarCache } from './cache.js';
import { carregarSessao, rotasAuth } from './rotas/auth.js';
import { rotasConta } from './rotas/conta.js';
import { rotasPosts } from './rotas/posts.js';
import { rotasImagensDaPrevia, rotasPrevia } from './rotas/previa.js';
import { rotasRankings } from './rotas/rankings.js';
import { rotasCarteira } from './rotas/carteira.js';
import { rotasUsuarios } from './rotas/usuarios.js';
import { rotasRegras } from './rotas/regras.js';
import { rotasPremios } from './rotas/premios.js';
import { rotasDenuncias } from './rotas/denuncias.js';
import { rotasAuditoria } from './rotas/auditoria.js';
import { rotaDoHistorico, rotasNotificacoes } from './rotas/notificacoes.js';
import { ehEnvioDeFoto, rotaDasFotos, rotasDaMinhaFoto } from './rotas/fotos.js';
import { rotasRecuperar } from './rotas/recuperar.js';
import { transporteConsole } from './email.js';
import { chaveDosResumos, lerListaDeAdmins, sincronizarAdmins } from './admins.js';
import { criarContadorJanela, redeDoIp } from './limite.js';
import { criarRegistro } from './registro.js';
import { semBanco } from './db.js';
import { limparAoSubir, terminouEm } from './partida.js';
import { varrerDenunciasDePerfil } from './denuncias.js';
import { varrerFotos } from './fotos.js';
import { SEGUIR_NO_AR, varrerSeguir } from './seguir.js';
import { criarPrevias, PREVIA_NO_AR } from './previas.js';

/** Quanto o /api/saude espera o banco. */
const SAUDE_MS = 3_000;
const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Cabeçalho que o middleware da Vercel põe em todo pedido que repassa para a API (site/middleware.js). */
export const CABECALHO_PROXY = 'x-engajadev-proxy';

const resumo = (v) => createHash('sha256').update(String(v)).digest();
/**
 * Só deixa passar quem veio pelo site. A API também tem um endereço próprio na hospedagem: quem a chamasse direto
 * poderia inventar o X-Forwarded-For e burlar os limites por IP. A Vercel troca o X-Forwarded-For pelo IP de quem
 * acessa, então os pedidos com o segredo certo trazem o IP de verdade.
 */
function exigirProxy(segredo) {
  const esperado = resumo(segredo);
  return (req, _res, next) => {
    const veio = req.get(CABECALHO_PROXY);
    if (veio && timingSafeEqual(resumo(veio), esperado)) return next();
    next(new ErroHttp(403, 'Use o endereço do site: a API não responde a pedidos feitos direto a ela.'));
  };
}

/**
 * Limite geral de toda a API (além dos limites de cada rota): segura quem martela a API com leituras
 * (perfil e ranking fazem várias consultas) ou com escritas em série. Folgado de propósito: uso normal não chega perto.
 *
 * Abrir o site faz uns 10 pedidos, e uma turma, um evento ou uma empresa sai toda pelo mesmo IP. Por isso são duas contas:
 * - `porRede`, antes de olhar a sessão: teto do IP, REDE vezes o limite de uma pessoa;
 * - `porPessoa`, depois da sessão: quem está conectado tem a sua conta; quem não está (ou manda um cookie inventado)
 *   divide a do IP.
 */
const REDE = 5;
function limitesGerais({ agora, leiturasPorMin = 300, escritasPorMin = 90 }) {
  const criar = (chave, vezes, mensagem) => {
    const leituras = criarContadorJanela({ janelaMs: 60_000, agora });
    const escritas = criarContadorJanela({ janelaMs: 60_000, agora });
    return (req, res, next) => {
      const escrita = !METODOS_SEGUROS.has(req.method);
      const vaga = (escrita ? escritas : leituras).reservar(chave(req), vezes * (escrita ? escritasPorMin : leiturasPorMin));
      if (!vaga.esperaSegundos) return next();
      res.setHeader('Retry-After', String(vaga.esperaSegundos));
      next(new ErroHttp(429, mensagem(req), { esperarSegundos: vaga.esperaSegundos }));
    };
  };
  const daRede = () => 'Muitos pedidos a partir desta rede. Espere um pouco e tente de novo.';
  return {
    porRede: criar((req) => redeDoIp(req.ip), REDE, daRede),
    porPessoa: criar(
      (req) => (req.usuario ? `pessoa:${req.usuario.id}` : `ip:${redeDoIp(req.ip)}`),
      1,
      (req) => (req.usuario ? 'Muitos pedidos em pouco tempo. Espere um pouco e tente de novo.' : daRede()),
    ),
  };
}

/**
 * Recusa o que nenhuma tela manda e só faria o pedido falhar mais adiante: o caractere nulo, que não cabe num texto do
 * Postgres, e um corpo com listas dentro de listas além de NIVEIS_MAX. Devolve o motivo, ou nada se o corpo serve.
 */
const NIVEIS_MAX = 10;
function problemaNoCorpo(v, nivel = 0) {
  if (typeof v === 'string') return v.includes('\0') ? 'Há um caractere que não aceitamos. Digite de novo sem ele.' : undefined;
  if (v === null || typeof v !== 'object') return undefined;
  if (nivel >= NIVEIS_MAX) return 'O pedido não está no formato esperado.';
  for (const x of Object.values(v)) {
    const problema = problemaNoCorpo(x, nivel + 1);
    if (problema) return problema;
  }
  return undefined;
}
function recusarMalformado(req, _res, next) {
  const problema = /%00/.test(req.originalUrl) ? problemaNoCorpo('\0') : problemaNoCorpo(req.body);
  next(problema && new ErroHttp(400, problema));
}

/**
 * Proteções de toda a API:
 * - cabeçalhos de segurança (sem cache de dados pessoais, sem abrir a API dentro de outro site);
 * - bloqueia pedidos que mudam dados vindos de outro site (CSRF). O navegador diz de onde veio o
 *   pedido no cabeçalho Sec-Fetch-Site. A tela do EngajaDev fica no mesmo endereço da API, então
 *   um pedido legítimo é sempre "same-origin" (ou "none", digitado pela pessoa).
 */
function protegerApi(req, res, next) {
  res.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  const site = req.get('sec-fetch-site');
  if (!METODOS_SEGUROS.has(req.method) && (site === 'cross-site' || site === 'same-site')) {
    return next(new ErroHttp(403, 'Pedido bloqueado: ele veio de outro site.'));
  }
  next();
}

/**
 * O que responde sem conta. Todo o resto da API pede sessão, inclusive uma rota nova: para abrir uma, ponha-a aqui.
 * Fora desta lista só estão /api/saude (acima, para a hospedagem) e as imagens, que conferem a sessão na própria consulta.
 */
export const SEM_CONTA = new Set([
  'GET /regras',
  'GET /termos',
  'POST /auth/cadastro',
  'POST /auth/entrar',
  'POST /auth/sair',
  'POST /auth/esqueci-senha',
  'POST /auth/redefinir-senha',
  'POST /auth/confirmar-email',
]);
/** Vem antes de procurar o post ou a pessoa: o 401 é o mesmo exista ela ou não. */
function pedirConta(req, _res, next) {
  const metodo = req.method === 'HEAD' ? 'GET' : req.method;
  next(req.usuario || SEM_CONTA.has(`${metodo} ${req.path}`) ? undefined : naoConectado());
}

/**
 * Monta a aplicação (assíncrono: lê do banco as regras mudadas pela tela de admin antes de começar).
 * @param {object} opcoes
 * @param {object} opcoes.db banco aberto por abrirBanco()
 * @param {() => number} [opcoes.agora] relógio em ms (dá para trocar nos testes)
 * @param {object} [opcoes.limites] limite de tentativas de login { porEmail, porIp, janelaMs }
 * @param {boolean|string|number} [opcoes.trustProxy] valor do "trust proxy" do Express
 * @param {object} [opcoes.regras] regras que valem por cima do padrão (usado nos testes)
 * @param {string} [opcoes.arquivoRegras] caminho do config/regras.json
 * @param {(m: string) => void} [opcoes.avisar] recebe o aviso de ADMIN_EMAILS sem conta (padrão: console.warn)
 * @param {string[]} [opcoes.admins] e-mails de quem administra (pode mudar as regras)
 * @param {boolean} [opcoes.registrar] escreve uma linha de log (JSON) por pedido; o X-Request-Id sai sempre
 * @param {(linha: string, nivel: string) => void} [opcoes.escreverLog] para onde vão as linhas de log (padrão: console)
 * @param {object} [opcoes.email] transporte de e-mail (src/email.js); padrão: escreve no log
 * @param {string} [opcoes.siteUrl] endereço do site, para os links dos e-mails
 * @param {string} [opcoes.versao] commit em produção (RENDER_GIT_COMMIT), mostrado no /api/saude
 * @param {string} [opcoes.contato] e-mail de quem administra, citado nos avisos de e-mail trocado e de conta excluída
 * @param {object} [opcoes.limitesEmail] limites de pedidos de link por e-mail { porEmailHora, porIpHora }
 * @param {number} [opcoes.cacheRankingMs] por quantos ms o placar e a posição no placar ficam guardados (0 = sem cache)
 * @param {object} [opcoes.limitesFotos] { enviosPorHora } por pessoa e { fotosPorMin } por IP (src/rotas/fotos.js)
 * @param {object} [opcoes.limitesApi] limite geral por pessoa conectada, ou por IP de quem não está
 *   { leiturasPorMin, escritasPorMin }; o IP inteiro tem 5 vezes isso
 * @param {string} [opcoes.segredoProxy] se definido, a API só responde a pedidos com este segredo no cabeçalho
 *   x-engajadev-proxy (posto pelo middleware da Vercel). /api/saude fica de fora (a hospedagem chama direto).
 * @param {object} [opcoes.previa] prévia do link: { buscar, ...limites } (src/previas.js). Sem `buscar` nada sai para a internet
 * @param {boolean} [opcoes.previaNoAr] liga a prévia do link (usado nos testes)
 */
export async function criarApp({
  db,
  agora = () => Date.now(),
  limites,
  trustProxy = false,
  regras,
  arquivoRegras,
  admins = [],
  avisar = (m) => console.warn(m),
  registrar = false,
  escreverLog,
  email = transporteConsole(),
  siteUrl = 'http://localhost:5410',
  limitesEmail,
  limitesApi,
  limitesFotos,
  segredoProxy,
  cacheRankingMs = 0,
  versao,
  contato,
  seguirNoAr = SEGUIR_NO_AR,
  previa,
  previaNoAr = PREVIA_NO_AR,
} = {}) {
  const listaAdmins = lerListaDeAdmins(admins);
  const emailsAdmin = new Set(listaAdmins.map((l) => l.email));
  const ctx = {
    db,
    agora,
    email,
    siteUrl: siteUrl.replace(/\/+$/, ''),
    contato: contato || null,
    seguirNoAr,
    previaNoAr,
    regras: criarLeitorRegras({ arquivo: arquivoRegras, db, extra: regras }),
    cache: criarCache({ ttlMs: cacheRankingMs, agora }),
    chaveDosResumos: chaveDosResumos(segredoProxy),
    avisando: new Set(), // notificações sendo gravadas depois da resposta (src/notificacoes.js)
    limpeza: { proxima: 0 }, // quando as notificações vencidas podem ser apagadas de novo
  };
  // Admin = conta com concessão gravada no banco E e-mail ainda na lista. A concessão só nasce no boot (veja admins.js).
  let idsAdmin = new Set();
  ctx.ehAdmin = (u) => Boolean(u && idsAdmin.has(u.id) && emailsAdmin.has(String(u.email).toLowerCase()));
  ctx.sincronizarAdmins = async () => {
    const { ids, avisos } = await sincronizarAdmins(db, listaAdmins, agora(), ctx.chaveDosResumos);
    idsAdmin = ids;
    return avisos;
  };
  const avisosAdmin = await ctx.sincronizarAdmins();
  if (avisosAdmin.length) avisar(`ADMIN_EMAILS precisa de atenção (docs/deploy.md, "Quem administra"): ${avisosAdmin.join(', ')}`);
  await ctx.regras.recarregar();
  await limparAoSubir(db, { 'seguir pessoas': varrerSeguir, 'denúncias de perfil': varrerDenunciasDePerfil, 'fotos de perfil': varrerFotos }, { avisar });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  const registro = criarRegistro({ escrever: escreverLog, agora });
  app.use(registro.comId);
  if (registrar) app.use(registro.pedidos);
  // Uma linha por ação de admin, com o id do pedido e o nome da ação. Quem fez e em que registro ficam só no banco.
  ctx.registrarAcao = (req, acao) => {
    if (registrar) registro.linha('info', { evento: 'admin', id: req.id, acao });
  };
  // Falha de algo que não pode derrubar o pedido (notificação): vai para o log, sem dado pessoal, e o pedido segue.
  ctx.registrarFalha = registro.falha;
  ctx.previas = criarPrevias({
    ...previa,
    // Desligada, ninguém tem como buscar: nenhum pedido sai, seja qual for a configuração.
    buscar: previaNoAr ? previa?.buscar : undefined,
    db,
    agora,
    aoFalhar: (e) => registro.falha('previa', e),
    // Só a rede e o resultado: o link pode ter dado de quem o colou.
    anotar: (rede, resultado) => {
      if (registrar) registro.linha('info', { evento: 'previa', rede, resultado });
    },
  });
  app.use('/api', protegerApi);

  // Saúde da API (para a hospedagem saber se está no ar): confere também o banco.
  // Responde sempre em poucos segundos: com o banco mudo, a hospedagem precisa ouvir "sem banco", não silêncio.
  app.get('/api/saude', async (_req, res) => {
    let banco = false;
    await terminouEm(db.get('SELECT 1 AS ok').then(() => (banco = true)), SAUDE_MS);
    if (banco) return res.json(versao ? { ok: true, versao } : { ok: true });
    return res.status(503).json({ ok: false, erro: 'Sem conexão com o banco.' });
  });
  if (segredoProxy) app.use('/api', exigirProxy(segredoProxy));
  app.use('/api/fotos', rotaDasFotos(ctx, limitesFotos));
  if (previaNoAr) app.use('/api/previa/imagens', rotasImagensDaPrevia(ctx));
  const limitesDaApi = limitesGerais({ agora, ...limitesApi });
  app.use('/api', limitesDaApi.porRede);

  const lerJson = express.json({ limit: '10kb' });
  app.use((req, res, next) => (ehEnvioDeFoto(req) ? next() : lerJson(req, res, next)));
  app.use('/api', recusarMalformado);
  app.use(carregarSessao(ctx));
  app.use('/api', limitesDaApi.porPessoa);
  app.use('/api', pedirConta);

  app.use('/api/auth', rotasAuth(ctx, limites));
  app.use('/api/auth', rotasRecuperar(ctx, limitesEmail));
  app.use('/api/conta/foto', rotasDaMinhaFoto(ctx, limitesFotos));
  app.use('/api/conta', rotasConta(ctx, limites?.exclusao));
  app.use('/api/posts', rotasPosts(ctx));
  if (previaNoAr) app.use('/api/previa', rotasPrevia(ctx));
  app.use('/api/rankings', rotasRankings(ctx));
  app.use('/api/carteira', rotasCarteira(ctx));
  app.use('/api/usuarios', rotasUsuarios(ctx));
  app.use('/api/notificacoes', rotasNotificacoes(ctx));
  app.use('/api/historico', rotaDoHistorico(ctx));
  app.use('/api', rotasRegras(ctx));
  app.use('/api', rotasPremios(ctx));
  app.use('/api', rotasDenuncias(ctx));
  app.use('/api', rotasAuditoria(ctx));
  app.use('/api', (_req, _res, next) => next(new ErroHttp(404, 'Rota não encontrada.')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof ErroHttp) return res.status(err.status).json({ erro: err.message, ...err.extra });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Os dados enviados não estão em JSON válido.' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ erro: 'Os dados enviados são grandes demais.' });
    // Erros de leitura do pedido (corpo com codificação que não aceitamos etc.) são do cliente, não do servidor.
    if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ erro: 'Não deu para ler os dados enviados.' });
    }
    // Id, método, rota e pilha (com e-mails e endereços de banco removidos): nada de corpo nem cookie.
    if (semBanco(err)) {
      registro.erro(req, err, 503);
      return res.set('Retry-After', '5').status(503).json({ erro: 'O servidor está sem conexão com o banco. Tente de novo em instantes.' });
    }
    registro.erro(req, err);
    res.status(500).json({ erro: 'Algo deu errado no servidor. Tente de novo em instantes.' });
  });

  app.locals.ctx = ctx;
  return app;
}

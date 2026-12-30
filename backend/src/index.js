import { createServer } from 'node:http';
import { abrirBanco, esperarBanco } from './db.js';
import { FalhaNaPartida } from './erros.js';
import { migrar, PRAZO_DAS_MIGRATIONS_MS } from './migracoes.js';
import { criarPartida, terminouEm, PRAZO_DA_PARTIDA_MS } from './partida.js';
import { criarApp } from './app.js';
import { conferirAmbiente, identidadeDoAmbiente, lista } from './ambiente.js';
import { transporteDoAmbiente } from './email.js';
import { criarPorteiro, manterConexoes, fecharServidor } from './servidor.js';
import { terminarAvisos } from './notificacoes.js';

const env = process.env;
let db;
let app;
const porteiro = criarPorteiro();
const servidor = createServer(porteiro.atender);
manterConexoes(servidor);
const partida = criarPartida({ prazoMs: Number(env.PARTIDA_PRAZO_SEGUNDOS) * 1000 || PRAZO_DA_PARTIDA_MS, aoDesistir: async () => {
  porteiro.desistir();
  await db?.encerrar(0);
} });

// Encerramento limpo (a hospedagem manda SIGTERM a cada deploy e quando a API dorme): para de aceitar pedidos, termina os
// que estão no meio e fecha as conexões do banco. Vale desde a partida: quem sai no meio dela também não deixa conexão para trás.
const PEDIDOS_MS = 6_000;
let encerrando = false;
async function encerrar(sinal) {
  if (encerrando) return;
  encerrando = true;
  partida.terminar();
  console.log(`${sinal}: encerrando`);
  setTimeout(() => process.exit(1), 10_000).unref();
  if (!app) porteiro.desistir();
  const terminou = await terminouEm(fecharServidor(servidor).then(() => app && terminarAvisos(app.locals.ctx)), PEDIDOS_MS);
  // Sem app, a partida estava no meio: o que ela fazia no banco é desfeito na hora.
  const fechou = !db || (await db.encerrar(app ? 2_000 : 0).catch(() => false));
  console.log(`${sinal}: encerrada${terminou && fechou ? '' : ', com trabalho interrompido'}`);
  process.exit(terminou && fechou ? 0 : 1);
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));

// Uma promessa esquecida não derruba a API (o Node 22 encerraria o processo): vai para o log e segue.
process.on('unhandledRejection', (motivo) => console.error(`[erro] promessa sem tratamento: ${motivo?.message ?? motivo}`));

// PORT=0 pede uma porta livre ao sistema: é como os testes sobem a API sem disputar a 4400 com outro programa.
const porta = env.PORT === '0' ? 0 : Number(env.PORT) || 4400;
// TRUST_PROXY: "true"/"false", um número de proxies (ex.: "1") ou uma lista de IPs.
function lerTrustProxy(valor) {
  if (valor === undefined || valor === '' || valor === 'false') return false;
  if (valor === 'true') return true;
  if (/^\d+$/.test(valor)) return Number(valor);
  return valor;
}

/** Abre a porta, ou diz por que não deu (ocupada, sem permissão). */
const escutar = () =>
  new Promise((ok, erro) => {
    servidor.once('error', (falha) => {
      const motivo = falha.code === 'EADDRINUSE' ? 'já está em uso por outro programa. Feche o outro ou mude PORT' : `não pôde ser aberta (${falha.code ?? falha.message})`;
      erro(new FalhaNaPartida(`a porta ${porta} ${motivo}.`));
    });
    servidor.listen(porta, ok);
  });

/** Com a trava na mão e migration a aplicar, o prazo passa a ser o delas. */
function aoComecar(versoes) {
  console.log(`[banco] aplicando as migrations ${versoes.join(', ')}`);
  partida.prorrogar(PRAZO_DAS_MIGRATIONS_MS);
}

// Uma linha no registro por passo. Se algum falha ou o conjunto passa do prazo, a API diz o motivo e sai com erro: a hospedagem
// a sobe de novo. O endereço do banco e os e-mails nunca vão para o registro.
try {
  const { siteUrl, contato } = await partida.passo('configuração', () => {
    conferirAmbiente(env);
    return identidadeDoAmbiente(env);
  });
  // A porta vem antes do banco: enquanto ele não responde, quem chega ouve 503 (src/servidor.js), não silêncio.
  await partida.passo('porta', escutar);
  await partida.passo('banco', async () => {
    db = await abrirBanco({ url: env.DATABASE_URL || undefined, pasta: env.PGLITE_DIR || './data/pglite', migrar: false });
    await esperarBanco(() => db.get('SELECT 1'));
  });
  await partida.passo('migrations', () => esperarBanco(() => migrar(db, undefined, { aoComecar })), (aplicadas) => ({ aplicadas }));
  app = await partida.passo('aplicação', () => esperarBanco(() => criarApp({
    db,
    trustProxy: lerTrustProxy(env.TRUST_PROXY),
    arquivoRegras: env.REGRAS_PATH || './config/regras.json',
    admins: lista(env.ADMIN_EMAILS),
    registrar: env.LOG_PEDIDOS !== '0',
    email: transporteDoAmbiente(env),
    siteUrl: siteUrl || 'http://localhost:5410',
    segredoProxy: env.PROXY_SEGREDO || undefined,
    // Placar guardado por alguns segundos: uma consulta pesada por placar, não uma por visita. 0 desliga.
    cacheRankingMs: env.RANKING_CACHE_SEGUNDOS === undefined || env.RANKING_CACHE_SEGUNDOS === '' ? 10_000 : Number(env.RANKING_CACHE_SEGUNDOS) * 1000,
    // A Render põe o commit do deploy nesta variável: o /api/saude mostra os 7 primeiros (dá para conferir de fora qual código está no ar).
    versao: env.RENDER_GIT_COMMIT?.slice(0, 7) || undefined,
    contato: contato || undefined,
    // Só em produção o servidor busca a prévia dos links na internet. PREVIA_BUSCA=0 desliga na hora; =1 liga fora de produção.
    previa: (env.PREVIA_BUSCA || (env.NODE_ENV === 'production' ? '1' : '0')) === '1' ? { buscar: fetch } : undefined,
    // Só para os testes no navegador, que fazem centenas de pedidos de um IP só; sem as variáveis valem os limites padrão.
    limitesApi: env.LIMITE_API_LEITURAS_POR_MIN || env.LIMITE_API_ESCRITAS_POR_MIN
      ? { leiturasPorMin: Number(env.LIMITE_API_LEITURAS_POR_MIN) || undefined, escritasPorMin: Number(env.LIMITE_API_ESCRITAS_POR_MIN) || undefined }
      : undefined,
  })));
  partida.terminar();
  porteiro.entregar(app);
  console.log(`EngajaDev API na porta ${servidor.address().port} (banco: ${env.DATABASE_URL ? 'Postgres' : 'PGlite local'})`);
} catch (e) {
  await partida.falhou(e);
}

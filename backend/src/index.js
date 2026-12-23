import { abrirBanco, esperarBanco } from './db.js';
import { migrar } from './migracoes.js';
import { criarPartida, terminouEm, FalhaNaPartida, PRAZO_DA_PARTIDA_MS } from './partida.js';
import { criarApp } from './app.js';
import { conferirAmbiente, identidadeDoAmbiente, lista } from './ambiente.js';
import { transporteDoAmbiente } from './email.js';
import { manterConexoes, fecharServidor } from './servidor.js';
import { terminarAvisos } from './notificacoes.js';

const env = process.env;
let db;
let app;
let servidor;
const partida = criarPartida({ prazoMs: Number(env.PARTIDA_PRAZO_SEGUNDOS) * 1000 || PRAZO_DA_PARTIDA_MS, soltarBanco: async () => db?.encerrar(0) });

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
  const terminou = !servidor || (await terminouEm(fecharServidor(servidor).then(() => terminarAvisos(app.locals.ctx)), PEDIDOS_MS));
  // Sem servidor, a partida estava no meio: o que ela fazia no banco é desfeito na hora.
  const fechou = !db || (await db.encerrar(servidor ? 2_000 : 0).catch(() => false));
  console.log(`${sinal}: encerrada${terminou && fechou ? '' : ', com trabalho interrompido'}`);
  process.exit(terminou && fechou ? 0 : 1);
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));

// Uma promessa esquecida não derruba a API (o Node 22 encerraria o processo): vai para o log e segue.
process.on('unhandledRejection', (motivo) => console.error(`[erro] promessa sem tratamento: ${motivo?.message ?? motivo}`));

const porta = Number(env.PORT) || 4400;
// TRUST_PROXY: "true"/"false", um número de proxies (ex.: "1") ou uma lista de IPs.
function lerTrustProxy(valor) {
  if (valor === undefined || valor === '' || valor === 'false') return false;
  if (valor === 'true') return true;
  if (/^\d+$/.test(valor)) return Number(valor);
  return valor;
}

/** Abre a porta. O Express chama a função também quando não consegue (porta ocupada, sem permissão). */
const escutar = (aplicacao) =>
  new Promise((ok, erro) => {
    servidor = aplicacao.listen(porta, (falha) => {
      if (!falha) return ok();
      const motivo = falha.code === 'EADDRINUSE' ? 'já está em uso por outro programa. Feche o outro ou mude PORT' : `não pôde ser aberta (${falha.code ?? falha.message})`;
      erro(new FalhaNaPartida(`a porta ${porta} ${motivo}.`));
    });
    manterConexoes(servidor);
  });

// Uma linha no registro por passo. Se algum falha ou o conjunto passa do prazo, a API diz o motivo e sai com erro: a hospedagem
// a sobe de novo. O endereço do banco e os e-mails nunca vão para o registro.
try {
  const { siteUrl, contato } = await partida.passo('configuração', () => {
    conferirAmbiente(env);
    return identidadeDoAmbiente(env);
  });
  await partida.passo('banco', async () => {
    db = await abrirBanco({ url: env.DATABASE_URL || undefined, pasta: env.PGLITE_DIR || './data/pglite', migrar: false });
    await esperarBanco(() => db.get('SELECT 1'));
  });
  await partida.passo('migrations', () => esperarBanco(() => migrar(db)), (aplicadas) => ({ aplicadas }));
  app = await partida.passo('aplicação', () => criarApp({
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
    // Só para os testes no navegador, que fazem centenas de pedidos de um IP só; sem as variáveis valem os limites padrão.
    limitesApi: env.LIMITE_API_LEITURAS_POR_MIN || env.LIMITE_API_ESCRITAS_POR_MIN
      ? { leiturasPorMin: Number(env.LIMITE_API_LEITURAS_POR_MIN) || undefined, escritasPorMin: Number(env.LIMITE_API_ESCRITAS_POR_MIN) || undefined }
      : undefined,
  }));
  await partida.passo('porta', () => escutar(app));
  partida.terminar();
  console.log(`EngajaDev API na porta ${porta} (banco: ${env.DATABASE_URL ? 'Postgres' : 'PGlite local'})`);
} catch (e) {
  await partida.falhou(e);
}

import { abrirBancoComEspera } from './db.js';
import { criarApp } from './app.js';
import { conferirAmbiente, identidadeDoAmbiente, lista } from './ambiente.js';
import { transporteDoAmbiente } from './email.js';
import { manterConexoes, fecharServidor } from './servidor.js';
import { terminarAvisos } from './notificacoes.js';

const env = process.env;
conferirAmbiente(env);
const { siteUrl, contato } = identidadeDoAmbiente(env);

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

const db = await abrirBancoComEspera({ url: env.DATABASE_URL || undefined, pasta: env.PGLITE_DIR || './data/pglite' });
const app = await criarApp({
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
  // Só vale com PREVIA_NO_AR ligada (src/previas.js). Só em produção o servidor busca a prévia dos links na internet. PREVIA_BUSCA=0 desliga na hora; =1 liga fora de produção.
  previa: (env.PREVIA_BUSCA || (env.NODE_ENV === 'production' ? '1' : '0')) === '1' ? { buscar: fetch } : undefined,
  // Só para os testes no navegador, que fazem centenas de pedidos de um IP só; sem as variáveis valem os limites padrão.
  limitesApi: env.LIMITE_API_LEITURAS_POR_MIN || env.LIMITE_API_ESCRITAS_POR_MIN
    ? { leiturasPorMin: Number(env.LIMITE_API_LEITURAS_POR_MIN) || undefined, escritasPorMin: Number(env.LIMITE_API_ESCRITAS_POR_MIN) || undefined }
    : undefined,
});

const servidor = app.listen(porta, async (falha) => {
  // O Express chama esta função também quando não consegue escutar (porta ocupada, sem permissão). Sem sair aqui, o processo
  // ficava vivo, sem atender ninguém, e o log dizia que estava no ar.
  if (falha) {
    const motivo = falha.code === 'EADDRINUSE' ? 'já está em uso por outro programa. Feche o outro ou mude PORT' : `não pôde ser aberta (${falha.code ?? falha.message})`;
    console.error(`[erro] a API não subiu: a porta ${porta} ${motivo}.`);
    setTimeout(() => process.exit(1), 5_000).unref(); // o banco não pode segurar a saída
    await db.fechar().catch(() => {});
    process.exit(1);
  }
  console.log(`EngajaDev API na porta ${porta} (banco: ${env.DATABASE_URL ? 'Postgres' : 'PGlite local'})`);
});
manterConexoes(servidor);

// Encerramento limpo (a hospedagem manda SIGTERM a cada deploy): para de aceitar pedidos,
// termina os que estão no meio e fecha o banco.
let encerrando = false;
function encerrar(sinal) {
  if (encerrando) return;
  encerrando = true;
  console.log(`${sinal}: encerrando`);
  const forcar = setTimeout(() => process.exit(1), 10_000);
  forcar.unref();
  fecharServidor(servidor).then(async () => {
    await terminarAvisos(app.locals.ctx);
    await db.fechar().catch(() => {});
    process.exit(0);
  });
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));

// Sobe o ambiente dos testes no navegador: o backend de verdade (com um banco PGlite descartável, numa pasta temporária,
// já com os dados de exemplo) e o site em modo api (VITE_FONTE=api), cada um numa porta livre. Nada de dados de exemplo
// do site e nenhum mock: o navegador fala com a API real. Cada arquivo de teste sobe o seu, então eles rodam em paralelo.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(AQUI, '..');
const BACKEND = path.resolve(SITE, '../backend');

export const SENHA_EXEMPLO = 'senha-forte-123';

// Regras do jogo dos testes: curtir vale bastante e não há espera entre ações nem limite de contas novas por IP, para um
// teste não depender do relógio nem do outro. Os limites dos posts por dia continuam os do jogo.
const REGRAS = {
  pontos: { curtir: 20, comentar: 3, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: {
    pontosDiariosEngajador: 0,
    pontosDiariosCriador: 0,
    cooldownSegundos: 0,
    comentarioMinCaracteres: 20,
    comentariosPontuadosPorPost: 1,
    postsPorDia: 5,
    cadastrosPorIpHora: 0,
    denunciasPorDia: 10,
  },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};

/** Reserva uma porta livre: fica ocupada até liberar(), para outro ambiente que sobe ao mesmo tempo não pegar a mesma. */
async function reservarPorta() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      resolve({ porta: port, liberar: () => new Promise((r) => s.close(r)) });
    });
  });
}

function rodar(comando, args, { cwd, env, nome, registro }) {
  const filho = spawn(comando, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let saida = '';
  const guardar = (d) => {
    saida = (saida + d).slice(-4000);
  };
  filho.stdout.on('data', guardar);
  filho.stderr.on('data', guardar);
  if (registro) {
    filho.stdout.on('data', (d) => registro.push(String(d)));
    filho.stderr.on('data', (d) => registro.push(String(d)));
  }
  filho.nome = nome;
  filho.saida = () => saida;
  return filho;
}

async function esperar(url, filho, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (filho.exitCode !== null) throw new Error(`${filho.nome} parou antes de subir:\n${filho.saida()}`);
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${filho.nome} não respondeu em ${ms / 1000}s:\n${filho.saida()}`);
}

async function parar(filho) {
  if (!filho || filho.exitCode !== null) return;
  const fim = new Promise((r) => filho.once('exit', r));
  filho.kill();
  let prazo;
  await Promise.race([fim, new Promise((r) => (prazo = setTimeout(r, 5000)))]);
  clearTimeout(prazo); // sem isto, o arquivo de teste espera os 5 s mesmo com tudo já encerrado
  if (filho.exitCode === null) filho.kill('SIGKILL');
}

/** Sobe backend + site e devolve { site, api, navegador, parar(), reiniciarApi(), derrubarApi() }. `limites` troca os de REGRAS. */
export async function subir({ limites } = {}) {
  const pasta = mkdtempSync(path.join(tmpdir(), 'engajadev-e2e-'));
  const arquivoRegras = path.join(pasta, 'regras.json');
  writeFileSync(arquivoRegras, JSON.stringify({ ...REGRAS, limites: { ...REGRAS.limites, ...limites } }));
  // Cache do Vite só deste ambiente: dois Vites preparando as dependências na mesma pasta atrapalham um ao outro.
  mkdirSync(path.join(SITE, 'node_modules/.vite-e2e'), { recursive: true });
  const cacheVite = mkdtempSync(path.join(SITE, 'node_modules/.vite-e2e/'));
  const filhos = [];
  const apagarPastas = () => {
    for (const p of [pasta, cacheVite]) rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  // Arquivo que passa do limite de tempo recebe SIGTERM do node --test: sem isto, a API, o site e o banco continuariam
  // rodando e deixariam os arquivos seguintes mais lentos.
  const interromper = () => {
    for (const f of filhos) f.kill('SIGKILL');
    try {
      apagarPastas();
    } finally {
      process.exit(143);
    }
  };
  process.once('SIGTERM', interromper);

  const [reservaApi, reservaSite] = [await reservarPorta(), await reservarPorta()];
  const [portaApi, portaSite] = [reservaApi.porta, reservaSite.porta];
  const envApi = {
    PORT: String(portaApi),
    PGLITE_DIR: path.join(pasta, 'banco'),
    REGRAS_PATH: arquivoRegras,
    LOG_PEDIDOS: '0',
    NODE_ENV: 'development',
    ADMIN_EMAILS: 'anadev@exemplo.com=@ana_dev',
    // O limite geral por IP (300 leituras/min) é para quem martela a API; aqui todos os testes saem do mesmo IP.
    LIMITE_API_LEITURAS_POR_MIN: '100000',
    LIMITE_API_ESCRITAS_POR_MIN: '100000',
    // Sem cache do placar (por padrão guarda 10 s): o teste curte e confere o placar logo em seguida.
    RANKING_CACHE_SEGUNDOS: '0',
    // E-mail só no log do backend (transporte "console"): nada é enviado de verdade; os testes leem o link dali.
    EMAIL_TRANSPORTE: 'console',
    SITE_URL: `http://127.0.0.1:${portaSite}`,
  };
  delete envApi.DATABASE_URL;
  const ambiente = { ...envApi, DATABASE_URL: '' };

  const registroApi = [];
  let api;
  let vite;
  let navegador;
  const subirApi = async () => {
    api = rodar(process.execPath, ['src/index.js'], { cwd: BACKEND, env: ambiente, nome: 'backend', registro: registroApi });
    filhos.push(api);
    await esperar(`http://127.0.0.1:${portaApi}/api/saude`, api);
  };

  try {
    const semeadura = rodar(process.execPath, ['src/semear.js'], { cwd: BACKEND, env: ambiente, nome: 'semear' });
    filhos.push(semeadura);
    const codigo = await new Promise((r) => semeadura.once('exit', r));
    if (codigo !== 0) throw new Error(`Não deu para semear o banco de teste:\n${semeadura.saida()}`);

    await reservaApi.liberar();
    await subirApi();

    await reservaSite.liberar();
    vite = rodar(process.execPath, [path.join(SITE, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1'], {
      cwd: SITE,
      env: { VITE_FONTE: 'api', VITE_CACHE_DIR: cacheVite, SITE_PORT: String(portaSite), ENGAJADEV_API: `http://127.0.0.1:${portaApi}` },
      nome: 'site',
    });
    filhos.push(vite);
    await esperar(`http://127.0.0.1:${portaSite}/`, vite);
    navegador = await abrirNavegador();
    // A primeira página é a mais lenta: o Vite ainda prepara as dependências e os módulos. Abrir uma vez aqui deixa esse
    // tempo na subida do ambiente, e não no limite de 15 s da primeira ação do primeiro teste.
    const aquecer = await navegador.newPage();
    await aquecer.goto(`http://127.0.0.1:${portaSite}/entrar`, { waitUntil: 'networkidle', timeout: 60_000 });
    await aquecer.close();
  } catch (e) {
    await navegador?.close().catch(() => {});
    // As portas reservadas também: abertas, elas seguram o processo vivo e o arquivo de teste nunca termina.
    await Promise.all([parar(api), parar(vite), reservaApi.liberar(), reservaSite.liberar()]);
    process.off('SIGTERM', interromper);
    apagarPastas();
    throw e;
  }

  return {
    site: `http://127.0.0.1:${portaSite}`,
    api: `http://127.0.0.1:${portaApi}`,
    navegador,
    /** Último link (com o #token=...) que o backend "mandou" por e-mail para essa pessoa, na página dada (ex.: /redefinir-senha). */
    linkDoEmail(para, caminho) {
      const blocos = registroApi.join('').split('[e-mail para ').filter((b) => b.startsWith(`${para}]`));
      for (const bloco of blocos.reverse()) {
        const achou = bloco.match(new RegExp(`https?://\\S+?${caminho}#token=[\\w-]+`));
        if (achou) return achou[0];
      }
      return null;
    },
    /** Derruba só a API (o site continua): para ver o site com o servidor fora do ar. */
    derrubarApi: () => parar(api),
    /** Sobe a API de novo, com o mesmo banco. */
    reiniciarApi: subirApi,
    async parar() {
      await navegador.close().catch(() => {});
      await Promise.all([parar(api), parar(vite)]);
      process.off('SIGTERM', interromper);
      apagarPastas();
    },
  };
}

// Navegador headless: usa o que já existe na máquina (E2E_CANAL=chrome|msedge|chromium) ou, sem isso, tenta o Chrome, o
// Edge e o Chromium do Playwright, nessa ordem.
async function abrirNavegador() {
  const pedido = process.env.E2E_CANAL;
  const canais = pedido ? [pedido] : ['chrome', 'msedge', undefined];
  let ultimo;
  for (const channel of canais) {
    try {
      return await chromium.launch({ headless: true, ...(channel && channel !== 'chromium' ? { channel } : {}) });
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`Nenhum navegador encontrado (tentei ${canais.map((c) => c ?? 'chromium').join(', ')}). Instale o Chrome ou o Edge, ou rode "npx playwright-core install chromium". Último erro: ${ultimo?.message}`);
}

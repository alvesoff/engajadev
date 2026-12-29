#!/usr/bin/env node
// Roda a suíte do backend contra um Postgres de verdade, sem Docker e sem instalar nada no computador.
//
//   npm run test:postgres               a suíte inteira no Postgres 18
//   npm run test:postgres -- 16         em outra versão (16, 18 ou 19)
//   npm run test:postgres -- 18 test/postgres-real.test.js     só alguns arquivos
//
// Baixa o binário (pacote embedded-postgres) para uma pasta temporária, sobe o servidor numa porta livre do 127.0.0.1,
// roda os testes e no fim para o servidor e apaga a pasta. Não lê o DATABASE_URL: nunca toca no banco de produção.
//
// Com TESTE_POSTGRES_URL já definida (é o caso do CI) usa esse servidor, sem baixar nada. Ele precisa ser desta máquina.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Versões exatas: o pacote só publica pré-lançamentos, que um intervalo como "18" não encontra.
const VERSOES = { 16: '16.16.0-beta.19', 18: '18.7.0-beta.19', 19: '19.0.0-beta.20' };
const RAIZ = fileURLToPath(new URL('..', import.meta.url));

const rodar = (comando, args, opcoes) =>
  new Promise((ok, falha) => {
    const p = spawn(comando, args, { stdio: 'inherit', ...opcoes });
    p.on('error', falha);
    p.on('close', (codigo) => ok(codigo ?? 1));
  });

const portaLivre = () =>
  new Promise((ok, falha) => {
    const s = createServer();
    s.on('error', falha);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/**
 * Desliga o Postgres pelo pg_ctl, que espera todos os processos dele saírem. O stop() do pacote mata à força no Windows e
 * pode deixar um processo filho vivo, segurando a pasta temporária.
 */
async function desligar(servidor, pasta) {
  if (!servidor?.process) return;
  const pacotes = join(pasta, 'node_modules/@embedded-postgres');
  const [plataforma] = await readdir(pacotes);
  const pgCtl = join(pacotes, plataforma, 'native/bin', process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  const saiu = await rodar(pgCtl, ['stop', '-D', join(pasta, 'dados'), '-m', 'fast', '-w', '-t', '30'], { stdio: 'ignore' }).catch(() => 1);
  if (saiu !== 0) return servidor.stop();
  servidor.process = undefined; // já saiu: o pacote não tenta parar de novo ao encerrar
}

/** Roda os testes no servidor do endereço dado e devolve o código de saída. */
function testar(url, arquivos) {
  const { DATABASE_URL: _fora, ...ambiente } = process.env;
  // Cada arquivo de teste usa os próprios bancos, então dá para rodar alguns ao mesmo tempo.
  const juntos = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
  return rodar(process.execPath, ['--test', `--test-concurrency=${juntos}`, ...arquivos], {
    cwd: RAIZ,
    env: { ...ambiente, TESTE_POSTGRES_URL: url },
  });
}

const args = process.argv.slice(2);
const versao = /^\d+$/.test(args[0] ?? '') ? args.shift() : '18';
if (!VERSOES[versao]) {
  console.error(`Versão ${versao} não disponível. Use uma destas: ${Object.keys(VERSOES).join(', ')}.`);
  process.exit(2);
}
const arquivos = args.length ? args : ['test/**/*.test.js'];

const pronto = process.env.TESTE_POSTGRES_URL;
if (pronto) {
  const host = URL.canParse(pronto) ? new URL(pronto).hostname : '';
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    console.error('TESTE_POSTGRES_URL precisa ser o endereço de um Postgres desta máquina (127.0.0.1 ou localhost).');
    process.exit(2);
  }
  console.log('Rodando os testes no Postgres de TESTE_POSTGRES_URL...');
  process.exit(await testar(pronto, arquivos));
}

const pasta = await mkdtemp(join(tmpdir(), 'engajadev-postgres-'));
let servidor;
let codigo = 1;
const log = [];
try {
  console.log(`Baixando o Postgres ${versao} para uma pasta temporária...`);
  await writeFile(join(pasta, 'package.json'), '{"private":true}');
  // Um comando só, sem nada vindo de fora: no Windows o npm é um .cmd e precisa do shell.
  const instalou = await rodar(`npm install --no-audit --no-fund --ignore-scripts --loglevel=error embedded-postgres@${VERSOES[versao]}`, [], { cwd: pasta, shell: true });
  if (instalou !== 0) throw new Error('não deu para baixar o Postgres (npm install falhou).');

  const { default: EmbeddedPostgres } = await import(pathToFileURL(join(pasta, 'node_modules/embedded-postgres/dist/index.js')).href);
  const porta = await portaLivre();
  const senha = randomBytes(12).toString('hex');
  servidor = new EmbeddedPostgres({
    databaseDir: join(pasta, 'dados'),
    user: 'engajadev',
    password: senha,
    port: porta,
    persistent: true,
    autoRehydrateSymlinks: true,
    // UTF-8 e ordem alfabética en-US, como no Postgres da Render (o PGlite usa a ordem "C").
    initdbFlags: ['--encoding=UTF8', '--locale=C', '--locale-provider=icu', '--icu-locale=en-US'],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'max_connections=300', '-c', 'fsync=off'],
    onLog: (m) => log.push(String(m)),
    onError: (m) => log.push(String(m)),
  });
  await servidor.initialise();
  await servidor.start();
  console.log(`Postgres ${versao} no ar em 127.0.0.1:${porta}. Rodando os testes...`);
  codigo = await testar(`postgres://engajadev:${senha}@127.0.0.1:${porta}/postgres`, arquivos);
} catch (e) {
  console.error(`Não deu para testar no Postgres: ${e?.message ?? 'o servidor não subiu.'}`);
  console.error(log.join('').slice(-2000));
} finally {
  await desligar(servidor, pasta);
  await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {
    console.error(`Não deu para apagar a pasta temporária ${pasta}. Pode apagar à mão.`);
  });
}
process.exitCode = codigo;

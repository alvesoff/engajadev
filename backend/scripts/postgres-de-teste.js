// Um Postgres de verdade e descartável para os testes: baixa o binário (pacote embedded-postgres) para uma pasta temporária e sobe o
// servidor numa porta livre do 127.0.0.1. Usado pelo testar-no-postgres.js e pela bateria (site/scripts/bateria.mjs --postgres).
//
// A bateria roda este arquivo à parte, com fork(): ele manda { url } quando o servidor sobe e desliga tudo quando ela pede, ou
// quando ela some. Assim o Postgres e a pasta dele não ficam para trás se a bateria for encerrada no meio.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Versões exatas: o pacote só publica pré-lançamentos, que um intervalo como "18" não encontra.
export const VERSOES = { 16: '16.16.0-beta.19', 18: '18.7.0-beta.19', 19: '19.0.0-beta.20' };

export const rodar = (comando, args, opcoes) =>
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

/** Sobe o Postgres e devolve { url, parar() }. parar() desliga o servidor e apaga a pasta. */
export async function subirPostgres(versao = '18') {
  if (!VERSOES[versao]) throw new Error(`versão ${versao} não disponível. Use uma destas: ${Object.keys(VERSOES).join(', ')}.`);
  const pasta = await mkdtemp(join(tmpdir(), 'engajadev-postgres-'));
  let servidor;
  const log = [];
  const parar = async () => {
    await desligar(servidor, pasta);
    await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {
      console.error(`Não deu para apagar a pasta temporária ${pasta}. Pode apagar à mão.`);
    });
  };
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
    console.log(`Postgres ${versao} no ar em 127.0.0.1:${porta}.`);
    return { url: `postgres://engajadev:${senha}@127.0.0.1:${porta}/postgres`, parar };
  } catch (e) {
    console.error(log.join('').slice(-2000));
    await parar();
    throw new Error(e?.message ?? 'o servidor não subiu.');
  }
}

// Rodado pela bateria.
if (process.send && process.argv[1] === fileURLToPath(import.meta.url)) {
  const postgres = subirPostgres(process.argv[2]);
  let desligando;
  const encerrar = () => (desligando ??= postgres.then((p) => p.parar(), () => {}).then(() => process.exit(0)));
  const avisos = ['message', 'disconnect', 'SIGINT', 'SIGTERM'];
  const ouvir = () => avisos.forEach((aviso) => process.on(aviso, encerrar));
  ouvir();
  postgres.then(
    ({ url }) => {
      // O embedded-postgres também escuta estes avisos e mata o servidor à força, antes do desligar(): sobrariam um processo e a pasta.
      avisos.forEach((aviso) => process.removeAllListeners(aviso));
      ouvir();
      if (process.connected) process.send({ url });
      else encerrar();
    },
    (e) => process.connected && process.send({ erro: e.message }),
  );
}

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
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { VERSOES, rodar, subirPostgres } from './postgres-de-teste.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));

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

let postgres;
let codigo = 1;
try {
  postgres = await subirPostgres(versao);
  console.log('Rodando os testes...');
  codigo = await testar(postgres.url, arquivos);
} catch (e) {
  console.error(`Não deu para testar no Postgres: ${e.message}`);
} finally {
  await postgres?.parar();
}
process.exitCode = codigo;

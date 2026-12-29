/**
 * O que deixa os testes rápidos sem mudar o que eles conferem. Vale para todo arquivo que usa postgres.js (ou ajuda.js).
 *
 * - Senha: o custo do scrypt é alto de propósito (uns 0,3 s por conta), e quase todo teste cria contas só para ter quem aja.
 *   Aqui a conta é a mesma, com custo mínimo: senha certa entra, errada não. Os arquivos em que a senha é o assunto importam
 *   senha-de-verdade.js antes, e usam o custo do site no ar.
 * - Banco: criar um PGlite do zero leva cerca de 1 s; abrir a cópia de um recém-criado, 0,2 s. A cópia, vazia, fica na pasta
 *   temporária do sistema e é a mesma para todos os arquivos. Banco com pasta própria continua sendo criado do zero.
 */
import crypto from 'node:crypto';
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

if (!globalThis.SENHA_DE_VERDADE) {
  const { scrypt } = crypto;
  crypto.scrypt = (senha, sal, tamanho, opcoes, fim) => scrypt(senha, sal, tamanho, { ...opcoes, N: 2, p: 1 }, fim);
  syncBuiltinESMExports();
}

const criar = PGlite.create;
let copia;
let criandoACopia = false; // o PGlite chama o próprio create para montar um banco novo

async function bancoVazio() {
  const versao = JSON.parse(readFileSync(new URL('../package.json', import.meta.resolve('@electric-sql/pglite')))).version;
  const arquivo = path.join(tmpdir(), `engajadev-banco-vazio-pglite-${versao}-node-${process.versions.modules}.tar`);
  try {
    return new Blob([readFileSync(arquivo)]);
  } catch {
    /* ainda não existe: cria */
  }
  criandoACopia = true;
  const banco = await criar.call(PGlite);
  criandoACopia = false;
  const dados = await banco.dumpDataDir('none');
  await banco.close();
  // Grava ao lado e troca no fim: outro arquivo de teste ao mesmo tempo lê a cópia inteira ou nenhuma.
  const pasta = mkdtempSync(path.join(tmpdir(), 'engajadev-banco-vazio-'));
  try {
    writeFileSync(path.join(pasta, 'banco.tar'), Buffer.from(await dados.arrayBuffer()));
    renameSync(path.join(pasta, 'banco.tar'), arquivo);
  } catch {
    /* outro processo já gravou, e no Windows não dá para trocar um arquivo aberto: a cópia da memória serve */
  }
  rmSync(pasta, { recursive: true, force: true });
  return dados;
}

// O banco aberto da cópia segura o processo até ser fechado, e nem todo teste fecha o seu: os que sobrarem fecham no fim do arquivo.
let abertos = [];
after(() => Promise.all(abertos.filter((b) => !b.closed).map((b) => b.close())));

PGlite.create = async function criarDaCopia(opcoes, ...resto) {
  if (criandoACopia || typeof opcoes === 'string' || opcoes?.dataDir) return criar.call(this, opcoes, ...resto);
  const banco = await criar.call(this, { ...opcoes, loadDataDir: await (copia ??= bancoVazio()) }, ...resto);
  abertos = [...abertos.filter((b) => !b.closed), banco];
  return banco;
};

// A lista das contas excluídas, guardada ao lado das cópias do banco (excluidas.json).
// O banco já marca quem excluiu a conta (usuarios.excluido_em), mas a marca some quando uma cópia mais velha entra no lugar dele:
// por isso o scripts/backup.js guarda aqui fora o que o scripts/repetir-exclusoes.js precisa, e só isso.
// Cada linha tem o número da conta, quando ela foi criada e quando foi excluída (em ms). Nada de nome, @usuário ou e-mail.
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export const NOME_DA_LISTA = 'excluidas.json';
const DIA = 86_400_000;

// O número sozinho não basta: depois de restaurar, o banco volta a dar números que já tinham sido usados. Com a criação, é a mesma conta.
export const chave = (c) => `${c.id}-${c.criado_em}`;

const valida = (c, agora) =>
  Number.isInteger(c?.id) && c.id > 0 && c.id <= 2_147_483_647 &&
  Number.isSafeInteger(c.criado_em) && c.criado_em > 0 &&
  Number.isSafeInteger(c.excluido_em) && c.excluido_em >= c.criado_em && c.excluido_em <= agora + DIA;

/** Lê a lista. Linha errada (data em segundos, campo trocado) recusa tudo, em vez de pular uma conta em silêncio. */
export function lerLista(arquivo, agora = Date.now()) {
  let contas;
  try {
    contas = JSON.parse(readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'A lista de contas excluídas não existe neste lugar.' : 'Não deu para ler a lista de contas excluídas: o arquivo está estragado ou não é a lista.');
  }
  if (!Array.isArray(contas)) throw new Error('O arquivo não é a lista de contas excluídas.');
  const errada = contas.findIndex((c) => !valida(c, agora));
  if (errada >= 0) throw new Error(`A linha ${errada + 1} da lista de contas excluídas está errada: precisa de id, criado_em e excluido_em, com as datas em milissegundos.`);
  return [...new Map(contas.map((c) => [chave(c), { id: c.id, criado_em: c.criado_em, excluido_em: c.excluido_em }])).values()];
}

/** Junta contas à lista, sem perder as que já estavam nela, e devolve quantas ficaram. */
export function juntarNaLista(arquivo, contas, agora = Date.now()) {
  const antes = existsSync(arquivo) ? lerLista(arquivo, agora) : [];
  const juntas = [...new Map([...antes, ...contas].map((c) => [chave(c), c])).values()].sort((a, b) => a.excluido_em - b.excluido_em || a.id - b.id);
  // Grava ao lado e troca no fim: se faltar luz no meio, a lista antiga continua inteira.
  const parcial = `${arquivo}.parcial`;
  writeFileSync(parcial, `[\n${juntas.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`, { mode: 0o600 });
  try { chmodSync(parcial, 0o600); } catch { /* Windows */ }
  renameSync(parcial, arquivo);
  return juntas.length;
}

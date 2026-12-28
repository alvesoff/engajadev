// Apaga as cópias do banco com mais de 14 dias de uma pasta. Sem isto, os dados de uma conta excluída ficariam nas cópias para sempre.
// Uso:  node scripts/limpar-copias-antigas.js <pasta>              só mostra o que apagaria
//       node scripts/limpar-copias-antigas.js <pasta> --confirmar  mostra o que vai apagar e apaga de verdade
// Só mexe em arquivo com o nome e o formato do scripts/backup.js, direto na pasta: não entra em subpasta nem segue atalho.
// A idade vem da data do nome (UTC), não da data do arquivo, que muda quando ele é copiado.
// Nunca apaga a cópia mais nova, e para se ela sumir no meio. Se ela não estiver inteira ou não tiver nenhuma conta, ou se
// alguma data for estranha, para sem apagar nada.
// Precisa do pg_restore, que confere a cópia mais nova. Detalhes em docs/operacao.md.
import { spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ambientePg, nomeDoArquivo, temComando } from './backup.js';

export const DIAS = 14;
const HORA = 3_600_000;
const DIA = 24 * HORA;
// Antes disto não havia EngajaDev: cópia com data mais velha veio de um relógio errado.
const INICIO = Date.UTC(2026, 0, 1);
// O .parcial é o que sobra de um backup interrompido: também pode ter dados das contas.
const NOME = /^engajadev-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.dump(\.parcial)?$/;
const PARECIDO = /^engajadev.*\d|\.dump/i;
const ASSINATURA = 'PGDMP'; // começo de todo arquivo do pg_dump no formato custom
// A tabela das contas com pelo menos uma linha: sem nenhuma, o pg_restore escreve o "\." do fim logo depois do COPY.
const COM_CONTA = /^COPY public\.usuarios \(.*\) FROM stdin;\r?\n(?!\\\.)./m;

const USO = `Uso: node scripts/limpar-copias-antigas.js <pasta> [--confirmar]
  sem --confirmar só mostra o que apagaria`;

/** A data do nome em ms (UTC). null = não é nome de cópia nossa; NaN = o nome é nosso, mas o dia ou a hora não existem. */
export function dataDoNome(nome) {
  const m = NOME.exec(nome);
  if (!m) return null;
  const [ano, mes, dia, h, min, s] = m.slice(1, 7).map(Number);
  const ms = Date.UTC(ano, mes - 1, dia, h, min, s);
  // 31/02 viraria 03/03: só vale a data que gera o mesmo nome de volta.
  return nomeDoArquivo(new Date(ms)) === nome.replace(/\.parcial$/, '') ? ms : NaN;
}

/** É um arquivo comum (não um atalho) com o formato do nosso backup? */
function temFormatoDeCopia(caminho) {
  let fd;
  try {
    if (!lstatSync(caminho).isFile()) return false;
    fd = openSync(caminho, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const inicio = Buffer.alloc(ASSINATURA.length);
    return fstatSync(fd).isFile() && readSync(fd, inicio, 0, inicio.length, 0) === inicio.length && inicio.toString('latin1') === ASSINATURA;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Lê a cópia inteira com o pg_restore, sem gravar em banco nenhum. Devolve o que há de errado, ou null se ela está boa.
 * O `pg_restore --list` não basta: a lista fica no começo do arquivo, e ele aceita uma cópia cortada no meio dos dados.
 * Inteira também não basta: a cópia de um banco vazio (endereço trocado, banco recém-criado) é perfeita e não salva ninguém.
 */
export function defeitoDaCopia(caminho, env = process.env) {
  const ambiente = ambientePg(env, {});
  if (!temComando('pg_restore', ambiente)) return 'não achei o pg_restore neste computador para conferir; ele vem com o cliente do Postgres';
  const r = spawnSync('pg_restore', ['--file=-', caminho], { env: ambiente, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) return (r.stderr || r.error?.message || 'o pg_restore parou no meio').trim().split(/\r?\n/)[0];
  // Basta o começo da tabela: se ela passar do maxBuffer, o Node para o pg_restore e entrega o que já leu.
  const contas = spawnSync('pg_restore', ['--data-only', '--schema=public', '--table=usuarios', '--file=-', caminho], {
    env: ambiente, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 1024 * 1024,
  });
  return COM_CONTA.test(contas.stdout ?? '') ? null : 'ela não tem nenhuma conta (a tabela usuarios falta ou está vazia)';
}

/**
 * Separa o que há na pasta, sem mudar nada. Devolve { raiz, maisNova, antigas, recentes, conferir }: as três do meio são
 * [{ nome, data }] (maisNova é uma só, ou undefined) e conferir são os nomes parecidos em que o comando não mexe.
 */
export function examinar(pasta, agora = Date.now()) {
  const pedida = resolve(pasta);
  const info = lstatSync(pedida, { throwIfNoEntry: false });
  if (!info) throw new Error('A pasta não existe.');
  if (info.isSymbolicLink()) throw new Error('Isto é um atalho para outra pasta. Informe a pasta de verdade.');
  if (!info.isDirectory()) throw new Error('Isto não é uma pasta.');
  const raiz = realpathSync(pedida);

  const copias = [];
  const conferir = [];
  const estranhas = [];
  for (const item of readdirSync(raiz, { withFileTypes: true })) {
    const data = dataDoNome(item.name);
    if (data === null || !item.isFile()) {
      if (PARECIDO.test(item.name)) conferir.push(item.name);
    } else if (!(data >= INICIO && data <= agora + HORA)) {
      estranhas.push(item.name);
    } else if (temFormatoDeCopia(join(raiz, item.name))) {
      copias.push({ nome: item.name, data });
    } else {
      conferir.push(item.name);
    }
  }
  if (estranhas.length) {
    throw new Error(`Data estranha no nome (não existe, está no futuro ou é de antes do projeto): ${estranhas.sort().join(', ')}. Confira o relógio do computador e estes arquivos.`);
  }
  copias.sort((a, b) => b.data - a.data);
  // Backup interrompido não restaura: nunca conta como a cópia mais nova.
  const maisNova = copias.find((c) => !c.nome.endsWith('.parcial'));
  const outras = copias.filter((c) => c !== maisNova);
  const passou = (c) => agora - c.data > DIAS * DIA;
  return { raiz, maisNova, antigas: outras.filter(passou), recentes: outras.filter((c) => !passou(c)), conferir: conferir.sort() };
}

const idade = (c, agora) => {
  const dias = Math.max(0, Math.floor((agora - c.data) / DIA));
  return `${c.nome} (${dias} ${dias === 1 ? 'dia' : 'dias'})`;
};

/** Roda o comando. Devolve { codigo, mensagem }: 0 = ok, 1 = falhou, 2 = uso errado. `mostrar` recebe o que vai sair, antes de sair. */
export function executar({ args = [], agora = Date.now(), apagar = unlinkSync, mostrar = () => {}, defeito = defeitoDaCopia } = {}) {
  const pastas = args.filter((a) => !a.startsWith('-'));
  if (pastas.length !== 1 || !pastas[0] || args.some((a) => a.startsWith('-') && a !== '--confirmar')) {
    return { codigo: 2, mensagem: `Informe uma pasta e, para apagar, --confirmar. Nada foi apagado.\n${USO}` };
  }
  const confirmar = args.includes('--confirmar');
  let achado;
  try {
    achado = examinar(pastas[0], agora);
  } catch (e) {
    return { codigo: 1, mensagem: `Nada foi apagado. ${e.message}` };
  }
  const { raiz, maisNova, antigas, recentes, conferir } = achado;
  // Se a mais nova estiver estragada, uma das antigas pode ser a única que ainda restaura.
  const problema = maisNova && defeito(join(raiz, maisNova.nome));
  if (problema) {
    return { codigo: 1, mensagem: `Nada foi apagado. Não dá para confiar na cópia mais nova, ${maisNova.nome}: ${problema}. Faça um backup novo nesta pasta e rode de novo.` };
  }

  const apagadas = [];
  const falhas = [];
  if (confirmar) {
    if (antigas.length) mostrar([`Vão ser apagadas de ${raiz}, com mais de ${DIAS} dias: ${antigas.length}`, ...antigas.map((c) => `  ${idade(c, agora)}`), ''].join('\n'));
    for (const c of antigas) {
      const caminho = join(raiz, c.nome);
      try {
        // Confere de novo na hora: os arquivos podem ter mudado depois da leitura da pasta. Sem a mais nova, esta pode ser a última.
        if (maisNova && !temFormatoDeCopia(join(raiz, maisNova.nome))) throw new Error('a cópia mais nova sumiu durante a limpeza');
        if (!temFormatoDeCopia(caminho)) throw new Error('mudou durante a limpeza');
        apagar(caminho);
        apagadas.push(c);
      } catch (e) {
        falhas.push(`${c.nome} (${e.code ?? e.message})`);
      }
    }
  }

  const linhas = [`Pasta: ${raiz}`];
  linhas.push(maisNova ? `Cópia mais nova, inteira e com contas, que sempre fica: ${idade(maisNova, agora)}` : 'Nenhuma cópia completa do nosso backup nesta pasta.');
  if (recentes.length) linhas.push(`Ficam também, com até ${DIAS} dias: ${recentes.length}`);
  const lista = confirmar ? apagadas : antigas;
  linhas.push(`${confirmar ? 'Apagadas' : 'Seriam apagadas'}, com mais de ${DIAS} dias: ${lista.length}`);
  for (const c of lista) linhas.push(`  ${idade(c, agora)}`);
  if (falhas.length) linhas.push(`NÃO deu para apagar: ${falhas.join(', ')}. Feche o que estiver usando o arquivo e rode de novo.`);
  if (conferir.length) linhas.push(`Não mexi, confira à mão (o nome ou o formato não é o do nosso backup): ${conferir.join(', ')}`);
  if (maisNova && agora - maisNova.data > DIAS * DIA) {
    linhas.push(`ATENÇÃO: a cópia mais nova já passou de ${DIAS} dias. Faça um backup novo e rode este comando de novo, para ela também sair.`);
  }
  if (!confirmar) linhas.push(antigas.length ? 'Nada foi apagado. Confira a lista e rode de novo com --confirmar no fim.' : 'Nada foi apagado.');
  else if (apagadas.length) linhas.push('Se a pasta é sincronizada (Drive, OneDrive), esvazie também a lixeira dela: arquivo na lixeira ainda é cópia.');
  return { codigo: falhas.length ? 1 : 0, mensagem: linhas.join('\n') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = executar({ args: process.argv.slice(2), mostrar: console.log });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exitCode = r.codigo;
}

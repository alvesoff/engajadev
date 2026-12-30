// A bateria de testes inteira, ou só o que a mudança tocou, com um resumo no fim.
//   npm run bateria                    tudo: tokens, sobras, build, orçamento, testes do site, do servidor e no navegador,
//                                      estouro e acessibilidade
//   npm run tocados                    só o que as mudanças ainda sem commit pedem (sem nenhuma, o último commit)
//   npm run tocados -- --desde develop   só o que mudou desde a develop
//   npm run tocados -- --mostrar         diz o que rodaria, sem rodar
//   npm run bateria -- --etapas servidor,e2e     só essas etapas
//   npm run bateria -- --postgres               também os testes do servidor num Postgres de verdade (18; ou --postgres 16)
//   npm run bateria -- --aceitar-auditorias      guarda os achados de hoje das auditorias como conhecidos
// Usa no máximo 70% dos processadores (BATERIA_PROCESSOS muda), em prioridade baixa, e só portas livres. Roda primeiro o que
// falhou nas últimas vezes e depois o que demora mais. Teste que falha não é repetido: aparece no resumo, com o registro dele.
import { execFileSync, fork, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { notaDeFalhas, ordenar, processosDestePC, rodarFila } from './bateria/fila.mjs';
import { oQueRodar } from './bateria/tocados.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAIZ = path.resolve(SITE, '..');
const BACKEND = path.join(RAIZ, 'backend');
const PASTA = path.join(SITE, 'node_modules/.bateria');
const PRONTO = path.join(PASTA, 'pronto');
const REGISTROS = path.join(PASTA, 'registros');
const CONHECIDOS = path.join(SITE, 'scripts/bateria/achados-conhecidos.json');
const HISTORICO = path.join(os.tmpdir(), 'engajadev-bateria-historico.json');
const VEZ = path.join(os.tmpdir(), 'engajadev-bateria-em-uso.json');
const RELATOR = pathToFileURL(path.join(SITE, 'scripts/bateria/relator.mjs')).href;

const args = process.argv.slice(2);
const opcao = (nome) => (args.includes(nome) ? args[args.indexOf(nome) + 1] : undefined);
const LUGARES = Number(process.env.BATERIA_PROCESSOS) || processosDestePC();
// Um arquivo do navegador são o teste, a API, o site e uma janela, que quase nunca trabalham todos juntos.
const PESO = { servidor: 1, postgres: 2, e2e: 2, vitest: Math.min(4, LUGARES), auditoria: 4, rapida: 1 };
const NO_POSTGRES = 4; // arquivos ao mesmo tempo, como no npm run test:postgres
const NAVEGADORES = Math.max(1, Math.floor(LUGARES / PESO.e2e));
const NOMES = { rapida: 'Código e build', vitest: 'Site', servidor: 'Servidor', postgres: 'Servidor, Postgres', e2e: 'Navegador', estouro: 'Estouro', acessibilidade: 'Acessibilidade' };

const lerJson = (arquivo, senao) => {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch {
    return senao;
  }
};
const tempo = (ms) => (ms < 59_950 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${Math.floor(Math.round(ms / 1000) / 60)} min ${Math.round(ms / 1000) % 60} s`);
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(Boolean);

function mudados() {
  const desde = opcao('--desde');
  const soltos = [...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard', '--full-name', ':/')];
  if (desde) return [...new Set([...git('diff', '--name-only', `${desde}...HEAD`), ...soltos])];
  return soltos.length ? [...new Set(soltos)] : git('diff', '--name-only', 'HEAD~1', 'HEAD');
}

// ---------- as tarefas ----------
const node = process.execPath;
const vite = path.join(SITE, 'node_modules/vite/bin/vite.js');
const arquivos = (pasta, fim) => fs.readdirSync(path.join(RAIZ, pasta)).filter((f) => f.endsWith(fim)).sort().map((f) => `${pasta}/${f}`);
const nodeTest = (saida, ...resto) => ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${RELATOR}`, `--test-reporter-destination=${saida}`, ...resto];

/** Quanto um arquivo deve demorar, enquanto não há histórico neste PC: o tamanho dele diz quase a mesma ordem. */
const palpite = (f) => fs.statSync(path.join(RAIZ, f)).size;

function montar(pede) {
  const tem = (parte) => !pede || pede.partes.has(parte);
  const escolhidos = (campo, todos) => (!pede || pede[campo] === 'tudo' ? todos : todos.filter((f) => pede[campo].has(f)));
  const t = [];
  const rapida = (id, comandos, extra) => tem(id) && t.push({ id, tipo: 'rapida', etapa: 'rapida', peso: PESO.rapida, comandos, cwd: SITE, prazo: 300_000, ...extra });
  rapida('tokens', [['scripts/conferir-tokens.mjs']]);
  rapida('sobras', [['scripts/auditar-sobras.mjs'], ['scripts/auditar-sobras-js.mjs']]);
  rapida('build', [[vite, 'build', '--logLevel', 'warn']], { primeiro: true });
  rapida('orcamento', [['scripts/orcamento.mjs']]);

  if (tem('vitest')) {
    const saida = path.join(PASTA, 'vitest.json');
    const comum = ['--reporter=default', '--reporter=json', `--outputFile.json=${saida}`, `--maxWorkers=${PESO.vitest}`];
    const cli = path.join(SITE, 'node_modules/vitest/vitest.mjs');
    const todos = arquivos('site/src/testes', '.test.jsx').concat(arquivos('site/src/testes', '.test.js'));
    const quais = !pede || pede.vitest === 'tudo' ? [] : escolhidos('vitest', todos).map((f) => f.replace(/^site\//, ''));
    t.push({ id: 'vitest', ms: 60_000, tipo: 'vitest', etapa: 'vitest', peso: PESO.vitest, cwd: SITE, saida, quais, comandos: [[cli, 'run', ...comum, ...quais]], prazo: 600_000 });
  }
  if (tem('servidor')) {
    for (const f of escolhidos('backend', arquivos('backend/test', '.test.js'))) {
      const saida = path.join(PASTA, 'saida', `${path.basename(f)}.jsonl`);
      t.push({ id: f, ms: palpite(f), tipo: 'servidor', etapa: 'servidor', peso: PESO.servidor, cwd: BACKEND, saida, comandos: [nodeTest(saida, f.replace(/^backend\//, ''))], prazo: 600_000 });
    }
  }
  // A mesma suíte num Postgres só, que sobe uma vez; cada arquivo cria os próprios bancos nele.
  if (tem('servidor') && args.includes('--postgres')) {
    t.push({ id: 'preparar o Postgres', tipo: 'rapida', etapa: 'rapida', peso: 1, fazer: subirPostgres, primeiro: true });
    for (const f of escolhidos('backend', arquivos('backend/test', '.test.js'))) {
      const saida = path.join(PASTA, 'saida', `postgres-${path.basename(f)}.jsonl`);
      t.push({ id: `postgres:${f}`, ms: palpite(f), tipo: 'postgres', etapa: 'postgres', peso: PESO.postgres, cwd: BACKEND, saida, depende: ['preparar o Postgres'], comandos: [nodeTest(saida, f.replace(/^backend\//, ''))], prazo: 600_000 });
    }
  }
  if (tem('e2e')) {
    t.push({ id: 'preparar o navegador', tipo: 'rapida', etapa: 'rapida', peso: 2, cwd: SITE, comandos: [['e2e/preparar.mjs', PRONTO]], prazo: 300_000, primeiro: true });
    for (const f of escolhidos('e2e', arquivos('site/e2e', '.e2e.mjs'))) {
      const saida = path.join(PASTA, 'saida', `${path.basename(f)}.jsonl`);
      t.push({ id: f, ms: palpite(f), tipo: 'e2e', etapa: 'e2e', peso: PESO.e2e, cwd: SITE, saida, depende: ['preparar o navegador'], comandos: [nodeTest(saida, '--test-timeout=180000', f.replace(/^site\//, ''))], prazo: 400_000 });
    }
  }
  for (const id of ['estouro', 'acessibilidade']) {
    if (!tem(id)) continue;
    const saida = path.join(PASTA, 'saida', `${id}.json`);
    const rotas = pede && pede.rotas !== 'tudo' ? [...pede.rotas].join(',') : '';
    t.push({ id, ms: 300_000, tipo: 'auditoria', etapa: id, peso: PESO.auditoria, cwd: SITE, saida, depende: ['build'], comandos: [[`scripts/auditar-${id}.mjs`, '--json', saida, '--relatorio', path.join(REGISTROS, `${id}.md`), ...(rotas ? ['--rotas', rotas] : [])]], rotas, prazo: 1_200_000 });
  }
  return t;
}

// ---------- rodar uma tarefa ----------
const abertos = new Set();
/** Encerra um processo que a bateria abriu, com os filhos dele. */
const encerrar = (filho) => {
  if (filho.exitCode !== null || !filho.pid) return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(filho.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
  else filho.kill('SIGTERM');
};

function executar(comando, { cwd, env, registro, prazo }) {
  return new Promise((ok) => {
    const filho = spawn(node, comando, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', registro, registro], windowsHide: true });
    abertos.add(filho);
    let passou = false;
    const relogio = setTimeout(() => {
      passou = true;
      encerrar(filho);
    }, prazo);
    filho.once('error', () => ok({ codigo: 1 }));
    filho.once('exit', (codigo) => {
      clearTimeout(relogio);
      abertos.delete(filho);
      ok({ codigo, passou });
    });
  });
}

const navegadores = []; // { endereco, servidor }, um por arquivo do navegador que anda ao mesmo tempo
const livres = [];
async function pegarNavegador() {
  if (livres.length) return livres.pop();
  let ultimo;
  for (const channel of process.env.E2E_CANAL ? [process.env.E2E_CANAL] : ['chrome', 'msedge', undefined]) {
    try {
      const servidor = await chromium.launchServer({ headless: true, ...(channel && channel !== 'chromium' ? { channel } : {}) });
      navegadores.push(servidor);
      return servidor;
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`Nenhum navegador abriu: ${ultimo?.message}`);
}

let postgres; // { url, filho }
/** Sobe o Postgres dos testes num processo à parte (ou usa o de TESTE_POSTGRES_URL, que precisa ser desta máquina). */
function subirPostgres(registro) {
  const pronto = process.env.TESTE_POSTGRES_URL;
  if (pronto) {
    const daqui = URL.canParse(pronto) && ['127.0.0.1', 'localhost'].includes(new URL(pronto).hostname);
    if (!daqui) throw new Error('TESTE_POSTGRES_URL precisa ser o endereço de um Postgres desta máquina (127.0.0.1 ou localhost).');
    postgres = { url: pronto };
    return undefined;
  }
  const versao = /^\d+$/.test(opcao('--postgres') ?? '') ? opcao('--postgres') : '18';
  // detached: no Windows, um filho comum morre junto com a bateria, sem tempo de desligar o Postgres.
  const filho = fork(path.join(BACKEND, 'scripts/postgres-de-teste.js'), [versao], { cwd: BACKEND, stdio: ['ignore', registro, registro, 'ipc'], windowsHide: true, detached: true });
  postgres = { filho };
  return new Promise((ok, falha) => {
    filho.once('message', ({ url, erro }) => (url ? ok(void (postgres.url = url)) : falha(new Error(erro))));
    filho.once('exit', () => falha(new Error('o Postgres parou antes de subir')));
    setTimeout(() => falha(new Error('o Postgres não subiu em 5 min')), 300_000).unref();
  });
}
/** Desliga o Postgres e espera a pasta temporária dele sumir. */
async function pararPostgres() {
  const filho = postgres?.filho;
  if (!filho || filho.exitCode !== null) return;
  const fim = new Promise((r) => filho.once('exit', r));
  if (filho.connected) filho.send('parar');
  await fim;
}

async function rodar(t) {
  const inicio = Date.now();
  const caminho = path.join(REGISTROS, `${t.id.replace(/[^\w.-]+/g, '_')}.txt`);
  const registro = fs.openSync(caminho, 'w');
  if (t.saida) {
    fs.mkdirSync(path.dirname(t.saida), { recursive: true });
    fs.rmSync(t.saida, { force: true });
  }
  const navegador = t.tipo === 'e2e' ? await pegarNavegador() : null;
  const env = {
    AUDITORIA_PAGINAS: '16',
    // Fora da etapa do Postgres os testes do servidor usam o PGlite, mesmo com o endereço no terminal; e nunca o banco de ninguém.
    TESTE_POSTGRES_URL: t.tipo === 'postgres' ? postgres.url : undefined,
    DATABASE_URL: undefined,
    ...(navegador && { E2E_PRONTO: PRONTO, E2E_NAVEGADOR: navegador.wsEndpoint() }),
  };
  let fim = { codigo: 0 };
  let erro;
  if (t.fazer) await Promise.resolve().then(() => t.fazer(registro)).catch((e) => (erro = e.message));
  for (const c of t.comandos ?? []) {
    const r = await executar(c, { cwd: t.cwd, env, registro, prazo: t.prazo });
    if (r.codigo !== 0) fim = r;
  }
  fs.closeSync(registro);
  // Navegador que caiu junto com o arquivo não volta para a fila.
  if (navegador && navegador.process().exitCode === null) livres.push(navegador);
  const r = { ...ler(t, fim), ms: Date.now() - inicio, registro: caminho };
  if (erro) r.falhas.push({ falhou: t.id, erro });
  if (fim.passou) r.falhas.push({ falhou: t.id, erro: `passou do prazo de ${tempo(t.prazo)}` });
  r.ok = !r.falhas.length;
  dizer(t, r);
  return r;
}

/** Lê o que a tarefa deixou. Saída com erro que nenhum teste explica (não abriu, caiu no meio) também é falha. */
function ler(t, { codigo }) {
  const r = { testes: 0, passaram: 0, pulados: 0, falhas: [], porArquivo: [] };
  if (t.tipo === 'vitest') {
    const j = lerJson(t.saida);
    for (const a of j?.testResults ?? []) {
      r.porArquivo.push({ id: `site/${path.relative(SITE, a.name).replace(/\\/g, '/')}`, ms: a.endTime - a.startTime });
      for (const u of a.assertionResults) if (u.status === 'failed') r.falhas.push({ falhou: `${path.basename(a.name)}: ${u.fullName}`, erro: (u.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 300) });
      if (a.status === 'failed' && !a.assertionResults.some((u) => u.status === 'failed')) r.falhas.push({ falhou: path.basename(a.name), erro: (a.message ?? '').split('\n')[0].slice(0, 300) });
    }
    Object.assign(r, { testes: j?.numTotalTests ?? 0, passaram: j?.numPassedTests ?? 0, pulados: (j?.numPendingTests ?? 0) + (j?.numTodoTests ?? 0) });
  } else if (['servidor', 'postgres', 'e2e'].includes(t.tipo)) {
    const linhas = fs.existsSync(t.saida) ? fs.readFileSync(t.saida, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    r.falhas.push(...linhas.filter((l) => l.falhou));
    const conta = linhas.find((l) => l.testes !== undefined);
    if (conta) Object.assign(r, { testes: conta.testes, passaram: conta.passaram, pulados: conta.pulados });
    else r.falhas.push({ falhou: t.id, erro: 'terminou sem contar os testes' });
  } else if (t.tipo === 'auditoria') {
    const j = lerJson(t.saida);
    if (!j) r.falhas.push({ falhou: t.id, erro: 'terminou sem resultado' });
    else {
      const { novos, conhecidos } = comparar(t.id, j.linhas);
      Object.assign(r, { testes: j.telas, achados: j.linhas.length, conhecidos, contas: contar(j.linhas) });
      r.falhas.push(...novos.map((n) => ({ falhou: n, erro: 'achado novo da auditoria' })), ...j.erros.map((e) => ({ falhou: t.id, erro: e })));
    }
    return r;
  }
  if (codigo !== 0 && !r.falhas.length) r.falhas.push({ falhou: t.id, erro: `saiu com código ${codigo}` });
  return r;
}

// ---------- achados das auditorias ----------
// As auditorias acusam coisas já vistas e aceitas. A bateria só fica vermelha com o que não está em achados-conhecidos.json: outro
// elemento, outra tela ou mais vezes que antes. Os números do texto (12,4 px) variam um pouco e não contam.
const chave = (l) => `${l.cenario} | ${l.tipo} | ${l.el}`.replace(/\d+([.,]\d+)?(?= ?(px|:1))/g, 'N');
const contar = (linhas) => linhas.reduce((m, l) => ((m[chave(l)] = (m[chave(l)] ?? 0) + 1), m), {});
function comparar(id, linhas) {
  const antes = lerJson(CONHECIDOS, {})[id] ?? {};
  const novos = args.includes('--aceitar-auditorias') ? [] : Object.entries(contar(linhas)).filter(([k, n]) => n > (antes[k] ?? 0)).map(([k, n]) => `${k} (${n} vez${n > 1 ? 'es' : ''}, antes ${antes[k] ?? 0})`);
  return { novos, conhecidos: linhas.length };
}

// ---------- a vez de cada um ----------
// Duas baterias juntas neste PC passariam dos 70% e uma deixaria a outra lenta: a segunda espera. A vez vale enquanto o arquivo
// é renovado; se a bateria dona dela for encerrada de repente, em 30 s a próxima entra.
async function esperarVez() {
  for (let avisou = false; ; ) {
    try {
      fs.writeFileSync(VEZ, JSON.stringify({ pid: process.pid, pasta: RAIZ }), { flag: 'wx' });
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const idade = Date.now() - (fs.statSync(VEZ, { throwIfNoEntry: false })?.mtimeMs ?? 0);
      if (idade > 30_000) fs.rmSync(VEZ, { force: true });
      else {
        if (!avisou) console.log(`Outra bateria está rodando em ${lerJson(VEZ, {}).pasta ?? 'outra pasta'}. Esta começa quando ela terminar.`);
        avisou = true;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
  const renovar = setInterval(() => fs.utimesSync(VEZ, new Date(), new Date()), 10_000);
  return () => {
    clearInterval(renovar);
    if (lerJson(VEZ, {}).pid === process.pid) fs.rmSync(VEZ, { force: true });
  };
}

/** Uso de processador do PC inteiro (não só da bateria), medido a cada segundo. */
function medirPC() {
  const soma = () => os.cpus().reduce((s, { times: x }) => ({ livre: s.livre + x.idle, total: s.total + x.user + x.nice + x.sys + x.idle + x.irq }), { livre: 0, total: 0 });
  const comeco = soma();
  let antes = comeco;
  let acima = 0;
  let vezes = 0;
  const uso = (a, b) => Math.round(100 * (1 - (b.livre - a.livre) / Math.max(1, b.total - a.total)));
  const relogio = setInterval(() => {
    const agora = soma();
    vezes += 1;
    if (uso(antes, agora) > 70) acima += 1;
    antes = agora;
  }, 1000);
  return () => {
    clearInterval(relogio);
    return { media: uso(comeco, soma()), acima: Math.round((100 * acima) / Math.max(1, vezes)) };
  };
}

// ---------- telas do terminal ----------
let feitas = 0;
let total = 0;
function dizer(t, r) {
  feitas += 1;
  const conta = r.achados !== undefined ? `${r.testes} telas e estados, ${r.achados} achados` : r.testes ? `${r.testes} testes` : '';
  console.log(`${String(feitas).padStart(3)}/${total} ${r.ok ? 'ok    ' : 'FALHOU'} ${t.id}${conta && ` · ${conta}`} · ${tempo(r.ms)}`);
  for (const f of r.ok ? [] : r.falhas.slice(0, 5)) console.log(`        ${f.falhou}: ${f.erro}`);
}

function resumo(tarefas, resultados, { ms, pc, inicios }) {
  const linhas = [];
  const por = Object.groupBy(tarefas, (t) => t.etapa);
  linhas.push('', 'Etapa            Testes  Passaram  Falharam  Pulados  Duração');
  const soma = { testes: 0, passaram: 0, falharam: 0, pulados: 0 };
  for (const [etapa, nome] of Object.entries(NOMES)) {
    const daEtapa = (por[etapa] ?? []).map((t) => ({ t, r: resultados.get(t.id) }));
    if (!daEtapa.length) continue;
    const de = (campo) => daEtapa.reduce((s, { r }) => s + (r[campo] ?? 0), 0);
    const falharam = daEtapa.reduce((s, { r }) => s + r.falhas.length, 0);
    const [ini, fim] = [Math.min(...daEtapa.map(({ t }) => inicios.get(t.id) ?? Infinity)), Math.max(...daEtapa.map(({ t, r }) => (inicios.get(t.id) ?? 0) + r.ms))];
    const auditoria = daEtapa[0].t.tipo === 'auditoria';
    if (!auditoria) for (const [k, v] of [['testes', de('testes')], ['passaram', de('passaram')], ['falharam', falharam], ['pulados', de('pulados')]]) soma[k] += v;
    const n = (v, tam) => String(v).padStart(tam);
    const numeros = auditoria ? `${n(de('testes'), 6)} telas e estados, ${de('achados')} achados, ${falharam} novos` : etapa === 'rapida' ? `${n(daEtapa.length, 6)} conferências, ${falharam} com falha` : `${n(de('testes'), 6)}${n(de('passaram'), 10)}${n(falharam, 10)}${n(de('pulados'), 9)}`;
    linhas.push(`${nome.padEnd(17)}${numeros.padEnd(35)}  ${tempo(Math.max(0, fim - ini))}`);
  }
  linhas.push(`${'Total'.padEnd(17)}${String(soma.testes).padStart(6)}${String(soma.passaram).padStart(10)}${String(soma.falharam).padStart(10)}${String(soma.pulados).padStart(9)}  ${tempo(ms)}`);
  const lentos = tarefas.filter((t) => t.tipo !== 'vitest').map((t) => ({ id: t.id, ms: resultados.get(t.id).ms })).concat(resultados.get('vitest')?.porArquivo ?? []).sort((a, b) => b.ms - a.ms).slice(0, 10);
  linhas.push('', 'Os dez mais lentos', ...lentos.map((l, i) => `${String(i + 1).padStart(3)}. ${l.id} · ${tempo(l.ms)}`));
  const falhas = tarefas.filter((t) => !resultados.get(t.id).ok);
  const semRodar = falhas.filter((t) => resultados.get(t.id).naoRodou);
  if (falhas.length) linhas.push('', 'O que falhou', ...falhas.filter((t) => !semRodar.includes(t)).flatMap((t) => [`  ${t.id}${resultados.get(t.id).registro ? ` (registro: ${resultados.get(t.id).registro})` : ''}`, ...resultados.get(t.id).falhas.map((f) => `    ${f.falhou}: ${f.erro}`)]));
  if (semRodar.length) linhas.push('', `Não rodaram, por causa de uma falha acima: ${semRodar.map((t) => t.id).join(', ')}`);
  linhas.push('', `${LUGARES} de ${os.availableParallelism()} processadores para a bateria. Uso do PC inteiro: média de ${pc.media}%, acima de 70% em ${pc.acima}% do tempo.`);
  linhas.push(falhas.length ? 'Resultado: FALHOU' : 'Resultado: passou');
  return linhas.join('\n');
}

// ---------- vai ----------
const soTocados = args.includes('--tocados');
let pede = null;
if (soTocados) {
  const lista = mudados();
  if (!lista.length) {
    console.log('Nada mudou.');
    process.exit(0);
  }
  pede = oQueRodar(RAIZ, lista);
  console.log(`${lista.length} arquivo(s) mudado(s):\n${pede.motivos.map((m) => `  ${m}`).join('\n')}`);
}
const etapas = opcao('--etapas')?.split(',');
let tarefas = montar(pede);
if (etapas) {
  const doPedido = new Set(tarefas.filter((t) => etapas.includes(t.etapa) || etapas.includes(t.id)).map((t) => t.id));
  for (const t of tarefas) if (doPedido.has(t.id)) (t.depende ?? []).forEach((id) => doPedido.add(id));
  tarefas = tarefas.filter((t) => doPedido.has(t.id));
}
const historico = lerJson(HISTORICO, {});
tarefas = ordenar(tarefas, historico);
tarefas = [...tarefas.filter((t) => t.primeiro), ...tarefas.filter((t) => !t.primeiro)];
total = tarefas.length;
if (!total) {
  console.log('Nenhum teste a rodar para esta mudança.');
  process.exit(0);
}
if (args.includes('--mostrar')) {
  console.log(tarefas.map((t) => `  ${t.id}${t.quais?.length ? `: ${t.quais.join(' ')}` : t.rotas ? `: ${t.rotas}` : ''}`).join('\n'));
  process.exit(0);
}

os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); // os filhos herdam
const devolverVez = await esperarVez();
let parando = false;
async function limpar() {
  for (const f of abertos) encerrar(f);
  await Promise.all([pararPostgres(), ...navegadores.map((n) => n.close().catch(() => {}))]);
  devolverVez();
}
for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sinal, () => {
    if (parando) return;
    parando = true;
    limpar().finally(() => process.exit(130));
  });
}
fs.rmSync(PRONTO, { recursive: true, force: true });
fs.rmSync(REGISTROS, { recursive: true, force: true });
fs.mkdirSync(REGISTROS, { recursive: true });

console.log(`${total} tarefas, até ${LUGARES} processos ao mesmo tempo (${NAVEGADORES} arquivos do navegador).`);
const inicio = Date.now();
const inicios = new Map();
const fimDaMedida = medirPC();
let resultados;
try {
  resultados = await rodarFila(tarefas, {
    lugares: LUGARES,
    juntas: { e2e: NAVEGADORES, postgres: NO_POSTGRES, auditoria: 1 },
    rodar: (t) => {
      inicios.set(t.id, Date.now());
      return rodar(t);
    },
  });
} finally {
  await limpar();
}
const ms = Date.now() - inicio;

for (const t of tarefas) {
  const r = resultados.get(t.id);
  // Vitest e auditorias com só uma parte das telas não dizem quanto demora a tarefa inteira.
  const parcial = pede && ['vitest', 'auditoria'].includes(t.tipo);
  if (r.ms) historico[t.id] = { ms: parcial ? historico[t.id]?.ms : r.ms, falhas: notaDeFalhas(historico[t.id]?.falhas, !r.ok) };
}
fs.writeFileSync(HISTORICO, JSON.stringify(historico));
if (args.includes('--aceitar-auditorias')) {
  const conhecidos = lerJson(CONHECIDOS, {});
  for (const id of ['estouro', 'acessibilidade']) if (resultados.get(id)?.contas) conhecidos[id] = Object.fromEntries(Object.entries(resultados.get(id).contas).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(CONHECIDOS, `${JSON.stringify(conhecidos, null, 1)}\n`);
}
const texto = resumo(tarefas, resultados, { ms, pc: fimDaMedida(), inicios });
console.log(texto);
fs.writeFileSync(path.join(PASTA, 'resumo.txt'), `${texto}\n`);
process.exit(tarefas.some((t) => !resultados.get(t.id).ok) ? 1 : 0);

/**
 * Teste de robustez: várias pessoas usando a API ao mesmo tempo (feed, placar, post, perfil, carteira, curtir, comentar,
 * postar, remover o próprio post, destaque e entrar), com a semana virando no meio. Uso (na pasta backend):
 *   node bench/concorrencia.js                                         # PGlite numa pasta temporária
 *   node bench/concorrencia.js --banco=postgres://postgres@127.0.0.1:5432/postgres   # Postgres LOCAL
 *   node bench/concorrencia.js --banco=... --pessoas=40 --segundos=40
 * Com --banco, cria um banco novo e descartável nesse servidor e o apaga no fim; só aceita servidor desta máquina.
 * PGlite tem uma conexão só: travas entre transações (deadlock) só aparecem com um Postgres de verdade.
 *
 * Mostra status e tempos por rota, a memória da API depois de cada rodada (com coleta de lixo) e confere se os resumos
 * (placar, contadores) batem com o livro-razão. Sai com código 1 se houver erro 5xx, pedido sem resposta ou resumo errado.
 */
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { abrirBanco } from '../src/db.js';
import { gerarHash } from '../src/senha.js';
import { diferencasDosResumos } from './conferir-resumos.js';
import { semearCarga } from './semear-carga.js';

const texto = (n, padrao) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? padrao;
const PESSOAS = Number(texto('pessoas', 40));
const SEGUNDOS = Number(texto('segundos', 40));
const RODADAS = 4;
const SENHA = 'senha-forte-123';
const servidorPg = texto('banco');

const pasta = mkdtempSync(join(tmpdir(), 'engajadev-carga-'));
let url;
let apagarBanco = async () => {};
if (servidorPg) {
  const alvo = new URL(servidorPg);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(alvo.hostname)) {
    console.error('Este teste só roda num Postgres desta máquina (127.0.0.1 ou localhost).');
    process.exit(1);
  }
  const nome = `engajadev_carga_${process.pid}`;
  const mandar = async (sql) => {
    const c = new pg.Client({ connectionString: servidorPg });
    await c.connect();
    await c.query(sql).finally(() => c.end());
  };
  await mandar(`CREATE DATABASE ${nome}`);
  apagarBanco = () => mandar(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
  alvo.pathname = `/${nome}`;
  url = alvo.toString();
}
const abrir = () => abrirBanco(url ? { url } : { pasta: join(pasta, 'pglite') });

const portaLivre = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

let api;
let falhou = false;
try {
  // ---- dados: 2.500 pessoas, 10 mil posts, cerca de 110 mil lançamentos; as primeiras PESSOAS entram com senha de verdade
  let db = await abrir();
  await semearCarga(db, { U: 2500, P: 10_000, C: 40_000, COM: 20_000 });
  const agora = Date.now();
  await db.run('UPDATE usuarios SET senha_hash = ? WHERE id <= ?', [await gerarHash(SENHA), PESSOAS]);
  for (let i = 1; i <= PESSOAS; i += 1) {
    await db.run('INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em) VALUES (?, ?, ?, ?)', [
      createHash('sha256').update(`tok-${i}`).digest('hex'),
      i,
      agora,
      agora + 86_400_000,
    ]);
  }
  await db.fechar();

  const regras = join(pasta, 'regras.json');
  // sem espera entre curtidas nem limite de posts: em segundos, cada pessoa faz o que faria em horas
  writeFileSync(regras, JSON.stringify({ limites: { cooldownSegundos: 0, postsPorDia: 0, pontosDiariosEngajador: 0, pontosDiariosCriador: 0 } }));

  const porta = await portaLivre();
  const base = `http://127.0.0.1:${porta}`;
  let saida = '';
  api = fork(new URL('./api-medida.js', import.meta.url), {
    execArgv: ['--expose-gc'],
    silent: true,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(porta),
      DATABASE_URL: url ?? '',
      PGLITE_DIR: join(pasta, 'pglite'),
      REGRAS_PATH: regras,
      TRUST_PROXY: '1',
      PROXY_SEGREDO: '',
      EMAIL_TRANSPORTE: 'console',
      ADMIN_EMAILS: 'p1@ex.com=@pessoa1',
      LOG_PEDIDOS: '0',
      // cada pessoa daqui pede dezenas de vezes por segundo, muito além de gente de verdade
      LIMITE_API_LEITURAS_POR_MIN: '1000000',
      LIMITE_API_ESCRITAS_POR_MIN: '1000000',
    },
  });
  api.stdout.on('data', (d) => (saida += d));
  api.stderr.on('data', (d) => (saida += d));
  let caiu = null;
  api.on('exit', (codigo) => (caiu = codigo));
  await new Promise((ok, falha) => {
    api.once('message', ok);
    api.once('exit', () => falha(new Error(`a API não subiu:\n${saida}`)));
  });
  const memoria = () =>
    new Promise((ok) => {
      api.once('message', ok);
      api.send('memoria');
    });

  // ---- carga
  const medidas = new Map(); // rota -> { tempos, status }
  async function pedir(rota, eu, metodo, caminho, corpo) {
    const ini = performance.now();
    let status = 'sem resposta';
    let dados = null;
    try {
      const r = await fetch(base + caminho, {
        method: metodo,
        headers: { 'content-type': 'application/json', cookie: `engajadev_sessao=tok-${eu}`, 'x-forwarded-for': `10.0.${eu >> 8}.${eu & 255}` },
        body: corpo && JSON.stringify(corpo),
        signal: AbortSignal.timeout(30_000),
      });
      dados = await r.json().catch(() => null);
      status = r.status;
    } catch {
      /* contado como "sem resposta" */
    }
    const m = medidas.get(rota) ?? { tempos: [], status: {} };
    m.tempos.push(performance.now() - ini);
    m.status[status] = (m.status[status] ?? 0) + 1;
    medidas.set(rota, m);
    return dados;
  }
  const sorteio = (n) => Math.floor(Math.random() * n);
  let nPost = 0;
  // Os posts mais novos recebem quase tudo, como num feed de verdade.
  const quentes = [9999, 9998, 9997, 9996, 9995];
  const quente = () => quentes[sorteio(quentes.length)];
  const ACOES = [
    [22, (eu) => pedir('feed', eu, 'GET', '/api/posts')],
    [16, (eu) => pedir('placar', eu, 'GET', `/api/rankings?periodo=${['semana', 'geral'][sorteio(2)]}&tipo=${['engajador', 'criador'][sorteio(2)]}`)],
    [10, (eu) => pedir('post', eu, 'GET', `/api/posts/${quente()}`)],
    [6, (eu) => pedir('perfil', eu, 'GET', `/api/usuarios/pessoa${1 + sorteio(PESSOAS)}`)],
    [10, (eu) => pedir('destaque (ver)', eu, 'GET', '/api/posts/destaque')],
    [6, (eu) => pedir('carteira', eu, 'GET', '/api/carteira')],
    [14, (eu) => pedir('curtir', eu, 'POST', `/api/posts/${quente()}/curtida`)],
    [6, (eu) => pedir('descurtir', eu, 'DELETE', `/api/posts/${quente()}/curtida`)],
    [8, (eu) => pedir('comentar', eu, 'POST', `/api/posts/${quente()}/comentarios`, { texto: 'Comentário caprichado sobre o post, com detalhes.' })],
    [
      6,
      async (eu) => {
        nPost += 1;
        const r = await pedir('postar', eu, 'POST', '/api/posts', { url: `https://dev.to/carga/${process.pid}-${nPost}`, titulo: `Post de carga ${nPost}` });
        if (!r?.post) return;
        quentes[sorteio(quentes.length)] = r.post.id;
        const sorte = sorteio(3);
        if (sorte === 0) await pedir('destaque (resgatar)', eu, 'POST', '/api/premios/2/resgatar', { postId: r.post.id });
        if (sorte === 1) {
          await new Promise((ok) => setTimeout(ok, 50));
          await pedir('remover post', eu, 'DELETE', `/api/posts/${r.post.id}`);
        }
      },
    ],
    [2, (eu) => pedir('entrar', eu, 'POST', '/api/auth/entrar', { email: `p${eu}@ex.com`, senha: SENHA })],
  ];
  const total = ACOES.reduce((s, [peso]) => s + peso, 0);
  async function pessoa(eu, fim) {
    while (performance.now() < fim && caiu === null) {
      let n = sorteio(total);
      const [, fazer] = ACOES.find(([peso]) => (n -= peso) < 0);
      await fazer(eu);
    }
  }

  console.log(`${PESSOAS} pessoas ao mesmo tempo por ${SEGUNDOS} s, banco: ${url ? 'Postgres' : 'PGlite'}`);
  const heaps = [];
  for (let rodada = 1; rodada <= RODADAS && caiu === null; rodada += 1) {
    const fim = performance.now() + (SEGUNDOS * 1000) / RODADAS;
    // No meio da rodada a janela da semana muda (como na virada): o placar da semana é refeito com todo mundo usando.
    const virar = setTimeout(
      () => pedir('virar a semana (admin)', 1, 'PUT', '/api/admin/regras', { 'periodo.inicioSemanaHora': rodada }),
      (SEGUNDOS * 1000) / RODADAS / 2,
    );
    await Promise.all(Array.from({ length: PESSOAS }, (_, i) => pessoa(i + 1, fim)));
    clearTimeout(virar);
    if (caiu !== null) break;
    const m = await memoria();
    heaps.push(m.heapUsed / 1048576);
    console.log(`rodada ${rodada}: memória em uso ${(m.heapUsed / 1048576).toFixed(1)} MB (processo ${(m.rss / 1048576).toFixed(0)} MB)`);
  }

  // ---- resultado
  let ruins = 0;
  let pedidos = 0;
  console.log(`\n${'rota'.padEnd(24)}${'pedidos'.padStart(8)}${'p50'.padStart(8)}${'p95'.padStart(8)}${'p99'.padStart(8)}  status`);
  for (const [rota, { tempos, status }] of medidas) {
    tempos.sort((a, b) => a - b);
    const q = (f) => tempos[Math.min(tempos.length - 1, Math.floor(tempos.length * f))].toFixed(0);
    pedidos += tempos.length;
    for (const [s, n] of Object.entries(status)) if (!(Number(s) < 500)) ruins += n;
    console.log(`${rota.padEnd(24)}${String(tempos.length).padStart(8)}${q(0.5).padStart(8)}${q(0.95).padStart(8)}${q(0.99).padStart(8)}  ${JSON.stringify(status)}`);
  }
  console.log(`\n${pedidos} pedidos (${Math.round(pedidos / SEGUNDOS)}/s), ${ruins} com erro 5xx ou sem resposta`);
  if (caiu !== null) console.log(`A API CAIU no meio do teste (código ${caiu})`);
  const erros = {};
  for (const linha of saida.split('\n')) {
    if (!linha.includes('"nivel":"erro"')) continue;
    const e = JSON.parse(linha);
    const chave = `${e.metodo} ${e.rota}: ${e.pilha.split('\n')[0]}`;
    erros[chave] = (erros[chave] ?? 0) + 1;
  }
  for (const [e, n] of Object.entries(erros)) console.log(`  ${n}x ${e}`);

  const caiuNoMeio = caiu !== null; // daqui em diante quem encerra a API é este script
  await new Promise((ok) => {
    if (caiuNoMeio) return ok();
    api.once('exit', ok);
    api.disconnect();
  });
  db = await abrir();
  const diferencas = await diferencasDosResumos(db);
  await db.fechar();
  console.log(`resumos que não batem com o livro-razão: ${JSON.stringify(diferencas)}`);
  falhou = ruins > 0 || caiuNoMeio || Object.values(diferencas).some((n) => n > 0);
} finally {
  if (api?.exitCode === null) api.kill();
  await apagarBanco();
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(falhou ? 1 : 0);

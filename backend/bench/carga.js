/**
 * Medição de desempenho da API com bastante dado. Uso (na pasta backend):
 *   node bench/carga.js                 # todas as migrations
 *   node bench/carga.js --ate=5         # só até a migration 5 (o "antes" dos índices novos)
 *   node bench/carga.js --cache=10000   # com o placar guardado por 10 s, como em produção
 *   node bench/carga.js --usuarios=5000 --posts=50000 --curtidas=200000 --segundos=3 --conc=4
 * Banco descartável (PGlite na memória), semeado direto por SQL. Não toca em nenhum banco de verdade.
 * Mede cada rota com algumas conexões ao mesmo tempo e mostra requisições por segundo e p50/p95 em ms.
 */
import { semearCarga } from './semear-carga.js';
import { abrirBanco } from '../src/db.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { criarApp } from '../src/app.js';

const arg = (n, padrao) => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? padrao);
const U = arg('usuarios', 5000);
const P = arg('posts', 50000);
const C = arg('curtidas', 200000);
const COM = arg('comentarios', 100000);
const SEG = arg('segundos', 3);
const CONC = arg('conc', 4);
const ATE = arg('ate', 9999);
const CACHE = arg('cache', 0);

const db = await abrirBanco({ migrar: false });
await migrar(db, MIGRACOES.filter((m) => m.versao <= ATE));
console.log(`migrations aplicadas: até ${Math.min(ATE, MIGRACOES.at(-1).versao)}`);

await semearCarga(db, { U, P, C, COM });

// o limite geral por IP da API não pode barrar a medição (tudo sai do mesmo IP)
const app = await criarApp({ db, agora: () => Date.now(), cacheRankingMs: CACHE, limitesApi: { leiturasPorMin: 1e9, escritasPorMin: 1e9 } });
const servidor = app.listen(0);
const base = `http://127.0.0.1:${servidor.address().port}`;

const ROTAS = [
  ['feed (1ª página)', '/api/posts'],
  ['feed (página funda, antes=1000)', '/api/posts?antes=1000'],
  ['feed filtrado por rede', '/api/posts?rede=youtube'],
  ['placar semana engajador', '/api/rankings?periodo=semana&tipo=engajador'],
  ['placar semana criador', '/api/rankings?periodo=semana&tipo=criador'],
  ['placar geral engajador', '/api/rankings?periodo=geral&tipo=engajador'],
  ['placar geral criador', '/api/rankings?periodo=geral&tipo=criador'],
  ['perfil público (pessoa grande)', '/api/usuarios/pessoa1'],
  ['perfil público (pessoa comum)', '/api/usuarios/pessoa2500'],
  ['prêmios', '/api/premios'],
  ['carteira + extrato (pessoa grande)', '/api/carteira', 'tok-top'],
  ['carteira + extrato (pessoa comum)', '/api/carteira', 'tok-comum'],
  ['extrato, página funda', '/api/carteira?antes=500000', 'tok-top'],
  ['post com comentários', '/api/posts/25001'],
  ['comentários do post (1ª página)', '/api/posts/25001/comentarios'],
];

async function medir([nome, caminho, token]) {
  const headers = token ? { cookie: `engajadev_sessao=${token}` } : {};
  const tempos = [];
  let tamanho = 0;
  const fim = performance.now() + SEG * 1000;
  const um = async () => {
    while (performance.now() < fim) {
      const ini = performance.now();
      const r = await fetch(base + caminho, { headers });
      const corpo = await r.text();
      if (r.status !== 200) throw new Error(`${caminho}: ${r.status} ${corpo.slice(0, 120)}`);
      tamanho = corpo.length;
      tempos.push(performance.now() - ini);
    }
  };
  await Promise.all(Array.from({ length: CONC }, um));
  tempos.sort((a, b) => a - b);
  const q = (f) => tempos[Math.min(tempos.length - 1, Math.floor(tempos.length * f))];
  console.log(
    `${nome.padEnd(36)} ${String(Math.round(tempos.length / SEG)).padStart(6)} req/s  p50 ${q(0.5).toFixed(1).padStart(7)} ms  p95 ${q(0.95).toFixed(1).padStart(7)} ms  ${(tamanho / 1024).toFixed(1).padStart(6)} KB`,
  );
}

for (const r of ROTAS) await medir(r);
servidor.close();
await db.fechar();

// A posição de quem está logado, com 10 mil contas e muitos empates: a mesma ordem do placar inteiro, sem deixar o placar lento.
// Em `npm test` roda no PGlite; em `npm run test:postgres -- 18 test/posicao-com-10-mil-contas.test.js`, num Postgres de verdade,
// onde entra também a medida de tempo (o PGlite tem uma conexão só, então nele um pedido sempre espera o outro).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { POSTGRES_REAL } from './postgres.js';
import { criarCache } from '../src/cache.js';
import { calcularRanking, voceNoRanking } from '../src/rankings.js';

const CONTAS = 10_000;
const PLACARES = [['semana', 'engajador'], ['semana', 'criador'], ['geral', 'engajador'], ['geral', 'criador'], ['geral', 'total']];
const nome = ([periodo, tipo]) => `${periodo} ${tipo}`;
const url = ([periodo, tipo]) => `/api/rankings?periodo=${periodo}&tipo=${tipo}`;
const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const pior = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.95)];
const ms = (n) => `${n.toFixed(1)} ms`;

describe(`minha posição com ${CONTAS} contas`, () => {
  let amb, eu, ctx;
  before(async () => {
    amb = await criarAmbiente({ limitesApi: { leiturasPorMin: 100_000 } }); // a medida abre o placar mais vezes do que uma pessoa abriria
    eu = await amb.pessoa('logada');
    // 97 totais para 10 mil pessoas: cerca de cem em cada um, chegando em só 5 instantes, para o desempate ir até o número da conta
    await amb.db.run(
      `INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em)
       SELECT 'Pessoa ' || i, 'p' || i, 'p' || i || '@ex.com', 'x', 1 FROM generate_series(1, ${CONTAS}) i`,
    );
    await amb.db.run(
      `INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em)
       SELECT u.id, v.tipo, v.papel, 10 + (u.id * 7919 + v.soma) % 97, CAST(? AS BIGINT) + u.id % 5
       FROM usuarios u CROSS JOIN (VALUES ('curtir', 'engajador', 0), ('curtida_recebida', 'criador', 31)) v(tipo, papel, soma)`,
      [amb.relogio.agora],
    );
    await amb.db.exec('ANALYZE');
    const regras = { periodo: { fusoHorarioMinutos: -180, inicioSemanaDia: 1, inicioSemanaHora: 0 }, ranking: { tamanho: 50, limiarTopGeral: 10 } };
    ctx = { db: amb.db, cache: criarCache(), agora: () => amb.relogio.agora, regras: () => regras }; // sem guardar nada: o pior caso
  });
  after(() => amb.fechar());

  for (const placar of PLACARES) {
    test(`${nome(placar)}: posição, pontos e vizinhos iguais aos da lista inteira, também nos empates`, async (t) => {
      const [periodo, tipo] = placar;
      const inteira = (await calcularRanking(ctx, { periodo, tipo, limite: -1 })).pessoas;
      const lista = await calcularRanking(ctx, { periodo, tipo });
      assert.equal(inteira.length, CONTAS + 1);
      assert.equal(lista.pessoas.length, 50);
      // a divisa da lista, um grupo inteiro de empatados no meio, os últimos e gente espalhada pelo resto
      const meio = inteira[CONTAS / 2].pontos;
      const empatados = inteira.filter((p) => p.pontos === meio);
      const quem = new Set([...inteira.slice(45, 60), ...empatados, ...inteira.slice(-5), ...inteira.filter((_, i) => i % 200 === 0)]);
      for (const p of quem) {
        const i = p.posicao - 1;
        assert.deepEqual(
          await voceNoRanking(ctx, p.id, { periodo, tipo }, lista),
          { posicao: p.posicao, pontos: p.pontos, vizinhos: [...inteira.slice(Math.max(0, i - 2), i), ...inteira.slice(i + 1, i + 3)] },
          `${p.usuario}, em ${p.posicao}º`,
        );
      }
      const minha = inteira.find((p) => p.id === eu.id);
      const { voce } = (await eu.get(url(placar))).body;
      assert.deepEqual([voce.posicao, voce.pontos], [minha.posicao, minha.pontos], 'pela API, com login');
      t.diagnostic(`${quem.size} pessoas conferidas, ${empatados.length} delas empatadas em ${meio} pontos`);
    });
  }

  test('perguntar a posição não deixa o placar lento', { skip: POSTGRES_REAL ? false : 'mede várias conexões: npm run test:postgres' }, async (t) => {
    const visita = amb.leitor(); // sem pontos: a posição dela não é calculada
    const medir = async (vezes, fazer) => {
      const tempos = [];
      for (let i = 0; i < vezes; i++) {
        const inicio = performance.now();
        await fazer(i);
        tempos.push(performance.now() - inicio);
      }
      return tempos;
    };
    const abrir = (quem, placar) => async () => assert.equal((await quem.get(url(placar))).status, 200);
    for (const placar of PLACARES) {
      const [periodo, tipo] = placar;
      await medir(5, abrir(eu, placar)); // aquece
      const sem = await medir(40, abrir(visita, placar));
      const com = await medir(40, abrir(eu, placar));
      // dez pessoas diferentes de cada vez perguntam a posição, sem parar, enquanto o placar é aberto
      const lista = await calcularRanking(ctx, { periodo, tipo });
      let seguir = true;
      let perguntas = 0;
      const gente = Array.from({ length: 10 }, async (_, k) => {
        for (let i = k; seguir; i += 10) {
          await voceNoRanking(ctx, eu.id + 1 + ((i * 37) % CONTAS), { periodo, tipo }, lista);
          perguntas++;
        }
      });
      let cheio;
      try {
        cheio = await medir(40, abrir(visita, placar));
      } finally {
        seguir = false;
        await Promise.all(gente);
      }
      t.diagnostic(`${nome(placar)}: sem login ${ms(mediana(sem))}; com a posição ${ms(mediana(com))}; com 10 pessoas perguntando sem parar (${perguntas} perguntas) ${ms(mediana(cheio))}, 95% até ${ms(pior(cheio))}`);
      // folga grande: a máquina de quem testa varia; o que não pode é ir para a casa dos segundos
      assert.ok(mediana(com) - mediana(sem) < 100, `a posição custou ${ms(mediana(com) - mediana(sem))} em ${nome(placar)}`);
      assert.ok(pior(cheio) < 500, `o placar levou ${ms(pior(cheio))} em ${nome(placar)}`);
    }
  });
});

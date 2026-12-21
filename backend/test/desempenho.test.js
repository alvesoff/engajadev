import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco } from '../src/db.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { criarApp } from '../src/app.js';
import { criarCache } from '../src/cache.js';
import { calcularRanking, posicaoNoRanking, PERIODOS, TIPOS } from '../src/rankings.js';
import { resumoCarteira } from '../src/carteira.js';

const AGORA = Date.UTC(2026, 10, 19, 15, 0, 0); // quinta, 12:00 em Brasília
const DIA = 86_400_000;
const ate = (v) => MIGRACOES.filter((m) => m.versao <= v);

/** Soma o livro-razão do jeito antigo (sem a tabela de resumo): é a fonte da verdade para comparar. */
async function totaisDoLivro(db) {
  return db.all(
    `SELECT usuario_id, papel, SUM(pontos) AS total, MAX(criado_em) AS ultimo FROM lancamentos
     GROUP BY usuario_id, papel HAVING SUM(pontos) > 0 ORDER BY usuario_id, papel`,
  );
}
const totaisDoResumo = (db) => db.all('SELECT usuario_id, papel, total, ultimo FROM placar_geral ORDER BY usuario_id, papel');

async function pessoas(db, n) {
  for (let i = 1; i <= n; i++) {
    await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, 'x', 1)", [`Pessoa ${i}`, `p${i}`, `p${i}@ex.com`]);
  }
}
const lancar = (db, usuario, papel, pontos, criado, post = null) =>
  db.run('INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, criado_em) VALUES (?, ?, ?, ?, ?, ?)', [usuario, 'curtir', papel, pontos, post, criado]);

describe('migrations de desempenho (6 e 7) num banco que já estava migrado', () => {
  test('aplicam sobre o banco da versão 5 sem perder nenhum dado e deixam o resumo igual ao livro-razão', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, ate(5));
      await pessoas(db, 4);
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1), (2, 'https://dev.to/b', 'B', 'devto', 2)");
      await db.run('INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em) VALUES (1, 2, 1, 5), (1, 3, 0, 6), (2, 1, 1, 7)');
      await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 8)");
      await lancar(db, 2, 'engajador', 1, 5, 1);
      await lancar(db, 1, 'criador', 1, 5, 1);
      await lancar(db, 2, 'engajador', 3, 8, 1);
      await lancar(db, 1, 'criador', 2, 8, 1);
      await lancar(db, 1, 'engajador', 1, 7, 2);
      const antes = {};
      for (const t of ['usuarios', 'posts', 'curtidas', 'comentarios', 'lancamentos']) antes[t] = await db.all(`SELECT * FROM ${t} ORDER BY id`);

      assert.deepEqual(await migrar(db, ate(7)), [6, 7]);

      for (const t of Object.keys(antes)) assert.deepEqual(await db.all(`SELECT * FROM ${t} ORDER BY id`), antes[t], `${t} ficou igual`);
      const resumo = await totaisDoResumo(db);
      assert.deepEqual(resumo, await totaisDoLivro(db));
      assert.equal(resumo.length, 3);
      assert.deepEqual(await migrar(db, ate(7)), []);
    } finally {
      await db.fechar();
    }
  });

  test('rodar o SQL das duas de novo (ou com os índices já criados) não dá erro nem muda o resumo', async () => {
    const db = await abrirBanco();
    try {
      await pessoas(db, 3);
      await lancar(db, 1, 'criador', 4, 10);
      await lancar(db, 2, 'engajador', 2, 11);
      const antes = await totaisDoResumo(db);
      for (const v of [6, 7, 6, 7]) await db.exec(MIGRACOES.find((m) => m.versao === v).sql);
      assert.deepEqual(await totaisDoResumo(db), antes);
      // Os gatilhos continuam ligados uma vez só (não somam em dobro).
      await lancar(db, 1, 'criador', 1, 12);
      assert.deepEqual(await totaisDoResumo(db), await totaisDoLivro(db));
    } finally {
      await db.fechar();
    }
  });

  test('cria os índices novos e troca os dois antigos que eles cobrem', async () => {
    const db = await abrirBanco();
    try {
      const nomes = (await db.all("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")).map((i) => i.indexname);
      for (const n of ['lanc_placar', 'lanc_carteira', 'lanc_usuario_id', 'posts_ativos_usuario', 'posts_ativos_rede', 'curtidas_ativas_post', 'curtidas_ativas_usuario', 'placar_geral_ordem']) {
        assert.ok(nomes.includes(n), `falta o índice ${n}`);
      }
      assert.ok(!nomes.includes('lanc_usuario_tempo') && !nomes.includes('lanc_papel_tempo'));
    } finally {
      await db.fechar();
    }
  });
});

describe('resumo do Top Geral (placar_geral)', () => {
  test('acompanha o livro-razão ao inserir, apagar e mudar lançamentos', async () => {
    const db = await abrirBanco();
    try {
      await pessoas(db, 3);
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1)");
      const confere = async () => assert.deepEqual(await totaisDoResumo(db), await totaisDoLivro(db));
      await lancar(db, 1, 'criador', 5, 100, 1);
      await lancar(db, 1, 'criador', 2, 300, 1);
      await lancar(db, 1, 'criador', 4, 200, 1);
      await lancar(db, 2, 'engajador', 7, 150);
      await confere();
      // apagar o mais recente: o "último" volta para 200
      await db.run('DELETE FROM lancamentos WHERE criado_em = 300');
      await confere();
      assert.equal((await db.get("SELECT ultimo FROM placar_geral WHERE usuario_id = 1 AND papel = 'criador'")).ultimo, 200);
      // mudar pontos e depois a pessoa
      await db.run('UPDATE lancamentos SET pontos = 9 WHERE criado_em = 100');
      await confere();
      await db.run("UPDATE lancamentos SET usuario_id = 3, papel = 'engajador' WHERE criado_em = 100");
      await confere();
      // trocar só o post (como o ON DELETE SET NULL faz) não mexe no resumo
      await db.run('DELETE FROM posts WHERE id = 1');
      await confere();
      // apagar tudo de uma pessoa tira a linha dela
      await db.run('DELETE FROM lancamentos WHERE usuario_id = 2');
      await confere();
      assert.equal(await db.get('SELECT 1 FROM placar_geral WHERE usuario_id = 2'), undefined);
      // apagar a conta leva o resumo junto
      await db.run('DELETE FROM usuarios WHERE id = 1');
      await confere();
    } finally {
      await db.fechar();
    }
  });
});

describe('placar e posição no placar', () => {
  async function montar(opcoes = {}) {
    const db = await abrirBanco();
    const app = await criarApp({ db, agora: () => AGORA, regras: { ranking: { limiarTopGeral: 1 } }, ...opcoes });
    return { db, ctx: app.locals.ctx };
  }

  test('a posição de cada pessoa é a mesma da lista completa, inclusive nos empates', async () => {
    const { db, ctx } = await montar();
    try {
      await pessoas(db, 8);
      // empate de pontos e de hora (desempata pelo id), empate só de pontos (quem chegou primeiro), pontos de semanas antigas
      const agora = AGORA - DIA;
      const plano = [
        [1, 'engajador', 5, agora], [2, 'engajador', 5, agora], [3, 'engajador', 5, agora - 1000], [4, 'engajador', 9, agora],
        [5, 'engajador', 2, agora - 20 * DIA], [5, 'engajador', 4, agora], [6, 'engajador', 3, agora - 20 * DIA],
        [1, 'criador', 2, agora], [7, 'criador', 2, agora], [8, 'criador', 1, agora],
      ];
      for (const [u, papel, pontos, quando] of plano) await lancar(db, u, papel, pontos, quando);
      for (const periodo of PERIODOS) {
        for (const tipo of TIPOS) {
          const lista = (await calcularRanking(ctx, { periodo, tipo, limite: -1 })).pessoas;
          for (let id = 1; id <= 8; id++) {
            const esperado = lista.find((p) => p.id === id);
            const achou = await posicaoNoRanking(ctx, id, { periodo, tipo });
            assert.deepEqual(achou, esperado ? { posicao: esperado.posicao, pontos: esperado.pontos } : null, `${periodo}/${tipo}/pessoa ${id}`);
          }
        }
      }
      // o Top Geral lido do resumo traz o mesmo que somar o livro-razão
      const geral = (await calcularRanking(ctx, { periodo: 'geral', tipo: 'engajador', limite: -1 })).pessoas;
      assert.deepEqual(geral.map((p) => [p.id, p.pontos]), [[4, 9], [5, 6], [3, 5], [1, 5], [2, 5], [6, 3]]);
    } finally {
      await db.fechar();
    }
  });

  test('o limiar do Top Geral vale também para a posição', async () => {
    const { db, ctx } = await montar({ regras: { ranking: { limiarTopGeral: 10 } } });
    try {
      await pessoas(db, 2);
      await lancar(db, 1, 'criador', 12, AGORA - 1000);
      await lancar(db, 2, 'criador', 9, AGORA - 1000);
      assert.deepEqual(await posicaoNoRanking(ctx, 1, { periodo: 'geral', tipo: 'criador' }), { posicao: 1, pontos: 12 });
      assert.equal(await posicaoNoRanking(ctx, 2, { periodo: 'geral', tipo: 'criador' }), null);
      assert.deepEqual(await posicaoNoRanking(ctx, 2, { periodo: 'semana', tipo: 'criador' }), { posicao: 2, pontos: 9 });
    } finally {
      await db.fechar();
    }
  });

  test('a carteira soma os totais do resumo e a semana e o dia pelo livro-razão', async () => {
    const { db, ctx } = await montar();
    try {
      await pessoas(db, 1);
      await lancar(db, 1, 'engajador', 3, AGORA - 30 * DIA);
      await lancar(db, 1, 'criador', 4, AGORA - 2 * DIA); // segunda (semana atual começa na segunda 00:00 de Brasília)
      await lancar(db, 1, 'engajador', 5, AGORA - 60_000); // hoje
      await lancar(db, 1, 'criador', 6, AGORA - 60_000);
      const c = await resumoCarteira(ctx, 1);
      assert.deepEqual(c, { saldo: 18, totalGanho: 18, resgatado: 0, porPapel: { engajador: 8, criador: 10 }, semana: 15, hoje: { engajador: 5, criador: 6 } });
    } finally {
      await db.fechar();
    }
  });

  test('com o cache ligado o placar fica guardado até vencer; desligado, atualiza na hora', async () => {
    let t = AGORA;
    const ligado = await montar({ agora: () => t, cacheRankingMs: 10_000 });
    const desligado = await montar({ agora: () => t });
    try {
      for (const { db } of [ligado, desligado]) {
        await pessoas(db, 2);
        await lancar(db, 1, 'criador', 5, AGORA - 1000);
      }
      const ler = (x) => calcularRanking(x.ctx, { periodo: 'semana', tipo: 'criador' }).then((r) => r.pessoas.map((p) => p.pontos));
      assert.deepEqual(await ler(ligado), [5]);
      assert.deepEqual(await ler(desligado), [5]);
      for (const { db } of [ligado, desligado]) await lancar(db, 2, 'criador', 8, AGORA - 500);
      assert.deepEqual(await ler(desligado), [8, 5]);
      assert.deepEqual(await ler(ligado), [5], 'ainda guardado');
      t += 10_001;
      assert.deepEqual(await ler(ligado), [8, 5], 'venceu: lê de novo');
    } finally {
      await ligado.db.fechar();
      await desligado.db.fechar();
    }
  });
});

describe('cache curto', () => {
  test('sem prazo não guarda nada', async () => {
    const c = criarCache({ ttlMs: 0 });
    let n = 0;
    await c.obter('a', async () => ++n);
    assert.equal(await c.obter('a', async () => ++n), 2);
  });

  test('pedidos iguais ao mesmo tempo esperam o mesmo cálculo; erro não fica guardado', async () => {
    const c = criarCache({ ttlMs: 1000 });
    let n = 0;
    const lento = async () => {
      n += 1;
      await new Promise((ok) => setTimeout(ok, 20));
      return n;
    };
    assert.deepEqual(await Promise.all([c.obter('a', lento), c.obter('a', lento), c.obter('a', lento)]), [1, 1, 1]);
    await assert.rejects(() => c.obter('b', async () => Promise.reject(new Error('falhou'))), /falhou/);
    assert.equal(await c.obter('b', async () => 'ok'), 'ok');
  });

  test('guarda no máximo N itens, descartando os mais antigos', async () => {
    const c = criarCache({ ttlMs: 1000, maximo: 2 });
    let n = 0;
    for (const k of ['a', 'b', 'c']) await c.obter(k, async () => ++n);
    assert.equal(await c.obter('c', async () => ++n), 3); // ainda guardado
    assert.equal(await c.obter('a', async () => ++n), 4); // saiu
  });
});

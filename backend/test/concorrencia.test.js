// Várias pessoas ao mesmo tempo. A primeira parte roda sempre (PGlite). A segunda precisa de um Postgres de verdade
// (o PGlite tem uma conexão só, então duas transações nunca se cruzam nele): só roda com
// TESTE_POSTGRES_URL=postgres://postgres@127.0.0.1:5432/postgres, num servidor desta máquina; cria e apaga um banco próprio.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import './senha-de-verdade.js';
import { createServer, Agent, request } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import pg from 'pg';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco, travarPessoas, semBanco } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { calcularRanking } from '../src/rankings.js';
import { manterConexoes, fecharServidor } from '../src/servidor.js';
import { diferencasDosResumos } from '../bench/conferir-resumos.js';

const SENHA = 'senha-forte-123';
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

describe('limites com muita gente na mesma rede', () => {
  const com = async (opcoes, fn) => {
    const amb = await criarAmbiente(opcoes);
    try {
      await fn(amb);
    } finally {
      await amb.fechar();
    }
  };

  test('quem está conectado tem a sua conta: um não gasta o limite do outro no mesmo IP', async () => {
    await com({ limitesApi: { leiturasPorMin: 5, escritasPorMin: 50 } }, async (amb) => {
      const [ana, bia] = [await amb.pessoa('ana'), await amb.pessoa('bia')];
      for (let i = 0; i < 5; i += 1) assert.equal((await ana.get('/api/posts')).status, 200);
      const r = await ana.get('/api/posts');
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('retry-after')) >= 1);
      for (let i = 0; i < 5; i += 1) assert.equal((await bia.get('/api/posts')).status, 200);
    });
  });

  test('cookie inventado não ganha conta própria: divide a do IP', async () => {
    await com({ limitesApi: { leiturasPorMin: 4 } }, async (amb) => {
      const status = [];
      for (let i = 0; i < 6; i += 1) {
        const c = amb.cliente();
        c.cookie = `engajadev_sessao=inventado-${i}`;
        status.push((await c.get('/api/regras')).status);
      }
      assert.deepEqual(status, [200, 200, 200, 200, 429, 429]);
    });
  });

  test('o IP inteiro tem um teto de 5 vezes o limite de uma pessoa', async () => {
    await com({ limitesApi: { leiturasPorMin: 2, escritasPorMin: 50 } }, async (amb) => {
      const pessoas = [];
      for (const nome of ['ana', 'bia', 'caio', 'dani', 'edu', 'fabi']) pessoas.push(await amb.pessoa(nome));
      const status = [];
      for (const p of pessoas) for (let i = 0; i < 2; i += 1) status.push((await p.get('/api/posts')).status);
      assert.deepEqual(status, [...Array(10).fill(200), 429, 429]);
    });
  });

  test('entrar: mais gente junta do que o limite de erros da rede espera segundos, não 15 minutos', async () => {
    await com({ limites: { porIp: 2 } }, async (amb) => {
      const nomes = ['ana', 'bia', 'caio', 'dani'];
      for (const n of nomes) await amb.pessoa(n);
      const entrar = (n, senha = SENHA) => amb.cliente().post('/api/auth/entrar', { email: `${n}@exemplo.com`, senha });
      const juntas = await Promise.all(nomes.map((n) => entrar(n)));
      const barradas = juntas.filter((r) => r.status === 429);
      assert.equal(juntas.filter((r) => r.status === 200).length, 2);
      assert.equal(barradas.length, 2);
      for (const r of barradas) assert.equal(r.headers.get('retry-after'), '5');
      // logo depois, todas entram
      for (const n of nomes) assert.equal((await entrar(n)).status, 200);
      // e quem erra de verdade continua bloqueado pela janela inteira
      assert.equal((await entrar('ana', 'errada-errada')).status, 401);
      assert.equal((await entrar('bia', 'errada-errada')).status, 401);
      assert.ok(Number((await entrar('caio')).headers.get('retry-after')) > 60);
    });
  });

  test('entrar: falha do servidor não gasta as tentativas da pessoa', async () => {
    await com({ limites: { porEmail: 2 }, escreverLog: () => {} }, async (amb) => {
      await amb.pessoa('ana');
      const entrar = () => amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA });
      const get = amb.db.get;
      amb.db.get = async (sql, p) => {
        if (sql.includes('lower(email)')) throw Object.assign(new Error('banco reiniciando'), { code: '57P01' });
        return get(sql, p);
      };
      for (let i = 0; i < 3; i += 1) {
        const r = await entrar();
        assert.equal(r.status, 503);
        assert.equal(r.headers.get('retry-after'), '5');
      }
      amb.db.get = get;
      assert.equal((await entrar()).status, 200);
    });
  });
});

describe('banco que cai ou recusa conexão (driver pg)', () => {
  test('conflito entre transações: roda de novo; outro erro não', async () => {
    const pglite = await PGlite.create();
    const srv = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1', maxConnections: 1 });
    await srv.start();
    const db = await abrirBanco({ url: `postgres://postgres@127.0.0.1:${srv.server.address().port}/postgres`, migrar: false });
    try {
      await db.exec('CREATE TABLE t (n INTEGER)');
      const falhar = (codigo) => `DO $$ BEGIN RAISE EXCEPTION 'x' USING ERRCODE = '${codigo}'; END $$`;
      let vezes = 0;
      await db.transacao(async (tx) => {
        vezes += 1;
        await tx.run('INSERT INTO t VALUES (?)', [vezes]);
        if (vezes < 3) await tx.exec(falhar('40P01'));
      });
      // as duas primeiras foram desfeitas por inteiro
      assert.deepEqual(await db.all('SELECT n FROM t'), [{ n: 3 }]);
      vezes = 0;
      const sempre = (codigo) =>
        db.transacao((tx) => {
          vezes += 1;
          return tx.exec(falhar(codigo));
        });
      await assert.rejects(sempre('40001'), { code: '40001' });
      assert.equal(vezes, 4);
      vezes = 0;
      await assert.rejects(sempre('23505'), { code: '23505' });
      assert.equal(vezes, 1);
    } finally {
      await db.fechar();
      await srv.stop();
      await pglite.close();
    }
  });

  test('semBanco reconhece falta de conexão e não confunde com erro de consulta', async () => {
    const livre = createServer().listen(0, '127.0.0.1');
    await new Promise((ok) => livre.once('listening', ok));
    const { port } = livre.address();
    await new Promise((ok) => livre.close(ok));
    const db = await abrirBanco({ url: `postgres://postgres@127.0.0.1:${port}/postgres`, migrar: false });
    await assert.rejects(db.get('SELECT 1'), (e) => semBanco(e));
    await db.fechar();
    assert.ok(semBanco(new Error('timeout exceeded when trying to connect')));
    assert.ok(semBanco(new Error('Connection terminated unexpectedly')));
    assert.ok(!semBanco(Object.assign(new Error('duplicate key'), { code: '23505' })));
    assert.ok(!semBanco(new TypeError('x is not a function')));
  });
});

describe('conexões HTTP', () => {
  test('conexão parada dura mais que a do balanceador, e o encerramento não espera por ela', async () => {
    const servidor = createServer((_req, res) => setTimeout(() => res.end('ok'), 150));
    manterConexoes(servidor);
    assert.ok(servidor.headersTimeout > servidor.keepAliveTimeout);
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
    const agent = new Agent({ keepAlive: true });
    const pedir = () =>
      new Promise((ok, falha) => {
        request({ port: servidor.address().port, host: '127.0.0.1', agent }, (res) => {
          res.resume();
          res.on('end', () => ok(res));
        })
          .on('error', falha)
          .end();
      });
    assert.equal((await pedir()).headers['keep-alive'], 'timeout=120');
    const noMeio = pedir();
    await esperar(50);
    const inicio = performance.now();
    await fecharServidor(servidor);
    assert.equal((await noMeio).statusCode, 200); // o pedido em andamento terminou
    assert.ok(performance.now() - inicio < 2000);
    agent.destroy();
  });
});

const URL_PG = process.env.TESTE_POSTGRES_URL;
describe('transações que se cruzam (Postgres de verdade)', { skip: !URL_PG && 'defina TESTE_POSTGRES_URL' }, () => {
  const nome = `engajadev_teste_${process.pid}`;
  let db;
  let app;
  let servidor;
  let base;
  const mandar = async (sql) => {
    const c = new pg.Client({ connectionString: URL_PG });
    await c.connect();
    await c.query(sql).finally(() => c.end());
  };
  before(async () => {
    const alvo = new URL(URL_PG);
    assert.ok(['127.0.0.1', 'localhost'].includes(alvo.hostname), 'TESTE_POSTGRES_URL precisa ser desta máquina');
    await mandar(`CREATE DATABASE ${nome}`);
    alvo.pathname = `/${nome}`;
    db = await abrirBanco({ url: alvo.toString() });
    app = await criarApp({ db, regras: { limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0, postsPorDia: 0, pontosDiariosCriador: 0, pontosDiariosEngajador: 0 } } });
    servidor = await new Promise((ok) => {
      const s = app.listen(0, '127.0.0.1', () => ok(s));
    });
    base = `http://127.0.0.1:${servidor.address().port}`;
  });
  after(async () => {
    if (servidor) await new Promise((ok) => servidor.close(ok));
    await db?.fechar();
    await mandar(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
  });

  async function pessoa(apelido) {
    let cookie = '';
    const c = async (metodo, caminho, corpo) => {
      const r = await fetch(base + caminho, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) });
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      const txt = await r.text();
      return { status: r.status, body: txt ? JSON.parse(txt) : null };
    };
    const r = await c('POST', '/api/auth/cadastro', { nome: apelido, usuario: apelido, email: `${apelido}@exemplo.com`, senha: SENHA, aceitouTermos: true });
    assert.equal(r.status, 201);
    c.id = r.body.id;
    return c;
  }
  let n = 0;
  const postar = async (c) => {
    n += 1;
    const r = await c('POST', '/api/posts', { url: `https://dev.to/x/${n}`, titulo: `Post ${n}` });
    assert.equal(r.status, 201);
    return r.body.post.id;
  };

  test('pessoa travada segura outra ação dela, mas não quem só aponta para ela', async () => {
    const ana = await pessoa('ana');
    await db.transacao(async (tx) => {
      await travarPessoas(tx, ana.id);
      await db.transacao(async (outra) => {
        await outra.exec("SET LOCAL lock_timeout = '500ms'");
        // chave estrangeira para a pessoa (sessão, resumo da semana, removido_por...)
        await outra.run('INSERT INTO sessoes VALUES (?, ?, 0, 1)', ['x', ana.id]);
      });
      await assert.rejects(
        db.transacao(async (outra) => {
          await outra.exec("SET LOCAL lock_timeout = '300ms'");
          await travarPessoas(outra, ana.id);
        }),
        { code: '55P03' },
      );
    });
  });

  test('remover o post espera a vez do autor antes de travar o post', async () => {
    const bia = await pessoa('bia');
    const id = await postar(bia);
    let remocao;
    // Quem curte: trava as pessoas e depois mexe no contador do post.
    await db.transacao(async (tx) => {
      await travarPessoas(tx, bia.id);
      remocao = bia('DELETE', `/api/posts/${id}`);
      await esperar(300);
      await tx.exec("SET LOCAL lock_timeout = '500ms'");
      await tx.run('UPDATE posts SET n_curtidas = n_curtidas WHERE id = ?', [id]);
    });
    assert.equal((await remocao).status, 200);
  });

  test('duas transações em deadlock: o Postgres derruba uma e ela roda de novo', async () => {
    const [a, b] = [await pessoa('caio'), await pessoa('dani')];
    let entradas = 0;
    const cruzar = (primeira, segunda) =>
      db.transacao(async (tx) => {
        entradas += 1;
        await travarPessoas(tx, primeira);
        await esperar(200);
        await travarPessoas(tx, segunda);
      });
    await Promise.all([cruzar(a.id, b.id), cruzar(b.id, a.id)]);
    assert.ok(entradas >= 3, `esperava no mínimo 3 entradas, vieram ${entradas}`);
  });

  test('conexão derrubada no meio da transação: só aquele pedido falha, a API continua no ar', async () => {
    const soltos = [];
    const anotar = (e) => soltos.push(e.message); // em produção, um erro solto destes derruba o processo
    process.on('uncaughtException', anotar);
    await assert.rejects(
      db.transacao(async (tx) => {
        const { pid } = await tx.get('SELECT pg_backend_pid() AS pid');
        await mandar(`SELECT pg_terminate_backend(${pid})`);
        await esperar(200); // a conexão cai enquanto nenhuma consulta está rodando nela
        await tx.get('SELECT 1');
      }),
      (e) => semBanco(e),
    );
    process.off('uncaughtException', anotar);
    assert.deepEqual(soltos, []);
    assert.equal((await db.get('SELECT 1 AS ok')).ok, 1);
  });

  test('a semana vira com todo mundo pedindo o placar: o resumo é montado uma vez só', async () => {
    let montagens = 0;
    const espiao = {
      ...db,
      transacao: (fn) =>
        db.transacao((tx) =>
          fn({
            ...tx,
            get: async (sql, p) => {
              if (sql.includes('placar_semana_montar')) montagens += 1;
              const linha = await tx.get(sql, p);
              // tempo para as outras conferirem também, antes de alguém montar
              if (sql.includes('FROM placar_semana_janela')) await esperar(100);
              return linha;
            },
          }),
        ),
    };
    const { ctx } = app.locals;
    const semanaQueVem = { ...ctx, db: espiao, agora: () => Date.now() + 8 * 86_400_000 };
    await Promise.all(Array.from({ length: 10 }, () => calcularRanking(semanaQueVem, { periodo: 'semana', tipo: 'engajador' })));
    assert.equal(montagens, 1);
  });

  test('curtir, comentar, descurtir, remover e ver placar juntos: nenhum 5xx e os resumos batem', async () => {
    const pessoas = await Promise.all(['edu', 'fabi', 'gil', 'hugo', 'iris', 'joca'].map(pessoa));
    const status = {};
    const contar = async (p) => {
      const r = await p;
      status[r.status] = (status[r.status] ?? 0) + 1;
    };
    for (let rodada = 0; rodada < 8; rodada += 1) {
      const posts = await Promise.all(pessoas.slice(0, 3).map(postar));
      // as regras mudam a hora da virada: o resumo da semana é refeito com as ações no meio
      await db.run('DELETE FROM placar_semana_janela');
      await Promise.all(
        pessoas.flatMap((p, i) => [
          ...posts.map((id) => contar(p('POST', `/api/posts/${id}/curtida`))),
          contar(p('POST', `/api/posts/${posts[i % 3]}/comentarios`, { texto: 'Comentário caprichado sobre o post.' })),
          contar(p('GET', '/api/rankings')),
          contar(p('DELETE', `/api/posts/${posts[i % 3]}/curtida`)),
          ...(i < 3 ? [contar(p('DELETE', `/api/posts/${posts[i]}`))] : []),
        ]),
      );
    }
    assert.deepEqual(Object.keys(status).filter((s) => Number(s) >= 500), [], JSON.stringify(status));
    assert.equal((await pessoas[0]('GET', '/api/rankings')).status, 200);
    assert.deepEqual(await diferencasDosResumos(db), { placarGeral: 0, placarSemana: 0, curtidas: 0, comentarios: 0, seguir: 0 });
  });
});

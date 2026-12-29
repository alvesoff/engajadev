import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { travarPessoas } from '../src/db.js';
import { abrirBanco } from './postgres.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { problemasDoAmbiente } from '../src/ambiente.js';
import { paraId } from '../src/erros.js';

describe('banco e migrations', () => {
  test('aplica cada migration uma vez só e guarda a versão', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      assert.deepEqual(await migrar(db), MIGRACOES.map((m) => m.versao));
      assert.deepEqual(await migrar(db), []); // de novo: nada a fazer
      const linhas = await db.all('SELECT versao FROM migracoes ORDER BY versao');
      assert.deepEqual(linhas.map((l) => l.versao), MIGRACOES.map((m) => m.versao));
    } finally {
      await db.fechar();
    }
  });

  test('banco com a migration de mesmo número e outro nome: para com mensagem clara', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      const outra = [MIGRACOES[0], { versao: 2, nome: 'outra coisa', sql: 'SELECT 1' }];
      await migrar(db, outra);
      await assert.rejects(() => migrar(db), /migration 2 "outra coisa".*versão antiga do código/);
    } finally {
      await db.fechar();
    }
  });

  test('texto entre aspas e comentários não viram parâmetro', async () => {
    const db = await abrirBanco();
    try {
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana?', 'ana', 'ana@exemplo.com', ?, 0) -- é @nome? não", ['x']);
      assert.deepEqual(await db.get('SELECT nome, email, senha_hash FROM usuarios'), { nome: 'Ana?', email: 'ana@exemplo.com', senha_hash: 'x' });
      assert.equal((await db.get("SELECT 'it''s @aqui?' AS t, @n::int AS n", { n: 7 })).t, "it's @aqui?");
    } finally {
      await db.fechar();
    }
  });

  test('migration nova entra sem perder os dados', async () => {
    const db = await abrirBanco();
    try {
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', 'x', 0)");
      const extra = { versao: 999, nome: 'teste', sql: "ALTER TABLE usuarios ADD COLUMN apelido TEXT NOT NULL DEFAULT ''" };
      assert.deepEqual(await migrar(db, [...MIGRACOES, extra]), [999]);
      const u = await db.get('SELECT nome, apelido FROM usuarios');
      assert.deepEqual(u, { nome: 'Ana', apelido: '' });
    } finally {
      await db.fechar();
    }
  });

  test('migration com erro não fica pela metade', async () => {
    const db = await abrirBanco();
    try {
      const ruim = { versao: 998, nome: 'ruim', sql: 'CREATE TABLE nova (id INTEGER); SELECT * FROM tabela_que_nao_existe;' };
      await assert.rejects(() => migrar(db, [...MIGRACOES, ruim]));
      assert.equal(await db.get("SELECT 1 FROM information_schema.tables WHERE table_name = 'nova'"), undefined);
      assert.equal(await db.get('SELECT 1 FROM migracoes WHERE versao = 998'), undefined);
    } finally {
      await db.fechar();
    }
  });

  test('@usuário e e-mail são únicos sem diferenciar maiúsculas', async () => {
    const db = await abrirBanco();
    try {
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'Ana_Dev', 'ana@exemplo.com', 'x', 0)");
      await assert.rejects(
        () => db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Outra', 'ana_dev', 'b@exemplo.com', 'x', 0)"),
        (e) => e.code === '23505',
      );
      await assert.rejects(
        () => db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Outra', 'outra', 'ANA@exemplo.com', 'x', 0)"),
        (e) => e.code === '23505',
      );
    } finally {
      await db.fechar();
    }
  });

  test('números grandes (milissegundos e somas) voltam como número', async () => {
    const db = await abrirBanco();
    try {
      const r = await db.get('SELECT 1766000000000::bigint AS ms, SUM(x) AS soma, COUNT(*) AS n FROM (VALUES (2::bigint), (3::bigint)) AS t(x)');
      assert.deepEqual(r, { ms: 1766000000000, soma: 5, n: 2 });
    } finally {
      await db.fechar();
    }
  });

  test('transação: erro no meio desfaz tudo; travarPessoas não falha com ids repetidos ou vazios', async () => {
    const db = await abrirBanco();
    try {
      await assert.rejects(() =>
        db.transacao(async (tx) => {
          await tx.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'a@e.com', 'x', 0)");
          throw new Error('falhou no meio');
        }),
      );
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM usuarios')).n, 0);
      await db.transacao((tx) => travarPessoas(tx, 2, 1, 2, null));
    } finally {
      await db.fechar();
    }
  });

  test('parâmetros: ? na ordem e @nome por nome', async () => {
    const db = await abrirBanco();
    try {
      assert.deepEqual(await db.get('SELECT ?::int AS a, ?::text AS b', [1, 'x']), { a: 1, b: 'x' });
      assert.deepEqual(await db.get('SELECT @n::int AS a, @n::int + 1 AS b', { n: 4 }), { a: 4, b: 5 });
    } finally {
      await db.fechar();
    }
  });
});

describe('id vindo de fora', () => {
  test('só inteiros positivos que cabem na coluna', () => {
    assert.equal(paraId('12'), 12);
    for (const ruim of ['1.5', 'abc', '-3', '0', '99999999999', '1e999', null, undefined]) assert.equal(paraId(ruim), 0, String(ruim));
  });
});

describe('variáveis de ambiente', () => {
  test('produção exige banco Postgres, TRUST_PROXY e PROXY_SEGREDO', () => {
    const p = problemasDoAmbiente({ NODE_ENV: 'production' });
    assert.equal(p.length, 3);
    assert.match(p.join(' '), /DATABASE_URL/);
    assert.match(p.join(' '), /TRUST_PROXY/);
    assert.match(p.join(' '), /PROXY_SEGREDO/);
    const certo = { NODE_ENV: 'production', DATABASE_URL: 'postgres://u@h/db', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32) };
    assert.deepEqual(problemasDoAmbiente(certo), []);
    assert.match(problemasDoAmbiente({ ...certo, PROXY_SEGREDO: 'curto' }).join(' '), /32 caracteres/);
  });

  test('confere o formato de DATABASE_URL', () => {
    assert.equal(problemasDoAmbiente({ DATABASE_URL: 'mysql://x' }).length, 1);
    assert.equal(problemasDoAmbiente({ DATABASE_URL: 'postgresql://u@h/db' }).length, 0);
  });
});

// Migrations e fumaça como em produção: banco vazio, banco com 1 a 9 já aplicadas (a 8 fora de ordem) e a API de verdade
// (src/index.js, em outro processo, NODE_ENV=production). Em `npm test` roda no PGlite; em `npm run test:postgres`, num
// Postgres de verdade, onde também entram os testes que precisam de várias conexões ao mesmo tempo.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { abrirBanco as abrir, travarPessoas } from '../src/db.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { rodarFumaca } from '../scripts/fumaca.js';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco, bancoComUrl, POSTGRES_REAL } from './postgres.js';

const API = fileURLToPath(new URL('../src/index.js', import.meta.url));
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const hashToken = (t) => createHash('sha256').update(t).digest('hex');
const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
const TODAS = MIGRACOES.map((m) => m.versao);
const soReal = { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' };
const versoes = (...v) => v.map((n) => MIGRACOES.find((m) => m.versao === n));

/** Contas, posts, curtidas, comentários e pontos gravados antes da migration 8 (sem os contadores dela). */
async function dadosAntigos(db) {
  for (const n of ['ana', 'bia', 'caio']) {
    await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, 'x', 1)", [n, n, `${n}@exemplo.com`]);
  }
  await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'Ação', 'devto', 1), (2, 'https://dev.to/b', 'B', 'devto', 2)");
  await db.run('INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em) VALUES (1, 2, 1, 5), (1, 3, 0, 6), (2, 1, 1, 7)');
  await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 8), (1, 3, 'olá', 9)");
  await db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, criado_em) VALUES (2, 'curtir', 'engajador', 1, 1, 5), (1, 'curtida', 'criador', 1, 1, 5), (2, 'comentar', 'engajador', 3, 1, 8)");
}

/** Estados em que o banco pode chegar ao código de hoje: a lista de ordens em que as migrations já rodaram. */
const ESTADOS = [
  { nome: 'banco vazio', antes: [], faltam: TODAS },
  { nome: 'banco com 1 a 9, a 8 aplicada depois da 9', antes: [[1, 2, 3, 4, 5, 6, 7, 9], [8]], faltam: TODAS.filter((v) => v > 9) },
  { nome: 'banco com 1 a 7 e a 9, sem a 8', antes: [[1, 2, 3, 4, 5, 6, 7, 9]], faltam: [8, ...TODAS.filter((v) => v > 9)] },
];

async function preparar(db, { antes }) {
  for (const [i, lote] of antes.entries()) {
    assert.deepEqual(await migrar(db, versoes(...lote)), lote);
    if (i === 0) await dadosAntigos(db);
  }
}

/** O esquema inteiro em texto, sem depender da ordem em que as colunas entraram. */
async function esquema(db) {
  return {
    colunas: await db.all(
      `SELECT table_name, column_name, data_type, is_nullable, column_default, is_identity FROM information_schema.columns
       WHERE table_schema = 'public' ORDER BY table_name COLLATE "C", column_name COLLATE "C"`,
    ),
    indices: await db.all(`SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname COLLATE "C"`),
    restricoes: await db.all(
      `SELECT conrelid::regclass::text AS tabela, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE connamespace = 'public'::regnamespace ORDER BY conrelid::regclass::text COLLATE "C", conname COLLATE "C"`,
    ),
    gatilhos: await db.all(`SELECT tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger WHERE NOT tgisinternal ORDER BY tgname COLLATE "C"`),
    funcoes: await db.all(`SELECT proname, prosrc FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY proname COLLATE "C"`),
  };
}

const portaLivre = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/** Sobe a API como na Render, roda fn(base) e encerra. Devolve o que ela escreveu no log. */
async function comApi(url, fn) {
  const porta = await portaLivre();
  const p = spawn(process.execPath, [API], {
    cwd: RAIZ,
    env: {
      ...process.env, NODE_ENV: 'production', PORT: String(porta), DATABASE_URL: url, TRUST_PROXY: '2', PROXY_SEGREDO: SEGREDO, RENDER_GIT_COMMIT: 'abc1234def',
      // O PGlite por socket aceita uma conexão só; no Postgres de verdade vale o padrão de produção.
      ...(POSTGRES_REAL ? {} : { DATABASE_POOL_MAX: '1' }),
    },
  });
  let log = '';
  const saiu = new Promise((ok) => p.on('close', ok));
  try {
    await new Promise((ok, falha) => {
      const olhar = (d) => {
        log += d;
        if (log.includes(`na porta ${porta}`)) ok();
      };
      p.stdout.on('data', olhar);
      p.stderr.on('data', olhar);
      saiu.then(() => falha(new Error(`a API não subiu:\n${log}`)));
    });
    await fn(`http://127.0.0.1:${porta}`);
  } finally {
    p.kill();
    await saiu;
  }
  return log;
}

test('com TESTE_POSTGRES_URL o servidor é mesmo um Postgres de verdade', soReal, async () => {
  const db = await abrirBanco();
  try {
    const { v } = await db.get('SELECT version() AS v');
    assert.doesNotMatch(v, /PGlite|wasm/i);
    assert.equal((await db.get('SHOW server_encoding')).server_encoding, 'UTF8');
  } finally {
    await db.fechar();
  }
});

for (const estado of ESTADOS) {
  describe(`migrations a partir de: ${estado.nome}`, () => {
    test('aplica só as que faltam, chega ao mesmo esquema e não perde nada', async () => {
      const db = await abrirBanco({ migrar: false });
      const novo = await abrirBanco();
      try {
        await preparar(db, estado);
        assert.deepEqual(await migrar(db), estado.faltam);
        assert.deepEqual(await migrar(db), []);
        assert.deepEqual((await db.all('SELECT versao FROM migracoes ORDER BY versao')).map((l) => l.versao), TODAS);
        assert.deepEqual(await esquema(db), await esquema(novo));

        if (!estado.antes.length) await dadosAntigos(db);
        assert.deepEqual(await db.all('SELECT id, titulo, n_curtidas, n_comentarios FROM posts ORDER BY id'), [
          { id: 1, titulo: 'Ação', n_curtidas: 1, n_comentarios: 2 },
          { id: 2, titulo: 'B', n_curtidas: 1, n_comentarios: 0 },
        ]);
        assert.deepEqual(await db.all('SELECT usuario_id, papel, total, ultimo FROM placar_geral ORDER BY usuario_id'), [
          { usuario_id: 1, papel: 'criador', total: 1, ultimo: 5 },
          { usuario_id: 2, papel: 'engajador', total: 4, ultimo: 8 },
        ]);
      } finally {
        await db.fechar();
        await novo.fechar();
      }
    });

    test('a API de produção sobe, migra e passa na fumaça', async () => {
      const banco = await bancoComUrl();
      try {
        const db = await abrir({ url: banco.url, migrar: false });
        try {
          await preparar(db, estado);
        } finally {
          await db.fechar();
        }
        const log = await comApi(banco.url, async (base) => {
          const linhas = [];
          const r = await rodarFumaca({ base, versaoEsperada: 'abc1234', segredoProxy: SEGREDO, log: (l) => linhas.push(l) });
          assert.equal(r.ok, true, linhas.join('\n'));
        });
        assert.doesNotMatch(log, /"nivel":"erro"/);
      } finally {
        await banco.fechar();
      }
    });
  });
}

describe('várias conexões ao mesmo tempo (só num Postgres de verdade)', soReal, () => {
  test('quatro instâncias subindo juntas num banco vazio: uma aplica, as outras esperam', async () => {
    const banco = await bancoComUrl();
    const abertos = [];
    try {
      for (let i = 0; i < 4; i++) abertos.push(await abrir({ url: banco.url, migrar: false }));
      const aplicadas = await Promise.all(abertos.map((db) => migrar(db)));
      assert.deepEqual(aplicadas.flat(), TODAS);
    } finally {
      for (const db of abertos) await db.fechar();
      await banco.fechar();
    }
  });

  /**
   * Abre uma transação que segura a pessoa, começa `outro` (que deve ficar esperando um pouco), termina a transação com
   * `fim(tx)` e devolve o resultado de `outro`. É a ordem exata de cada corrida, sem depender da sorte.
   */
  async function cruzar(db, pessoaId, { antes = async () => {}, outro, fim = async () => {} }) {
    let andando;
    await db.transacao(async (tx) => {
      await travarPessoas(tx, pessoaId);
      await antes(tx);
      andando = outro();
      andando.catch(() => {});
      await new Promise((ok) => setTimeout(ok, 500));
      await fim(tx);
    });
    return andando;
  }
  const ganharPonto = (tx, id, quando) =>
    tx.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, 'curtida_recebida', 'criador', 1, ?)", [id, quando]);
  const somaDoLivro = (db) => db.all('SELECT usuario_id, papel, SUM(pontos) AS total, MAX(criado_em) AS ultimo FROM lancamentos GROUP BY 1, 2 ORDER BY 1, 2');

  test('virada da semana no meio de uma curtida: o placar é refeito sem impasse (deadlock)', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const agora = amb.relogio.agora;
      await ganharPonto(amb.db, ana.id, agora);
      await cruzar(amb.db, ana.id, {
        outro: () => amb.db.get('SELECT placar_semana_montar(?::bigint, ?::bigint)', [agora - 1000, agora + 1000]),
        fim: (tx) => ganharPonto(tx, ana.id, agora),
      });
      assert.deepEqual(await amb.db.all('SELECT total FROM placar_semana'), [{ total: 2 }]);
    } finally {
      await amb.fechar();
    }
  });

  test('admin remove um post enquanto o autor ganha pontos em outro: o Top Geral bate com o livro-razão', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], regras: { pontos: { publicarPost: 5 } } });
    try {
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const post = await amb.postar(ana);
      await amb.postar(ana);
      const r = await cruzar(amb.db, ana.id, {
        antes: (tx) => ganharPonto(tx, ana.id, amb.relogio.agora),
        outro: () => chefe.del(`/api/posts/${post}`),
      });
      assert.equal(r.status, 200);
      assert.deepEqual(await amb.db.all('SELECT * FROM placar_geral ORDER BY 1, 2'), await somaDoLivro(amb.db));
    } finally {
      await amb.fechar();
    }
  });

  /** Espera até `n` consultas deste banco estarem paradas numa trava. */
  async function esperarNaFila(db, n) {
    for (let i = 0; i < 200; i += 1) {
      const { parados } = await db.get("SELECT COUNT(*) AS parados FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'");
      if (parados >= n) return;
      await new Promise((ok) => setTimeout(ok, 25));
    }
    assert.fail(`esperava ${n} consultas paradas na trava`);
  }

  for (const [acao, rota, corpo, tabela] of [
    ['curtida', 'curtida', {}, 'curtidas'],
    ['comentário', 'comentarios', { texto: 'Comentário caprichado sobre o post, com detalhes.' }, 'comentarios'],
  ]) {
    test(`${acao} que chega junto com a moderação: post removido não dá pontos a ninguém`, async () => {
      const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'] });
      try {
        const chefe = await amb.pessoa('chefe');
        const ana = await amb.pessoa('ana');
        const bia = await amb.pessoa('bia');
        const post = await amb.postar(ana);
        let remocao;
        let engajamento;
        // Com a autora travada, a remoção entra na fila primeiro. A ação lê o post ainda no ar e fica logo atrás dela.
        await amb.db.transacao(async (tx) => {
          await travarPessoas(tx, ana.id);
          remocao = chefe.del(`/api/posts/${post}`);
          await esperarNaFila(amb.db, 1);
          engajamento = bia.post(`/api/posts/${post}/${rota}`, corpo);
          await esperarNaFila(amb.db, 2);
        });
        assert.equal((await remocao).status, 200);
        const r = await engajamento;
        assert.equal(r.status, 404, r.texto);
        assert.match(r.texto, /Este post foi removido/);
        assert.deepEqual(await amb.pontosDe(ana.id), { engajador: 0, criador: 0 });
        assert.deepEqual(await amb.pontosDe(bia.id), { engajador: 0, criador: 0 });
        assert.equal((await amb.db.get(`SELECT COUNT(*) AS n FROM ${tabela} WHERE post_id = ?`, [post])).n, 0);
      } finally {
        await amb.fechar();
      }
    });
  }

  test('dois "Esqueci a senha" ao mesmo tempo: só um link fica valendo', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      // Segura os links da Ana para os dois pedidos chegarem juntos ao banco.
      await amb.db.transacao(async (tx) => {
        await tx.exec('LOCK TABLE tokens_conta IN EXCLUSIVE MODE');
        const pedidos = await Promise.all([1, 2].map(() => amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' })));
        assert.deepEqual(pedidos.map((r) => r.status), [200, 200]);
        await new Promise((ok) => setTimeout(ok, 300));
      });
      assert.equal((await amb.emails()).length, 2);
      const { n } = await amb.db.get("SELECT COUNT(*) AS n FROM tokens_conta WHERE usuario_id = ? AND tipo = 'senha' AND usado_em IS NULL", [ana.id]);
      assert.equal(n, 1);
    } finally {
      await amb.fechar();
    }
  });

  for (const [tipo, rota, extra] of [
    ['senha', '/api/auth/redefinir-senha', { senhaNova: 'senha-nova-789' }],
    ['email', '/api/auth/confirmar-email', {}],
  ]) {
    test(`usar o link (${tipo}) enquanto a conta derruba os links: recusa sem impasse (deadlock)`, async () => {
      const amb = await criarAmbiente();
      try {
        const ana = await amb.pessoa('ana');
        const agora = amb.relogio.agora;
        await amb.db.run('INSERT INTO tokens_conta (token_hash, usuario_id, tipo, email_novo, criado_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)', [
          hashToken('tok'), ana.id, tipo, 'nova@exemplo.com', agora, agora + 60_000,
        ]);
        const r = await cruzar(amb.db, ana.id, {
          outro: () => amb.cliente().post(rota, { token: 'tok', ...extra }),
          // O que trocar a senha e "sair dos outros aparelhos" fazem com a pessoa travada.
          fim: (tx) => tx.run('UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL', [agora, ana.id]),
        });
        assert.equal(r.status, 400);
      } finally {
        await amb.fechar();
      }
    });
  }

  test('curtidas, comentários, leituras do placar e troca de janela juntos: sem erro e com os totais certos', async () => {
    const amb = await criarAmbiente();
    try {
      const gente = await Promise.all(['ana', 'bia', 'caio', 'duda', 'eva', 'fabio'].map((n) => amb.pessoa(n)));
      const posts = [];
      for (const c of gente) posts.push(await amb.postar(c));
      const pedidos = [];
      for (const [i, c] of gente.entries()) {
        for (const [j, id] of posts.entries()) {
          if (i === j) continue;
          pedidos.push(() => c.post(`/api/posts/${id}/curtida`));
          pedidos.push(() => c.post(`/api/posts/${id}/comentarios`, { texto: `Comentário caprichado de ${i} sobre o post ${j}, com detalhes.` }));
        }
        pedidos.push(() => c.get('/api/rankings?periodo=semana&tipo=engajador'));
        pedidos.push(() => c.get('/api/posts'));
      }
      const respostas = await Promise.all([
        ...pedidos.map((f) => f()),
        // A janela da semana muda no meio (regras novas): o banco refaz o resumo enquanto os pontos entram.
        ...[1, 2, 3, 4].map((n) => amb.db.get('SELECT placar_semana_montar(?::bigint, ?::bigint)', [n, amb.relogio.agora + n]).then(() => ({ status: 200 }))),
      ]);
      assert.deepEqual(respostas.filter((r) => r.status >= 300).map((r) => r.texto), []);

      assert.deepEqual(
        await amb.db.all('SELECT id, n_curtidas, n_comentarios FROM posts ORDER BY id'),
        await amb.db.all(`SELECT p.id, (SELECT COUNT(*) FROM curtidas c WHERE c.post_id = p.id AND c.ativa = 1) AS n_curtidas,
          (SELECT COUNT(*) FROM comentarios c WHERE c.post_id = p.id) AS n_comentarios FROM posts p ORDER BY p.id`),
      );
      assert.deepEqual(await amb.db.all('SELECT * FROM placar_geral ORDER BY 1, 2'), await somaDoLivro(amb.db));
      const { inicio, fim } = await amb.db.get('SELECT inicio, fim FROM placar_semana_janela');
      assert.deepEqual(
        await amb.db.all('SELECT * FROM placar_semana ORDER BY 1, 2'),
        await amb.db.all('SELECT usuario_id, papel, SUM(pontos) AS total, MAX(criado_em) AS ultimo FROM lancamentos WHERE criado_em >= ? AND criado_em < ? GROUP BY 1, 2 ORDER BY 1, 2', [inicio, fim]),
      );
    } finally {
      await amb.fechar();
    }
  });
});

// Seguir pessoas: contrato das rotas, listas, números, aviso no sino, conta excluída, migration 22 (ida e volta) e corrida.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA, MIN } from './ajuda.js';
import { abrirBanco, POSTGRES_REAL } from './postgres.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { criarApp } from '../src/app.js';
import { diferencasDosResumos } from '../bench/conferir-resumos.js';
import { limparContasDeTeste } from '../scripts/limpar-contas-de-teste.js';

const SEM_FOTO = { foto: null, fotoGrande: null };

const soReal = { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' };
const SENHA = 'senha-forte-123';
const ate = (v) => MIGRACOES.filter((m) => m.versao <= v);
const SEM_22 = MIGRACOES.filter((m) => m.versao !== 22);
const VINTE_E_DOIS = MIGRACOES.find((m) => m.versao === 22);

async function com(fn, opcoes) {
  const amb = await criarAmbiente({ seguirNoAr: true, ...opcoes });
  try {
    const [ana, bia, caio] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
    const mudar = async (c, metodo, usuario) => {
      amb.relogio.avancar(MIN);
      const r = await c[metodo](`/api/usuarios/${usuario}/seguir`);
      assert.equal(r.status, 200, r.texto);
      await amb.avisos();
      return r.body;
    };
    await fn({ amb, ana, bia, caio, seguir: (c, u) => mudar(c, 'post', u), deixar: (c, u) => mudar(c, 'del', u) });
    assert.equal((await diferencasDosResumos(amb.db)).seguir, 0, 'os números batem com a tabela');
  } finally {
    await amb.fechar();
  }
}
const ok = async (c, caminho) => {
  const r = await c.get(caminho);
  assert.equal(r.status, 200, r.texto);
  return r.body;
};
const perfil = async (c, usuario) => {
  const { numeros, sigo } = await ok(c, `/api/usuarios/${usuario}`);
  return { seguidores: numeros.seguidores, seguindo: numeros.seguindo, sigo };
};
const sino = (c) => ok(c, '/api/notificacoes');
const excluir = async (c) => assert.equal((await c.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) })).status, 204);
const linhasDe = (db, id) =>
  db.get(
    `SELECT (SELECT COUNT(*) FROM seguidores WHERE seguidor_id = @id OR seguido_id = @id) AS pares,
            (SELECT COUNT(*) FROM seguir_numeros WHERE usuario_id = @id) AS numeros,
            (SELECT COUNT(*) FROM notificacoes WHERE usuario_id = @id OR (tipo = 'seguidor' AND ref_id = @id)) AS avisos`,
    { id },
  );

describe('seguir e deixar de seguir', () => {
  test('devolve o estado e os números da pessoa; repetir não muda nada', () =>
    com(async ({ ana, bia, caio, seguir, deixar }) => {
      const depois = { seguindo: true, numeros: { seguidores: 1, seguindo: 0 } };
      assert.deepEqual(await seguir(bia, 'ana'), depois);
      assert.deepEqual(await seguir(bia, '@ANA'), depois);
      assert.deepEqual(await seguir(caio, 'ana'), { seguindo: true, numeros: { seguidores: 2, seguindo: 0 } });
      assert.deepEqual(await seguir(ana, 'bia'), { seguindo: true, numeros: { seguidores: 1, seguindo: 1 } });
      assert.deepEqual(await deixar(bia, 'ana'), { seguindo: false, numeros: { seguidores: 1, seguindo: 1 } });
      assert.deepEqual(await deixar(bia, 'ana'), { seguindo: false, numeros: { seguidores: 1, seguindo: 1 } });
      assert.deepEqual(await deixar(bia, 'caio'), { seguindo: false, numeros: { seguidores: 0, seguindo: 1 } });
    }));

  test('o perfil traz os números e sigo (null no próprio perfil, false sem sessão)', () =>
    com(async ({ amb, ana, bia, seguir }) => {
      await seguir(bia, 'ana');
      assert.deepEqual(await perfil(bia, 'ana'), { seguidores: 1, seguindo: 0, sigo: true });
      assert.deepEqual(await perfil(ana, 'bia'), { seguidores: 0, seguindo: 1, sigo: false });
      assert.deepEqual(await perfil(ana, 'ana'), { seguidores: 1, seguindo: 0, sigo: null });
      assert.deepEqual(await perfil(amb.cliente(), 'ana'), { seguidores: 1, seguindo: 0, sigo: false });
    }));

  test('sem sessão 401; a si mesmo 400; pessoa inexistente ou excluída 404; outro site 403', () =>
    com(async ({ amb, ana, bia, caio }) => {
      await excluir(caio);
      for (const m of ['post', 'del']) {
        assert.equal((await amb.cliente()[m]('/api/usuarios/ana/seguir')).status, 401);
        assert.equal((await ana[m]('/api/usuarios/Ana/seguir')).status, 400);
        for (const u of ['ninguem', 'caio', `excluida_${caio.id}`]) assert.equal((await ana[m](`/api/usuarios/${u}/seguir`)).status, 404, u);
      }
      for (const l of ['seguidores', 'seguindo']) assert.equal((await ana.get(`/api/usuarios/caio/${l}`)).status, 404);
      assert.equal((await bia.post('/api/usuarios/ana/seguir', {}, { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status, 403);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM seguidores')).n, 0);
    }));

  test('entra no limite de ações por minuto', () =>
    com(
      async ({ amb, bia }) => {
        for (let i = 0; i < 3; i++) assert.equal((await bia.post('/api/usuarios/ana/seguir')).status, 200);
        const r = await bia.post('/api/usuarios/ana/seguir');
        assert.equal(r.status, 429);
        assert.ok(Number(r.headers.get('retry-after')) > 0);
        assert.equal((await bia.del('/api/usuarios/ana/seguir')).status, 429);
        amb.relogio.avancar(MIN);
        assert.equal((await bia.del('/api/usuarios/ana/seguir')).status, 200);
      },
      { limitesApi: { escritasPorMin: 3 } },
    ));

  test('não dá pontos nem mexe em placar, carteira ou ordem do feed', () =>
    com(async ({ amb, ana, bia, caio, seguir, deixar }) => {
      const post = await amb.postar(ana);
      await amb.postar(caio);
      await bia.post(`/api/posts/${post}/curtida`);
      const retrato = async () => ({
        lancamentos: await amb.db.all('SELECT * FROM lancamentos ORDER BY id'),
        geral: await amb.db.all('SELECT * FROM placar_geral ORDER BY usuario_id, papel'),
        semana: await ok(bia, '/api/rankings?periodo=semana&tipo=criador'),
        carteira: [await ok(ana, '/api/carteira'), await ok(bia, '/api/carteira')],
        feed: (await ok(bia, '/api/posts')).posts.map((p) => p.id),
      });
      const antes = await retrato();
      await seguir(bia, 'ana');
      await seguir(ana, 'bia');
      assert.deepEqual(await retrato(), antes);
      await deixar(bia, 'ana');
      assert.deepEqual(await retrato(), antes);
    }));
});

describe('listas', () => {
  test('mais novo primeiro, só com usuario, nome, foto, sigo e eu; seguir de novo volta ao começo', () =>
    com(async ({ amb, ana, bia, caio, seguir, deixar }) => {
      await seguir(bia, 'ana');
      await seguir(caio, 'ana');
      await seguir(bia, 'caio');
      const daBia = await bia.get('/api/usuarios/ana/seguidores');
      assert.deepEqual(daBia.body, {
        pessoas: [
          { usuario: 'caio', nome: 'Caio', ...SEM_FOTO, sigo: true, eu: false },
          { usuario: 'bia', nome: 'Bia', ...SEM_FOTO, sigo: null, eu: true },
        ],
        total: 2,
        proximo: null,
      });
      assert.doesNotMatch(daBia.texto, /exemplo\.com/);
      assert.deepEqual((await ok(amb.cliente(), '/api/usuarios/ana/seguidores')).pessoas.map((p) => [p.sigo, p.eu]), [[false, false], [false, false]]);
      assert.deepEqual((await ok(ana, '/api/usuarios/bia/seguindo')).pessoas.map((p) => p.usuario), ['caio', 'ana']);
      await deixar(bia, 'ana');
      assert.deepEqual((await ok(ana, '/api/usuarios/ana/seguidores')).pessoas.map((p) => p.usuario), ['caio']);
      await seguir(bia, 'ana');
      assert.deepEqual((await ok(ana, '/api/usuarios/ana/seguidores')).pessoas.map((p) => p.usuario), ['bia', 'caio']);
      assert.deepEqual((await ok(ana, '/api/usuarios/bia/seguindo')).pessoas.map((p) => p.usuario), ['ana', 'caio']);
    }));

  test('páginas não repetem nem pulam, mesmo com seguidor novo e saída no meio; cursor inválido dá 400', () =>
    com(async ({ amb, ana, bia, caio, seguir, deixar }) => {
      const outras = [];
      for (let i = 0; i < 5; i++) outras.push(await amb.pessoa(`pes${i}`));
      for (const c of outras) await seguir(c, 'ana');
      const url = '/api/usuarios/ana/seguidores?limite=2';
      const um = await ok(ana, url);
      assert.deepEqual([um.pessoas.map((p) => p.usuario), um.total], [['pes4', 'pes3'], 5]);
      await seguir(bia, 'ana');
      await deixar(outras[3], 'ana');
      const dois = await ok(ana, `${url}&antes=${um.proximo}`);
      assert.deepEqual([dois.pessoas.map((p) => p.usuario), dois.total], [['pes2', 'pes1'], 5]);
      const tres = await ok(ana, `${url}&antes=${dois.proximo}`);
      assert.deepEqual([tres.pessoas.map((p) => p.usuario), tres.proximo], [['pes0'], null]);
      assert.equal((await ok(ana, '/api/usuarios/ana/seguidores?limite=0')).pessoas.length, 5);
      for (const x of ['abc', '-1', '1.5', '99999999999']) assert.equal((await caio.get(`${url}&antes=${x}`)).status, 400, x);
    }));
});

describe('aviso no sino', () => {
  test('diz quem seguiu; quem seguiu não recebe nada', () =>
    com(async ({ amb, ana, bia, seguir }) => {
      await seguir(bia, 'ana');
      const { notificacoes, naoLidas } = await sino(ana);
      assert.deepEqual(notificacoes.map(({ id: _id, ...n }) => n), [
        { tipo: 'seguidor', criadoEm: amb.relogio.agora, lida: false, quem: { id: bia.id, nome: 'Bia', usuario: 'bia', ...SEM_FOTO, sigo: false }, pessoas: 1, post: null, resgate: null },
      ]);
      assert.equal(naoLidas, 1);
      assert.deepEqual((await sino(bia)).notificacoes, []);
    }));

  test('diz se já sigo quem me seguiu, e muda quando sigo de volta ou deixo de seguir; os outros avisos não trazem sigo', () =>
    com(async ({ amb, ana, bia, caio, seguir, deixar }) => {
      const post = await amb.postar(ana);
      await caio.post(`/api/posts/${post}/curtida`);
      await amb.avisos();
      await seguir(bia, 'ana');
      await seguir(caio, 'ana');
      const quem = async (c = ana) => (await sino(c)).notificacoes.map((n) => [n.tipo, n.quem.usuario, n.quem.sigo]);
      assert.deepEqual(await quem(), [['seguidor', 'caio', false], ['seguidor', 'bia', false], ['curtida', 'caio', undefined]]);
      assert.equal('sigo' in (await sino(ana)).notificacoes[2].quem, false);
      await seguir(ana, 'bia');
      assert.deepEqual(await quem(), [['seguidor', 'caio', false], ['seguidor', 'bia', true], ['curtida', 'caio', undefined]]);
      assert.deepEqual(await quem(bia), [['seguidor', 'ana', true]], 'do lado de quem foi seguida de volta também');
      await deixar(ana, 'bia');
      assert.deepEqual((await quem())[1], ['seguidor', 'bia', false], 'a linha desligada não conta');
    }));

  test('sigo não custa uma consulta por aviso: 1 ou 12 avisos, o mesmo número de consultas', () =>
    com(async ({ amb, ana, bia, seguir }) => {
      let consultas = 0;
      for (const m of ['all', 'get', 'run']) {
        const original = amb.db[m];
        amb.db[m] = (...a) => ((consultas += 1), original.apply(amb.db, a));
      }
      const contar = async () => {
        await sino(ana); // a primeira leitura pode limpar as vencidas
        consultas = 0;
        const n = (await sino(ana)).notificacoes.length;
        return [n, consultas];
      };
      await seguir(bia, 'ana');
      const [um, comUm] = await contar();
      for (let i = 0; i < 11; i++) await seguir(await amb.pessoa(`pes${i}`), 'ana');
      const [doze, comDoze] = await contar();
      assert.deepEqual([um, doze], [1, 12]);
      assert.ok(comUm > 0);
      assert.equal(comDoze, comUm);
    }));

  test('desfazer tira o aviso não lido; seguir de novo não gera outro, nem depois de lido, nem depois de 30 dias', () =>
    com(async ({ amb, ana, bia, seguir, deixar }) => {
      await seguir(bia, 'ana');
      const { id } = (await sino(ana)).notificacoes[0];
      await deixar(bia, 'ana');
      assert.deepEqual(await sino(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
      await seguir(bia, 'ana');
      const volta = await sino(ana);
      assert.deepEqual([volta.notificacoes.map((n) => n.id), volta.naoLidas], [[id], 1], 'é o mesmo aviso, que ela ainda não tinha visto');
      await ana.post(`/api/notificacoes/${id}/lida`);
      await deixar(bia, 'ana');
      await seguir(bia, 'ana');
      const lida = await sino(ana);
      assert.deepEqual([lida.notificacoes.map((n) => [n.id, n.lida]), lida.naoLidas], [[[id, true]], 0]);
      await deixar(bia, 'ana');
      amb.relogio.avancar(31 * DIA);
      await amb.db.run('UPDATE sessoes SET expira_em = expira_em + ?', [90 * DIA]);
      await sino(ana); // apaga as vencidas
      await seguir(bia, 'ana');
      assert.deepEqual(await sino(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
    }));
});

describe('conta excluída', () => {
  test('some tudo, dos dois lados: linhas, números, listas e avisos', () =>
    com(async ({ amb, ana, bia, caio, seguir, deixar }) => {
      await seguir(bia, 'ana');
      await seguir(ana, 'bia');
      await seguir(caio, 'ana');
      await seguir(bia, 'caio');
      await deixar(bia, 'caio'); // a linha desligada também sai
      await excluir(bia);
      assert.deepEqual(await linhasDe(amb.db, bia.id), { pares: 0, numeros: 0, avisos: 0 });
      assert.deepEqual(await perfil(caio, 'ana'), { seguidores: 1, seguindo: 0, sigo: true });
      const lista = await ok(caio, '/api/usuarios/ana/seguidores');
      assert.deepEqual([lista.pessoas.map((p) => p.usuario), lista.total], [['caio'], 1]);
      assert.deepEqual(await ok(caio, '/api/usuarios/ana/seguindo'), { pessoas: [], total: 0, proximo: null });
      assert.deepEqual((await sino(ana)).notificacoes.map((n) => n.quem.usuario), ['caio']);
    }));

  test('excluída pela versão antiga da API (sem esta parte): o que sobrou sai quando a nova sobe', () =>
    com(async ({ amb, ana, bia, caio, seguir }) => {
      await seguir(bia, 'ana');
      await seguir(ana, 'bia');
      await seguir(caio, 'ana');
      await amb.db.run('UPDATE usuarios SET excluido_em = 1 WHERE id = ?', [bia.id]);
      await amb.db.run('DELETE FROM notificacoes WHERE usuario_id = ?', [bia.id]); // isto ela já fazia
      await criarApp({ db: amb.db });
      assert.deepEqual(await linhasDe(amb.db, bia.id), { pares: 0, numeros: 0, avisos: 0 });
      assert.deepEqual(await perfil(caio, 'ana'), { seguidores: 1, seguindo: 0, sigo: true });
    }));

  test('a limpeza das contas de teste leva o que elas seguem e quem as segue', () =>
    com(async ({ amb, ana, seguir }) => {
      const robo = await amb.pessoa('e2e_robo', { email: 'e2e_robo@teste.invalid' });
      await seguir(robo, 'ana');
      await seguir(ana, 'e2e_robo');
      assert.equal((await limparContasDeTeste(amb.db, { confirmar: true })).totais.seguidores, 2);
      assert.deepEqual(await perfil(ana, 'ana'), { seguidores: 0, seguindo: 0, sigo: null });
    }));
});

describe('migration 22', () => {
  test('o banco recusa seguir a si mesmo e o par repetido', () =>
    com(async ({ amb, ana, bia }) => {
      const por = (a, b) => amb.db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (?, ?, 1)', [a.id, b.id]);
      await assert.rejects(por(ana, ana), /seguidores_nao_a_si/);
      await por(ana, bia);
      await assert.rejects(por(ana, bia), { code: '23505' });
    }));

  test('números certos em comandos com muitas linhas, e rodar o SQL de novo não muda nada', async () => {
    const db = await abrirBanco();
    try {
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) SELECT 'P', 'p' || i, i || '@x', 'x', 1 FROM generate_series(1, 6) i");
      await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) SELECT a, b, 1 FROM generate_series(1, 6) a, generate_series(1, 6) b WHERE a <> b');
      const confere = async () => assert.equal((await diferencasDosResumos(db)).seguir, 0);
      await confere();
      await db.exec(VINTE_E_DOIS.sql);
      await db.run('UPDATE seguidores SET ativa = 0 WHERE seguido_id <= 2');
      await confere();
      await db.run('UPDATE seguidores SET ativa = 1 WHERE seguidor_id = 3');
      await confere();
      await db.run('DELETE FROM seguidores WHERE seguidor_id = 3 OR seguido_id = 4');
      await confere();
      assert.deepEqual(await db.get('SELECT seguidores, seguindo FROM seguir_numeros WHERE usuario_id = 5'), { seguidores: 4, seguindo: 2 });
    } finally {
      await db.fechar();
    }
  });

  test('ida, volta e ida de novo: os dados de sempre ficam iguais e a versão antiga sobe com a tabela criada', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, SEM_22);
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('A', 'a', 'a@x', 'x', 1), ('B', 'b', 'b@x', 'x', 1)");
      await db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (1, 'resgate', 9, 5)");
      const esquema = () => db.all("SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2");
      const retrato = async () => ({ esquema: await esquema(), u: await db.all('SELECT * FROM usuarios ORDER BY id'), n: await db.all('SELECT * FROM notificacoes ORDER BY id') });
      const antes = await retrato();
      assert.deepEqual(await migrar(db), [22]);
      await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (1, 2, 6)');
      await db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (2, 'seguidor', 1, 6)");
      assert.deepEqual(await migrar(db, SEM_22), [], 'a versão antiga não estranha a 22');
      await db.exec(VINTE_E_DOIS.volta);
      assert.deepEqual(await retrato(), antes);
      assert.deepEqual(await migrar(db, MIGRACOES), [22]);
    } finally {
      await db.fechar();
    }
  });

  // A 18 (denúncia analisada) está em outra branch e troca a mesma lista de tipos do sino.
  const DEZOITO = (tipos) => ({
    versao: 18,
    nome: 'aviso de denúncia analisada',
    sql: `ALTER TABLE notificacoes DROP CONSTRAINT IF EXISTS notificacoes_tipo_check;
          ALTER TABLE notificacoes ADD CONSTRAINT notificacoes_tipo_check CHECK (tipo IN (${tipos.map((t) => `'${t}'`).join(', ')}));`,
  });
  const DA_18 = ['curtida', 'comentario', 'resgate', 'post_removido', 'denuncia_com_remocao', 'denuncia_sem_remocao'];
  const TODOS = [...DA_18, 'seguidor'];
  for (const [ordem, passos] of [
    ['depois da 18', [[DEZOITO(DA_18), DA_18], [VINTE_E_DOIS, TODOS]]],
    ['antes da 18, que entra já com o tipo seguidor', [[VINTE_E_DOIS, TODOS], [DEZOITO(TODOS), TODOS]]],
  ]) {
    test(`a lista de tipos do sino vale com a 22 ${ordem}: nenhum aviso se perde nem é recusado`, async () => {
      const db = await abrirBanco({ migrar: false });
      try {
        const lista = ate(13);
        await migrar(db, lista);
        let ref = 0;
        const gravar = async (tipos) => {
          for (const tipo of tipos) await db.run('INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em) VALUES (1, ?, ?, ?, 1)', [tipo, ++ref, ref]);
        };
        for (const [m, tipos] of passos) {
          lista.push(m);
          assert.deepEqual(await migrar(db, lista), [m.versao]);
          await gravar(tipos);
        }
        assert.equal((await db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, ref);
        await assert.rejects(gravar(['inventado']), /notificacoes_tipo_check/);
      } finally {
        await db.fechar();
      }
    });
  }

  test('das tabelas que já existiam, só trava notificacoes', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, ate(13));
      const travadas = await db.transacao(async (tx) => {
        const tabelas = new Set((await tx.all("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).map((t) => t.tablename));
        await tx.exec(VINTE_E_DOIS.sql);
        const l = await tx.all(
          `SELECT DISTINCT c.relname FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
           WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND l.mode <> 'AccessShareLock'`,
        );
        return l.map((x) => x.relname).filter((n) => tabelas.has(n));
      });
      assert.deepEqual(travadas, ['notificacoes']);
    } finally {
      await db.fechar();
    }
  });
});

test('perfil e listas de quem tem 50 mil seguidores leem poucas linhas (EXPLAIN)', async () => {
  const amb = await criarAmbiente({ seguirNoAr: true });
  try {
    const { db } = amb;
    const ana = await amb.pessoa('ana');
    await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) SELECT 'P', 'p' || i, i || '@x', 'x', 1 FROM generate_series(1, 50000) i");
    await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) SELECT id, @ana, 1 FROM usuarios WHERE id <> @ana', { ana: ana.id });
    await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) SELECT @ana, id, 1 FROM usuarios WHERE id <> @ana', { ana: ana.id });
    // Depois deles, 50 mil seguidores novos de outra pessoa: a lista da Ana não pode passar por estes.
    await db.run("INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) SELECT id, (SELECT id FROM usuarios WHERE usuario = 'p9'), 1 FROM usuarios WHERE usuario <> 'p9' AND id <> @ana", { ana: ana.id });
    await db.exec('ANALYZE seguidores; ANALYZE usuarios; ANALYZE seguir_numeros');
    // Guarda o plano de verdade de cada consulta que as rotas fazem nas tabelas de seguir.
    const planos = [];
    const { get, all } = db;
    const espiar = (metodo) => async (sql, params) => {
      if (/seguidores|seguir_numeros/.test(sql)) {
        planos.push((await all(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params)).map((l) => l['QUERY PLAN']).join('\n'));
      }
      return metodo(sql, params);
    };
    Object.assign(db, { get: espiar(get), all: espiar(all) });
    const p = await perfil(ana, 'p7');
    assert.deepEqual(p, { seguidores: 1, seguindo: 2, sigo: true });
    assert.deepEqual(await perfil(ana, 'ana'), { seguidores: 50000, seguindo: 50000, sigo: null });
    for (const l of ['seguidores', 'seguindo']) {
      const um = await ok(ana, `/api/usuarios/ana/${l}`);
      assert.equal(um.total, 50000);
      await ok(ana, `/api/usuarios/ana/${l}?antes=${um.proximo - 20000}`);
    }
    assert.ok(planos.length >= 9, `${planos.length} planos`);
    for (const plano of planos) {
      const lidas = [...plano.matchAll(/actual [^)]*rows=([\d.]+) loops=(\d+)/g)].map((m) => Number(m[1]) * Number(m[2]));
      for (const m of plano.matchAll(/Rows Removed by [^:]*: (\d+)/g)) lidas.push(Number(m[1]));
      assert.ok(lidas.length && Math.max(...lidas) <= 25, plano);
      assert.doesNotMatch(plano, /Seq Scan on (seguidores|usuarios)|Sort/, plano);
    }
    Object.assign(db, { get, all });
    if (process.env.MOSTRAR_PLANOS) console.log(planos.join('\n\n'));
  } finally {
    await amb.fechar();
  }
});

describe('ao mesmo tempo', () => {
  test('dez pedidos iguais: uma linha, um seguidor, um aviso', () =>
    com(async ({ amb, ana, bia }) => {
      for (const [m, seguidores] of [['post', 1], ['del', 0], ['post', 1]]) {
        const r = await Promise.all(Array.from({ length: 10 }, () => bia[m]('/api/usuarios/ana/seguir')));
        assert.deepEqual([...new Set(r.map((x) => x.status))], [200]);
        assert.ok(r.every((x) => x.body.numeros.seguidores === seguidores));
      }
      await amb.avisos();
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM seguidores')).n, 1);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 1);
      assert.equal((await sino(ana)).naoLidas, 1);
    }));

  test('seguir quem está excluindo a conta naquele instante espera e dá 404, sem deixar linha', soReal, () =>
    com(async ({ amb, ana, bia }) => {
      let pedido;
      await amb.db.transacao(async (tx) => {
        await tx.run('UPDATE usuarios SET excluido_em = 1 WHERE id = ?', [ana.id]);
        pedido = bia.post('/api/usuarios/ana/seguir');
        await new Promise((ok) => setTimeout(ok, 500)); // o pedido já achou a Ana e chegou na trava
      });
      assert.equal((await pedido).status, 404);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM seguidores')).n, 0);
    }));

  test('todos se seguindo, deixando de seguir e excluindo a conta juntos: sem erro 500 e com os números certos', soReal, () =>
    com(async ({ amb, ana, bia, caio }) => {
      const gente = [ana, bia, caio, await amb.pessoa('davi'), await amb.pessoa('eva')];
      const nomes = ['ana', 'bia', 'caio', 'davi', 'eva'];
      const cruzar = (m) => gente.flatMap((c, i) => nomes.filter((_, j) => j !== i).map((n) => c[m](`/api/usuarios/${n}/seguir`)));
      const r = await Promise.all([...cruzar('post'), ...cruzar('del'), ...cruzar('post')]);
      assert.deepEqual([...new Set(r.map((x) => x.status))], [200]);
      assert.equal((await diferencasDosResumos(amb.db)).seguir, 0);
      const s = await Promise.all([...cruzar('post'), excluir(bia), excluir(gente[4]), ...cruzar('del'), ...cruzar('post')]);
      assert.ok(s.filter(Boolean).every((x) => [200, 401, 404].includes(x.status)), s.filter(Boolean).map((x) => x.status).join());
      await amb.avisos();
      for (const c of [bia, gente[4]]) assert.deepEqual({ ...(await linhasDe(amb.db, c.id)), avisos: 0 }, { pares: 0, numeros: 0, avisos: 0 });
      for (const n of ['ana', 'caio', 'davi']) assert.deepEqual(await perfil(ana, n), { seguidores: 2, seguindo: 2, sigo: n === 'ana' ? null : true });
    }));
});

describe('desligado', () => {
  test('com SEGUIR_NO_AR em false, as rotas dão 404, e um aviso de seguidor que esteja no banco não aparece nem conta no sino', async () => {
    const amb = await criarAmbiente({ seguirNoAr: false });
    try {
      const [ana, bia] = [await amb.pessoa('ana'), await amb.pessoa('bia')];
      for (const [metodo, rota] of [['post', 'seguir'], ['del', 'seguir'], ['get', 'seguidores'], ['get', 'seguindo']]) {
        assert.equal((await bia[metodo](`/api/usuarios/ana/${rota}`)).status, 404, rota);
      }
      assert.equal((await bia.get('/api/usuarios/ana')).status, 200, 'o perfil continua');
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM seguidores')).n, 0);
      await amb.db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (?, ?, 1)', [bia.id, ana.id]);
      await amb.db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (?, 'seguidor', ?, ?)", [ana.id, bia.id, amb.relogio.agora]);
      const post = await amb.postar(ana);
      await bia.post(`/api/posts/${post}/curtida`);
      await amb.avisos();
      const { notificacoes, naoLidas } = (await ana.get('/api/notificacoes')).body;
      assert.deepEqual([notificacoes.map((n) => n.tipo), naoLidas], [['curtida'], 1]);
      assert.equal((await ana.get('/api/notificacoes/nao-lidas')).body.naoLidas, 1);
    } finally {
      await amb.fechar();
    }
  });
});

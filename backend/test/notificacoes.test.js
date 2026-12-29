// Notificações do sino: quem recebe, o que some quando a ação é desfeita, páginas, lidas, prazo e falha isolada.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA, HORA, MIN } from './ajuda.js';
import { abrirBanco, POSTGRES_REAL } from './postgres.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { GUARDA_MS } from '../src/notificacoes.js';

const soReal = { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' };

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const SENHA = 'senha-forte-123';
const SEM_FOTO = { foto: null, fotoGrande: null };

/** Ana é a autora do post; Bia e Caio agem; Chefe administra. */
async function com(fn, opcoes) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], seguirNoAr: true, ...opcoes });
  try {
    const chefe = await amb.pessoa('chefe');
    const [ana, bia, caio] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
    const post = await amb.postar(ana, { titulo: 'Filas no Node' });
    /** Faz a ação um minuto depois da anterior (cada curtida tem a sua hora) e confere que deu certo. */
    const agir = async (c, metodo, caminho, corpo) => {
      amb.relogio.avancar(MIN);
      const r = await c[metodo](caminho, corpo);
      assert.ok(r.status < 300, r.texto);
      await amb.avisos(); // a notificação é gravada depois da resposta
      return r.body;
    };
    await fn({
      amb, chefe, ana, bia, caio, post,
      curtir: (c, id = post) => agir(c, 'post', `/api/posts/${id}/curtida`),
      descurtir: (c, id = post) => agir(c, 'del', `/api/posts/${id}/curtida`),
      comentar: (c, id = post) => agir(c, 'post', `/api/posts/${id}/comentarios`, { texto: COMENTARIO }),
      agir,
    });
  } finally {
    await amb.fechar();
  }
}
const lista = async (c, q = '') => {
  const r = await c.get(`/api/notificacoes${q}`);
  assert.equal(r.status, 200, r.texto);
  return r.body;
};
const naoLidas = async (c) => (await c.get('/api/notificacoes/nao-lidas')).body.naoLidas;
/** Abre a lista e marca tudo o que ela mostrou. */
const marcarTodas = async (c) => c.post('/api/notificacoes/lidas', { ate: (await lista(c)).notificacoes[0].id });

describe('o que gera notificação', () => {
  test('curtida e comentário de outra pessoa avisam o autor, da mais nova para a mais antiga', () =>
    com(async ({ ana, bia, caio, post, curtir, comentar, amb }) => {
      await curtir(bia);
      await comentar(caio);
      const r = await lista(ana);
      assert.deepEqual(r.notificacoes.map(({ id: _id, ...n }) => n), [
        { tipo: 'comentario', criadoEm: amb.relogio.agora, lida: false, quem: { id: caio.id, nome: 'Caio', usuario: 'caio', ...SEM_FOTO }, pessoas: 1, post: { id: post, titulo: 'Filas no Node' }, resgate: null },
        { tipo: 'curtida', criadoEm: amb.relogio.agora - MIN, lida: false, quem: { id: bia.id, nome: 'Bia', usuario: 'bia', ...SEM_FOTO }, pessoas: 1, post: { id: post, titulo: 'Filas no Node' }, resgate: null },
      ]);
      assert.equal(r.naoLidas, 2);
      assert.equal(r.proximo, null);
      // quem agiu não recebe nada
      assert.deepEqual((await lista(bia)).notificacoes, []);
      assert.deepEqual((await lista(caio)).notificacoes, []);
    }));

  test('agir no próprio post não avisa', () =>
    com(async ({ ana, curtir, comentar }) => {
      await curtir(ana);
      await comentar(ana);
      assert.deepEqual(await lista(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
    }));

  test('pedido de prêmio entregue ou cancelado avisa quem pediu; destaque (na hora) não avisa', () =>
    com(async ({ amb, chefe, ana, post, agir }) => {
      await amb.db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, 'curtir', 'engajador', 100, 1)", [ana.id]);
      const caneca = await agir(chefe, 'post', '/api/admin/premios', { nome: 'Caneca', custo: 10 });
      const destaque = await agir(chefe, 'post', '/api/admin/premios', { nome: 'Destaque', custo: 10, tipo: 'destaque', diasDestaque: 2 });
      const a = await agir(ana, 'post', `/api/premios/${caneca.id}/resgatar`);
      const b = await agir(ana, 'post', `/api/premios/${caneca.id}/resgatar`);
      await agir(ana, 'post', `/api/premios/${destaque.id}/resgatar`, { postId: post });
      assert.deepEqual((await lista(ana)).notificacoes, []);
      await agir(chefe, 'put', `/api/admin/resgates/${a.resgate.id}`, { status: 'entregue' });
      await agir(chefe, 'put', `/api/admin/resgates/${b.resgate.id}`, { status: 'cancelado' });
      const { notificacoes } = await lista(ana);
      assert.deepEqual(notificacoes.map((n) => [n.tipo, n.resgate, n.quem, n.post]), [
        ['resgate', { status: 'cancelado', premio: 'Caneca' }, null, null],
        ['resgate', { status: 'entregue', premio: 'Caneca' }, null, null],
      ]);
      assert.deepEqual((await lista(chefe)).notificacoes, []);
    }));

  test('post removido pela equipe avisa o autor, sem dizer quem removeu, e tira as curtidas e comentários dele da lista', () =>
    com(async ({ amb, chefe, ana, bia, post, curtir, comentar, agir }) => {
      await curtir(bia);
      await comentar(bia);
      await agir(chefe, 'del', `/api/posts/${post}`);
      const r = await lista(ana);
      assert.deepEqual(r.notificacoes.map((n) => [n.tipo, n.quem, n.post]), [['post_removido', null, { id: post, titulo: 'Filas no Node' }]]);
      assert.equal(r.naoLidas, 1);
      // quem remove o próprio post (admin ou não) já sabe
      const dela = await amb.postar(bia);
      await agir(bia, 'del', `/api/posts/${dela}`);
      const doChefe = await amb.postar(chefe);
      await agir(chefe, 'del', `/api/posts/${doChefe}`);
      assert.deepEqual((await lista(bia)).notificacoes, []);
      assert.deepEqual((await lista(chefe)).notificacoes, []);
    }));
});

describe('curtidas do mesmo post', () => {
  test('viram uma linha só, com a pessoa mais recente e quantas são; a do próprio autor não conta', () =>
    com(async ({ amb, ana, bia, caio, post, curtir, comentar }) => {
      const outro = await amb.postar(ana);
      await curtir(ana);
      await curtir(bia);
      await comentar(bia);
      await curtir(caio, outro);
      await curtir(caio);
      const { notificacoes } = await lista(ana);
      assert.deepEqual(notificacoes.map((n) => [n.tipo, n.post.id, n.quem.usuario, n.pessoas]), [
        ['curtida', post, 'caio', 2], // voltou ao topo
        ['curtida', outro, 'caio', 1],
        ['comentario', post, 'bia', 1],
      ]);
      assert.equal(await naoLidas(ana), 3);
    }));

  test('curtida nova depois de lida acende de novo; se for desfeita, apaga', () =>
    com(async ({ ana, bia, caio, curtir, descurtir }) => {
      await curtir(bia);
      await marcarTodas(ana);
      assert.equal(await naoLidas(ana), 0);
      await curtir(caio);
      assert.equal(await naoLidas(ana), 1);
      await descurtir(caio);
      assert.equal(await naoLidas(ana), 0);
      const { notificacoes } = await lista(ana);
      assert.deepEqual(notificacoes.map((n) => [n.quem.usuario, n.pessoas, n.lida]), [['bia', 1, true]]);
    }));

  test('desfazer a única curtida tira a notificação; curtir de novo não toca o sino outra vez', () =>
    com(async ({ ana, bia, curtir, descurtir }) => {
      await curtir(bia);
      await descurtir(bia);
      assert.deepEqual(await lista(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
      await curtir(bia);
      assert.equal(await naoLidas(ana), 1); // ela ainda não tinha visto
      await marcarTodas(ana);
      for (let i = 0; i < 3; i++) {
        await descurtir(bia);
        await curtir(bia);
      }
      assert.equal(await naoLidas(ana), 0);
    }));
});

describe('conta excluída', () => {
  test('quem agiu some das notificações dos outros', () =>
    com(async ({ ana, bia, caio, curtir, comentar }) => {
      await curtir(caio);
      await curtir(bia);
      await comentar(bia);
      assert.equal((await bia.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) })).status, 204);
      const r = await lista(ana);
      assert.deepEqual(r.notificacoes.map((n) => [n.tipo, n.quem.usuario, n.pessoas]), [['curtida', 'caio', 1]]);
      assert.equal(r.naoLidas, 1);
      assert.doesNotMatch(JSON.stringify(r), /bia|exclu/i);
    }));

  test('as que a pessoa recebeu são apagadas do banco', () =>
    com(async ({ amb, ana, bia, curtir }) => {
      await curtir(bia);
      assert.equal((await ana.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) })).status, 204);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 0);
    }));

  test('a tabela não guarda nome, texto nem quem agiu', () =>
    com(async ({ amb, bia, curtir, comentar }) => {
      await curtir(bia);
      await comentar(bia);
      const linhas = await amb.db.all('SELECT * FROM notificacoes');
      assert.deepEqual(Object.keys(linhas[0]).sort(), ['criado_em', 'id', 'lida_ate', 'post_id', 'ref_id', 'tipo', 'usuario_id']);
      assert.ok(linhas.every((l) => l.usuario_id !== bia.id));
    }));
});

describe('ler e marcar', () => {
  test('páginas pelo id: sem repetir nem pular, mesmo com notificação nova no meio', () =>
    com(async ({ ana, bia, caio, curtir, comentar }) => {
      for (let i = 0; i < 5; i++) await comentar(bia);
      const p1 = await lista(ana, '?limite=2');
      await curtir(caio);
      const p2 = await lista(ana, `?limite=2&antes=${p1.proximo}`);
      const p3 = await lista(ana, `?limite=2&antes=${p2.proximo}`);
      assert.deepEqual([p1, p2, p3].map((p) => p.notificacoes.length), [2, 2, 1]);
      assert.equal(p3.proximo, null);
      const ids = [p1, p2, p3].flatMap((p) => p.notificacoes.map((n) => n.id));
      assert.equal(new Set(ids).size, 5);
      assert.deepEqual(ids, [...ids].sort((a, b) => b - a));
      assert.equal(p2.naoLidas, 6); // a contagem é do total, não da página
      assert.equal((await ana.get('/api/notificacoes?antes=abc')).status, 400);
      assert.equal((await lista(ana, '?limite=999')).notificacoes.length, 6);
      assert.equal((await lista(ana, '?limite=-3')).notificacoes.length, 1);
    }));

  test('marca uma e marca todas; repetir não dá erro', () =>
    com(async ({ ana, bia, caio, curtir, comentar }) => {
      await curtir(bia);
      await comentar(caio);
      await comentar(bia);
      const { notificacoes } = await lista(ana);
      const uma = `/api/notificacoes/${notificacoes[1].id}/lida`;
      assert.deepEqual((await ana.post(uma)).body, { naoLidas: 2 });
      assert.deepEqual((await ana.post(uma)).body, { naoLidas: 2 });
      assert.deepEqual((await lista(ana)).notificacoes.map((n) => n.lida), [false, true, false]);
      assert.deepEqual((await marcarTodas(ana)).body, { naoLidas: 0 });
      assert.ok((await lista(ana)).notificacoes.every((n) => n.lida));
    }));

  test('marcar todas vai até o que a lista mostrou: o que chegou depois continua sem ler', () =>
    com(async ({ ana, bia, caio, curtir, comentar }) => {
      await curtir(bia);
      await comentar(bia);
      const vista = (await lista(ana)).notificacoes;
      await comentar(caio); // chega depois
      await curtir(caio); // a linha de curtidas que ela viu volta ao topo com outra pessoa
      assert.deepEqual((await ana.post('/api/notificacoes/lidas', { ate: vista[0].id })).body, { naoLidas: 2 });
      assert.deepEqual((await lista(ana)).notificacoes.map((n) => [n.tipo, n.quem.usuario, n.lida]), [
        ['curtida', 'caio', false],
        ['comentario', 'caio', false],
        ['comentario', 'bia', true],
      ]);
      for (const corpo of [{}, { ate: 'abc' }, { ate: -1 }]) assert.equal((await ana.post('/api/notificacoes/lidas', corpo)).status, 400);
      assert.equal(await naoLidas(ana), 2);
    }));

  test('ninguém vê nem marca as de outra pessoa; sem sessão, 401', () =>
    com(async ({ amb, ana, bia, caio, curtir }) => {
      await curtir(bia);
      const { id } = (await lista(ana)).notificacoes[0];
      assert.equal((await caio.post(`/api/notificacoes/${id}/lida`)).status, 404);
      assert.equal((await caio.post('/api/notificacoes/999999/lida')).status, 404);
      assert.equal((await caio.post('/api/notificacoes/abc/lida')).status, 404);
      assert.equal((await caio.post('/api/notificacoes/lidas', { ate: id })).status, 200);
      assert.equal(await naoLidas(ana), 1);
      const fora = amb.cliente();
      for (const r of [await fora.get('/api/notificacoes'), await fora.get('/api/notificacoes/nao-lidas'), await fora.post('/api/notificacoes/lidas'), await fora.post(`/api/notificacoes/${id}/lida`)]) {
        assert.equal(r.status, 401);
      }
    }));

  test('CSRF: marcar a partir de outro site é bloqueado', () =>
    com(async ({ ana, bia, curtir }) => {
      await curtir(bia);
      const { id } = (await lista(ana)).notificacoes[0];
      for (const site of ['cross-site', 'same-site']) {
        const cab = { cabecalhos: { 'sec-fetch-site': site } };
        assert.equal((await ana.post('/api/notificacoes/lidas', {}, cab)).status, 403);
        assert.equal((await ana.post(`/api/notificacoes/${id}/lida`, {}, cab)).status, 403);
      }
      assert.equal(await naoLidas(ana), 1);
    }));

  test('entra no limite geral de leituras e de escritas', async () => {
    const amb = await criarAmbiente({ limitesApi: { leiturasPorMin: 3, escritasPorMin: 3 } });
    try {
      const ana = await amb.pessoa('ana');
      amb.relogio.avancar(2 * MIN);
      const status = async (fn) => {
        const r = [];
        for (let i = 0; i < 4; i++) r.push((await fn()).status);
        return r;
      };
      assert.deepEqual(await status(() => ana.get('/api/notificacoes/nao-lidas')), [200, 200, 200, 429]);
      assert.deepEqual(await status(() => ana.post('/api/notificacoes/lidas', { ate: 1 })), [200, 200, 200, 429]);
    } finally {
      await amb.fechar();
    }
  });
});

describe('prazo de guarda', () => {
  test('depois de 30 dias não aparece nem conta, e a linha sai do banco', () =>
    com(async ({ amb, ana, bia, comentar }) => {
      await comentar(bia);
      assert.equal(GUARDA_MS, 30 * DIA);
      const entrar = (c, u) => c.post('/api/auth/entrar', { email: `${u}@exemplo.com`, senha: SENHA }); // a sessão também dura 30 dias
      amb.relogio.avancar(30 * DIA - MIN);
      await entrar(ana, 'ana');
      assert.equal(await naoLidas(ana), 1);
      amb.relogio.avancar(2 * MIN);
      assert.equal(await naoLidas(ana), 0); // só a contagem não limpa, mas já não mostra
      amb.relogio.avancar(HORA);
      assert.deepEqual((await lista(ana)).notificacoes, []);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 0);
    }));

  test('curtida antiga, já lida, não volta quando o aviso venceu e alguém curte e desfaz', () =>
    com(async ({ amb, ana, bia, caio, curtir, descurtir }) => {
      await curtir(bia);
      await marcarTodas(ana);
      amb.relogio.avancar(31 * DIA);
      for (const [c, u] of [[ana, 'ana'], [caio, 'caio']]) await c.post('/api/auth/entrar', { email: `${u}@exemplo.com`, senha: SENHA });
      await lista(ana); // apaga a vencida, e com ela o "já li"
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 0);
      await curtir(caio);
      assert.deepEqual((await lista(ana)).notificacoes.map((n) => [n.quem.usuario, n.pessoas, n.lida]), [['caio', 2, false]]);
      await descurtir(caio);
      assert.deepEqual(await lista(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
    }));
});

describe('falha das notificações', () => {
  test('aviso preso no banco não segura a resposta nem muda os pontos de curtir e comentar', () =>
    com(async ({ amb, ana, bia, caio, post }) => {
      // sem o aviso preso: o que cada ação rende
      const normal = await amb.postar(ana);
      const esperado = [(await bia.post(`/api/posts/${normal}/curtida`)).body.pontos, (await caio.post(`/api/posts/${normal}/comentarios`, { texto: COMENTARIO })).body.pontos];
      await amb.avisos();
      const { run } = amb.db;
      let soltar;
      const preso = new Promise((ok) => (soltar = ok));
      let presos = 0;
      amb.db.run = async (sql, params) => {
        if (sql.includes('INTO notificacoes')) {
          presos += 1;
          await preso;
        }
        return run(sql, params);
      };
      try {
        const curtida = await bia.post(`/api/posts/${post}/curtida`);
        const comentario = await caio.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
        assert.deepEqual([curtida.status, comentario.status], [200, 201]);
        assert.deepEqual([curtida.body.pontos, comentario.body.pontos], esperado);
        assert.equal(presos, 2);
        assert.equal((await lista(ana)).naoLidas, 2); // só as do post normal
      } finally {
        soltar();
        amb.db.run = run;
      }
      await amb.avisos();
      assert.equal((await lista(ana)).naoLidas, 4);
    }));

  test('curtir, comentar, remover post e atender pedido seguem funcionando; a falha vai para o log sem dado pessoal', async () => {
    const linhas = [];
    await com(
      async ({ amb, chefe, ana, bia, post, curtir, comentar, agir }) => {
        await amb.db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, 'curtir', 'engajador', 100, 1)", [ana.id]);
        const caneca = await agir(chefe, 'post', '/api/admin/premios', { nome: 'Caneca', custo: 10 });
        const { resgate } = await agir(ana, 'post', `/api/premios/${caneca.id}/resgatar`);
        await amb.db.exec('ALTER TABLE notificacoes RENAME TO notificacoes_fora');
        try {
          assert.equal((await curtir(bia)).post.curtidas, 1);
          assert.equal((await comentar(bia)).comentario.texto, COMENTARIO);
          assert.equal((await agir(chefe, 'put', `/api/admin/resgates/${resgate.id}`, { status: 'entregue' })).status, 'entregue');
          assert.equal((await agir(chefe, 'del', `/api/posts/${post}`)).removido, true);
          assert.equal((await ana.get('/api/notificacoes')).status, 500);
          for (const tela of ['/api/auth/eu', '/api/posts', '/api/carteira', '/api/usuarios/ana', '/api/premios']) {
            assert.equal((await ana.get(tela)).status, 200, tela);
          }
        } finally {
          await amb.db.exec('ALTER TABLE notificacoes_fora RENAME TO notificacoes');
        }
      },
      { escreverLog: (l) => linhas.push(l) },
    );
    const falhas = linhas.map((l) => JSON.parse(l)).filter((l) => l.evento === 'notificacao');
    assert.equal(falhas.length, 5); // as quatro ações e a limpeza que pega carona em abrir a lista
    assert.doesNotMatch(JSON.stringify(falhas), /@exemplo|Caprichado|Filas no Node/i);
  });
});

describe('migration 13 com a versão antiga da API no ar', () => {
  test('não pega trava em nenhuma tabela que já existia', async () => {
    const db = await abrirBanco();
    try {
      const travadas = await db.transacao(async (tx) => {
        await tx.exec('DROP TABLE notificacoes');
        const antes = new Set((await tx.all('SELECT relation FROM pg_locks WHERE relation IS NOT NULL')).map((l) => l.relation));
        await tx.exec(MIGRACOES.find((m) => m.versao === 13).sql);
        const depois = await tx.all(
          `SELECT DISTINCT l.relation, c.relname FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
           WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'`,
        );
        return depois.filter((l) => !antes.has(l.relation)).map((l) => l.relname);
      });
      assert.deepEqual(travadas, ['notificacoes']);
    } finally {
      await db.fechar();
    }
  });

  test('termina mesmo com uma gravação aberta nas tabelas de sempre', soReal, async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, MIGRACOES.filter((m) => m.versao <= 12));
      await db.transacao(async (tx) => {
        for (const t of ['usuarios', 'posts', 'curtidas', 'comentarios', 'resgates']) await tx.exec(`LOCK TABLE ${t} IN ROW EXCLUSIVE MODE`);
        let relogio;
        const prazo = new Promise((_ok, falha) => (relogio = setTimeout(() => falha(new Error('a migration ficou esperando a gravação')), 5000)));
        assert.deepEqual(await Promise.race([migrar(db, MIGRACOES.filter((m) => m.versao <= 13)), prazo]), [13]);
        clearTimeout(relogio);
      });
    } finally {
      await db.fechar();
    }
  });
});

test('curtidas ao mesmo tempo no mesmo post dividem uma linha só', soReal, async () => {
  const amb = await criarAmbiente();
  try {
    const ana = await amb.pessoa('ana');
    const post = await amb.postar(ana);
    const outras = [];
    for (let i = 0; i < 8; i++) outras.push(await amb.pessoa(`pessoa${i}`));
    const status = await Promise.all(outras.map(async (c) => (await c.post(`/api/posts/${post}/curtida`)).status));
    assert.ok(status.every((s) => s === 200), status.join());
    await amb.avisos();
    const r = await lista(ana);
    assert.deepEqual([r.notificacoes.length, r.notificacoes[0].pessoas, r.naoLidas], [1, 8, 1]);
  } finally {
    await amb.fechar();
  }
});

describe('junto com a chave da tentativa de resgate (migration 21)', () => {
  test('a 13 entra num banco que já tem a 21, com dados, sem mexer em nada', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      const daTabela = (m) => [13, 18, 22].includes(m.versao); // a 18 (denúncia analisada, de outra branch) e a 22 mexem na tabela que a 13 cria
      const sem13 = MIGRACOES.filter((m) => !daTabela(m));
      assert.ok(sem13.some((m) => m.versao === 21));
      await migrar(db, sem13);
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@ex.com', 'x', 1), ('Bia', 'bia', 'bia@ex.com', 'x', 1)");
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1)");
      await db.run('INSERT INTO curtidas (post_id, usuario_id, criado_em) VALUES (1, 2, 2)');
      await db.run("INSERT INTO premios (nome, tipo, custo, criado_em) VALUES ('Caneca', 'brinde', 4, 1)");
      await db.run("INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em, chave) VALUES (1, 1, 4, 'pendente', 3, 3, 'tentativa-1'), (1, 1, 4, 'pendente', 4, 4, NULL)");
      const tudo = async () => Promise.all(['usuarios', 'posts', 'curtidas', 'premios', 'resgates'].map((t) => db.all(`SELECT * FROM ${t} ORDER BY id`)));
      const antes = await tudo();
      assert.deepEqual(await migrar(db), MIGRACOES.filter(daTabela).map((m) => m.versao));
      assert.deepEqual(await migrar(db), [], 'na próxima subida não roda nada');
      assert.deepEqual(await tudo(), antes);
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 0);
      assert.deepEqual((await db.all('SELECT versao FROM migracoes ORDER BY versao')).map((l) => l.versao), MIGRACOES.map((m) => m.versao).sort((x, y) => x - y));
      await assert.rejects(() => db.run("INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em, chave) VALUES (1, 1, 4, 'pendente', 5, 5, 'tentativa-1')"), 'a chave continua única');
    } finally {
      await db.fechar();
    }
  });

  test('o pedido repetido com a mesma chave não cobra nem avisa duas vezes; a entrega avisa uma vez', () =>
    com(async ({ amb, chefe, ana, bia, caio, curtir, agir }) => {
      const caneca = await agir(chefe, 'post', '/api/admin/premios', { nome: 'Caneca', custo: 1 });
      for (const c of [bia, caio]) await curtir(c);
      await agir(ana, 'post', '/api/notificacoes/lidas', { ate: (await lista(ana)).notificacoes[0].id });
      const pedir = () => agir(ana, 'post', `/api/premios/${caneca.id}/resgatar`, { chave: 'tentativa-da-ana', custo: 1 });
      const [a, b] = [await pedir(), await pedir()];
      assert.equal(b.repetido, true);
      assert.equal(b.resgate.id, a.resgate.id);
      assert.equal(b.saldo, a.saldo);
      assert.equal(await naoLidas(ana), 0, 'pedir não é aviso: quem pediu já sabe');
      await agir(chefe, 'put', `/api/admin/resgates/${a.resgate.id}`, { status: 'entregue' });
      const { notificacoes, naoLidas: n } = await lista(ana);
      assert.equal(n, 1);
      assert.deepEqual(notificacoes.filter((x) => x.tipo === 'resgate').map((x) => x.resgate), [{ status: 'entregue', premio: 'Caneca' }]);
      assert.equal((await pedir()).resgate.status, 'entregue', 'conferir depois mostra o pedido de agora');
      await amb.avisos();
      assert.equal(await naoLidas(ana), 1);
    }));
});

describe('junto com comentários apagados, denúncias e posts devolvidos (migrations 14 a 16)', () => {
  test('a 14, a 15 e a 16 entram num banco que já tem a 13 e a 21, com dados, sem mexer em nada', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      const novas = [14, 15, 16];
      await migrar(db, MIGRACOES.filter((m) => !novas.includes(m.versao)));
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@ex.com', 'x', 1), ('Bia', 'bia', 'bia@ex.com', 'x', 1)");
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1)");
      await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 2)");
      await db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em) VALUES (2, 'comentar', 'engajador', 3, 1, 'comentario', 1, 2)");
      await db.run("INSERT INTO denuncias (post_id, usuario_id, motivo, criado_em) VALUES (1, 2, 'spam', 3)");
      await db.run("INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em) VALUES (1, 'comentario', 1, 1, 2)");
      const tudo = async () => Promise.all(['usuarios', 'posts', 'comentarios', 'lancamentos', 'denuncias', 'notificacoes'].map((t) => db.all(`SELECT * FROM ${t} ORDER BY id`)));
      const antes = await tudo();
      assert.deepEqual(await migrar(db), novas);
      assert.deepEqual(await migrar(db), [], 'na próxima subida não roda nada');
      assert.deepEqual(await tudo(), antes);
    } finally {
      await db.fechar();
    }
  });

  test('comentário apagado por quem escreveu ou pela equipe some do sino na hora, e o texto dele nunca passa por lá', () =>
    com(async ({ amb, chefe, ana, bia, caio, post, comentar, agir }) => {
      const [a, b] = [(await comentar(bia)).comentario, (await comentar(caio)).comentario];
      const antes = await ana.get('/api/notificacoes');
      assert.equal(antes.body.naoLidas, 2);
      assert.ok(!antes.texto.includes(COMENTARIO));
      await agir(bia, 'del', `/api/posts/${post}/comentarios/${a.id}`);
      assert.deepEqual((await lista(ana)).notificacoes.map((n) => n.quem.usuario), ['caio']);
      await agir(chefe, 'del', `/api/posts/${post}/comentarios/${b.id}`);
      assert.deepEqual(await lista(ana), { notificacoes: [], proximo: null, naoLidas: 0 });
      assert.equal(await naoLidas(ana), 0);
      assert.ok(!JSON.stringify(await amb.db.all('SELECT * FROM notificacoes')).includes(COMENTARIO));
    }));

  test('post devolvido tira o aviso de removido e traz de volta os outros; removido de novo, um aviso só', () =>
    com(async ({ chefe, ana, bia, post, curtir, agir }) => {
      await curtir(bia);
      const tipos = async () => (await lista(ana)).notificacoes.map((n) => n.tipo);
      await agir(chefe, 'del', `/api/posts/${post}`);
      assert.deepEqual(await tipos(), ['post_removido']);
      await agir(chefe, 'post', `/api/admin/posts/${post}/devolver`);
      assert.deepEqual(await tipos(), ['curtida']);
      assert.equal(await naoLidas(ana), 1);
      await agir(chefe, 'del', `/api/posts/${post}`);
      assert.deepEqual(await tipos(), ['post_removido']);
      assert.equal(await naoLidas(ana), 1);
    }));

  test('excluir a conta limpa o sino, os comentários apagados, as denúncias de comentários e os pontos guardados', () =>
    com(async ({ amb, chefe, ana, bia, caio, post, curtir, comentar, agir }) => {
      const dela = await amb.postar(bia, { titulo: 'Post da Bia' });
      await curtir(caio, dela);
      const doCaio = (await comentar(caio, dela)).comentario;
      const apagado = (await comentar(bia)).comentario;
      await agir(bia, 'del', `/api/posts/${post}/comentarios/${apagado.id}`);
      await comentar(bia);
      await agir(bia, 'post', `/api/posts/${dela}/comentarios/${doCaio.id}/denuncias`, { motivo: 'spam' });
      await agir(chefe, 'del', `/api/posts/${dela}`);
      const sobrou = async () =>
        Object.fromEntries(
          await Promise.all(
            ['notificacoes', 'comentarios_apagados', 'denuncias_comentarios', 'posts_removidos'].map(async (t) => [t, (await amb.db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE usuario_id = ?`, [bia.id])).n]),
          ),
        );
      for (const [t, n] of Object.entries(await sobrou())) assert.ok(n > 0, `${t} precisa ter algo antes`);
      assert.equal((await lista(ana)).notificacoes.length, 1);
      await agir(bia, 'del', '/api/conta', { cru: JSON.stringify({ senha: SENHA }) });
      assert.deepEqual(await sobrou(), { notificacoes: 0, comentarios_apagados: 0, denuncias_comentarios: 0, posts_removidos: 0 });
      assert.deepEqual((await lista(ana)).notificacoes, [], 'o aviso do comentário dela some para a Ana');
    }));
});

describe('junto com seguir pessoas (migration 22)', () => {
  test('a 22 entra num banco que já tem da 13 à 16 e a 21, com dados, sem mexer em nada', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      const sem22 = MIGRACOES.filter((m) => m.versao !== 22);
      for (const v of [13, 14, 15, 16, 21]) assert.ok(sem22.some((m) => m.versao === v), `a lista tem a ${v}`);
      await migrar(db, sem22);
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@ex.com', 'x', 1), ('Bia', 'bia', 'bia@ex.com', 'x', 1)");
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1)");
      await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 2)");
      await db.run('INSERT INTO comentarios_apagados (comentario_id, post_id, usuario_id, pontuou, criado_em, apagado_em) VALUES (9, 1, 2, 1, 1, 2)');
      await db.run("INSERT INTO denuncias_comentarios (comentario_id, usuario_id, motivo, criado_em) VALUES (1, 1, 'spam', 3)");
      await db.run("INSERT INTO posts_removidos (post_id, usuario_id, removido_em, lancamentos) VALUES (7, 1, 3, '[]')");
      await db.run("INSERT INTO premios (nome, tipo, custo, criado_em) VALUES ('Caneca', 'brinde', 4, 1)");
      await db.run("INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em, chave) VALUES (1, 1, 4, 'entregue', 3, 3, 'tentativa-1')");
      await db.run(`INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em, lida_ate) VALUES
        (1, 'curtida', 1, NULL, 2, 2), (1, 'comentario', 1, 1, 2, NULL), (1, 'resgate', NULL, 1, 3, NULL), (1, 'post_removido', 7, NULL, 3, NULL)`);
      const tabelas = ['usuarios', 'posts', 'comentarios', 'comentarios_apagados', 'denuncias_comentarios', 'posts_removidos', 'premios', 'resgates', 'notificacoes'];
      const tudo = async () => Promise.all(tabelas.map((t) => db.all(`SELECT * FROM ${t} ORDER BY 1`)));
      const antes = await tudo();
      assert.deepEqual(await migrar(db), [22]);
      assert.deepEqual(await migrar(db), [], 'na próxima subida não roda nada');
      assert.deepEqual(await tudo(), antes);
      await db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (1, 'seguidor', 2, 4)");
    } finally {
      await db.fechar();
    }
  });

  // Quem troca a lista de tipos do sino precisa manter os das outras: a ordem de publicação pode não ser a dos números.
  for (const m of MIGRACOES.filter((x) => x.versao > 13 && x.sql.includes('notificacoes_tipo_check'))) {
    test(`a migration ${m.versao} aplicada por último aceita todos os tipos do sino`, async () => {
      const db = await abrirBanco({ migrar: false });
      try {
        await migrar(db, MIGRACOES.filter((x) => x !== m));
        assert.deepEqual(await migrar(db), [m.versao]);
        const tipos = ['curtida', 'comentario', 'resgate', 'post_removido', 'denuncia_com_remocao', 'denuncia_sem_remocao', 'seguidor'];
        for (const [i, tipo] of tipos.entries()) await db.run('INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em) VALUES (1, ?, ?, ?, 1)', [tipo, i + 1, i + 1]);
      } finally {
        await db.fechar();
      }
    });
  }

  test('seguidor, comentário e post removido dividem o sino; quem exclui a conta some dele e das listas', () =>
    com(async ({ amb, chefe, ana, bia, caio, post, comentar, agir }) => {
      const tipos = async () => (await lista(ana)).notificacoes.map((n) => [n.tipo, n.quem?.usuario ?? null]);
      await agir(bia, 'post', '/api/usuarios/ana/seguir');
      await agir(caio, 'post', '/api/usuarios/ana/seguir');
      await agir(ana, 'post', '/api/usuarios/bia/seguir');
      const { comentario } = await comentar(bia);
      assert.deepEqual(await tipos(), [['comentario', 'bia'], ['seguidor', 'caio'], ['seguidor', 'bia']]);
      await agir(bia, 'del', `/api/posts/${post}/comentarios/${comentario.id}`);
      await agir(chefe, 'del', `/api/posts/${post}`);
      assert.deepEqual(await tipos(), [['post_removido', null], ['seguidor', 'caio'], ['seguidor', 'bia']]);
      assert.equal(await naoLidas(ana), 3);
      await agir(chefe, 'post', `/api/admin/posts/${post}/devolver`);
      assert.deepEqual(await tipos(), [['seguidor', 'caio'], ['seguidor', 'bia']]);
      await agir(bia, 'del', '/api/conta', { cru: JSON.stringify({ senha: SENHA }) });
      assert.deepEqual(await tipos(), [['seguidor', 'caio']]);
      assert.equal(await naoLidas(ana), 1);
      const { numeros } = (await ana.get('/api/usuarios/ana')).body;
      assert.deepEqual([numeros.seguidores, numeros.seguindo], [1, 0]);
      const sobrou = await amb.db.get(
        `SELECT (SELECT COUNT(*) FROM seguidores WHERE @id IN (seguidor_id, seguido_id)) + (SELECT COUNT(*) FROM seguir_numeros WHERE usuario_id = @id)
              + (SELECT COUNT(*) FROM notificacoes WHERE usuario_id = @id OR (tipo = 'seguidor' AND ref_id = @id)) AS n`,
        { id: bia.id },
      );
      assert.equal(sobrou.n, 0);
    }));
});

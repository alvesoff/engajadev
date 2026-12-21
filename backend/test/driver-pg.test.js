// O caminho de produção: o driver `pg` falando com um Postgres pela rede (aqui, o PGlite servido por socket).
// Com uma conexão só no pool, qualquer consulta feita fora da transação enquanto ela está aberta travaria o teste:
// isso garante que o código usa o banco da transação dentro dela.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { abrirBanco } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { semear } from '../src/semear.js';

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';

describe('driver pg contra um Postgres pela rede', () => {
  let pglite;
  let servidorPg;
  let db;
  let app;
  let api;
  let base;
  before(async () => {
    pglite = await PGlite.create();
    servidorPg = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1', maxConnections: 1 });
    await servidorPg.start();
    const porta = servidorPg.server.address().port;
    process.env.DATABASE_POOL_MAX = '1';
    db = await abrirBanco({ url: `postgres://postgres@127.0.0.1:${porta}/postgres` });
    app = await criarApp({ db, admins: ['chefe@exemplo.com'], regras: { limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0 } } });
    api = await new Promise((ok) => {
      const s = app.listen(0, '127.0.0.1', () => ok(s));
    });
    base = `http://127.0.0.1:${api.address().port}`;
  });
  after(async () => {
    delete process.env.DATABASE_POOL_MAX;
    await new Promise((ok) => api.close(ok));
    await db.fechar();
    await servidorPg.stop();
    await pglite.close();
  });

  function cliente() {
    let cookie = '';
    return async (metodo, caminho, corpo) => {
      const res = await fetch(base + caminho, {
        method: metodo,
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const sc = res.headers.get('set-cookie');
      if (sc) cookie = sc.split(';')[0];
      const txt = await res.text();
      return { status: res.status, body: txt ? JSON.parse(txt) : null };
    };
  }
  const pessoa = async (apelido) => {
    const c = cliente();
    const r = await c('POST', '/api/auth/cadastro', { nome: apelido, usuario: apelido, email: `${apelido}@exemplo.com`, senha: 'senha-forte-123', aceitouTermos: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    c.id = r.body.id;
    return c;
  };

  test('o fluxo inteiro funciona: conta, post, curtida, comentário, placar, carteira, prêmio, admin', async () => {
    assert.equal((await cliente()('GET', '/api/saude')).status, 200);
    const chefe = await pessoa('chefe');
    // A dona criou a conta e depois pôs o e-mail na lista: o Deploy grava a concessão de admin.
    await db.run('DELETE FROM admin_emails_vistos');
    await app.locals.ctx.sincronizarAdmins();
    const ana = await pessoa('ana');
    const bia = await pessoa('bia');
    assert.equal((await cliente()('POST', '/api/auth/cadastro', { nome: 'Ana 2', usuario: 'ANA', email: 'x@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true })).status, 409);

    const post = await bia('POST', '/api/posts', { url: 'https://dev.to/bia/um-post', titulo: 'Um post da Bia' });
    assert.equal(post.status, 201);
    const id = post.body.post.id;
    assert.equal(typeof post.body.post.criadoEm, 'number');
    assert.equal((await bia('POST', '/api/posts', { url: 'https://dev.to/bia/um-post', titulo: 'De novo' })).status, 409);

    const curtida = await ana('POST', `/api/posts/${id}/curtida`);
    assert.equal(curtida.status, 200);
    assert.deepEqual(curtida.body.pontos, { engajador: 1, criador: 1 });
    assert.equal(curtida.body.post.curtidas, 1);
    assert.equal(curtida.body.post.curtiu, true);
    const comentario = await ana('POST', `/api/posts/${id}/comentarios`, { texto: COMENTARIO });
    assert.equal(comentario.status, 201);
    assert.deepEqual(comentario.body.pontos, { engajador: 3, criador: 2 });

    const placar = await cliente()('GET', '/api/rankings?periodo=semana&tipo=engajador');
    assert.deepEqual(placar.body.pessoas.map((p) => [p.usuario, p.pontos]), [['ana', 4]]);
    const geral = await cliente()('GET', '/api/rankings?periodo=geral&tipo=criador');
    assert.equal(geral.status, 200);

    const carteira = await ana('GET', '/api/carteira');
    assert.equal(carteira.body.saldo, 4);
    assert.equal(carteira.body.extrato.length, 2);

    const premio = await chefe('POST', '/api/admin/premios', { nome: 'Adesivo', custo: 3, estoque: 1 });
    assert.equal(premio.status, 201);
    const resgate = await ana('POST', `/api/premios/${premio.body.id}/resgatar`);
    assert.equal(resgate.status, 201);
    assert.equal(resgate.body.saldo, 1);
    assert.equal((await ana('POST', `/api/premios/${premio.body.id}/resgatar`)).status, 400);
    const cancelado = await chefe('PUT', `/api/admin/resgates/${resgate.body.resgate.id}`, { status: 'cancelado' });
    assert.equal(cancelado.status, 200);

    const regras = await chefe('PUT', '/api/admin/regras', { 'pontos.curtir': 2 });
    assert.equal(regras.status, 200);
    assert.equal((await cliente()('GET', '/api/regras')).body.pontos.curtir, 2);

    assert.equal((await ana('POST', `/api/posts/${id}/denuncias`, { motivo: 'spam' })).status, 201);
    assert.equal((await chefe('GET', '/api/admin/denuncias')).body.fila.length, 1);
    assert.equal((await chefe('DELETE', `/api/posts/${id}`)).status, 200);

    const perfil = await cliente()('GET', '/api/usuarios/ANA');
    assert.equal(perfil.status, 200);
    assert.equal(perfil.body.usuario.usuario, 'ana');

    assert.equal((await ana('PUT', '/api/auth/senha', { senhaAtual: 'senha-forte-123', senhaNova: 'outra-senha-456' })).status, 200);
    assert.equal((await ana('PUT', '/api/auth/perfil', { nome: 'Ana Souza', bio: 'Oi' })).body.bio, 'Oi');
  });

  test('ações ao mesmo tempo esperam a vez no pool sem travar', async () => {
    const caio = await pessoa('caio');
    const dani = await pessoa('dani');
    const post = await dani('POST', '/api/posts', { url: 'https://dev.to/dani/outro', titulo: 'Post da Dani' });
    const juntos = await Promise.all([1, 2, 3].map(() => caio('POST', `/api/posts/${post.body.post.id}/curtida`)));
    assert.deepEqual(juntos.map((r) => r.status), [200, 200, 200]);
    assert.equal(juntos.filter((r) => r.body.pontos.engajador > 0).length, 1);
  });

  test('semear funciona pelo driver pg', async () => {
    const outro = await PGlite.create();
    const srv = new PGLiteSocketServer({ db: outro, port: 0, host: '127.0.0.1', maxConnections: 1 });
    await srv.start();
    const b = await abrirBanco({ url: `postgres://postgres@127.0.0.1:${srv.server.address().port}/postgres` });
    try {
      assert.deepEqual(await semear(b), { pessoas: 6, posts: 8, acoes: 31, premios: 4 });
    } finally {
      await b.fechar();
      await srv.stop();
      await outro.close();
    }
  });
});

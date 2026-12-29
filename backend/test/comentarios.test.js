import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco } from '../src/db.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';

describe('comentar de novo depois de ficar sem resposta', () => {
  const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';
  test('devolve o comentário já gravado e os pontos dele; sem repetindoHa, o mesmo texto vale outra vez', async () => {
    const amb = await criarAmbiente({ regras: { limites: { cooldownSegundos: 10 } } });
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const id = await amb.postar(ana);
      const comentar = (extra, quem = bia) => quem.post(`/api/posts/${id}/comentarios`, { texto: TEXTO, ...extra });
      const total = async () => (await amb.cliente().get(`/api/posts/${id}/comentarios`)).body.total;

      // a primeira resposta se perdeu; a pessoa repete antes do fim da espera entre ações, e dois pedidos chegam juntos
      const primeiro = await comentar();
      assert.equal(primeiro.status, 201);
      amb.relogio.avancar(5000);
      for (const r of await Promise.all([comentar({ repetindoHa: 5000 }), comentar({ repetindoHa: 5000 })])) {
        assert.equal(r.status, 200, r.texto);
        assert.deepEqual(r.body, { ...primeiro.body, repetido: true });
        assert.deepEqual(r.body.pontos, { engajador: 3, criador: 2 });
      }
      assert.equal(await total(), 1);
      assert.equal((await bia.get('/api/carteira')).body.saldo, 3);
      await amb.avisos();
      assert.equal((await ana.get('/api/notificacoes')).body.notificacoes.length, 1); // e o sino toca uma vez

      // o pedido que nunca chegou: grava agora. Outra pessoa com o mesmo texto não é repetição
      const caio = await amb.pessoa('caio');
      assert.equal((await comentar({ repetindoHa: 5000 }, caio)).status, 201);
      // valor que não dá para ler não vira repetição
      assert.equal((await comentar({ repetindoHa: 'x' })).status, 429);

      // o mesmo texto, mais tarde: sem repetindoHa é outro comentário, e o antigo não conta como repetição de agora
      amb.relogio.avancar(10 * 60_000);
      assert.equal((await comentar()).status, 201);
      amb.relogio.avancar(10 * 60_000);
      assert.equal((await comentar({ repetindoHa: 1000 })).status, 201);
      assert.equal(await total(), 4);
    } finally {
      await amb.fechar();
    }
  });

  test('dois pedidos iguais ao mesmo tempo, o segundo como repetição: um comentário', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const id = await amb.postar(ana);
      const repetir = () => bia.post(`/api/posts/${id}/comentarios`, { texto: TEXTO, repetindoHa: 100 });
      const r = await Promise.all(Array.from({ length: 6 }, repetir));
      assert.deepEqual(r.map((x) => x.status).sort(), [200, 200, 200, 200, 200, 201]);
      assert.equal(new Set(r.map((x) => x.body.comentario.id)).size, 1);
      assert.equal((await bia.get('/api/carteira')).body.saldo, 3);
    } finally {
      await amb.fechar();
    }
  });
});

describe('comentários do post em páginas (GET /api/posts/:id/comentarios)', () => {
  let amb, ana, bia, visita, post, outro, vazio;
  const ler = async (id, query = '') => {
    const r = await visita.get(`/api/posts/${id}/comentarios${query}`);
    assert.equal(r.status, 200, r.texto);
    return r.body;
  };
  const textos = (pagina) => pagina.comentarios.map((c) => c.texto);
  const inserir = (id, autor, n, inicio = 1) =>
    amb.db.run(
      `INSERT INTO comentarios (post_id, usuario_id, texto, criado_em)
       SELECT ?::int, ?::int, 'c' || g, ?::bigint FROM generate_series(?::int, ?::int) g ORDER BY g`,
      [id, autor, amb.relogio.agora, inicio, inicio + n - 1],
    );

  before(async () => {
    amb = await criarAmbiente();
    ana = await amb.pessoa('ana');
    bia = await amb.pessoa('bia');
    visita = amb.cliente();
    post = await amb.postar(ana);
    outro = await amb.postar(ana);
    vazio = await amb.postar(ana);
    // 60 comentários com a mesma data (a ordem não pode depender dela), com os de outro post no meio dos ids.
    await inserir(post, bia.id, 30);
    await inserir(outro, bia.id, 5);
    await inserir(post, bia.id, 30, 31);
  });
  after(() => amb.fechar());

  test('é pública e traz 20 por página, do mais novo para o mais antigo, com o total e o próximo cursor', async () => {
    const p = await ler(post);
    assert.deepEqual(Object.keys(p).sort(), ['comentarios', 'proximo', 'total']);
    assert.deepEqual(textos(p), Array.from({ length: 20 }, (_, i) => `c${60 - i}`));
    assert.equal(p.total, 60);
    assert.equal(p.proximo, p.comentarios.at(-1).id);
    const { id, ...resto } = p.comentarios[0];
    assert.ok(Number.isInteger(id));
    assert.deepEqual(resto, { texto: 'c60', criadoEm: amb.relogio.agora, autor: { id: bia.id, nome: 'Bia', usuario: 'bia', foto: null, fotoGrande: null } });
  });

  test('seguindo o próximo, passa por todos uma vez só, sem os de outro post, e termina com null', async () => {
    const vistos = [];
    let cursor = '';
    let paginas = 0;
    do {
      const p = await ler(post, `?limite=15&antes=${cursor}`);
      assert.equal(p.total, 60);
      vistos.push(...textos(p));
      cursor = p.proximo;
      paginas += 1;
    } while (cursor !== null && paginas < 10);
    // 60 = 4 páginas cheias: a última já diz que acabou, sem uma quinta página vazia.
    assert.equal(paginas, 4);
    assert.deepEqual(vistos, Array.from({ length: 60 }, (_, i) => `c${60 - i}`));
  });

  test('limite fica entre 1 e 50; valor sem sentido usa o padrão', async () => {
    for (const [limite, esperado] of [['1', 1], ['50', 50], ['51', 50], ['9999', 50], ['Infinity', 50], ['-3', 1], ['2.7', 2], ['0', 20], ['abc', 20], ['', 20]]) {
      assert.equal((await ler(post, `?limite=${limite}`)).comentarios.length, esperado, `limite=${limite}`);
    }
  });

  test('cursor inválido dá 400 em português; cursor antes do primeiro comentário dá página vazia', async () => {
    for (const antes of ['abc', '0', '-1', '1.5', '99999999999', '1;DROP']) {
      const r = await visita.get(`/api/posts/${post}/comentarios?antes=${encodeURIComponent(antes)}`);
      assert.equal(r.status, 400, `antes=${antes}`);
      assert.match(r.body.erro, /inválida/);
    }
    assert.deepEqual(await ler(post, '?antes=1'), { comentarios: [], total: 60, proximo: null });
  });

  test('post sem comentários: lista vazia e total 0', async () => {
    assert.deepEqual(await ler(vazio), { comentarios: [], total: 0, proximo: null });
  });

  test('comentar ou apagar entre uma página e outra não repete nem pula ninguém', async () => {
    const primeira = await ler(outro, '?limite=2');
    assert.deepEqual(textos(primeira), ['c5', 'c4']);
    const novo = await bia.post(`/api/posts/${outro}/comentarios`, { texto: 'cheguei agora' });
    assert.equal(novo.status, 201);
    // apaga justamente o comentário que serve de cursor
    await amb.db.run('DELETE FROM comentarios WHERE id = ?', [primeira.proximo]);
    const segunda = await ler(outro, `?limite=2&antes=${primeira.proximo}`);
    assert.deepEqual(textos(segunda), ['c3', 'c2']);
    assert.equal(segunda.total, 5);
    const deNovo = await ler(outro, '?limite=1');
    const { pontuou, ...publico } = novo.body.comentario;
    assert.equal(pontuou, false, 'o autor dos comentários deste teste já tinha comentado no post');
    assert.deepEqual(deNovo.comentarios[0], publico, 'o comentário novo abre a primeira página, e quem visita não vê se pontuou');
    const deBia = await bia.get(`/api/posts/${outro}/comentarios?limite=1`);
    assert.deepEqual(deBia.body.comentarios[0], novo.body.comentario, 'quem escreveu vê o mesmo que recebeu ao comentar');
  });

  test('o total é o mesmo do post; ?comentarios=0 traz só o post e sem ele a resposta de antes continua igual', async () => {
    const so = await visita.get(`/api/posts/${post}?comentarios=0`);
    assert.deepEqual(Object.keys(so.body), ['post']);
    assert.equal(so.body.post.comentarios, (await ler(post)).total);
    const completo = await visita.get(`/api/posts/${post}`);
    assert.deepEqual(completo.body.post, so.body.post);
    assert.deepEqual(completo.body.comentarios.map((c) => c.texto), Array.from({ length: 60 }, (_, i) => `c${i + 1}`));
    // Acima de 100, vêm os 100 mais novos, na mesma ordem; os outros saem pelas páginas.
    await amb.db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) SELECT ?, ?, 'c' || n, 1 FROM generate_series(61, 130) n", [post, ana.id]);
    const cheio = await ana.get(`/api/posts/${post}`);
    assert.deepEqual(cheio.body.comentarios.map((c) => c.texto), Array.from({ length: 100 }, (_, i) => `c${i + 31}`));
    assert.equal(cheio.body.post.comentarios, 130);
  });

  test('post que não existe ou foi removido dá 404', async () => {
    for (const id of ['99999', 'abc']) assert.equal((await visita.get(`/api/posts/${id}/comentarios`)).status, 404);
    const some = await amb.postar(ana);
    await inserir(some, bia.id, 1);
    assert.equal((await ana.del(`/api/posts/${some}`)).status, 200);
    assert.equal((await visita.get(`/api/posts/${some}/comentarios`)).status, 404);
  });
});

describe('migration 11: índice dos comentários por post e id', () => {
  test('aplica num banco da versão 10 com dados, pode rodar de novo e só troca o índice', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, MIGRACOES.filter((m) => m.versao <= 10));
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@ex.com', 'x', 1)");
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1)");
      await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 1, 'oi', 2), (1, 1, 'ola', 2)");
      const antes = await db.all('SELECT * FROM comentarios ORDER BY id');
      const onze = MIGRACOES.filter((m) => m.versao <= 11);
      assert.deepEqual(await migrar(db, onze), [11]);
      await db.exec(onze.at(-1).sql);
      assert.deepEqual(await db.all('SELECT * FROM comentarios ORDER BY id'), antes);
      const indices = (await db.all("SELECT indexname FROM pg_indexes WHERE tablename = 'comentarios' ORDER BY 1")).map((i) => i.indexname);
      assert.deepEqual(indices, ['comentarios_pkey', 'comentarios_post_id', 'comentarios_usuario']);
    } finally {
      await db.fechar();
    }
  });
});

// `pontosAoComentar`: quantos pontos quem está vendo ainda ganha se comentar no post. Vem em todo post devolvido pela API, na mesma consulta.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA } from './ajuda.js';

const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';

/** Bia publica; Ana comenta quando o teste pede. confere() lê o número em todo lugar que devolve o post. */
const com = (regras, fn) => async () => {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], regras });
  try {
    const [chefe, ana, bia] = [await amb.pessoa('chefe'), await amb.pessoa('ana'), await amb.pessoa('bia')];
    const post = await amb.postar(bia);
    const rota = `/api/posts/${post}`;
    const confere = async (esperado, quem = ana) => {
      const doPost = (r) => r.body.posts.find((p) => p.id === post).pontosAoComentar;
      const lidos = { feed: doPost(await quem.get('/api/posts')), perfil: doPost(await quem.get('/api/usuarios/bia')), pagina: (await quem.get(rota)).body.post.pontosAoComentar };
      assert.deepEqual(lidos, { feed: esperado, perfil: esperado, pagina: esperado });
    };
    const comentar = async (texto = TEXTO, em = post) => {
      const r = await ana.post(`/api/posts/${em}/comentarios`, { texto });
      assert.equal(r.status, 201, r.texto);
      return r.body;
    };
    /** O número prometido é o que o comentário rende de verdade. */
    const cumpre = async (esperado) => {
      await confere(esperado);
      const r = await comentar();
      assert.equal(r.pontos.engajador, esperado);
      await confere(r.pontosAoComentar);
      return r;
    };
    await fn({ amb, chefe, ana, bia, post, rota, confere, comentar, cumpre });
  } finally {
    await amb.fechar();
  }
};

describe('pontosAoComentar', () => {
  test('cai para 0 depois do comentário que pontuou e continua 0 com ele apagado, também no dia seguinte', com({}, async (m) => {
    const { comentario, pontosAoComentar } = await m.cumpre(3);
    assert.equal(pontosAoComentar, 0);
    const r = await m.ana.del(`${m.rota}/comentarios/${comentario.id}`);
    assert.equal(r.body.post.pontosAoComentar, 0);
    m.amb.relogio.avancar(DIA);
    await m.cumpre(0);
  }));

  test('comentário removido pela moderação: 0, e nada na resposta diz o motivo', com({}, async (m) => {
    const { comentario } = await m.cumpre(3);
    assert.equal((await m.chefe.del(`${m.rota}/comentarios/${comentario.id}`)).status, 200);
    const visto = (await m.ana.get(m.rota)).body.post;
    assert.deepEqual([visto.pontosAoComentar, visto.comentou, visto.comentarios], [0, false, 0]);
    // os mesmos campos de quem nunca comentou ali: só o número muda
    const outra = await m.amb.pessoa('caio');
    assert.deepEqual({ ...(await outra.get(m.rota)).body.post, pontosAoComentar: 0 }, visto);
    await m.cumpre(0);
  }));

  test('no próprio post é 0; quem não entrou recebe 401 em todo lugar que devolve o post', com({}, async (m) => {
    await m.confere(0, m.bia);
    for (const lugar of ['/api/posts', '/api/usuarios/bia', m.rota]) {
      const r = await m.amb.cliente().get(lugar);
      assert.deepEqual([r.status, r.body], [401, { erro: 'Você não está conectado. Entre para continuar.' }], lugar);
    }
  }));

  test('o comentário curto não gasta a vez, nem apagado', com({}, async (m) => {
    const { comentario, pontosAoComentar } = await m.comentar('Legal!');
    assert.equal(pontosAoComentar, 3);
    await m.ana.del(`${m.rota}/comentarios/${comentario.id}`);
    await m.cumpre(3);
  }));

  test('limite do dia: só o que ainda cabe, depois 0, e volta no dia seguinte', com({ limites: { pontosDiariosEngajador: 4 } }, async (m) => {
    const [segundo, terceiro] = [await m.amb.postar(m.bia), await m.amb.postar(m.bia)];
    await m.comentar(TEXTO, segundo); // 3 de 4
    await m.cumpre(1);
    const doTerceiro = async () => (await m.ana.get(`/api/posts/${terceiro}`)).body.post.pontosAoComentar;
    assert.equal(await doTerceiro(), 0);
    m.amb.relogio.avancar(DIA);
    assert.equal(await doTerceiro(), 3);
    await m.confere(0); // neste ela já pontuou
  }));

  for (const [comentariosPontuadosPorPost, depois] of [[2, [3, 0]], [0, [3, 3]]]) {
    test(`até ${comentariosPontuadosPorPost || 'quantos quiser'} por post, e sem limite do dia`, com({ limites: { comentariosPontuadosPorPost, pontosDiariosEngajador: 0 } }, async (m) => {
      for (const n of depois) assert.equal((await m.cumpre(3)).pontosAoComentar, n);
    }));
  }

  test('vale a regra que a administração mudou', com({ pontos: { comentar: 7 } }, async (m) => void (await m.cumpre(7))));

  test('o Feed faz o mesmo número de consultas com 1 ou com 30 posts', com({ limites: { postsPorDia: 0 } }, async (m) => {
    const { db } = m.amb;
    const originais = { all: db.all, get: db.get };
    const contar = async () => {
      let n = 0;
      for (const k of ['all', 'get']) db[k] = (...a) => ((n += 1), originais[k].apply(db, a));
      const r = await m.ana.get('/api/posts?limite=50');
      Object.assign(db, originais);
      return { n, posts: r.body.posts.length };
    };
    await m.ana.get('/api/posts'); // a primeira leitura pode preparar o que fica guardado
    const um = await contar();
    for (let i = 0; i < 29; i += 1) await m.amb.postar(m.bia);
    assert.deepEqual([um.posts, await contar()], [1, { n: um.n, posts: 30 }]);
    assert.ok(um.n > 0);
  }));
});

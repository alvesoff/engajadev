import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA } from './ajuda.js';

const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';

/** Bia publica; Ana comenta e pontua (e a Bia também, por receber). */
async function montar(regras) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], regras });
  const [chefe, ana, bia, caio] = [await amb.pessoa('chefe'), await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
  const post = await amb.postar(bia);
  const comentar = async (quem, texto = TEXTO, em = post) => {
    const r = await quem.post(`/api/posts/${em}/comentarios`, { texto });
    assert.equal(r.status, 201, r.texto);
    return r.body;
  };
  const primeiro = (await comentar(ana)).comentario.id;
  return { amb, chefe, ana, bia, caio, post, comentar, primeiro, rota: (c, p = post) => `/api/posts/${p}/comentarios/${c}` };
}
const com = (regras, fn) => async () => {
  const m = await montar(regras);
  try {
    await fn(m);
  } finally {
    await m.amb.fechar();
  }
};

describe('apagar o próprio comentário', () => {
  test('some da lista e da contagem, o texto sai do banco e os pontos de quem comentou e de quem recebeu ficam', com({}, async (m) => {
    const antes = [await m.amb.pontosDe(m.ana.id), await m.amb.pontosDe(m.bia.id)];
    assert.deepEqual(antes, [{ engajador: 3, criador: 0 }, { engajador: 0, criador: 2 }]);
    const r = await m.ana.del(m.rota(m.primeiro));
    assert.equal(r.status, 200, r.texto);
    assert.equal(r.body.post.comentarios, 0);
    assert.equal(r.body.post.comentou, false);
    assert.deepEqual((await m.caio.get(`/api/posts/${m.post}/comentarios`)).body, { comentarios: [], total: 0, proximo: null });
    assert.deepEqual([await m.amb.pontosDe(m.ana.id), await m.amb.pontosDe(m.bia.id)], antes);
    assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM comentarios')).n, 0);
    assert.ok(!JSON.stringify(await m.amb.db.all('SELECT * FROM comentarios_apagados')).includes('caprichado'));
  }));

  test('só quem comentou apaga: quem postou, outra pessoa e quem não entrou não conseguem, nem pelo endereço de outro post', com({}, async (m) => {
    for (const quem of [m.bia, m.caio]) {
      const r = await quem.del(m.rota(m.primeiro));
      assert.equal(r.status, 403);
      assert.equal(r.body.erro, 'Só quem comentou ou quem administra pode apagar este comentário.');
    }
    assert.equal((await m.amb.cliente().del(m.rota(m.primeiro))).status, 401);
    const outro = await m.amb.postar(m.bia);
    for (const c of [m.rota(m.primeiro, outro), m.rota(9999), m.rota('abc'), m.rota(m.primeiro, 9999)]) assert.equal((await m.ana.del(c)).status, 404, c);
    assert.equal((await m.caio.get(`/api/posts/${m.post}/comentarios`)).body.total, 1);
  }));

  // 0 = sem limite de comentários que pontuam por post: nem assim apagar e comentar de novo rende.
  for (const comentariosPontuadosPorPost of [1, 3, 0]) {
    test(`apagar e comentar de novo não pontua, nem no dia seguinte (limite por post: ${comentariosPontuadosPorPost})`, com({ limites: { comentariosPontuadosPorPost } }, async (m) => {
      await m.ana.del(m.rota(m.primeiro));
      for (const espera of [0, DIA]) {
        m.amb.relogio.avancar(espera);
        const { pontos, comentario } = await m.comentar(m.ana);
        assert.deepEqual(pontos, { engajador: 0, criador: 0, motivo: 'limite_comentarios_post' });
        await m.ana.del(m.rota(comentario.id));
      }
      assert.equal((await m.amb.pontosDe(m.ana.id)).engajador, 3);
      assert.equal((await m.amb.pontosDe(m.bia.id)).criador, 2);
      // Vale só para aquela pessoa naquele post.
      assert.equal((await m.comentar(m.caio)).pontos.engajador, 3);
      assert.equal((await m.comentar(m.ana, TEXTO, await m.amb.postar(m.bia))).pontos.engajador, 3);
    }));
  }

  test('comentário que não tinha pontuado (curto) pode ser apagado e trocado por um que pontua', com({}, async (m) => {
    const curto = await m.comentar(m.caio, 'Legal!');
    assert.equal(curto.pontos.motivo, 'comentario_curto');
    await m.caio.del(m.rota(curto.comentario.id));
    assert.equal((await m.comentar(m.caio)).pontos.engajador, 3);
  }));

  test('só quem comentou vê se o comentário rendeu pontos', com({}, async (m) => {
    const curto = await m.comentar(m.ana, 'Legal!');
    assert.equal(curto.comentario.pontuou, false);
    const ver = async (quem) => (await quem.get(`/api/posts/${m.post}/comentarios`)).body.comentarios.map((c) => c.pontuou);
    assert.deepEqual(await ver(m.ana), [false, true]);
    assert.deepEqual(await ver(m.bia), [undefined, undefined]);
    assert.deepEqual(await ver(m.amb.cliente()), [undefined, undefined]);
    assert.equal((await m.comentar(m.caio)).comentario.pontuou, true);
  }));

  test('apagar não zera a espera entre ações', com({ limites: { cooldownSegundos: 10 } }, async (m) => {
    await m.ana.del(m.rota(m.primeiro));
    const r = await m.ana.post(`/api/posts/${m.post}/comentarios`, { texto: TEXTO });
    assert.equal(r.status, 429);
    assert.equal(r.body.motivo, 'cooldown');
  }));

  test('dois pedidos ao mesmo tempo apagam uma vez só: a contagem não fica negativa', com({}, async (m) => {
    const juntos = await Promise.all([1, 2, 3].map(() => m.ana.del(m.rota(m.primeiro))));
    assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 404, 404]);
    assert.equal(juntos.find((r) => r.status === 404).body.erro, 'Este comentário não existe mais.');
    assert.equal((await m.ana.get(`/api/posts/${m.post}`)).body.post.comentarios, 0);
  }));

  test('sem nenhuma outra curtida ou comentário, o post deixa de ser o destaque da semana', com({}, async (m) => {
    assert.equal((await m.ana.get('/api/posts/destaque')).body.destaque.id, m.post);
    await m.ana.del(m.rota(m.primeiro));
    assert.equal((await m.ana.get('/api/posts/destaque')).body.destaque, null);
  }));

  test('em post removido não dá para apagar; excluir a conta leva junto o registro do que foi apagado', com({}, async (m) => {
    await m.ana.del(m.rota(m.primeiro));
    const outro = (await m.comentar(m.ana)).comentario.id;
    await m.chefe.del(`/api/posts/${m.post}`);
    assert.equal((await m.ana.del(m.rota(outro))).status, 404);
    assert.equal((await m.ana.del('/api/conta', { cru: JSON.stringify({ senha: 'senha-forte-123' }) })).status, 204);
    assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM comentarios_apagados')).n, 0);
  }));
});

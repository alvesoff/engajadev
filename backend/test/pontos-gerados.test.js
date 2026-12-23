// "Pontos deste post": o que as curtidas e os comentários renderam de verdade a quem engajou, somado do livro-razão, e não a
// contagem vezes o valor da regra (comentário curto, repetido, do próprio autor ou depois do teto do dia não rende).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const com = (opcoes, fn) => async () => {
  const amb = await criarAmbiente(opcoes);
  try {
    const [ana, bia, caio] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
    const post = await amb.postar(ana);
    const gerados = async () => (await amb.cliente().get(`/api/posts/${post}?comentarios=0`)).body.post.pontosGerados;
    await fn({ amb, ana, bia, caio, post, gerados });
  } finally {
    await amb.fechar();
  }
};

describe('pontos gerados por um post', () => {
  test('só conta o que rendeu: nem comentário curto, nem repetido, nem engajamento do próprio autor', com({}, async ({ ana, bia, caio, post, gerados }) => {
    assert.deepEqual(await gerados(), { curtidas: 0, comentarios: 0 });
    await ana.post(`/api/posts/${post}/curtida`);
    await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
    assert.deepEqual(await gerados(), { curtidas: 0, comentarios: 0 });
    await caio.post(`/api/posts/${post}/comentarios`, { texto: 'curto' });
    const r = await bia.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
    assert.deepEqual(r.body.pontosGerados, { curtidas: 0, comentarios: 3 });
    await bia.post(`/api/posts/${post}/comentarios`, { texto: `${COMENTARIO} De novo.` });
    assert.deepEqual(await gerados(), { curtidas: 0, comentarios: 3 });
  }));

  test('curtir e descurtir devolvem o número novo', com({}, async ({ bia, post }) => {
    assert.deepEqual((await bia.post(`/api/posts/${post}/curtida`)).body.post.pontosGerados, { curtidas: 1, comentarios: 0 });
    assert.deepEqual((await bia.del(`/api/posts/${post}/curtida`)).body.post.pontosGerados, { curtidas: 0, comentarios: 0 });
    // curtir de novo volta o coração, mas não rende outra vez
    const r = await bia.post(`/api/posts/${post}/curtida`);
    assert.equal(r.body.post.curtidas, 1);
    assert.deepEqual(r.body.post.pontosGerados, { curtidas: 0, comentarios: 0 });
  }));

  test('teto do dia: entra só o que coube', com({ regras: { limites: { pontosDiariosEngajador: 2 } } }, async ({ bia, post, gerados }) => {
    await bia.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
    assert.deepEqual(await gerados(), { curtidas: 0, comentarios: 2 });
  }));

  test('quem apaga o próprio comentário mantém os pontos, e a resposta traz o número', com({}, async ({ bia, post }) => {
    const c = (await bia.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO })).body.comentario;
    const r = await bia.del(`/api/posts/${post}/comentarios/${c.id}`);
    assert.equal(r.body.post.comentarios, 0);
    assert.deepEqual(r.body.post.pontosGerados, { curtidas: 0, comentarios: 3 });
  }));
});

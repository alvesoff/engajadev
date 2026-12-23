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

describe('comentário apagado ou removido, e post devolvido: pontos do post, dia, extrato e saldo dizem o mesmo', () => {
  const ADMIN = { admins: ['chefe@exemplo.com'] };
  /** O que cada tela da Bia (quem comentou) e da Ana (quem postou) mostra. */
  const telas = async ({ ana, bia, gerados }) => {
    const [deBia, deAna] = [(await bia.get('/api/carteira')).body, (await ana.get('/api/carteira')).body];
    return {
      gerados: (await gerados()).comentarios,
      bia: [deBia.saldo, deBia.hoje.engajador, deBia.extrato.reduce((n, l) => n + l.pontos, 0)],
      ana: [deAna.saldo, deAna.hoje.criador, deAna.extrato.reduce((n, l) => n + l.pontos, 0)],
      posts: deAna.hoje.posts,
      removidos: deAna.removidos.map((p) => p.id),
    };
  };

  test('repetir o envio depois de apagar grava um comentário novo, sem pontuar outra vez', com({}, async (m) => {
    const rota = `/api/posts/${m.post}/comentarios`;
    const primeiro = (await m.bia.post(rota, { texto: COMENTARIO })).body;
    const antes = await telas(m);
    assert.deepEqual(antes, { gerados: 3, bia: [3, 3, 3], ana: [2, 2, 2], posts: 1, removidos: [] });
    const repetido = await m.bia.post(rota, { texto: COMENTARIO, repetindoHa: 1000 });
    assert.deepEqual([repetido.status, repetido.body], [200, { ...primeiro, repetido: true }]);
    await m.bia.del(`${rota}/${primeiro.comentario.id}`);
    assert.deepEqual(await telas(m), antes);
    const outro = await m.bia.post(rota, { texto: COMENTARIO, repetindoHa: 1000 });
    assert.equal(outro.status, 201);
    assert.notEqual(outro.body.comentario.id, primeiro.comentario.id);
    assert.equal(outro.body.comentario.pontuou, false);
    assert.deepEqual(outro.body.pontosGerados, { curtidas: 0, comentarios: 3 });
    assert.deepEqual(await telas(m), antes);
  }));

  test('a moderação remove o comentário: os pontos de quem comentou saem de todos os lugares, os de quem postou ficam', com(ADMIN, async (m) => {
    const chefe = await m.amb.pessoa('chefe');
    const c = (await m.bia.post(`/api/posts/${m.post}/comentarios`, { texto: COMENTARIO })).body.comentario;
    const r = await chefe.del(`/api/posts/${m.post}/comentarios/${c.id}`);
    assert.deepEqual(r.body.post.pontosGerados, { curtidas: 0, comentarios: 0 });
    assert.deepEqual(await telas(m), { gerados: 0, bia: [0, 0, 0], ana: [2, 2, 2], posts: 1, removidos: [] });
  }));

  test('post removido cujo comentário tinha sido apagado aparece no aviso da Carteira, e devolvido volta tudo como era', com(ADMIN, async (m) => {
    const chefe = await m.amb.pessoa('chefe');
    const c = (await m.bia.post(`/api/posts/${m.post}/comentarios`, { texto: COMENTARIO })).body.comentario;
    await m.bia.del(`/api/posts/${m.post}/comentarios/${c.id}`);
    const semPontos = await m.amb.postar(m.ana);
    await m.caio.post(`/api/posts/${semPontos}/comentarios`, { texto: 'curto' });
    const antes = await telas(m);
    for (const p of [m.post, semPontos]) assert.equal((await chefe.del(`/api/posts/${p}`)).status, 200);
    const { ana, posts, removidos } = await telas({ ...m, gerados: async () => ({}) });
    // o post que não tinha dado ponto nenhum não entra no aviso: o saldo não mudou por causa dele
    assert.deepEqual({ ana, posts, removidos }, { ana: [0, 0, 0], posts: 2, removidos: [m.post] });
    for (const p of [m.post, semPontos]) assert.equal((await chefe.post(`/api/admin/posts/${p}/devolver`)).status, 200);
    assert.deepEqual(await telas(m), antes);
  }));
});

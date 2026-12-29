// "Você engajou em X de N posts de hoje": o número vem do servidor, porque o feed traz só 50 posts por vez.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, HORA } from './ajuda.js';

describe('quantos posts de hoje e em quantos a pessoa engajou', () => {
  let amb;
  let ana;
  before(async () => {
    amb = await criarAmbiente({ regras: { limites: { postsPorDia: 0 } } });
    ana = await amb.pessoa('ana');
  });
  after(() => amb.fechar());
  const noFeed = async (c = ana, q = '') => (await c.get(`/api/posts${q}`)).body.engajarHoje;
  const naCarteira = async (c = ana) => (await c.get('/api/carteira')).body.engajarHoje;

  test('conta todos os de hoje dos outros, mesmo além da página, e só os que têm curtida e comentário', async () => {
    const bia = await amb.pessoa('bia');
    const deOntem = await amb.postar(bia);
    amb.relogio.avancar(24 * HORA);
    const ids = [];
    for (let i = 0; i < 60; i += 1) ids.push(await amb.postar(bia));
    await amb.postar(ana); // o próprio não conta
    assert.deepEqual(await noFeed(ana, '?limite=50'), { posts: 60, engajados: 0 });
    const comentar = (id) => ana.post(`/api/posts/${id}/comentarios`, { texto: 'Um comentário com mais de vinte letras.' });
    for (const id of [ids[0], ids[59], deOntem]) {
      await ana.post(`/api/posts/${id}/curtida`);
      await comentar(id);
    }
    await ana.post(`/api/posts/${ids[1]}/curtida`); // só curtiu
    await comentar(ids[2]); // só comentou
    assert.deepEqual(await noFeed(ana, '?limite=50'), { posts: 60, engajados: 2 });
    assert.deepEqual(await noFeed(ana, '?rede=github'), { posts: 60, engajados: 2 });
    assert.deepEqual(await naCarteira(), { posts: 60, engajados: 2 });
    await ana.del(`/api/posts/${ids[0]}/curtida`);
    assert.deepEqual(await naCarteira(), { posts: 60, engajados: 1 });
    await bia.del(`/api/posts/${ids[59]}`); // removido sai das duas contas
    assert.deepEqual(await naCarteira(), { posts: 59, engajados: 0 });
    assert.deepEqual(await naCarteira(bia), { posts: 1, engajados: 0 });
    amb.relogio.avancar(24 * HORA);
    assert.deepEqual(await naCarteira(), { posts: 0, engajados: 0 });
  });

  test('sem conta e nas páginas seguintes o campo não vem', async () => {
    assert.equal(await noFeed(amb.cliente()), undefined);
    assert.equal(await noFeed(ana, '?antes=30'), undefined);
  });
});

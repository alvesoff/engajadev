// Publicar de novo quando a resposta se perdeu: devolve o post que já entrou, sem repetir nada. E o fim das páginas do feed.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

const REPETIDO = 'Este link já foi divulgado no EngajaDev.';

describe('publicar de novo o que já entrou', () => {
  let amb;
  let n = 0;
  before(async () => {
    // publicar rende pontos aqui, para provar que a segunda vez não pontua
    amb = await criarAmbiente({ regras: { pontos: { publicarPost: 7 } } });
  });
  after(() => amb.fechar());
  const pessoa = () => amb.pessoa(`pessoa${++n}`);
  const contar = async (tabela) => Number((await amb.db.get(`SELECT count(*) AS n FROM ${tabela}`)).n);

  test('mesmo link e mesmo título, da própria pessoa: volta o mesmo post, sem pontuar de novo', async () => {
    const ana = await pessoa();
    const envio = { url: 'https://dev.to/ana/resposta-perdida', titulo: 'Resposta perdida', descricao: 'Um texto' };
    const primeiro = await ana.post('/api/posts', envio);
    assert.equal(primeiro.status, 201, primeiro.body.erro);
    assert.equal(primeiro.body.pontos.criador, 7);
    assert.equal('repetido' in primeiro.body, false);
    const antes = [await contar('posts'), await contar('lancamentos')];
    const segundo = await ana.post('/api/posts', { ...envio, titulo: '  Resposta perdida ' });
    assert.equal(segundo.status, 200, segundo.body.erro);
    assert.deepEqual(segundo.body.post, primeiro.body.post);
    assert.deepEqual(segundo.body.pontos, { engajador: 0, criador: 0 });
    assert.equal(segundo.body.repetido, true);
    // com outra descrição, o post não muda: a resposta traz a de antes, e a pessoa edita se quiser
    const terceiro = await ana.post('/api/posts', { ...envio, descricao: 'Outro texto' });
    assert.deepEqual([terceiro.status, terceiro.body.repetido, terceiro.body.post.descricao], [200, true, 'Um texto']);
    assert.deepEqual([await contar('posts'), await contar('lancamentos')], antes);
  });

  test('por outro endereço do mesmo post também', async () => {
    const ana = await pessoa();
    const primeiro = await ana.post('/api/posts', { url: 'https://youtu.be/PerdidaPer1', titulo: 'Vídeo' });
    const segundo = await ana.post('/api/posts', { url: 'https://www.youtube.com/watch?v=PerdidaPer1', titulo: 'Vídeo' });
    assert.equal(segundo.status, 200, segundo.body.erro);
    assert.equal(segundo.body.post.id, primeiro.body.post.id);
  });

  test('no último post do dia, repetir o envio não esbarra no limite', async () => {
    const ana = await pessoa();
    for (let i = 1; i <= 5; i += 1) assert.equal((await ana.post('/api/posts', { url: `https://dev.to/limite/${i}`, titulo: `Limite ${i}` })).status, 201);
    assert.equal((await ana.post('/api/posts', { url: 'https://dev.to/limite/5', titulo: 'Limite 5' })).status, 200);
    assert.equal((await ana.post('/api/posts', { url: 'https://dev.to/limite/6', titulo: 'Limite 6' })).status, 429);
  });

  test('os dois envios ao mesmo tempo: um post só, e os dois recebem ele', async () => {
    const ana = await pessoa();
    for (const url of ['https://youtu.be/JuntosJunt1', 'https://blog.exemplo.com/juntos']) {
      const r = await Promise.all([1, 2, 3].map(() => ana.post('/api/posts', { url, titulo: 'Juntos' })));
      assert.deepEqual(r.map((x) => x.status).sort(), [200, 200, 201]);
      assert.equal(new Set(r.map((x) => x.body.post.id)).size, 1);
      assert.equal(r.reduce((s, x) => s + x.body.pontos.criador, 0), 7);
    }
  });

  test('continua repetido: de outra pessoa, com outro título ou removido', async () => {
    const [ana, bia] = [await pessoa(), await pessoa()];
    const envio = { url: 'https://dev.to/ana/continua', titulo: 'Continua' };
    const { post } = (await ana.post('/api/posts', envio)).body;
    const deOutra = await bia.post('/api/posts', envio);
    assert.deepEqual([deOutra.status, deOutra.body.erro], [409, REPETIDO]);
    const outroTitulo = await ana.post('/api/posts', { ...envio, titulo: 'Outro título' });
    assert.deepEqual([outroTitulo.status, outroTitulo.body.erro], [409, `${REPETIDO} Foi você quem publicou, e o post está no feed.`]);
    assert.ok((await ana.del(`/api/posts/${post.id}`)).status < 300);
    const removido = await ana.post('/api/posts', envio);
    assert.deepEqual([removido.status, removido.body.erro], [409, REPETIDO]);
  });
});

describe('páginas do feed', () => {
  let amb;
  before(async () => {
    amb = await criarAmbiente();
  });
  after(() => amb.fechar());

  test('proximo leva até o último post e só existe quando há outra página', async () => {
    const ids = [];
    for (const nome of ['ana', 'bia']) {
      const c = await amb.pessoa(nome);
      for (let i = 0; i < 2; i += 1) ids.unshift(await amb.postar(c));
    }
    const ver = async (q) => (await amb.cliente().get(`/api/posts?${q}`)).body;
    const p1 = await ver('limite=2');
    assert.deepEqual([p1.posts.map((p) => p.id), p1.proximo], [ids.slice(0, 2), ids[1]]);
    const p2 = await ver(`limite=2&antes=${p1.proximo}`);
    assert.deepEqual([p2.posts.map((p) => p.id), p2.proximo], [ids.slice(2), null]);
    assert.equal((await ver('limite=3&rede=devto')).proximo, ids[2]);
    assert.equal((await ver('limite=4&rede=devto')).proximo, null);
    // o post antigo abre pelo id; removido, a resposta é 404
    const autora = await amb.pessoa('caio');
    const id = await amb.postar(autora);
    assert.equal((await amb.cliente().get(`/api/posts/${id}?comentarios=0`)).body.post.id, id);
    await autora.del(`/api/posts/${id}`);
    assert.equal((await amb.cliente().get(`/api/posts/${id}?comentarios=0`)).status, 404);
  });
});

// O mesmo post por outro endereço da rede não entra duas vezes (renderia pontos em dobro).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { MESMO_POST, POSTS_DIFERENTES, SALVOS } from './casos-de-link.js';

describe('o mesmo post por outro endereço', () => {
  let amb;
  before(async () => {
    amb = await criarAmbiente({ limitesApi: { escritasPorMin: 1000 } }); // cada caso cria as próprias contas
  });
  after(() => amb.fechar());
  let n = 0;
  const pessoa = () => amb.pessoa(`pessoa${++n}`);

  for (const [nome, a, b] of MESMO_POST) {
    test(`repetido: ${nome}`, async () => {
      const [ana, bia] = [await pessoa(), await pessoa()];
      const primeiro = await ana.post('/api/posts', { url: a, titulo: 'Primeiro' });
      assert.equal(primeiro.status, 201, primeiro.body.erro);
      const segundo = await bia.post('/api/posts', { url: b, titulo: 'Segundo' });
      assert.equal(segundo.status, 409);
      assert.equal(segundo.body.erro, 'Este link já foi divulgado no EngajaDev.');
      assert.equal((await ana.post('/api/posts', { url: b, titulo: 'Segundo' })).body.erro, 'Este link já foi divulgado no EngajaDev. Foi você quem publicou, e o post está no feed.');
    });
  }

  test('os dois endereços ao mesmo tempo: entra um só', async () => {
    const gente = [await pessoa(), await pessoa(), await pessoa()];
    const urls = ['https://youtu.be/JuntoJunto1', 'https://www.youtube.com/watch?v=JuntoJunto1', 'https://youtube.com/shorts/JuntoJunto1'];
    const r = await Promise.all(gente.map((p, i) => p.post('/api/posts', { url: urls[i], titulo: 'Ao mesmo tempo' })));
    assert.deepEqual(r.map((x) => x.status).sort(), [201, 409, 409]);
  });

  for (const [nome, a, b] of POSTS_DIFERENTES) {
    test(`não é repetido: ${nome}`, async () => {
      const [ana, bia] = [await pessoa(), await pessoa()];
      for (const [quem, url] of [[ana, a], [bia, b]]) {
        const r = await quem.post('/api/posts', { url, titulo: 'Parecido' });
        assert.equal(r.status, 201, `${url}: ${r.body.erro}`);
      }
    });
  }

  for (const [nome, colado, salvo] of SALVOS) {
    test(`link salvo: ${nome}`, async () => {
      const r = await (await pessoa()).post('/api/posts', { url: colado, titulo: 'Salvo' });
      assert.equal(r.status, 201, r.body.erro);
      assert.equal(r.body.post.url, salvo);
    });
  }

  test('post do dev.to salvo antes, ainda com ref, barra o mesmo post sem ele', async () => {
    const [ana, bia] = [await pessoa(), await pessoa()];
    const r = await ana.post('/api/posts', { url: 'https://dev.to/ana/antigo-8h9i', titulo: 'Antigo' });
    await amb.db.run("UPDATE posts SET url = 'https://dev.to/Ana/antigo-8h9i?ref=x' WHERE id = ?", [r.body.post.id]);
    assert.equal((await bia.post('/api/posts', { url: 'https://dev.to/ana/antigo-8h9i', titulo: 'Repetido' })).status, 409);
  });

  test('post antigo, salvo sem www, continua barrando o mesmo link com www, e não muda', async () => {
    const [ana, bia] = [await pessoa(), await pessoa()];
    const r = await ana.post('/api/posts', { url: 'https://antigo.com.br/post', titulo: 'Antigo' });
    assert.equal((await bia.post('/api/posts', { url: 'https://www.antigo.com.br/post', titulo: 'Repetido' })).status, 409);
    // editar mandando o link com www vale: é o mesmo link
    const editado = await ana.put(`/api/posts/${r.body.post.id}`, { url: 'https://www.antigo.com.br/post', titulo: 'Antigo editado' });
    assert.equal(editado.status, 200, editado.body.erro);
    assert.equal(editado.body.post.url, 'https://antigo.com.br/post');
  });
});

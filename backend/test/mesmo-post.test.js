// O mesmo post por outro endereço da rede não entra duas vezes (renderia pontos em dobro).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

const N = '7271234567890123456';
const PARES = [
  ['LinkedIn /posts e /feed/update', `https://www.linkedin.com/posts/ana_filas-activity-${N}-AbCd`, `https://www.linkedin.com/feed/update/urn:li:activity:${N}/`],
  ['LinkedIn /feed/update com : codificado', `https://www.linkedin.com/posts/ana_b-share-${N}-AbCd`, `https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A${N}`],
  ['LinkedIn www e br.', 'https://www.linkedin.com/posts/ana_c-activity-7271234567890123457-AbCd', 'https://br.linkedin.com/posts/ana_c-activity-7271234567890123457-AbCd'],
  ['LinkedIn artigo www e br.', 'https://www.linkedin.com/pulse/filas-no-node-ana-souza', 'https://br.linkedin.com/pulse/filas-no-node-ana-souza/'],
  ['x.com e twitter.com', 'https://x.com/ana/status/1890000000000000001', 'https://mobile.twitter.com/ana/status/1890000000000000001?s=20'],
  ['YouTube watch e youtu.be', 'https://www.youtube.com/watch?v=aBc-_123xyz', 'https://youtu.be/aBc-_123xyz?si=q'],
  ['YouTube shorts e watch', 'https://youtube.com/shorts/Short123456', 'https://m.youtube.com/watch?v=Short123456&feature=share'],
  ['Instagram /p e /usuario/p', 'https://www.instagram.com/p/DAbC-123_x/', 'https://www.instagram.com/anadev/p/DAbC-123_x/?igsh=a'],
  ['Instagram reel e reels', 'https://www.instagram.com/reel/DReel123456/', 'https://www.instagram.com/reels/DReel123456/'],
  ['Medium usuário e subdomínio', 'https://medium.com/@ana/filas-no-node-1a2b3c4d5e6f', 'https://ana.medium.com/filas-no-node-1a2b3c4d5e6f?source=x'],
];

describe('o mesmo post por outro endereço', () => {
  let amb;
  before(async () => {
    amb = await criarAmbiente();
  });
  after(() => amb.fechar());
  let n = 0;
  const pessoa = () => amb.pessoa(`pessoa${++n}`);

  for (const [nome, a, b] of PARES) {
    test(nome, async () => {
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

  test('posts diferentes continuam entrando', async () => {
    for (const url of [
      'https://www.youtube.com/watch?v=ABC-_123XYZ', // só muda maiúscula: é outro vídeo
      'https://youtu.be/aBc-_123xy', // começo do código de outro vídeo
      `https://www.linkedin.com/posts/ana_filas-activity-${N}0-AbCd`,
      'https://lnkd.in/dAbC123', // link curto: não dá para saber qual é o post sem abrir
      'https://www.linkedin.com/in/anadev',
      'https://www.instagram.com/anadev/',
      'https://www.youtube.com/@anadev',
      'https://medium.com/@ana/sem-codigo-no-fim',
    ]) {
      const r = await (await pessoa()).post('/api/posts', { url, titulo: 'Outro post' });
      assert.equal(r.status, 201, `${url}: ${r.body.erro}`);
    }
  });
});

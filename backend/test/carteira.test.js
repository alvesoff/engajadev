import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, HORA, DIA } from './ajuda.js';

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';

describe('carteira de pontos', () => {
  let amb, ana, bia, p1;
  before(async () => {
    amb = await criarAmbiente();
    ana = await amb.pessoa('ana');
    bia = await amb.pessoa('bia');
    p1 = await amb.postar(ana);
    await bia.post(`/api/posts/${p1}/curtida`); // bia +1, ana +1
    await bia.post(`/api/posts/${p1}/comentarios`, { texto: COMENTARIO }); // bia +3, ana +2
  });
  after(() => amb.fechar());

  test('exige login', async () => {
    const r = await amb.cliente().get('/api/carteira');
    assert.equal(r.status, 401);
  });

  test('mostra saldo, divisão por papel, semana e hoje', async () => {
    const r = await bia.get('/api/carteira');
    assert.equal(r.status, 200);
    assert.equal(r.body.saldo, 4);
    assert.deepEqual(r.body.porPapel, { engajador: 4, criador: 0 });
    assert.equal(r.body.semana, 4);
    assert.deepEqual(r.body.hoje, { engajador: 4, criador: 0 });
    const a = await ana.get('/api/carteira');
    assert.equal(a.body.saldo, 3);
    assert.deepEqual(a.body.porPapel, { engajador: 0, criador: 3 });
  });

  test('extrato do mais novo para o mais antigo, com o título do post', async () => {
    const r = await bia.get('/api/carteira');
    assert.deepEqual(
      r.body.extrato.map((l) => `${l.tipo}:${l.pontos}`),
      ['comentar:3', 'curtir:1'],
    );
    assert.equal(r.body.extrato[0].post.id, p1);
    assert.match(r.body.extrato[0].post.titulo, /^Post /);
    const pag = await bia.get(`/api/carteira?limite=1&antes=${r.body.extrato[0].id}`);
    assert.deepEqual(pag.body.extrato.map((l) => l.tipo), ['curtir']);
  });

  test('o dia vira e o "hoje" zera, mas o saldo fica', async () => {
    amb.relogio.avancar(DIA);
    const r = await bia.get('/api/carteira');
    assert.deepEqual(r.body.hoje, { engajador: 0, criador: 0 });
    assert.equal(r.body.saldo, 4);
  });

  test('a semana vira: o ranking da semana zera, a carteira não', async () => {
    amb.relogio.avancar(3 * DIA + 12 * HORA); // passa da segunda 00:00
    const ranking = await amb.cliente().get('/api/rankings?periodo=semana&tipo=engajador');
    assert.deepEqual(ranking.body.pessoas, []);
    const r = await bia.get('/api/carteira');
    assert.equal(r.body.semana, 0);
    assert.equal(r.body.saldo, 4);
  });

  test('pontos novos somam no saldo de sempre', async () => {
    const p2 = await amb.postar(ana);
    await bia.post(`/api/posts/${p2}/curtida`);
    const r = await bia.get('/api/carteira');
    assert.equal(r.body.saldo, 5);
    assert.equal(r.body.semana, 1);
  });
});

describe('post removido depois de os pontos dele já terem sido trocados', () => {
  test('o saldo mostra 0, nunca negativo, e diz quanto falta cobrir; os próximos pontos cobrem primeiro', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'] });
    try {
      const [chefe, ana, bia, caio] = [await amb.pessoa('chefe'), await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
      const post = await amb.postar(bia);
      await ana.post(`/api/posts/${post}/curtida`);
      await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO }); // bia +3
      const premio = (await chefe.post('/api/admin/premios', { nome: 'Adesivo', custo: 2 })).body.id;
      const chave = 'tentativa-da-bia';
      assert.equal((await bia.post(`/api/premios/${premio}/resgatar`, { chave })).body.saldo, 1);
      const carteira = async () => {
        const c = (await bia.get('/api/carteira')).body;
        return [c.saldo, c.aCobrir];
      };
      assert.deepEqual(await carteira(), [1, 0]);

      await chefe.del(`/api/posts/${post}`);
      assert.deepEqual(await carteira(), [0, 2]);
      assert.equal((await bia.post(`/api/premios/${premio}/resgatar`, { chave })).body.saldo, 0); // o mesmo pedido de novo
      const outro = await bia.post(`/api/premios/${premio}/resgatar`, { chave: 'outra-tentativa' });
      assert.equal(outro.status, 400);
      assert.equal(outro.body.faltam, 4);

      const doCaio = await amb.postar(caio);
      await bia.post(`/api/posts/${doCaio}/curtida`); // +1
      assert.deepEqual(await carteira(), [0, 1]);
      await bia.post(`/api/posts/${doCaio}/comentarios`, { texto: COMENTARIO }); // +3
      assert.deepEqual(await carteira(), [2, 0]);
    } finally {
      await amb.fechar();
    }
  });
});

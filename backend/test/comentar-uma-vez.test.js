import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

// Com a espera de 10 segundos do jogo ligada: dois toques em Comentar, antes e depois dela, e a resposta que se perde.
describe('Comentar grava uma vez só', () => {
  const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';
  let amb, ana, bia, id, n = 0;
  before(async () => {
    amb = await criarAmbiente({ regras: { limites: { cooldownSegundos: 10 } } });
    ana = await amb.pessoa('ana');
  });
  after(() => amb.fechar());
  beforeEach(async () => {
    bia = await amb.pessoa(`bia${(n += 1)}`);
    id = await amb.postar(ana);
    assert.equal((await bia.post(`/api/posts/${id}/curtida`)).status, 200);
  });
  const comentar = (extra) => bia.post(`/api/posts/${id}/comentarios`, { texto: TEXTO, ...extra });
  const juntos = (...pedidos) => Promise.all(pedidos.map((extra) => comentar(extra)));
  const status = (respostas) => respostas.map((r) => r.status).sort();
  /** O que ficou: comentários no banco, no contador do post, pontos de comentar e avisos no sino de quem postou. */
  const gravado = async () => {
    await amb.avisos();
    const { banco } = await amb.db.get('SELECT COUNT(*)::int AS banco FROM comentarios WHERE post_id = ?', [id]);
    const { pontos } = await amb.db.get("SELECT COUNT(*)::int AS pontos FROM lancamentos WHERE post_id = ? AND ref_tipo = 'comentario' AND usuario_id = ?", [id, bia.id]);
    const { avisos } = await amb.db.get("SELECT COUNT(*)::int AS avisos FROM notificacoes WHERE post_id = ? AND tipo = 'comentario'", [id]);
    const { post } = (await ana.get(`/api/posts/${id}?comentarios=0`)).body;
    return { banco, post: post.comentarios, pontos, avisos };
  };
  const NADA = { banco: 0, post: 0, pontos: 0, avisos: 0 };
  const UM = { banco: 1, post: 1, pontos: 1, avisos: 1 };

  test('mais de 10 segundos depois de curtir, dois pedidos ao mesmo tempo gravam exatamente um', async () => {
    amb.relogio.avancar(10_001);
    assert.deepEqual(status(await juntos({}, {})), [201, 429]);
    assert.deepEqual(await gravado(), UM);
  });

  test('menos de 10 segundos depois de curtir não grava nenhum e diz quanto falta; depois da espera, grava um', async () => {
    amb.relogio.avancar(4000);
    const cedo = await juntos({}, {});
    assert.deepEqual(status(cedo), [429, 429]);
    for (const r of cedo) {
      assert.equal(r.body.erro, 'Calma! Espere 6 segundos antes da próxima curtida ou comentário.');
      assert.equal(r.body.esperarSegundos, 6);
    }
    assert.deepEqual(await gravado(), NADA);
    amb.relogio.avancar(5999);
    assert.equal((await comentar()).status, 429, 'um milésimo antes ainda não');
    amb.relogio.avancar(1);
    assert.deepEqual(status(await juntos({}, {})), [201, 429]);
    assert.deepEqual(await gravado(), UM);
  });

  test('a resposta se perdeu: tentar de novo, uma ou duas vezes, antes ou depois da espera, devolve o mesmo comentário', async () => {
    amb.relogio.avancar(10_001);
    const { body } = await comentar();
    for (const [passou, repetindoHa] of [[1500, 1500], [9000, 10_500], [60_000, 70_500]]) {
      amb.relogio.avancar(passou);
      for (const r of await juntos({ repetindoHa }, { repetindoHa })) {
        assert.equal(r.status, 200, r.texto);
        assert.equal(r.body.comentario.id, body.comentario.id);
      }
    }
    assert.deepEqual(await gravado(), UM);
  });

  test('o pedido se perdeu antes de chegar: a nova tentativa grava um', async () => {
    amb.relogio.avancar(12_000);
    assert.deepEqual(status(await juntos({ repetindoHa: 1500 }, { repetindoHa: 1500 })), [200, 201]);
    assert.deepEqual(await gravado(), UM);
  });
});

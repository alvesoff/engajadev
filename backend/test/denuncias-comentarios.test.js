import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA } from './ajuda.js';
import { denunciar } from '../src/denuncias.js';

const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';

/** Bia publica; Ana comenta (e pontua); Caio e Duda denunciam; chefe administra. */
async function montar(regras) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], regras });
  const m = { amb };
  for (const nome of ['chefe', 'ana', 'bia', 'caio', 'duda']) m[nome] = await amb.pessoa(nome);
  m.post = await amb.postar(m.bia, { titulo: 'Post da Bia' });
  m.comentar = async (quem, texto = TEXTO) => (await quem.post(`/api/posts/${m.post}/comentarios`, { texto })).body.comentario.id;
  m.alvo = await m.comentar(m.ana);
  m.denunciar = (quem, corpo = { motivo: 'ofensivo' }, c = m.alvo, p = m.post) => quem.post(`/api/posts/${p}/comentarios/${c}/denuncias`, corpo);
  m.fila = async () => (await m.chefe.get('/api/admin/denuncias')).body;
  m.manter = (quem, c = m.alvo) => quem.post(`/api/admin/denuncias/comentarios/${c}/manter`);
  m.remover = (quem, c = m.alvo) => quem.del(`/api/posts/${m.post}/comentarios/${c}`);
  return m;
}
const com = (regras, fn) => async () => {
  const m = await montar(regras);
  try {
    await fn(m);
  } finally {
    await m.amb.fechar();
  }
};

describe('denúncias de comentários', () => {
  test('o admin vê o comentário, o post, os motivos e quem denunciou; a fila de posts não muda', com({}, async (m) => {
    assert.equal((await m.denunciar(m.caio, { motivo: 'ofensivo', detalhe: 'Xinga quem postou' })).status, 201);
    assert.equal((await m.denunciar(m.duda, { motivo: 'spam' })).status, 201);
    const { fila, comentarios } = await m.fila();
    assert.deepEqual(fila, []);
    assert.equal(comentarios.length, 1);
    const [g] = comentarios;
    assert.deepEqual(g.comentario, { id: m.alvo, texto: TEXTO, criadoEm: m.amb.relogio.agora, pontuou: true, autor: { id: m.ana.id, nome: 'Ana', usuario: 'ana' } });
    assert.deepEqual(g.post, { id: m.post, titulo: 'Post da Bia' });
    assert.equal(g.total, 2);
    assert.deepEqual(g.motivos, { ofensivo: 1, spam: 1 });
    assert.deepEqual(g.denuncias.map((d) => [d.quem.usuario, d.detalhe]), [['caio', 'Xinga quem postou'], ['duda', '']]);
  }));

  test('regras iguais às do post: motivo, detalhe, não o próprio, uma vez por pessoa, com login, no post certo', com({}, async (m) => {
    assert.equal((await m.denunciar(m.caio, {})).body.erro, 'Escolha o motivo da denúncia.');
    assert.equal((await m.denunciar(m.caio, { motivo: 'link_quebrado' })).body.erro, 'Escolha o motivo da denúncia.');
    const motivos = async (de = '') => Object.keys((await m.caio.get(`/api/denuncias/motivos${de}`)).body.motivos);
    assert.deepEqual(await motivos('?de=comentario'), ['spam', 'fora_do_tema', 'ofensivo', 'outro']);
    assert.deepEqual(await motivos(), ['spam', 'fora_do_tema', 'link_quebrado', 'ofensivo', 'outro']);
    assert.equal((await m.denunciar(m.caio, { motivo: 'outro' })).body.campo, 'detalhe');
    assert.equal((await m.denunciar(m.caio, { motivo: 'spam', detalhe: 'x'.repeat(301) })).status, 400);
    const proprio = await m.denunciar(m.ana);
    assert.equal(proprio.status, 400);
    assert.equal(proprio.body.erro, 'Você não pode denunciar o seu próprio comentário.');
    assert.equal((await m.denunciar(m.amb.cliente())).status, 401);

    assert.equal((await m.denunciar(m.caio)).status, 201);
    const repetida = await m.denunciar(m.caio);
    assert.equal(repetida.status, 409);
    assert.equal(repetida.body.erro, 'Você já denunciou este comentário. A moderação vai analisar.');

    const outro = await m.amb.postar(m.bia);
    for (const [c, p] of [[9999], ['abc'], [m.alvo, outro], [m.alvo, 9999]]) assert.equal((await m.denunciar(m.duda, undefined, c, p)).status, 404);
    // Quem postou pode denunciar o que comentaram no post dele.
    assert.equal((await m.denunciar(m.bia)).status, 201);
  }));

  test('denunciar de novo um comentário já mantido diz a decisão da moderação', com({}, async (m) => {
    await m.denunciar(m.caio);
    assert.equal((await m.chefe.post(`/api/admin/denuncias/comentarios/${m.alvo}/manter`)).status, 200);
    const r = await m.denunciar(m.caio);
    assert.equal(r.status, 409);
    assert.equal(r.body.erro, 'Você já denunciou este comentário. A moderação já conferiu e decidiu manter o comentário.');
  }));

  test('o limite do dia soma posts e comentários, também com pedidos ao mesmo tempo', com({ limites: { denunciasPorDia: 2 } }, async (m) => {
    const c2 = await m.comentar(m.ana);
    const juntos = await Promise.all([m.caio.post(`/api/posts/${m.post}/denuncias`, { motivo: 'spam' }), m.denunciar(m.caio), m.denunciar(m.caio, undefined, c2)]);
    assert.deepEqual(juntos.map((r) => r.status).sort(), [201, 201, 429]);
    m.amb.relogio.avancar(DIA);
    const ids = [await m.comentar(m.ana), await m.comentar(m.ana)];
    for (const c of ids) assert.equal((await m.denunciar(m.caio, undefined, c)).status, 201);
    assert.equal((await m.caio.post(`/api/posts/${await m.amb.postar(m.bia)}/denuncias`, { motivo: 'spam' })).status, 429);
  }));

  test('só o admin vê a fila, mantém e remove; quem postou não remove comentário dos outros', com({}, async (m) => {
    await m.denunciar(m.caio);
    for (const quem of [m.ana, m.bia, m.caio]) assert.equal((await m.manter(quem)).status, 403);
    assert.equal((await m.manter(m.amb.cliente())).status, 401);
    assert.equal((await m.remover(m.bia)).status, 403);
    assert.equal((await m.remover(m.caio)).status, 403);
    assert.equal((await m.fila()).comentarios.length, 1);
  }));

  test('manter: o comentário fica, sai da fila, e a mesma pessoa não denuncia de novo', com({}, async (m) => {
    await m.denunciar(m.caio);
    const r = await m.manter(m.chefe);
    assert.deepEqual([r.status, r.body.fechadas], [200, 1]);
    assert.equal((await m.manter(m.chefe)).body.erro, 'Este comentário não tem denúncias abertas.');
    assert.deepEqual((await m.fila()).comentarios, []);
    assert.equal((await m.ana.get(`/api/posts/${m.post}/comentarios`)).body.total, 1);
    const deNovo = await m.denunciar(m.caio);
    assert.deepEqual([deNovo.status, deNovo.body.erro], [409, 'Você já denunciou este comentário. A moderação já conferiu e decidiu manter o comentário.']);
    const { acoes } = (await m.chefe.get('/api/admin/auditoria')).body;
    assert.deepEqual([acoes[0].acao, acoes[0].alvo], ['denuncias_de_comentario_mantidas', { tipo: 'comentario', id: m.alvo }]);
  }));

  test('remover: quem comentou perde os pontos dele e não os ganha comentando de novo; quem postou mantém os seus', com({}, async (m) => {
    await m.denunciar(m.caio);
    const r = await m.remover(m.chefe);
    assert.deepEqual([r.status, r.body.motivo, r.body.post.comentarios], [200, 'moderacao', 0]);
    assert.equal((await m.amb.pontosDe(m.ana.id)).engajador, 0);
    assert.equal((await m.amb.pontosDe(m.bia.id)).criador, 2);
    assert.deepEqual((await m.fila()).comentarios, []);
    assert.equal((await m.amb.db.get('SELECT resultado FROM denuncias_comentarios')).resultado, 'removido');
    const denovo = await m.ana.post(`/api/posts/${m.post}/comentarios`, { texto: TEXTO });
    assert.deepEqual(denovo.body.pontos, { engajador: 0, criador: 0, motivo: 'limite_comentarios_post' });
    const { acoes } = (await m.chefe.get('/api/admin/auditoria')).body;
    assert.deepEqual([acoes[0].acao, acoes[0].alvo, acoes[0].adminId], ['comentario_removido', { tipo: 'comentario', id: m.alvo }, m.chefe.id]);
    assert.equal((await m.remover(m.chefe)).status, 404);
    assert.equal((await m.manter(m.chefe)).status, 404);
  }));

  test('quem comentou apaga antes da decisão: sai da fila; o admin que apaga o próprio comentário não perde pontos nem entra no histórico', com({}, async (m) => {
    await m.denunciar(m.caio);
    await m.remover(m.ana);
    assert.deepEqual((await m.fila()).comentarios, []);
    const doChefe = await m.comentar(m.chefe);
    assert.equal((await m.remover(m.chefe, doChefe)).body.motivo, 'autor');
    assert.equal((await m.amb.pontosDe(m.chefe.id)).engajador, 3);
    assert.deepEqual((await m.chefe.get('/api/admin/auditoria')).body.acoes, []);
  }));

  // O pedido já tinha achado o comentário quando ele saiu: antes a denúncia ficava aberta no banco para sempre.
  test('denúncia de um comentário que acabou de sair não é gravada', com({}, async (m) => {
    const alvo = await m.amb.db.get('SELECT * FROM comentarios WHERE id = ?', [m.alvo]);
    await m.remover(m.ana);
    const ctx = { db: m.amb.db, agora: () => m.amb.relogio.agora, regras: () => ({ limites: { denunciasPorDia: 0 } }) };
    await assert.rejects(denunciar(ctx, { id: m.caio.id }, 'comentario', alvo, { motivo: 'spam' }), { status: 404, message: 'Este comentário não existe mais.' });
    assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM denuncias_comentarios')).n, 0);
  }));

  test('denunciar no instante em que o comentário sai (apagado ou com a conta) não deixa denúncia aberta', com({}, async (m) => {
    const saidas = [
      (c) => m.remover(m.ana, c),
      (c) => m.remover(m.chefe, c),
      () => m.ana.del('/api/conta', { cru: JSON.stringify({ senha: 'senha-forte-123' }) }),
    ];
    for (const sair of saidas) {
      const c = await m.comentar(m.ana);
      const r = await Promise.all([m.denunciar(m.caio, undefined, c), sair(c), m.denunciar(m.duda, undefined, c), m.denunciar(m.bia, undefined, c)]);
      for (const i of [0, 2, 3]) assert.ok([201, 404].includes(r[i].status), r[i].texto);
      const abertas = await m.amb.db.all('SELECT 1 FROM denuncias_comentarios WHERE resolvida_em IS NULL AND comentario_id = ?', [c]);
      assert.equal(abertas.length, 0);
    }
  }));

  test('quem denunciou recebe no sino o resultado, menos quem decidiu; quem comentou e apagou não analisou nada', com({}, async (m) => {
    const sino = async (c) => {
      await m.amb.avisos();
      return (await c.get('/api/notificacoes')).body.notificacoes.filter((n) => n.tipo.startsWith('denuncia_'));
    };
    const tipos = async (c) => (await sino(c)).map((n) => n.tipo);
    for (const c of [m.caio, m.chefe]) assert.equal((await m.denunciar(c)).status, 201);
    assert.deepEqual((await m.manter(m.chefe)).body, { fechadas: 2 });
    assert.deepEqual(await tipos(m.caio), ['denuncia_sem_remocao']);
    await m.denunciar(m.duda);
    assert.equal((await m.remover(m.chefe)).status, 200);
    const [{ id: _id, criadoEm: _em, ...aviso }] = await sino(m.duda);
    assert.deepEqual(aviso, { tipo: 'denuncia_com_remocao', lida: false, quem: null, pessoas: 0, post: null, resgate: null });
    assert.deepEqual(await tipos(m.caio), ['denuncia_sem_remocao'], 'a denúncia dele já tinha sido analisada: não avisa de novo');
    const outro = await m.comentar(m.ana);
    await m.denunciar(m.duda, undefined, outro);
    assert.equal((await m.remover(m.ana, outro)).status, 200);
    assert.equal((await sino(m.duda)).length, 1);
    for (const c of [m.ana, m.bia, m.chefe]) assert.deepEqual(await sino(c), []);
  }));

  test('quem administra não vê quem denunciou o próprio comentário', com({}, async (m) => {
    const dele = await m.comentar(m.chefe);
    await m.denunciar(m.caio, { motivo: 'outro', detalhe: 'Aqui é o Caio.' }, dele);
    const [item] = (await m.fila()).comentarios;
    assert.deepEqual([item.total, item.denuncias[0].quem, item.denuncias[0].detalhe], [1, null, '']);
    // nem decide sobre ele
    const r = await m.manter(m.chefe, dele);
    assert.deepEqual([r.status, r.body.erro], [403, 'A denúncia é do seu comentário: outra pessoa que administra precisa decidir.']);
    assert.equal((await m.fila()).comentarios.length, 1);
  }));

  test('com o post fora do ar o comentário não recebe denúncia e sai da fila', com({}, async (m) => {
    await m.denunciar(m.caio);
    await m.bia.del(`/api/posts/${m.post}`);
    assert.deepEqual((await m.fila()).comentarios, []);
    assert.equal((await m.denunciar(m.duda)).status, 404);
    assert.equal((await m.manter(m.chefe)).status, 404);
  }));

  test('excluir a conta apaga as denúncias feitas por ela e fecha as dos comentários dela', com({}, async (m) => {
    const doCaio = await m.comentar(m.caio);
    await m.denunciar(m.caio);
    await m.denunciar(m.duda, undefined, doCaio);
    assert.equal((await m.caio.del('/api/conta', { cru: JSON.stringify({ senha: 'senha-forte-123' }) })).status, 204);
    const linhas = await m.amb.db.all('SELECT usuario_id, comentario_id, resultado, resolvida_por FROM denuncias_comentarios');
    assert.deepEqual(linhas, [{ usuario_id: m.duda.id, comentario_id: doCaio, resultado: 'removido', resolvida_por: null }]);
    assert.deepEqual((await m.fila()).comentarios, []);
  }));
});

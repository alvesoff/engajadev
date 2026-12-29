import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA, HORA } from './ajuda.js';

const TEXTO = 'Comentário caprichado sobre o post, com detalhes.';

/** Bia publica; Ana curte e comenta (a Bia ganha 1 + 2 como criadora); chefe administra. */
async function montar(regras) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], regras });
  const m = { amb };
  for (const nome of ['chefe', 'ana', 'bia', 'caio']) m[nome] = await amb.pessoa(nome);
  m.post = await amb.postar(m.bia, { url: 'https://dev.to/bia/meu-post', titulo: 'Post da Bia' });
  await m.ana.post(`/api/posts/${m.post}/curtida`);
  await m.ana.post(`/api/posts/${m.post}/comentarios`, { texto: TEXTO });
  m.remover = (quem = m.chefe, p = m.post) => quem.del(`/api/posts/${p}`);
  m.devolver = (quem = m.chefe, p = m.post) => quem.post(`/api/admin/posts/${p}/devolver`);
  m.lista = async (q = '') => (await m.chefe.get(`/api/admin/posts-removidos${q}`)).body;
  m.criador = async () => (await amb.pontosDe(m.bia.id)).criador;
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
/** Tudo o que a volta precisa deixar como estava. */
const retrato = async ({ amb, ana, post }) => ({
  lancamentos: await amb.db.all('SELECT * FROM lancamentos ORDER BY id'),
  geral: await amb.db.all('SELECT * FROM placar_geral ORDER BY usuario_id, papel'),
  semana: await Promise.all(['criador', 'engajador'].map(async (t) => (await ana.get(`/api/rankings?periodo=semana&tipo=${t}`)).body.pessoas.map((p) => [p.usuario, p.pontos]))),
  post: (await ana.get(`/api/posts/${post}`)).body,
  feed: (await ana.get('/api/posts')).body.posts,
});

describe('devolver ao ar um post removido por engano', () => {
  test('quem administra não devolve o próprio post que a moderação tirou: outra pessoa decide', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com', 'dona@exemplo.com'] });
    try {
      const [chefe, dona] = [await amb.pessoa('chefe'), await amb.pessoa('dona')];
      const post = await amb.postar(chefe);
      assert.equal((await dona.del(`/api/posts/${post}`)).body.motivo, 'moderacao');
      const r = await chefe.post(`/api/admin/posts/${post}/devolver`);
      assert.deepEqual([r.status, r.body.erro], [403, 'O post é seu: outra pessoa que administra precisa decidir.']);
      assert.equal((await chefe.get(`/api/posts/${post}`)).status, 404);
      assert.equal((await dona.post(`/api/admin/posts/${post}/devolver`)).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('post, contadores, pontos e placares voltam como estavam, e fica registrado quem devolveu', com({}, async (m) => {
    const antes = await retrato(m);
    assert.equal(await m.criador(), 3);
    await m.remover();
    assert.equal(await m.criador(), 0);
    m.amb.relogio.avancar(HORA);

    const r = await m.devolver();
    assert.equal(r.status, 200, r.texto);
    assert.deepEqual(r.body, { devolvido: true, pontos: 3 });
    assert.deepEqual(await retrato(m), antes);
    const { acoes } = (await m.chefe.get('/api/admin/auditoria')).body;
    assert.deepEqual(acoes.slice(0, 2).map((a) => [a.acao, a.alvo, a.adminId]), [
      ['post_devolvido', { tipo: 'post', id: m.post }, m.chefe.id],
      ['post_removido', { tipo: 'post', id: m.post }, m.chefe.id],
    ]);
    assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM posts_removidos')).n, 0);
  }));

  test('só o admin lista e devolve', com({}, async (m) => {
    await m.remover();
    for (const quem of [m.bia, m.ana]) {
      assert.equal((await m.devolver(quem)).status, 403);
      assert.equal((await quem.get('/api/admin/posts-removidos')).status, 403);
    }
    const visita = m.amb.cliente();
    assert.equal((await m.devolver(visita)).status, 401);
    assert.equal((await visita.get('/api/admin/posts-removidos')).status, 401);
    assert.equal((await m.ana.get(`/api/posts/${m.post}`)).status, 404);
  }));

  test('não devolve o que está no ar, o que não existe, o que a própria pessoa apagou nem o de conta excluída', com({}, async (m) => {
    assert.equal((await m.devolver()).body.erro, 'Este post já está no ar.');
    for (const p of [9999, 'abc']) assert.equal((await m.devolver(m.chefe, p)).status, 404);
    const proprio = await m.amb.postar(m.caio);
    await m.remover(m.caio, proprio);
    const r = await m.devolver(m.chefe, proprio);
    assert.equal(r.status, 409);
    assert.equal(r.body.erro, 'Quem postou apagou este post, então só fica fora do ar.');
    await m.remover();
    assert.deepEqual((await m.lista()).posts.map((p) => p.id), [m.post]);
    await m.bia.del('/api/conta', { cru: JSON.stringify({ senha: 'senha-forte-123' }) });
    assert.equal((await m.devolver()).status, 409);
    assert.deepEqual((await m.lista()).posts, []);
    assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM posts_removidos')).n, 0);
  }));

  test('dois cliques e remover de novo não dobram nem perdem pontos', com({}, async (m) => {
    await m.remover();
    const juntos = await Promise.all([1, 2, 3].map(() => m.devolver()));
    assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 409, 409]);
    assert.equal(await m.criador(), 3);
    m.amb.relogio.avancar(HORA);
    await m.remover();
    assert.equal(await m.criador(), 0);
    await m.devolver();
    assert.equal(await m.criador(), 3);
  }));

  test('quem curtiu e comentou não pontua de novo depois da volta; descurtir desfaz como sempre', com({}, async (m) => {
    await m.remover();
    await m.devolver();
    const ana = await m.amb.pontosDe(m.ana.id);
    assert.deepEqual((await m.ana.post(`/api/posts/${m.post}/curtida`)).body.pontos, { engajador: 0, criador: 0, motivo: 'ja_curtiu' });
    assert.equal((await m.ana.post(`/api/posts/${m.post}/comentarios`, { texto: TEXTO })).body.pontos.motivo, 'limite_comentarios_post');
    assert.deepEqual([await m.amb.pontosDe(m.ana.id), await m.criador()], [ana, 3]);
    await m.ana.del(`/api/posts/${m.post}/curtida`);
    assert.equal(await m.criador(), 2);
    assert.equal((await m.caio.post(`/api/posts/${m.post}/curtida`)).body.pontos.criador, 1); // gente nova pontua
  }));

  test('os pontos voltam no dia em que foram ganhos, sem passar do limite daquele dia', com({ limites: { pontosDiariosCriador: 4 } }, async (m) => {
    await m.remover(); // tinha 3 hoje
    const outro = await m.amb.postar(m.bia);
    await m.ana.post(`/api/posts/${outro}/curtida`);
    await m.caio.post(`/api/posts/${outro}/comentarios`, { texto: TEXTO });
    assert.equal(await m.criador(), 3); // ganhou mais 3 no mesmo dia: só cabe 1
    m.amb.relogio.avancar(DIA);
    assert.deepEqual((await m.devolver()).body, { devolvido: true, pontos: 1 });
    assert.equal(await m.criador(), 4);
    // o dia de hoje continua inteiro
    const novo = await m.amb.postar(m.bia);
    assert.equal((await m.caio.post(`/api/posts/${novo}/comentarios`, { texto: TEXTO })).body.pontos.criador, 2);
  }));

  /** A Bia ganha 3 com outro post, no mesmo dia. */
  const baterOTeto = async (m) => {
    const outro = await m.amb.postar(m.bia);
    await m.ana.post(`/api/posts/${outro}/curtida`);
    await m.caio.post(`/api/posts/${outro}/comentarios`, { texto: TEXTO });
    return outro;
  };
  const TETO_3 = { limites: { pontosDiariosCriador: 3 } };

  test('o que não coube no limite do dia continua guardado e entra quando abre lugar, sem dobrar', com(TETO_3, async (m) => {
    await m.remover(); // tinha 3
    const outro = await baterOTeto(m);
    m.amb.relogio.avancar(DIA);
    assert.deepEqual((await m.devolver()).body, { devolvido: true, pontos: 0 });
    assert.equal(await m.criador(), 3);

    await m.remover(m.chefe, outro);
    assert.equal(await m.criador(), 3); // saem os do outro, entram os do primeiro, que está no ar
    assert.equal((await m.amb.pontosDe(m.ana.id)).engajador, 5); // quem engajou não muda
    assert.equal((await m.devolver(m.chefe, outro)).body.pontos, 0);
    await m.remover();
    assert.equal(await m.criador(), 3); // agora ao contrário
    await m.remover(m.chefe, outro);
    assert.equal(await m.criador(), 0);
    assert.equal((await m.devolver()).body.pontos, 3);
    assert.equal((await m.devolver(m.chefe, outro)).body.pontos, 0);
    assert.equal(await m.criador(), 3);
    const { total } = await m.amb.db.get("SELECT total FROM placar_geral WHERE usuario_id = ? AND papel = 'criador'", [m.bia.id]);
    assert.equal(total, 3);
  }));

  test('volta em partes: o lançamento cortado recebe o resto, e a curtida desfeita não volta', com(TETO_3, async (m) => {
    await m.remover();
    const outro = await m.amb.postar(m.bia);
    await m.caio.post(`/api/posts/${outro}/comentarios`, { texto: TEXTO }); // +2: sobra 1 no dia
    assert.equal((await m.devolver()).body.pontos, 1); // a curtida; o comentário (2) fica guardado
    await m.ana.del(`/api/posts/${m.post}/curtida`);
    assert.equal(await m.criador(), 3); // saiu o ponto da curtida e entrou 1 dos 2 do comentário
    await m.remover(m.chefe, outro);
    assert.equal(await m.criador(), 2); // o comentário inteiro, num lançamento só
    const doPost = await m.amb.db.all("SELECT tipo, pontos FROM lancamentos WHERE post_id = ? AND papel = 'criador'", [m.post]);
    assert.deepEqual(doPost.map((l) => ({ ...l })), [{ tipo: 'comentario_recebido', pontos: 2 }]);
    assert.deepEqual((await m.amb.db.all('SELECT post_id FROM posts_removidos')).map((l) => l.post_id), [outro]);
  }));

  test('curtida desfeita enquanto o ponto dela estava guardado não volta', com(TETO_3, async (m) => {
    await m.remover();
    const outro = await baterOTeto(m);
    assert.equal((await m.devolver()).body.pontos, 0);
    await m.ana.del(`/api/posts/${m.post}/curtida`);
    await m.remover(m.chefe, outro);
    assert.equal(await m.criador(), 2);
  }));

  test('com o relógio andando entre um passo e outro, os pontos são achados na volta', com({}, async (m) => {
    let agora = m.amb.relogio.agora;
    Object.defineProperty(m.amb.relogio, 'agora', { get: () => (agora += 7) });
    await m.remover();
    assert.equal((await m.lista()).posts[0].pontos, 3);
    assert.equal((await m.devolver()).body.pontos, 3);
    assert.equal(await m.criador(), 3);
  }));

  test('se o limite do dia baixou depois, os pontos daquele dia voltam inteiros', com({ limites: { pontosDiariosCriador: 4 } }, async (m) => {
    await m.remover();
    const r = await m.chefe.put('/api/admin/regras', { 'limites.pontosDiariosCriador': 1 });
    assert.equal(r.status, 200, r.texto);
    assert.equal((await m.devolver()).body.pontos, 3);
  }));

  // A Bia tem 3 em cada um de dois posts no mesmo dia; o limite cai para 1 e os dois voltam.
  for (const [quando, ordem] of [['entre as remoções', [0, 1]], ['entre as remoções', [1, 0]], ['depois das duas', [0, 1]], ['depois das duas', [1, 0]]]) {
    test(`dois posts removidos e o limite baixado ${quando}: os 6 pontos voltam, na ordem ${ordem.join(', ')}`, com({}, async (m) => {
      const posts = [m.post, await baterOTeto(m)];
      const antes = await retrato(m);
      const baixar = async () => assert.equal((await m.chefe.put('/api/admin/regras', { 'limites.pontosDiariosCriador': 1 })).status, 200);
      assert.equal(await m.criador(), 6);
      await m.remover();
      if (quando === 'entre as remoções') await baixar();
      await m.remover(m.chefe, posts[1]);
      if (quando === 'depois das duas') await baixar();
      assert.equal(await m.criador(), 0);
      for (const i of ordem) assert.equal((await m.devolver(m.chefe, posts[i])).body.pontos, 3);
      assert.equal(await m.criador(), 6);
      assert.deepEqual((await retrato(m)).lancamentos, antes.lancamentos);
      assert.deepEqual((await retrato(m)).geral, antes.geral);
      assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM posts_removidos')).n, 0);
      // mais uma ida e volta não soma nada
      await m.remover();
      await m.devolver();
      assert.equal(await m.criador(), 6);
    }));
  }

  test('o que a pessoa chegou a ter no dia vale para o que já estava guardado, e nada passa disso', com({}, async (m) => {
    await m.remover(); // tinha 3, só com este
    const outros = [await baterOTeto(m), await baterOTeto(m)]; // agora 6, sem o primeiro
    assert.equal((await m.chefe.put('/api/admin/regras', { 'limites.pontosDiariosCriador': 1 })).status, 200);
    for (const p of outros) await m.remover(m.chefe, p);
    assert.equal((await m.devolver(m.chefe, outros[0])).body.pontos, 3);
    assert.equal((await m.devolver()).body.pontos, 3); // cabe: ela já teve 6 neste dia
    assert.equal((await m.devolver(m.chefe, outros[1])).body.pontos, 0); // 9 ela nunca teve
    assert.equal(await m.criador(), 6);
    await m.remover();
    assert.equal(await m.criador(), 6); // abriu lugar: entram os do último, uma vez só
  }));

  test('as denúncias do post saem como "mantido", e a de um comentário dele volta à fila', com({}, async (m) => {
    const c = (await m.ana.get(`/api/posts/${m.post}/comentarios`)).body.comentarios[0].id;
    await m.caio.post(`/api/posts/${m.post}/denuncias`, { motivo: 'spam' });
    await m.caio.post(`/api/posts/${m.post}/comentarios/${c}/denuncias`, { motivo: 'spam' });
    const fila = async () => {
      const f = (await m.chefe.get('/api/admin/denuncias')).body;
      return [f.fila.length, f.comentarios.length];
    };
    assert.deepEqual(await fila(), [1, 1]);
    await m.remover();
    assert.deepEqual(await fila(), [0, 0]);
    await m.devolver();
    assert.deepEqual(await fila(), [0, 1]);
    const d = await m.amb.db.get('SELECT resultado, resolvida_por FROM denuncias');
    assert.deepEqual({ ...d }, { resultado: 'mantido', resolvida_por: m.chefe.id });
  }));

  test('a volta avisa só quem ainda não tinha recebido resposta da denúncia', com({}, async (m) => {
    const avisos = async (c) => {
      await m.amb.avisos();
      return (await c.get('/api/notificacoes')).body.notificacoes.map((n) => n.tipo).filter((t) => t.startsWith('denuncia_'));
    };
    await m.caio.post(`/api/posts/${m.post}/denuncias`, { motivo: 'spam' });
    await m.remover();
    assert.deepEqual(await avisos(m.caio), ['denuncia_com_remocao']);
    // a da Ana entrou no mesmo instante em que o post saiu
    await m.amb.db.run("INSERT INTO denuncias (post_id, usuario_id, motivo, criado_em) VALUES (?, ?, 'spam', ?)", [m.post, m.ana.id, m.amb.relogio.agora]);
    assert.equal((await m.devolver()).status, 200);
    assert.deepEqual(await avisos(m.caio), ['denuncia_com_remocao']);
    assert.deepEqual(await avisos(m.ana), ['denuncia_sem_remocao']);
    // devolvido, denunciar de novo diz que a decisão foi manter
    const r = await m.caio.post(`/api/posts/${m.post}/denuncias`, { motivo: 'spam' });
    assert.deepEqual([r.status, r.body.erro], [409, 'Você já denunciou este post. A moderação já conferiu e decidiu manter o post.']);
  }));

  test('o destaque que ainda valia ganha de volta o tempo fora do ar; o que já tinha vencido, não', com({}, async (m) => {
    await m.caio.post(`/api/posts/${m.post}/comentarios`, { texto: TEXTO });
    const premio = (await m.chefe.post('/api/admin/premios', { nome: 'Destaque', custo: 1, tipo: 'destaque', diasDestaque: 2 })).body.id;
    const destaques = async () => (await m.ana.get('/api/posts')).body.destaques.map((d) => d.destaqueAte);
    const inicio = m.amb.relogio.agora;
    assert.equal((await m.bia.post(`/api/premios/${premio}/resgatar`, { postId: m.post })).status, 201);
    m.amb.relogio.avancar(DIA);
    await m.remover();
    m.amb.relogio.avancar(5 * DIA);
    await m.devolver();
    assert.deepEqual(await destaques(), [inicio + 7 * DIA]); // sobrava 1 dia, continua sobrando 1 dia
    m.amb.relogio.avancar(2 * DIA); // venceu
    await m.remover();
    m.amb.relogio.avancar(DIA);
    await m.devolver();
    assert.deepEqual(await destaques(), []);
  }));

  test('post removido antes de os pontos serem guardados volta sem eles, e a lista diz isso', com({}, async (m) => {
    await m.remover();
    await m.amb.db.run('DELETE FROM posts_removidos'); // como a versão antiga da API deixa
    assert.equal((await m.lista()).posts[0].pontos, null);
    assert.deepEqual((await m.devolver()).body, { devolvido: true, pontos: null });
    assert.equal(await m.criador(), 0);
    assert.equal((await m.ana.get(`/api/posts/${m.post}`)).status, 200);
  }));

  test('a lista traz quem postou, quem removeu e os pontos, em páginas que não repetem nem pulam (mesma hora)', com({ limites: { postsPorDia: 0 } }, async (m) => {
    const ids = [m.post];
    for (let i = 0; i < 4; i++) ids.push(await m.amb.postar(m.bia));
    for (const p of ids) await m.remover(m.chefe, p);
    const primeira = await m.lista('?limite=2');
    const vistos = [...primeira.posts];
    for (let antes = primeira.proximo; antes; ) {
      const pagina = await m.lista(`?limite=2&antes=${antes}`);
      vistos.push(...pagina.posts);
      antes = pagina.proximo;
    }
    assert.deepEqual(vistos.map((p) => p.id), ids.reverse());
    assert.deepEqual(vistos.at(-1), {
      id: m.post,
      titulo: 'Post da Bia',
      url: 'https://dev.to/bia/meu-post',
      rede: 'devto',
      autor: { id: m.bia.id, nome: 'Bia', usuario: 'bia' },
      removidoEm: m.amb.relogio.agora,
      removidoPor: { nome: 'Chefe', usuario: 'chefe' },
      pontos: 3,
    });
    assert.equal((await m.chefe.get("/api/admin/posts-removidos?antes=1';--")).status, 400);
  }));

  test('descurtir enquanto o post sai do ar não deixa ponto para voltar depois', com({}, async (m) => {
    const [tirou] = await Promise.all([m.ana.del(`/api/posts/${m.post}/curtida`), m.remover()]);
    await m.devolver();
    // ou a curtida saiu antes da remoção (e o ponto não volta), ou ela continua (e o ponto volta)
    assert.equal(await m.criador(), tirou.status === 200 ? 2 : 3);
    const { curtidas } = (await m.ana.get(`/api/posts/${m.post}`)).body.post;
    assert.equal(curtidas, tirou.status === 200 ? 0 : 1);
  }));
});

// Denunciar o perfil de outra pessoa, a decisão de quem administra (manter ou limpar nome e bio) e o aviso no sino de quem
// denunciou, que vale também para a denúncia de post.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA } from './ajuda.js';
import { abrirBanco, POSTGRES_REAL } from './postgres.js';
import { criarApp } from '../src/app.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';

const soReal = { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' };
const SENHA = 'senha-forte-123';
const NOME = 'Nome Que Ofende';
const BIO = 'Bio que ofende.';

/** Bia é a denunciada; Ana e Caio denunciam; Chefe e Dona administram. */
async function com(fn, opcoes) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com', 'dona@exemplo.com'], ...opcoes });
  try {
    const p = {};
    for (const n of ['chefe', 'dona', 'ana', 'bia', 'caio']) p[n] = await amb.pessoa(n);
    assert.equal((await p.bia.put('/api/auth/perfil', { nome: NOME, bio: BIO })).status, 200);
    await fn({ amb, ...p, admin: `/api/admin/denuncias/perfis/${p.bia.id}` });
  } finally {
    await amb.fechar();
  }
}
const denunciar = (c, usuario = 'bia', corpo = { motivo: 'nome_ofensivo' }) => c.post(`/api/usuarios/${usuario}/denuncias`, corpo);
const perfis = async (c) => (await c.get('/api/admin/denuncias')).body.perfis;
const sino = async (amb, c) => {
  await amb.avisos();
  return (await c.get('/api/notificacoes')).body;
};
const excluir = (c) => c.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) });

describe('denunciar perfil', () => {
  test('os motivos de perfil saem com ?de=perfil; sem ele, os de post', () =>
    com(async ({ ana }) => {
      assert.deepEqual((await ana.get('/api/denuncias/motivos?de=perfil')).body.motivos, {
        nome_ofensivo: 'Nome, foto ou bio com ofensa',
        outra_pessoa: 'Se passa por outra pessoa',
        spam: 'Spam ou propaganda',
        outro: 'Outro motivo',
      });
      assert.ok((await ana.get('/api/denuncias/motivos')).body.motivos.link_quebrado);
    }));

  test('motivo válido, "outro" pede detalhe, nunca o próprio, exige login e conta que existe', () =>
    com(async ({ amb, ana, bia }) => {
      for (const [corpo, campo] of [[{}, 'motivo'], [{ motivo: 'link_quebrado' }, 'motivo'], [{ motivo: 'toString' }, 'motivo'], [{ motivo: 'outro' }, 'detalhe'], [{ motivo: 'spam', detalhe: 'x'.repeat(301) }, 'detalhe']]) {
        const r = await denunciar(ana, 'bia', corpo);
        assert.deepEqual([r.status, r.body.campo], [400, campo]);
      }
      const proprio = await denunciar(bia, 'BIA');
      assert.deepEqual([proprio.status, proprio.body.erro], [400, 'Você não pode denunciar o seu próprio perfil.']);
      assert.equal((await denunciar(amb.cliente())).status, 401);
      assert.equal((await denunciar(ana, 'ninguem')).status, 404);
      assert.equal((await ana.post('/api/usuarios/bia/denuncias', { motivo: 'spam' }, { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status, 403);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM denuncias_perfis')).n, 0);
    }));

  test('uma denúncia aberta por pessoa e perfil; decidida, dá para denunciar de novo', () =>
    com(async ({ ana, caio, chefe, admin }) => {
      assert.equal((await denunciar(ana, '@Bia')).status, 201);
      const repetida = await denunciar(ana, 'bia', { motivo: 'spam' });
      assert.deepEqual([repetida.status, repetida.body.erro], [409, 'Você já denunciou este perfil. A moderação vai analisar.']);
      assert.equal((await denunciar(caio)).status, 201);
      assert.equal((await chefe.post(`${admin}/manter`)).body.fechadas, 2);
      assert.equal((await denunciar(ana)).status, 201);
      assert.equal((await denunciar(ana)).status, 409);
    }));

  test('o limite do dia soma posts, comentários e perfis, também com pedidos ao mesmo tempo', () =>
    com(
      async ({ amb, ana, bia }) => {
        const post = await amb.postar(bia);
        const { comentario } = (await bia.post(`/api/posts/${post}/comentarios`, { texto: 'Olha só isto.' })).body;
        const rotas = [`/api/posts/${post}/denuncias`, `/api/posts/${post}/comentarios/${comentario.id}/denuncias`];
        const juntos = await Promise.all([...rotas.map((r) => ana.post(r, { motivo: 'spam' })), ...['bia', 'caio', 'dona'].map((u) => denunciar(ana, u))]);
        assert.deepEqual(juntos.map((r) => r.status).sort(), [201, 201, 429, 429, 429]);
        assert.equal((await denunciar(ana, 'chefe')).status, 429);
        amb.relogio.avancar(DIA);
        assert.equal((await denunciar(ana, 'chefe')).status, 201);
      },
      { regras: { limites: { denunciasPorDia: 2 } } },
    ));

  test('o mesmo pedido várias vezes ao mesmo tempo grava uma denúncia só', () =>
    com(async ({ amb, ana }) => {
      const juntos = await Promise.all(Array.from({ length: 6 }, () => denunciar(ana)));
      assert.deepEqual(juntos.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409]);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM denuncias_perfis')).n, 1);
    }));
});

describe('fila e decisão', () => {
  test('a fila traz o que o perfil mostra, os motivos e quem denunciou; o mais denunciado vem primeiro', () =>
    com(async ({ amb, ana, bia, caio, chefe }) => {
      await amb.postar(bia);
      await denunciar(ana, 'caio', { motivo: 'spam' });
      await denunciar(ana);
      await denunciar(chefe, 'bia', { motivo: 'outra_pessoa', detalhe: 'Usa o nome de uma colega.' });
      const r = (await chefe.get('/api/admin/denuncias')).body;
      assert.deepEqual(r.perfis.map((g) => [g.perfil.usuario, g.total]), [['bia', 2], ['caio', 1]]);
      const { perfil, motivos, denuncias } = r.perfis[0];
      assert.deepEqual(perfil, { id: bia.id, nome: NOME, usuario: 'bia', bio: BIO, criadoEm: amb.relogio.agora, posts: 1, foto: null, fotoGrande: null });
      assert.deepEqual(motivos, { nome_ofensivo: 1, outra_pessoa: 1 });
      assert.deepEqual(denuncias.map((d) => [d.quem.usuario, d.detalhe]), [['ana', ''], ['chefe', 'Usa o nome de uma colega.']]);
      assert.equal(r.motivos.outra_pessoa, 'Se passa por outra pessoa');
      assert.equal(r.motivos.link_quebrado, 'Link quebrado ou não abre');
      assert.deepEqual(r.fila, []);
      assert.doesNotMatch(JSON.stringify(r), /@exemplo/); // nenhum e-mail
      assert.equal(caio.id, r.perfis[1].perfil.id);
    }));

  test('só quem administra vê e decide', () =>
    com(async ({ amb, ana, admin, bia }) => {
      await denunciar(ana);
      for (const c of [ana, bia]) {
        assert.equal((await c.get('/api/admin/denuncias')).status, 403);
        for (const acao of ['manter', 'limpar']) assert.equal((await c.post(`${admin}/${acao}`)).status, 403);
      }
      for (const acao of ['manter', 'limpar']) assert.equal((await amb.cliente().post(`${admin}/${acao}`)).status, 401);
      assert.equal((await bia.get('/api/auth/eu')).body.nome, NOME);
    }));

  test('manter fecha as denúncias e não muda nada no perfil', () =>
    com(async ({ amb, ana, chefe, admin }) => {
      await denunciar(ana);
      assert.deepEqual((await chefe.post(`${admin}/manter`)).body, { fechadas: 1 });
      const { usuario } = (await ana.get('/api/usuarios/bia')).body;
      assert.deepEqual([usuario.nome, usuario.bio], [NOME, BIO]);
      assert.deepEqual(await perfis(chefe), []);
      assert.equal((await chefe.post(`${admin}/manter`)).status, 404);
      assert.deepEqual(await amb.db.all('SELECT acao, alvo_id FROM admin_acoes'), [{ acao: 'denuncias_de_perfil_mantidas', alvo_id: Number(admin.split('/').at(-1)) }]);
    }));

  test('limpar troca o nome e a bio em todo lugar e deixa a conta, o @, os posts e os pontos como estavam', () =>
    com(
      async ({ amb, ana, bia, caio, chefe, admin }) => {
        const post = await amb.postar(bia);
        await ana.post(`/api/posts/${post}/curtida`);
        const alheio = await amb.postar(caio);
        await bia.post(`/api/posts/${alheio}/comentarios`, { texto: 'Comentário caprichado sobre o post, com detalhes.' });
        const placar = async () => (await ana.get('/api/rankings?periodo=semana&tipo=engajador')).body.pessoas.find((x) => x.usuario === 'bia');
        assert.equal((await placar()).nome, NOME); // guarda o placar no cache
        const antes = await amb.pontosDe(bia.id);
        await denunciar(ana);
        assert.deepEqual((await chefe.post(`${admin}/limpar`)).body, { fechadas: 1 });

        const r = (await ana.get('/api/usuarios/bia')).body;
        assert.deepEqual([r.usuario.nome, r.usuario.bio, r.usuario.usuario, r.numeros.posts], ['Participante', '', 'bia', 1]);
        assert.equal((await placar()).nome, 'Participante');
        assert.equal((await ana.get(`/api/posts/${alheio}/comentarios`)).body.comentarios[0].autor.nome, 'Participante');
        assert.deepEqual(await amb.pontosDe(bia.id), antes);
        // a sessão continua, e ela pode escrever outro nome
        assert.equal((await bia.put('/api/auth/perfil', { nome: 'Bia Ramos', bio: '' })).status, 200);
        assert.deepEqual((await chefe.get('/api/admin/auditoria')).body.acoes.map((a) => [a.acao, a.alvo]), [['perfil_limpo', { tipo: 'perfil', id: bia.id }]]);
      },
      { regras: { limites: { comentarioMinCaracteres: 5 } } },
    ));

  test('sem denúncia aberta não dá para limpar o nome de ninguém', () =>
    com(async ({ bia, chefe, admin }) => {
      for (const acao of ['manter', 'limpar']) {
        const r = await chefe.post(`${admin}/${acao}`);
        assert.deepEqual([r.status, r.body.erro], [404, 'Este perfil não tem denúncias abertas.']);
        assert.equal((await chefe.post(`/api/admin/denuncias/perfis/9999/${acao}`)).status, 404);
        assert.equal((await chefe.post(`/api/admin/denuncias/perfis/abc/${acao}`)).status, 404);
      }
      assert.equal((await bia.get('/api/auth/eu')).body.nome, NOME);
    }));

  test('duas pessoas decidindo ao mesmo tempo: uma decisão só, um aviso só', () =>
    com(async ({ amb, ana, bia, caio, chefe, dona, admin }) => {
      await denunciar(ana);
      await denunciar(caio);
      const juntos = await Promise.all([chefe.post(`${admin}/limpar`), dona.post(`${admin}/manter`), chefe.post(`${admin}/manter`), dona.post(`${admin}/limpar`)]);
      assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 404, 404, 404]);
      const limpou = juntos[0].status === 200 || juntos[3].status === 200;
      assert.equal((await bia.get('/api/auth/eu')).body.nome, limpou ? 'Participante' : NOME);
      for (const c of [ana, caio]) assert.deepEqual((await sino(amb, c)).notificacoes.map((n) => n.tipo), [limpou ? 'denuncia_com_remocao' : 'denuncia_sem_remocao']);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admin_acoes')).n, 1);
    }));
});

describe('quem administra e foi denunciado', () => {
  test('não decide o próprio caso nem vê quem denunciou o seu perfil ou o seu post; os outros admins veem', () =>
    com(async ({ amb, ana, chefe, dona }) => {
      const post = await amb.postar(chefe);
      await denunciar(ana, 'chefe', { motivo: 'outro', detalhe: 'Aqui é a Ana, da sua equipe.' });
      await ana.post(`/api/posts/${post}/denuncias`, { motivo: 'outro', detalhe: 'Aqui é a Ana, da sua equipe.' });
      for (const acao of ['manter', 'limpar']) assert.equal((await chefe.post(`/api/admin/denuncias/perfis/${chefe.id}/${acao}`)).status, 403);
      const dele = (await chefe.get('/api/admin/denuncias')).body;
      for (const item of [dele.fila[0], dele.perfis[0]]) assert.deepEqual([item.total, item.denuncias[0].quem, item.denuncias[0].detalhe], [1, null, '']);
      assert.doesNotMatch(JSON.stringify(dele), /ana/i);
      const dela = (await dona.get('/api/admin/denuncias')).body;
      for (const item of [dela.fila[0], dela.perfis[0]]) assert.deepEqual([item.denuncias[0].quem.usuario, item.denuncias[0].detalhe], ['ana', 'Aqui é a Ana, da sua equipe.']);
      assert.equal((await dona.post(`/api/admin/denuncias/perfis/${chefe.id}/manter`)).status, 200);
    }));
});

describe('aviso no sino de quem denunciou', () => {
  test('perfil e post: diz só que foi analisada e se algo saiu do ar', () =>
    com(async ({ amb, ana, bia, caio, chefe, admin }) => {
      const [ruim, bom] = [await amb.postar(bia, { titulo: 'Compre seguidores' }), await amb.postar(bia, { titulo: 'Post bom' })];
      const decisoes = [
        [() => denunciar(ana), () => chefe.post(`${admin}/manter`), 'denuncia_sem_remocao'],
        [() => denunciar(ana), () => chefe.post(`${admin}/limpar`), 'denuncia_com_remocao'],
        [() => ana.post(`/api/posts/${bom}/denuncias`, { motivo: 'spam' }), () => chefe.post(`/api/admin/denuncias/${bom}/manter`), 'denuncia_sem_remocao'],
        [() => ana.post(`/api/posts/${ruim}/denuncias`, { motivo: 'spam' }), () => chefe.del(`/api/posts/${ruim}`), 'denuncia_com_remocao'],
      ];
      for (const [fazer, decidir, tipo] of decisoes) {
        assert.equal((await fazer()).status, 201);
        const { naoLidas } = await sino(amb, ana);
        assert.equal((await decidir()).status, 200);
        const r = await sino(amb, ana);
        const { id: _id, criadoEm: _em, ...aviso } = r.notificacoes[0];
        assert.deepEqual(aviso, { tipo, lida: false, quem: null, pessoas: 0, post: null, resgate: null });
        assert.equal(r.naoLidas, naoLidas + 1);
      }
      // nem no banco há ponteiro para o que foi denunciado
      assert.deepEqual(await amb.db.all('SELECT DISTINCT post_id, ref_id FROM notificacoes WHERE usuario_id = ?', [ana.id]), [{ post_id: null, ref_id: null }]);
      // a denunciada só recebe o aviso de sempre, do post removido
      assert.deepEqual((await sino(amb, bia)).notificacoes.map((n) => n.tipo), ['post_removido']);
      for (const c of [caio, chefe]) assert.deepEqual((await sino(amb, c)).notificacoes, []);
    }));

  test('cada pessoa que denunciou recebe o seu, menos quem decidiu; repetir a decisão não avisa de novo', () =>
    com(async ({ amb, ana, caio, chefe, dona, admin }) => {
      for (const c of [ana, caio, chefe, dona]) assert.equal((await denunciar(c)).status, 201);
      await chefe.post(`${admin}/limpar`);
      await dona.post(`${admin}/limpar`);
      for (const c of [ana, caio, dona]) assert.equal((await sino(amb, c)).naoLidas, 1);
      assert.equal((await sino(amb, chefe)).naoLidas, 0);
    }));

  test('post apagado por quem postou e conta excluída fecham as denúncias sem avisar: ninguém analisou', () =>
    com(async ({ amb, ana, bia, chefe }) => {
      const post = await amb.postar(bia);
      await ana.post(`/api/posts/${post}/denuncias`, { motivo: 'spam' });
      assert.equal((await bia.del(`/api/posts/${post}`)).status, 200);
      await denunciar(ana);
      assert.equal((await excluir(bia)).status, 204);
      assert.deepEqual((await sino(amb, ana)).notificacoes, []);
      assert.deepEqual(await perfis(chefe), []);
    }));
});

describe('excluir a conta', () => {
  test('a de quem foi denunciado fecha as denúncias; a de quem denunciou as apaga, com os avisos', () =>
    com(async ({ amb, ana, bia, caio, chefe, admin }) => {
      await denunciar(ana);
      await denunciar(caio);
      await denunciar(caio, 'ana');
      await chefe.post(`${admin}/manter`);
      await denunciar(ana);
      await sino(amb, ana);
      assert.equal((await excluir(bia)).status, 204);
      const linhas = () => amb.db.all('SELECT usuario_id, perfil_id, resultado, resolvida_por FROM denuncias_perfis ORDER BY id');
      assert.deepEqual((await linhas()).at(-1), { usuario_id: ana.id, perfil_id: bia.id, resultado: 'removido', resolvida_por: null });
      assert.equal((await denunciar(ana)).status, 404);
      assert.equal((await chefe.post(`${admin}/limpar`)).status, 404);
      assert.equal((await excluir(caio)).status, 204);
      assert.ok((await linhas()).every((l) => l.usuario_id === ana.id));
      assert.deepEqual(await perfis(chefe), []);
      assert.equal((await excluir(ana)).status, 204);
      assert.deepEqual(await linhas(), []);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, 0);
    }));

  test('excluída pela versão antiga da API (sem esta parte): o que sobrou é acertado quando a nova sobe, e o resto não muda', () =>
    com(async ({ amb, ana, bia, caio, dona, chefe, admin }) => {
      await denunciar(ana);
      await chefe.post(`${admin}/manter`); // já decidida: continua como está
      await denunciar(ana);
      await denunciar(caio); // feita por quem também sai
      await denunciar(caio, 'ana');
      await denunciar(dona, 'caio');
      await denunciar(ana, 'dona'); // sem ninguém excluído
      await amb.db.run("INSERT INTO denuncias_perfis (perfil_id, usuario_id, motivo, criado_em) VALUES (999999, ?, 'spam', 1)", [ana.id]);
      const linhas = () => amb.db.all('SELECT * FROM denuncias_perfis ORDER BY id');
      const [mantida, aberta, , , contraCaio, intacta] = await linhas();
      await amb.db.run('UPDATE usuarios SET excluido_em = 77 WHERE id IN (?, ?)', [bia.id, caio.id]);
      const fechada = { resolvida_em: 77, resolvida_por: null, resultado: 'removido' };
      const certo = [mantida, { ...aberta, ...fechada }, { ...contraCaio, ...fechada }, intacta];
      for (let i = 0; i < 2; i++) {
        await criarApp({ db: amb.db });
        assert.deepEqual(await linhas(), certo);
      }
      assert.deepEqual((await perfis(chefe)).map((p) => p.perfil.usuario), ['dona']);
    }));

  test('denunciar, limpar e excluir a conta ao mesmo tempo: nada trava, nenhuma denúncia fica aberta e o nome não volta', () =>
    com(async ({ amb, ana, bia, caio, chefe, admin }) => {
      await denunciar(ana);
      const [exclusao, limpeza, denuncia] = await Promise.all([excluir(bia), chefe.post(`${admin}/limpar`), denunciar(caio)]);
      assert.equal(exclusao.status, 204);
      assert.ok([200, 404].includes(limpeza.status), limpeza.texto);
      assert.ok([201, 404].includes(denuncia.status), denuncia.texto);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM denuncias_perfis WHERE resolvida_em IS NULL')).n, 0);
      const { nome } = await amb.db.get('SELECT nome FROM usuarios WHERE id = ?', [bia.id]);
      assert.equal(nome, 'Conta excluída');
    }));
});

describe('migrations 17 e 18 com a versão antiga da API no ar', () => {
  test('terminam mesmo com uma gravação aberta nas tabelas de sempre', soReal, async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, MIGRACOES.filter((m) => m.versao < 17));
      await db.run("INSERT INTO notificacoes (usuario_id, tipo, post_id, criado_em) VALUES (1, 'curtida', 1, 1)");
      await db.transacao(async (tx) => {
        for (const t of ['usuarios', 'posts', 'denuncias', 'curtidas', 'comentarios']) await tx.exec(`LOCK TABLE ${t} IN ROW EXCLUSIVE MODE`);
        let relogio;
        const prazo = new Promise((_ok, falha) => (relogio = setTimeout(() => falha(new Error('a migration ficou esperando a gravação')), 5000)));
        assert.deepEqual(await Promise.race([migrar(db, MIGRACOES.filter((m) => m.versao <= 18)), prazo]), [17, 18]);
        clearTimeout(relogio);
      });
      await assert.rejects(db.run("INSERT INTO notificacoes (usuario_id, tipo, criado_em) VALUES (1, 'inventado', 1)"), /notificacoes_tipo_check/);
    } finally {
      await db.fechar();
    }
  });
});

// A 22 (seguir pessoas) troca a mesma lista de tipos do sino.
describe('migration 18 junto com a 22, em qualquer ordem', () => {
  const TIPOS = ['curtida', 'comentario', 'resgate', 'post_removido', 'denuncia_com_remocao', 'denuncia_sem_remocao', 'seguidor'];
  const DEZOITO = MIGRACOES.find((m) => m.versao === 18);
  const VINTE_E_DOIS = MIGRACOES.find((m) => m.versao === 22);
  const antes = MIGRACOES.filter((m) => ![18, 22].includes(m.versao));

  for (const [caso, ordem, avisoAntes] of [
    ['a 18 entra depois da 22, com aviso de seguidor já gravado', [VINTE_E_DOIS, DEZOITO], true],
    ['a 18 entra depois da 22, sem nenhum aviso de seguidor', [VINTE_E_DOIS, DEZOITO], false],
    ['a 18 entra antes da 22', [DEZOITO, VINTE_E_DOIS], false],
    ['a 18 entra sem a 22', [DEZOITO], false],
  ]) {
    test(`${caso}: nenhum aviso se perde nem é recusado`, async () => {
      const db = await abrirBanco({ migrar: false });
      try {
        let n = 0;
        const gravar = (tipo) => db.run('INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em) VALUES (1, ?, ?, ?, 1)', [tipo, ++n, n]);
        const lista = [...antes];
        await migrar(db, lista);
        await gravar('curtida');
        for (const [i, m] of ordem.entries()) {
          lista.push(m);
          assert.deepEqual(await migrar(db, lista), [m.versao]);
          if (i === 0 && avisoAntes) await gravar('seguidor');
        }
        assert.equal((await db.get('SELECT COUNT(*) AS n FROM notificacoes')).n, n);
        for (const tipo of TIPOS) await gravar(tipo);
        await assert.rejects(gravar('inventado'), /notificacoes_tipo_check/);
      } finally {
        await db.fechar();
      }
    });
  }
});

// Subir, voltar só o código (a lista antiga de migrations), tirar do banco (volta) e subir de novo, com dados, com e sem a 22.
describe('ida e volta das migrations 17 e 18, com dados', () => {
  const VINTE_E_DOIS = MIGRACOES.find((m) => m.versao === 22);
  const nossas = MIGRACOES.filter((m) => [17, 18].includes(m.versao));
  const antigas = MIGRACOES.filter((m) => ![17, 18, 22].includes(m.versao));
  const DE_SEMPRE = ['usuarios', 'posts', 'curtidas', 'comentarios', 'comentarios_apagados', 'denuncias', 'denuncias_comentarios', 'posts_removidos', 'lancamentos', 'premios', 'resgates'];

  for (const [caso, antes, depois] of [
    ['sem a 22', [], []],
    ['com a 22 já no banco', [VINTE_E_DOIS], []],
    ['com a 22 chegando depois', [], [VINTE_E_DOIS]],
  ]) {
    test(caso, async () => {
      const db = await abrirBanco({ migrar: false });
      try {
        const base = [...antigas, ...antes];
        await migrar(db, base);
        await db.exec(`
          INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@ex.com', 'x', 1), ('Bia', 'bia', 'bia@ex.com', 'x', 1);
          INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a', 'A', 'devto', 1);
          INSERT INTO curtidas (post_id, usuario_id, criado_em) VALUES (1, 2, 2);
          INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 2);
          INSERT INTO comentarios_apagados (comentario_id, post_id, usuario_id, pontuou, criado_em, apagado_em) VALUES (9, 1, 2, 1, 1, 2);
          INSERT INTO denuncias (post_id, usuario_id, motivo, criado_em) VALUES (1, 2, 'spam', 3);
          INSERT INTO denuncias_comentarios (comentario_id, usuario_id, motivo, criado_em) VALUES (1, 1, 'spam', 3);
          INSERT INTO posts_removidos (post_id, usuario_id, removido_em, lancamentos) VALUES (7, 1, 3, '[]');
          INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em) VALUES (2, 'curtir', 'engajador', 1, 1, 'curtida', 1, 2);
          INSERT INTO premios (nome, tipo, custo, criado_em) VALUES ('Caneca', 'brinde', 4, 1);
          INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em, chave) VALUES (1, 1, 4, 'entregue', 3, 3, 'tentativa-1');
          INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em, lida_ate) VALUES
            (1, 'curtida', 1, NULL, 2, 2), (1, 'comentario', 1, 1, 2, NULL), (1, 'resgate', NULL, 1, 3, NULL), (1, 'post_removido', 7, NULL, 3, NULL);`);
        if (antes.length) await db.exec("INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (2, 1, 4); INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (1, 'seguidor', 2, 4)");
        const tabelas = antes.length ? [...DE_SEMPRE, 'seguidores', 'seguir_numeros'] : DE_SEMPRE;
        const tudo = () => Promise.all(tabelas.map((t) => db.all(`SELECT * FROM ${t} ORDER BY 1`)));
        const sino = () => db.all("SELECT * FROM notificacoes WHERE tipo NOT LIKE 'denuncia_%' ORDER BY id");
        const era = [await tudo(), await sino()];
        const igual = async (quando) => assert.deepEqual([await tudo(), await sino()], era, quando);
        const usar = () =>
          db.exec(`
            INSERT INTO denuncias_perfis (perfil_id, usuario_id, motivo, criado_em) VALUES (1, 2, 'spam', 5);
            INSERT INTO notificacoes (usuario_id, tipo, criado_em) VALUES (2, 'denuncia_com_remocao', 5), (2, 'denuncia_sem_remocao', 5);`);

        // ida
        const nova = [...base, ...nossas];
        assert.deepEqual(await migrar(db, nova), [17, 18]);
        await igual('a subida não mexe no que existe');
        await usar();
        assert.deepEqual(await migrar(db, [...nova, ...depois]), depois.map((m) => m.versao));
        assert.equal((await db.get("SELECT COUNT(*) AS n FROM notificacoes WHERE tipo LIKE 'denuncia_%'")).n, 2, 'a 22 não perde o aviso');

        // volta só do código: a versão antiga sobe com tudo no banco e grava no sino
        assert.deepEqual(await migrar(db, base), []);
        await igual('voltar o código não mexe em nada');
        await db.transacao(async (tx) => {
          await tx.exec("INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em) VALUES (1, 'comentario', 1, 2, 6)");
          await tx.exec('DELETE FROM notificacoes WHERE ref_id = 2 AND criado_em = 6');
        });

        // volta do banco, da mais nova para a mais antiga; uma segunda vez não muda nada
        for (let i = 0; i < 2; i++) for (const m of [...nossas].reverse()) await db.exec(m.volta);
        await igual('tirar do banco só leva o que as duas trouxeram');
        assert.equal((await db.get("SELECT to_regclass('denuncias_perfis') AS t")).t, null);
        assert.deepEqual(await migrar(db, base), []);

        // ida de novo
        assert.deepEqual(await migrar(db, [...nova, ...depois]), [17, 18]);
        await igual('subir de novo também não');
        await usar();
        await db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (2, 'seguidor', 1, 7)");
      } finally {
        await db.fechar();
      }
    });
  }
});

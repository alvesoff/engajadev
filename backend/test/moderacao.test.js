import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco } from './postgres.js';
import { MIGRACOES, migrar } from '../src/migracoes.js';

const ADMIN = 'chefe@exemplo.com';
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';

/** Bia publica; Ana curte e comenta (pontua como engajadora e a Bia como criadora). */
async function montar() {
  const amb = await criarAmbiente({ admins: [ADMIN] });
  const chefe = await amb.pessoa('chefe');
  const ana = await amb.pessoa('ana');
  const bia = await amb.pessoa('bia');
  const post = await amb.postar(bia, { url: 'https://dev.to/bia/meu-post', titulo: 'Post da Bia' });
  const outro = await amb.postar(bia, { titulo: 'Outro post da Bia' });
  await ana.post(`/api/posts/${post}/curtida`);
  await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
  return { amb, chefe, ana, bia, post, outro };
}

const titulos = async (c, caminho = '/api/posts') => (await c.get(caminho)).body.posts.map((p) => p.titulo);

describe('moderação: remover posts', () => {
  test('o autor apaga o próprio post: some de tudo, os pontos ficam e o link não volta (sem pontuar duas vezes)', async () => {
    const m = await montar();
    try {
      const antes = { ana: await m.amb.pontosDe(m.ana.id), bia: await m.amb.pontosDe(m.bia.id) };
      assert.ok(antes.ana.engajador > 0 && antes.bia.criador > 0);

      const r = await m.bia.del(`/api/posts/${m.post}`);
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { removido: true, motivo: 'autor', lancamentosEstornados: 0 });

      assert.deepEqual(await titulos(m.ana), ['Outro post da Bia']);
      const pagina = await m.ana.get(`/api/posts/${m.post}`);
      assert.equal(pagina.status, 404);
      assert.equal(pagina.body.erro, 'Este post foi removido.');
      assert.equal((await m.ana.post(`/api/posts/${m.post}/comentarios`, { texto: COMENTARIO })).status, 404);
      assert.equal((await m.ana.post(`/api/posts/${m.post}/curtida`)).status, 404);

      const perfil = (await m.ana.get('/api/usuarios/bia')).body;
      assert.deepEqual(perfil.posts.map((p) => p.titulo), ['Outro post da Bia']);
      assert.equal(perfil.numeros.posts, 1);
      assert.equal(perfil.numeros.curtidasRecebidas, 0);

      // pontos de todos continuam
      assert.deepEqual(await m.amb.pontosDe(m.ana.id), antes.ana);
      assert.deepEqual(await m.amb.pontosDe(m.bia.id), antes.bia);

      // apagar e divulgar o mesmo link de novo faria todos pontuarem duas vezes pelo mesmo post
      const denovo = await m.bia.post('/api/posts', { url: 'https://dev.to/bia/meu-post', titulo: 'Post da Bia de novo' });
      assert.equal(denovo.status, 409);
      assert.equal(denovo.body.erro, 'Este link já foi divulgado no EngajaDev.');
      assert.deepEqual(await m.amb.pontosDe(m.ana.id), antes.ana);
      assert.deepEqual(await m.amb.pontosDe(m.bia.id), antes.bia);

      // apagar de novo: já não existe
      assert.equal((await m.bia.del(`/api/posts/${m.post}`)).status, 404);
    } finally {
      await m.amb.fechar();
    }
  });

  test('o admin remove um post (spam): o autor perde os pontos ganhos com ele, quem engajou não, e o link fica bloqueado', async () => {
    const m = await montar();
    try {
      const ranking = async (tipo) => (await m.ana.get(`/api/rankings?periodo=semana&tipo=${tipo}`)).body.pessoas.map((p) => p.usuario);
      assert.deepEqual(await ranking('criador'), ['bia']);
      const ana = await m.amb.pontosDe(m.ana.id);
      // a Bia também ganha com o outro post, que não foi removido
      await m.ana.post(`/api/posts/${m.outro}/curtida`);

      const r = await m.chefe.del(`/api/posts/${m.post}`);
      assert.equal(r.status, 200);
      assert.equal(r.body.motivo, 'moderacao');
      assert.equal(r.body.lancamentosEstornados, 2); // curtida recebida + comentário recebido

      assert.equal((await m.amb.pontosDe(m.ana.id)).engajador, ana.engajador + 1); // a Ana mantém tudo (+1 da curtida nova)
      assert.equal((await m.amb.pontosDe(m.bia.id)).criador, 1); // só o do outro post
      assert.deepEqual(await ranking('engajador'), ['ana']);

      const denovo = await m.bia.post('/api/posts', { url: 'https://dev.to/bia/meu-post', titulo: 'Spam de novo' });
      assert.equal(denovo.status, 409);
      assert.equal(denovo.body.erro, 'Este link já foi divulgado no EngajaDev.');
    } finally {
      await m.amb.fechar();
    }
  });

  test('a carteira do autor diz quais posts a moderação removeu; o saldo pode ficar abaixo de zero e o livro de pontos continua certo', async () => {
    const m = await montar();
    try {
      // a Bia gasta tudo o que ganhou e depois perde os pontos do post
      const { saldo } = (await m.bia.get('/api/carteira')).body;
      assert.ok(saldo > 0);
      const premio = (await m.chefe.post('/api/admin/premios', { nome: 'Caneca', custo: saldo })).body;
      assert.equal((await m.bia.post(`/api/premios/${premio.id}/resgatar`)).status, 201);
      assert.deepEqual((await m.bia.get('/api/carteira')).body.removidos, []);
      assert.equal((await m.chefe.del(`/api/posts/${m.post}`)).status, 200);

      const depois = (await m.bia.get('/api/carteira')).body;
      assert.deepEqual(depois.removidos.map((p) => p.id), [m.post]);
      assert.ok(depois.removidos[0].titulo && depois.removidos[0].removidoEm);
      assert.equal(depois.saldo, depois.totalGanho - saldo);
      assert.ok(depois.saldo < 0);
      assert.equal(depois.extrato.reduce((s, l) => s + l.pontos, 0) - depois.resgates[0].custo, depois.saldo);
      // quem curtiu e comentou não perdeu nada, e não vê o aviso
      assert.deepEqual((await m.ana.get('/api/carteira')).body.removidos, []);

      // o post que ninguém curtiu nem comentou não tinha ponto para sair, e o que a própria pessoa apaga não é da moderação
      assert.equal((await m.chefe.del(`/api/posts/${m.outro}`)).status, 200);
      assert.equal((await m.bia.get('/api/carteira')).body.removidos.length, 1);
    } finally {
      await m.amb.fechar();
    }
  });

  test('outra pessoa não remove; sem login não remove', async () => {
    const m = await montar();
    try {
      const r = await m.ana.del(`/api/posts/${m.post}`);
      assert.equal(r.status, 403);
      assert.equal(r.body.erro, 'Só quem publicou ou quem administra pode remover este post.');
      assert.equal((await m.amb.cliente().del(`/api/posts/${m.post}`)).status, 401);
      assert.equal((await m.ana.get(`/api/posts/${m.post}`)).status, 200);
    } finally {
      await m.amb.fechar();
    }
  });

  test('post removido sai dos destaques e não pode ser destacado', async () => {
    const amb = await criarAmbiente({ admins: [ADMIN], regras: { limites: { comentariosPontuadosPorPost: 0 } } });
    try {
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const postBia = await amb.postar(bia);
      for (let i = 0; i < 4; i++) await ana.post(`/api/posts/${postBia}/comentarios`, { texto: COMENTARIO });
      const destaque = (await chefe.post('/api/admin/premios', { nome: 'Destaque', custo: 3, tipo: 'destaque', diasDestaque: 2 })).body;
      const postAna = await amb.postar(ana, { titulo: 'Post da Ana' });
      const outroAna = await amb.postar(ana, { titulo: 'Outro da Ana' });

      assert.equal((await ana.post(`/api/premios/${destaque.id}/resgatar`, { postId: postAna })).status, 201);
      assert.equal((await ana.get('/api/posts')).body.destaques.length, 1);
      await ana.del(`/api/posts/${postAna}`);
      assert.deepEqual((await ana.get('/api/posts')).body.destaques, []);

      await ana.del(`/api/posts/${outroAna}`);
      const r = await ana.post(`/api/premios/${destaque.id}/resgatar`, { postId: outroAna });
      assert.equal(r.status, 400);
      assert.equal(r.body.erro, 'Você só pode destacar um post seu.');
    } finally {
      await amb.fechar();
    }
  });
});

describe('links gravados antes da normalização', () => {
  test('passam para a forma nova na migration, e o repetido antigo não é apagado', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, MIGRACOES.filter((m) => m.versao === 1));
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', 'x', 1)");
      for (const [url, titulo, rede] of [
        ['https://www.dev.to/ana/post/', 'Antigo', 'devto'],
        ['https://dev.to/ana/post?utm_source=x', 'Repetido antigo', 'devto'],
        ['https://www.youtube.com/watch?v=abc', 'Vídeo', 'youtube'],
      ]) {
        await db.run('INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, ?, ?, ?, 1)', [url, titulo, rede]);
      }

      assert.deepEqual(await migrar(db), MIGRACOES.map((m) => m.versao).filter((v) => v > 1));
      assert.deepEqual(
        (await db.all('SELECT url FROM posts ORDER BY id')).map((p) => p.url),
        ['https://dev.to/ana/post', 'https://dev.to/ana/post?utm_source=x', 'https://youtube.com/watch?v=abc'],
      );
      assert.deepEqual(await migrar(db), []);
    } finally {
      await db.fechar();
    }
  });
});

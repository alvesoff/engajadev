// O histórico do coração: quem começou a seguir e, por post, quem curtiu e comentou, com o que é novidade.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, MIN } from './ajuda.js';
import { GUARDA_MS } from '../src/notificacoes.js';

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';

async function com(fn, opcoes) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], ...opcoes });
  try {
    const p = {};
    for (const n of ['chefe', 'ana', 'bia', 'caio', 'davi', 'eva']) p[n] = await amb.pessoa(n);
    const agir = async (c, metodo, caminho, corpo) => {
      amb.relogio.avancar(MIN);
      const r = await c[metodo](caminho, corpo);
      assert.ok(r.status < 300, r.texto);
      await amb.avisos();
      return r.body;
    };
    await fn({
      amb, ...p, agir,
      curtir: (c, id) => agir(c, 'post', `/api/posts/${id}/curtida`),
      comentar: (c, id, texto = COMENTARIO) => agir(c, 'post', `/api/posts/${id}/comentarios`, { texto }),
      seguir: (c, quem) => agir(c, 'post', `/api/usuarios/${quem}/seguir`),
      ver: async (c = p.ana) => {
        const r = await c.get('/api/historico');
        assert.equal(r.status, 200, r.texto);
        return r.body;
      },
    });
  } finally {
    await amb.fechar();
  }
}
const nomes = (lista) => lista.map((p) => p.usuario);

describe('GET /api/historico', () => {
  test('exige login; quem não tem nada recebe tudo vazio', () =>
    com(async ({ amb, ver }) => {
      assert.equal((await amb.cliente().get('/api/historico')).status, 401);
      assert.deepEqual(await ver(), { seguidores: [], posts: [], avisos: [], naoLidas: 0, ate: null });
    }));

  test('seguidores com sigo sim ou não, e curtidas e comentários juntos por post, do mais novo para o mais antigo', () =>
    com(async ({ amb, ana, bia, caio, davi, eva, curtir, comentar, seguir, ver }) => {
      const um = await amb.postar(ana, { titulo: 'Primeiro' });
      const dois = await amb.postar(ana, { titulo: 'Segundo' });
      await seguir(bia, 'ana');
      await seguir(caio, 'ana');
      await seguir(ana, 'bia');
      await curtir(ana, um); // a própria curtida não entra na conta
      for (const c of [bia, caio, davi, eva]) await curtir(c, um);
      await comentar(bia, dois, 'Comentário da Bia, com detalhes.');
      await comentar(caio, um, 'Comentário do Caio, com detalhes.');
      const h = await ver();

      assert.deepEqual(h.seguidores.map((s) => [s.quem.usuario, s.sigo, s.novo]), [['caio', false, true], ['bia', true, true]]);
      assert.ok(h.seguidores[0].criadoEm > h.seguidores[1].criadoEm);
      assert.deepEqual(Object.keys(h.seguidores[0].quem), ['id', 'nome', 'usuario', 'foto', 'fotoGrande']);

      assert.deepEqual(h.posts.map((p) => p.post.titulo), ['Primeiro', 'Segundo']);
      const [primeiro, segundo] = h.posts;
      assert.deepEqual(Object.keys(primeiro.post), ['id', 'titulo', 'rede', 'url']);
      assert.deepEqual([primeiro.curtidas.total, nomes(primeiro.curtidas.quem), primeiro.curtidas.novo], [4, ['eva', 'davi', 'caio'], true]);
      assert.deepEqual(primeiro.comentarios.map((c) => [c.quem.usuario, c.texto, c.novo]), [['caio', 'Comentário do Caio, com detalhes.', true]]);
      assert.equal(primeiro.comentarios[0].criadoEm, amb.relogio.agora);
      assert.deepEqual([segundo.curtidas, segundo.comentarios.length, segundo.novo], [null, 1, true]);
      assert.equal(h.naoLidas, (await ana.get('/api/notificacoes/nao-lidas')).body.naoLidas);
      assert.doesNotMatch(JSON.stringify(h), /@exemplo\.com/);
    }));

  test('depois de marcar até `ate`, nada é novo; só o que chega depois volta a ser, e a bolinha concorda', () =>
    com(async ({ amb, ana, bia, caio, curtir, comentar, seguir, ver }) => {
      const post = await amb.postar(ana);
      await seguir(bia, 'ana');
      await curtir(bia, post);
      await comentar(bia, post);
      const { ate } = await ver();
      await curtir(caio, post); // chegou com o histórico aberto
      await ana.post('/api/notificacoes/lidas', { ate });
      let h = await ver();
      assert.deepEqual([h.naoLidas, h.seguidores[0].novo, h.posts[0].novo, h.posts[0].curtidas.novo, h.posts[0].comentarios[0].novo], [1, false, true, true, false]);
      await ana.post('/api/notificacoes/lidas', { ate: h.ate });
      h = await ver();
      assert.deepEqual([h.naoLidas, h.posts[0].novo], [0, false]);
    }));

  test('some o que foi desfeito: descurtir, apagar o comentário, deixar de seguir, excluir a conta e post removido', () =>
    com(async ({ amb, ana, bia, caio, davi, agir, curtir, comentar, seguir, ver }) => {
      const post = await amb.postar(ana);
      for (const c of [bia, caio, davi]) {
        await curtir(c, post);
        await seguir(c, 'ana');
      }
      const { comentario } = await comentar(bia, post);
      await comentar(caio, post);
      await agir(bia, 'del', `/api/posts/${post}/curtida`);
      await agir(bia, 'del', `/api/posts/${post}/comentarios/${comentario.id}`);
      await agir(bia, 'del', '/api/usuarios/ana/seguir');
      assert.equal((await davi.del('/api/conta', { cru: JSON.stringify({ senha: 'senha-forte-123' }) })).status, 204);
      const h = await ver();
      assert.deepEqual(h.seguidores.map((s) => s.quem.usuario), ['caio']);
      assert.deepEqual([h.posts[0].curtidas.total, nomes(h.posts[0].curtidas.quem), h.posts[0].comentarios.map((c) => c.quem.usuario)], [1, ['caio'], ['caio']]);
      await agir(ana, 'del', `/api/posts/${post}`);
      assert.deepEqual((await ver()).posts, []);
    }));

  test('prêmio, post removido e denúncia vão em avisos; só o que é meu e dos últimos 30 dias', () =>
    com(async ({ amb, chefe, ana, bia, agir, curtir, ver }) => {
      const post = await amb.postar(ana);
      const daBia = await amb.postar(bia);
      await curtir(bia, post);
      await curtir(ana, daBia);
      await agir(chefe, 'del', `/api/posts/${post}`);
      const h = await ver();
      assert.deepEqual([h.posts, h.avisos.map((a) => a.tipo), h.naoLidas], [[], ['post_removido'], 1]);
      assert.deepEqual((await ver(bia)).posts.map((p) => [p.post.id, nomes(p.curtidas.quem)]), [[daBia, ['ana']]]);
      amb.relogio.avancar(GUARDA_MS + MIN);
      const depois = (await amb.cliente().post('/api/auth/entrar', { email: 'bia@exemplo.com', senha: 'senha-forte-123' })).status;
      assert.equal(depois, 200);
      const nova = amb.cliente();
      await nova.post('/api/auth/entrar', { email: 'bia@exemplo.com', senha: 'senha-forte-123' });
      assert.deepEqual((await ver(nova)).posts, []);
    }));

  test('com seguir desligado, nenhum seguidor aparece', () =>
    com(async ({ amb, ana, bia, ver }) => {
      await amb.db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (?, ?, 1)', [bia.id, ana.id]);
      await amb.db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) VALUES (?, 'seguidor', ?, ?)", [ana.id, bia.id, amb.relogio.agora]);
      const h = await ver();
      assert.deepEqual([h.seguidores, h.naoLidas], [[], 0]);
    }, { seguirNoAr: false }));
});

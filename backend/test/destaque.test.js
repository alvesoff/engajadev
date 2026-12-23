import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA, HORA, QUINTA_MEIO_DIA } from './ajuda.js';

const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const destaque = async (c) => (await c.get('/api/posts/destaque')).body.destaque;

describe('Post Destaque da tela principal (GET /api/posts/destaque)', () => {
  test('sem posts, ou sem nenhuma curtida e nenhum comentário na semana, não há destaque', async () => {
    const amb = await criarAmbiente();
    try {
      const visita = amb.cliente();
      const r = await visita.get('/api/posts/destaque');
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { destaque: null, destaques: [] });
      await amb.postar(await amb.pessoa('ana'));
      assert.equal(await destaque(visita), null);
    } finally {
      await amb.fechar();
    }
  });

  test('é o post da semana com mais curtidas + comentários; empate vai para mais comentários e depois para o mais antigo', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const caio = await amb.pessoa('caio');
      const p1 = await amb.postar(ana, { titulo: 'Só curtidas' });
      const p2 = await amb.postar(bia, { titulo: 'Curtida e comentário' });
      const p3 = await amb.postar(caio, { titulo: 'Uma curtida' });
      await bia.post(`/api/posts/${p1}/curtida`);
      await caio.post(`/api/posts/${p1}/curtida`);
      await ana.post(`/api/posts/${p3}/curtida`);
      let d = await destaque(amb.cliente());
      assert.equal(d.id, p1);
      assert.equal(d.motivo, 'semana');
      assert.equal(d.curtidas, 2);
      // empate em 2: o de mais comentários passa na frente
      await ana.post(`/api/posts/${p2}/curtida`);
      await caio.post(`/api/posts/${p2}/comentarios`, { texto: COMENTARIO });
      d = await destaque(amb.cliente());
      assert.equal(d.titulo, 'Curtida e comentário');
      // o destaque vale até o fim da semana do Placar (segunda, 00:00 em Brasília = 03:00 UTC)
      assert.equal(d.destaqueAte, Date.UTC(2026, 10, 23, 3, 0, 0));
      // quem está conectado vê se já curtiu
      assert.equal((await destaque(ana)).curtiu, true);
      assert.equal((await destaque(bia)).curtiu, false);
      // empate total (mesmas curtidas e comentários): fica o publicado primeiro
      await bia.post(`/api/posts/${p3}/comentarios`, { texto: COMENTARIO });
      assert.equal((await destaque(amb.cliente())).id, p2);
    } finally {
      await amb.fechar();
    }
  });

  test('curtida e comentário do próprio autor não escolhem nem desempatam, mas aparecem na contagem', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const caio = await amb.pessoa('caio');
      const pAna = await amb.postar(ana);
      const pBia = await amb.postar(bia);
      // só o próprio autor: sem destaque
      await ana.post(`/api/posts/${pAna}/curtida`);
      for (let i = 0; i < 3; i++) await ana.post(`/api/posts/${pAna}/comentarios`, { texto: COMENTARIO });
      assert.equal(await destaque(amb.cliente()), null);
      // uma curtida de outra pessoa vale mais que as 4 ações da própria autora
      await caio.post(`/api/posts/${pBia}/curtida`);
      assert.equal((await destaque(amb.cliente())).id, pBia);
      // empate em 1 curtida de fora: os comentários da autora não desempatam, e fica o publicado primeiro
      await caio.post(`/api/posts/${pAna}/curtida`);
      let d = await destaque(amb.cliente());
      assert.equal(d.id, pAna);
      // a contagem mostrada é a real
      assert.equal(d.curtidas, 2);
      assert.equal(d.comentarios, 3);
      // empate em 2: o comentário de outra pessoa passa na frente dos comentários da própria autora
      await bia.post(`/api/posts/${pAna}/curtida`);
      await caio.post(`/api/posts/${pBia}/comentarios`, { texto: COMENTARIO });
      assert.equal((await destaque(amb.cliente())).id, pBia);
      // curtida da autora que foi desfeita não desconta a de ninguém
      await bia.post(`/api/posts/${pBia}/curtida`);
      await bia.del(`/api/posts/${pBia}/curtida`);
      d = await destaque(amb.cliente());
      assert.equal(d.id, pBia);
      assert.equal(d.curtidas, 1);
    } finally {
      await amb.fechar();
    }
  });

  test('só conta post publicado nesta semana: a semana zera na segunda', async () => {
    const amb = await criarAmbiente({ inicio: QUINTA_MEIO_DIA - 7 * DIA });
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const antigo = await amb.postar(ana, { titulo: 'Da semana passada' });
      await bia.post(`/api/posts/${antigo}/curtida`);
      await bia.post(`/api/posts/${antigo}/comentarios`, { texto: COMENTARIO });
      assert.equal((await destaque(amb.cliente())).id, antigo);
      amb.relogio.avancar(7 * DIA);
      assert.equal(await destaque(amb.cliente()), null);
      const novo = await amb.postar(bia, { titulo: 'Desta semana' });
      await ana.post(`/api/posts/${novo}/curtida`);
      assert.equal((await destaque(amb.cliente())).id, novo);
    } finally {
      await amb.fechar();
    }
  });

  test('post removido e post de conta excluída saem do destaque', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const caio = await amb.pessoa('caio');
      const pAna = await amb.postar(ana);
      const pBia = await amb.postar(bia);
      const pCaio = await amb.postar(caio);
      await bia.post(`/api/posts/${pAna}/curtida`);
      await caio.post(`/api/posts/${pAna}/curtida`);
      await bia.post(`/api/posts/${pAna}/comentarios`, { texto: COMENTARIO });
      await ana.post(`/api/posts/${pBia}/curtida`);
      await caio.post(`/api/posts/${pBia}/curtida`);
      await ana.post(`/api/posts/${pCaio}/curtida`);
      assert.equal((await destaque(amb.cliente())).id, pAna);
      assert.equal((await ana.del(`/api/posts/${pAna}`)).status, 200);
      assert.equal((await destaque(amb.cliente())).id, pBia);
      await amb.db.run('UPDATE usuarios SET excluido_em = ? WHERE id = ?', [amb.relogio.agora, bia.id]);
      assert.equal((await destaque(amb.cliente())).id, pCaio);
    } finally {
      await amb.fechar();
    }
  });

  test('o prêmio "Post em destaque" vale mais que o post da semana, até o prazo acabar', async () => {
    const ADMIN = 'chefe@exemplo.com';
    const amb = await criarAmbiente({ admins: [ADMIN], regras: { limites: { comentariosPontuadosPorPost: 0 } } });
    try {
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const popular = await amb.postar(bia, { titulo: 'Popular da semana' });
      for (let i = 0; i < 3; i++) await ana.post(`/api/posts/${popular}/comentarios`, { texto: COMENTARIO });
      const doPremio = await amb.postar(ana, { titulo: 'Destaque comprado' });
      assert.equal((await destaque(amb.cliente())).titulo, 'Popular da semana');

      const premio = (await chefe.post('/api/admin/premios', { nome: 'Post em destaque', custo: 5, tipo: 'destaque', diasDestaque: 1 })).body;
      assert.equal((await ana.post(`/api/premios/${premio.id}/resgatar`, { postId: doPremio })).status, 201);
      const d = await destaque(amb.cliente());
      assert.equal(d.titulo, 'Destaque comprado');
      assert.equal(d.motivo, 'premio');
      assert.equal(d.destaqueAte, amb.relogio.agora + DIA);

      amb.relogio.avancar(DIA - HORA);
      assert.equal((await destaque(amb.cliente())).motivo, 'premio');
      amb.relogio.avancar(HORA);
      const depois = await destaque(amb.cliente());
      assert.equal(depois.titulo, 'Popular da semana');
      assert.equal(depois.motivo, 'semana');
    } finally {
      await amb.fechar();
    }
  });

  test('comprado e da semana valem juntos: a lista traz os dois, o comprado primeiro, sem repetir post', async () => {
    const ADMIN = 'chefe@exemplo.com';
    const amb = await criarAmbiente({ admins: [ADMIN], regras: { limites: { comentariosPontuadosPorPost: 0 } } });
    const lista = async (c = amb.cliente()) => {
      const { destaque: principal, destaques } = (await c.get('/api/posts/destaque')).body;
      assert.deepEqual(principal, destaques[0] ?? null, 'o principal é o primeiro da lista');
      return destaques.map((d) => `${d.titulo} · ${d.motivo}`);
    };
    try {
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const popular = await amb.postar(bia, { titulo: 'Popular' });
      for (let i = 0; i < 3; i++) await ana.post(`/api/posts/${popular}/comentarios`, { texto: COMENTARIO });
      const daAna = await amb.postar(ana, { titulo: 'Da Ana' });
      const outroDaAna = await amb.postar(ana, { titulo: 'Outro da Ana' });
      await bia.post(`/api/posts/${daAna}/curtida`);
      assert.deepEqual(await lista(), ['Popular · semana']);

      const premio = async (dias) => (await chefe.post('/api/admin/premios', { nome: `Destaque ${dias}`, custo: 1, tipo: 'destaque', diasDestaque: dias })).body.id;
      const comprar = async (pessoa, premioId, postId) => assert.equal((await pessoa.post(`/api/premios/${premioId}/resgatar`, { postId })).status, 201);
      const [umDia, doisDias] = [await premio(1), await premio(2)];
      await comprar(ana, umDia, daAna);
      assert.deepEqual(await lista(), ['Da Ana · premio', 'Popular · semana']);
      // vários comprados: o que vence por último vem primeiro
      await comprar(ana, doisDias, outroDaAna);
      assert.deepEqual(await lista(), ['Outro da Ana · premio', 'Da Ana · premio', 'Popular · semana']);
      // quem está conectado vê o que já curtiu em cada um
      assert.deepEqual((await bia.get('/api/posts/destaque')).body.destaques.map((d) => d.curtiu), [false, true, false]);

      // o prazo de um acaba: só ele sai
      amb.relogio.avancar(DIA);
      assert.deepEqual(await lista(), ['Outro da Ana · premio', 'Popular · semana']);
      // o da semana também comprado: uma vez só, como prêmio
      await comprar(bia, doisDias, popular);
      assert.deepEqual(await lista(), ['Popular · premio', 'Outro da Ana · premio']);
      // removido sai da lista, e o da semana passa a ser o seguinte
      assert.equal((await bia.del(`/api/posts/${popular}`)).status, 200);
      assert.deepEqual(await lista(), ['Outro da Ana · premio', 'Da Ana · semana']);
    } finally {
      await amb.fechar();
    }
  });
});

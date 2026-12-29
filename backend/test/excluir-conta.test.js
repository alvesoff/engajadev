import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, MIN } from './ajuda.js';
import { createHash } from 'node:crypto';
import { chaveDosResumos, lerListaDeAdmins, sincronizarAdmins } from '../src/admins.js';

const SENHA = 'senha-forte-123';
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const excluir = (c, senha = SENHA, o) => c.del('/api/conta', { cru: JSON.stringify({ senha }), ...o });

/** Ana (vai excluir a conta) e Bia: posts, curtidas, comentário, um prêmio pendente e uma sessão em outro aparelho. */
async function montar(opcoes) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], ...opcoes });
  const chefe = await amb.pessoa('chefe');
  const ana = await amb.pessoa('ana');
  const bia = await amb.pessoa('bia');
  const postAna = await amb.postar(ana);
  const postBia = await amb.postar(bia);
  assert.equal((await bia.post(`/api/posts/${postAna}/curtida`)).status, 200);
  assert.equal((await ana.post(`/api/posts/${postBia}/curtida`)).status, 200);
  assert.equal((await ana.post(`/api/posts/${postBia}/comentarios`, { texto: COMENTARIO })).status, 201);
  const notebook = amb.cliente();
  assert.equal((await notebook.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA })).status, 200);
  return { amb, chefe, ana, bia, postAna, postBia, notebook };
}

describe('excluir a própria conta (DELETE /api/conta)', () => {
  test('exige login e a senha; sem senha ou com senha errada nada muda', async () => {
    const m = await montar();
    try {
      assert.equal((await excluir(m.amb.cliente())).status, 401);
      const sem = await m.ana.del('/api/conta');
      assert.equal(sem.status, 400);
      assert.equal(sem.body.campo, 'senha');
      const errada = await excluir(m.ana, 'senha-errada-999');
      assert.equal(errada.status, 400);
      assert.equal(errada.body.campo, 'senha');
      assert.equal((await m.ana.get('/api/auth/eu')).status, 200);
      assert.equal((await m.amb.db.get('SELECT excluido_em FROM usuarios WHERE id = ?', [m.ana.id])).excluido_em, null);
    } finally {
      await m.amb.fechar();
    }
  });

  test('apaga os dados pessoais, derruba todas as sessões e limpa o cookie', async () => {
    const m = await montar();
    try {
      const r = await excluir(m.ana);
      assert.equal(r.status, 204);
      assert.match(r.setCookie, /Max-Age=0/);
      assert.equal((await m.ana.get('/api/auth/eu')).status, 401);
      assert.equal((await m.notebook.get('/api/auth/eu')).status, 401);
      const u = await m.amb.db.get('SELECT * FROM usuarios WHERE id = ?', [m.ana.id]);
      assert.equal(u.nome, 'Conta excluída');
      assert.equal(u.usuario, `excluida-${m.ana.id}`);
      assert.match(u.email, new RegExp(`^excluida-${m.ana.id}-[0-9a-f-]{36}@excluida\\.invalid$`));
      assert.equal(u.bio, '');
      assert.equal(u.senha_hash, '!');
      assert.equal(u.termos_versao, null);
      assert.ok(u.excluido_em);
      for (const t of ['sessoes', 'tokens_conta', 'curtidas', 'comentarios', 'lancamentos', 'resgates', 'placar_geral']) {
        const { n } = await m.amb.db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE usuario_id = ?`, [m.ana.id]);
        assert.equal(n, 0, t);
      }
      // não dá para entrar de novo, nem pelo e-mail antigo, nem pelo e-mail anônimo
      assert.equal((await m.amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA })).status, 401);
      assert.equal((await m.amb.cliente().post('/api/auth/entrar', { email: u.email, senha: SENHA })).status, 401);
      // o perfil some e o @usuário antigo fica livre para outra pessoa
      assert.equal((await m.bia.get('/api/usuarios/ana')).status, 404);
      assert.equal((await m.amb.cliente().post('/api/auth/cadastro', { nome: 'Outra Ana', usuario: 'ana', email: 'ana@exemplo.com', senha: SENHA, aceitouTermos: true })).status, 201);
    } finally {
      await m.amb.fechar();
    }
  });

  test('posts saem do ar sem título e o link continua bloqueado; os pontos dos outros ficam', async () => {
    const m = await montar();
    try {
      const antesBia = await m.amb.pontosDe(m.bia.id);
      assert.ok(antesBia.criador > 0 || antesBia.engajador > 0);
      assert.equal((await excluir(m.ana)).status, 204);
      const p = await m.amb.db.get('SELECT * FROM posts WHERE id = ?', [m.postAna]);
      assert.equal(p.titulo, 'Post removido');
      assert.equal(p.descricao, '');
      assert.ok(p.removido_em);
      assert.equal(p.removido_motivo, 'autor');
      assert.equal((await m.bia.get(`/api/posts/${m.postAna}`)).status, 404);
      // repostar o mesmo link não é permitido
      const repost = await m.bia.post('/api/posts', { url: p.url, titulo: 'Mesmo link de novo' });
      assert.equal(repost.status, 409);
      // pontos da Bia (da curtida dela no post da Ana, do comentário e curtida da Ana no post dela) continuam
      assert.deepEqual(await m.amb.pontosDe(m.bia.id), antesBia);
      // a conta da Bia e os dados dela seguem normais
      assert.equal((await m.bia.get('/api/auth/eu')).status, 200);
      assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM comentarios')).n, 0);
    } finally {
      await m.amb.fechar();
    }
  });

  test('os pontos saem do placar geral e da carteira, e o prêmio pendente é cancelado com o estoque de volta', async () => {
    const m = await montar();
    try {
      const { id: premio } = await m.amb.db.get(
        `INSERT INTO premios (nome, descricao, custo, estoque, tipo, criado_em) VALUES ('Brinde', '', 1, 3, 'brinde', 0) RETURNING id`,
      );
      assert.ok((await m.amb.pontosDe(m.ana.id)).criador + (await m.amb.pontosDe(m.ana.id)).engajador > 0);
      assert.equal((await m.ana.post(`/api/premios/${premio}/resgatar`)).status, 201);
      assert.equal((await m.amb.db.get('SELECT estoque FROM premios WHERE id = ?', [premio])).estoque, 2);
      const rank = (await m.bia.get('/api/rankings?periodo=semana&tipo=engajador')).body;
      assert.ok(JSON.stringify(rank).includes('"usuario":"ana"'));
      assert.equal((await excluir(m.ana)).status, 204);
      assert.equal((await m.amb.db.get('SELECT estoque FROM premios WHERE id = ?', [premio])).estoque, 3);
      assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM resgates')).n, 0);
      const depois = JSON.stringify((await m.bia.get('/api/rankings?periodo=semana&tipo=criador')).body) + JSON.stringify((await m.bia.get('/api/rankings?periodo=semana&tipo=engajador')).body);
      assert.ok(!depois.includes('"usuario":"ana"'));
      assert.ok(!depois.includes('excluida'));
    } finally {
      await m.amb.fechar();
    }
  });

  test('admin pode excluir a própria conta e perde o acesso de admin (havendo outro admin)', async () => {
    const m = await montar({ admins: ['chefe@exemplo.com', 'ana@exemplo.com'] });
    try {
      assert.equal((await m.chefe.get('/api/admin/premios')).status, 200);
      assert.equal((await excluir(m.chefe)).status, 204);
      assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos WHERE usuario_id = ?', [m.chefe.id])).n, 0);
      assert.equal((await m.chefe.get('/api/admin/premios')).status, 401);
    } finally {
      await m.amb.fechar();
    }
  });

  test('o e-mail de quem excluiu a conta sai de admin_emails_vistos, e uma conta nova com ele não conta como a antiga', async () => {
    const admins = ['chefe@exemplo.com', 'ana@exemplo.com'];
    const m = await montar({ admins });
    try {
      const { ctx } = m.amb.app.locals;
      const vistos = () => m.amb.db.all('SELECT email, visto_em FROM admin_emails_vistos');
      assert.equal((await m.ana.get('/api/auth/eu')).body.admin, true);
      assert.equal((await excluir(m.ana)).status, 204);
      const semAna = async () => {
        const guardados = (await vistos()).map((v) => v.email);
        assert.ok(!guardados.some((e) => e.includes('ana')), 'o e-mail não fica no banco');
        // Nem um resumo que qualquer um consiga refazer testando endereços.
        assert.ok(!guardados.some((e) => e.includes(createHash('sha256').update('ana@exemplo.com').digest('hex'))));
        assert.equal(guardados.length, 2);
      };
      await semAna();
      // Outra pessoa cadastra o e-mail (o cadastro não confirma o endereço) com a lista ainda igual: nenhum Deploy a torna admin.
      m.amb.relogio.avancar(MIN);
      const outra = m.amb.cliente();
      assert.equal((await outra.post('/api/auth/cadastro', { nome: 'Outra', usuario: 'ana', email: 'ana@exemplo.com', senha: SENHA, aceitouTermos: true })).status, 201);
      for (let i = 0; i < 2; i++) {
        m.amb.relogio.avancar(MIN);
        assert.deepEqual(await ctx.sincronizarAdmins(), ['item 2 (a conta foi criada depois de o e-mail entrar na lista)']);
        assert.equal((await outra.get('/api/auth/eu')).body.admin, false);
        await semAna();
      }
      // O resumo depende do segredo do servidor.
      assert.notDeepEqual(chaveDosResumos('um segredo'), chaveDosResumos('outro segredo'));
      // Saiu da lista: nada dela fica guardado.
      await sincronizarAdmins(m.amb.db, lerListaDeAdmins(['chefe@exemplo.com=@chefe']), m.amb.relogio.agora, ctx.chaveDosResumos);
      assert.deepEqual((await vistos()).map((v) => v.email), ['chefe@exemplo.com']);
    } finally {
      await m.amb.fechar();
    }
  });

  test('a outra pessoa admin saiu da lista (trocou de e-mail): quem ficou é a única, e não exclui a conta', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com', 'dona@exemplo.com'] });
    try {
      const [chefe, dona] = [await amb.pessoa('chefe'), await amb.pessoa('dona')];
      await amb.db.run("UPDATE usuarios SET email = 'dona.nova@exemplo.com' WHERE id = ?", [dona.id]);
      assert.equal((await dona.get('/api/auth/eu')).body.admin, false);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 2, 'a concessão dela só sai no próximo Deploy');
      const r = await excluir(chefe);
      assert.equal(r.status, 409);
      assert.match(r.body.erro, /única pessoa admin/);
      assert.equal((await chefe.get('/api/auth/eu')).body.admin, true);
      // Quem já não administra sai normalmente.
      assert.equal((await excluir(dona)).status, 204);
    } finally {
      await amb.fechar();
    }
  });

  test('o único admin não exclui a conta: 409 com mensagem clara e nada muda', async () => {
    const m = await montar();
    try {
      const r = await excluir(m.chefe);
      assert.equal(r.status, 409);
      assert.match(JSON.stringify(r.body), /única pessoa admin/);
      assert.equal((await m.chefe.get('/api/admin/premios')).status, 200);
      assert.equal((await m.amb.db.get('SELECT excluido_em FROM usuarios WHERE id = ?', [m.chefe.id])).excluido_em, null);
      assert.equal((await m.amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 1);
      // Quem não é admin segue podendo excluir.
      assert.equal((await excluir(m.ana)).status, 204);
    } finally {
      await m.amb.fechar();
    }
  });

  test('esqueci a senha no e-mail antigo não manda nada; o aviso de exclusão vai ao e-mail antigo', async () => {
    const m = await montar();
    try {
      assert.equal((await excluir(m.ana)).status, 204);
      const e = (await m.amb.emails()).filter((x) => x.para === 'ana@exemplo.com');
      assert.equal(e.length, 1);
      assert.match(e[0].assunto, /excluída/);
      assert.ok(!e[0].texto.includes('senha-forte'));
      const antes = (await m.amb.emails()).length;
      await m.amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      assert.equal((await m.amb.emails()).length, antes);
    } finally {
      await m.amb.fechar();
    }
  });

  test('limite de tentativas: errar a senha demais bloqueia (429) até a janela passar, e a senha certa não escapa do bloqueio', async () => {
    const m = await montar({ limites: { exclusao: { tentativas: 3 } } });
    try {
      for (let i = 0; i < 3; i++) assert.equal((await excluir(m.ana, 'errada-errada-1')).status, 400);
      const bloq = await excluir(m.ana);
      assert.equal(bloq.status, 429);
      assert.ok(Number(bloq.headers.get('retry-after')) > 0);
      assert.equal((await m.ana.get('/api/auth/eu')).status, 200);
      m.amb.relogio.avancar(16 * MIN);
      assert.equal((await excluir(m.ana)).status, 204);
    } finally {
      await m.amb.fechar();
    }
  });

  test('CSRF: pedido vindo de outro site é bloqueado e a conta continua', async () => {
    const m = await montar();
    try {
      for (const site of ['cross-site', 'same-site']) {
        const r = await excluir(m.ana, SENHA, { cabecalhos: { 'sec-fetch-site': site } });
        assert.equal(r.status, 403);
      }
      assert.equal((await m.ana.get('/api/auth/eu')).status, 200);
      assert.equal((await excluir(m.ana, SENHA, { cabecalhos: { 'sec-fetch-site': 'same-origin' } })).status, 204);
    } finally {
      await m.amb.fechar();
    }
  });
});

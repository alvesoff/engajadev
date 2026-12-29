// Excluir a conta e trocar a senha valem mesmo com outros pedidos em andamento: o que foi conferido antes é conferido de novo
// com a pessoa travada, na hora de gravar. Cada teste para um pedido logo depois da leitura dele e deixa o outro terminar.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import './senha-de-verdade.js';
import { criarAmbiente } from './ajuda.js';

const SENHA = 'senha-forte-123';
const NOVA = 'senha-nova-789';
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const excluir = (c) => c.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) });

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente({ seguirNoAr: true, ...opcoes });
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}

/** Faz `pedido` parar logo depois da 1ª leitura que tem `trecho`, roda `acao` inteira e deixa o pedido seguir. */
async function noMeio(db, trecho, pedido, acao) {
  const { get } = db;
  let parou = null;
  db.get = async (sql, params) => {
    const r = await get(sql, params);
    if (!parou && sql.includes(trecho)) {
      db.get = get;
      parou = acao();
      await parou;
    }
    return r;
  };
  try {
    const r = await pedido();
    await parou; // o envio de e-mail anda depois da resposta
    return r;
  } finally {
    db.get = get;
    assert.ok(parou, `nenhuma leitura com "${trecho}"`);
  }
}
const SESSAO = 'FROM sessoes s JOIN usuarios u';
const LOGIN = 'SELECT * FROM usuarios WHERE lower(email)';

async function linkDeSenha(amb, email) {
  const antes = (await amb.emails()).length;
  assert.equal((await amb.cliente().post('/api/auth/esqueci-senha', { email })).status, 200);
  const msg = (await amb.emails()).slice(antes).find((m) => m.texto.includes('#token='));
  return new URLSearchParams(new URL(msg.texto.match(/https:\/\/\S+/)[0]).hash.slice(1)).get('token');
}

describe('excluir a conta', () => {
  test('funciona mesmo que alguém já use os nomes parecidos com os de conta excluída', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const outra = await amb.pessoa(`excluida_${ana.id}`, { email: `excluida-${ana.id}@excluida.invalid` });
      assert.equal((await excluir(ana)).status, 204);
      assert.equal((await amb.cliente().get('/api/usuarios/ana')).status, 404);
      assert.equal((await outra.get('/api/auth/eu')).status, 200);
      const { usuario } = await amb.db.get('SELECT usuario FROM usuarios WHERE id = ?', [ana.id]);
      // O nome que fica é um que o cadastro recusa: ninguém consegue reservar o de outra conta.
      const r = await amb.cliente().post('/api/auth/cadastro', { nome: 'Alguém', usuario, email: 'alguem@exemplo.com', senha: SENHA, aceitouTermos: true });
      assert.equal(r.status, 400);
      assert.equal(r.body.campo, 'usuario');
    });
  });

  test('pedido que estava em andamento não grava nada na conta excluída', async () => {
    await comAmbiente({}, async (amb) => {
      const bia = await amb.pessoa('bia');
      const postBia = await amb.postar(bia);
      const pedidos = {
        perfil: (c) => c.put('/api/auth/perfil', { nome: 'Voltou', bio: 'Voltou também' }),
        comentario: (c) => c.post(`/api/posts/${postBia}/comentarios`, { texto: COMENTARIO }),
        curtida: (c) => c.post(`/api/posts/${postBia}/curtida`),
        post: (c) => c.post('/api/posts', { url: 'https://dev.to/teste/tarde-demais', titulo: 'Tarde demais' }),
        denuncia: (c) => c.post(`/api/posts/${postBia}/denuncias`, { motivo: 'spam' }),
        seguir: (c) => c.post('/api/usuarios/bia/seguir'),
        email: (c) => c.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' }),
        excluir,
      };
      for (const [nome, pedido] of Object.entries(pedidos)) {
        const c = await amb.pessoa(`p_${nome}`);
        const outroAparelho = amb.cliente();
        outroAparelho.cookie = c.cookie;
        const r = await noMeio(amb.db, SESSAO, () => pedido(c), async () => assert.equal((await excluir(outroAparelho)).status, 204));
        assert.equal(r.status, 401, `${nome}: ${r.texto}`);
        const u = await amb.db.get('SELECT nome, bio FROM usuarios WHERE id = ?', [c.id]);
        assert.deepEqual(u, { nome: 'Conta excluída', bio: '' }, nome);
        for (const t of ['comentarios', 'curtidas', 'posts', 'denuncias', 'tokens_conta', 'sessoes', 'lancamentos', 'seguir_numeros']) {
          const { n } = await amb.db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE usuario_id = ?`, [c.id]);
          assert.equal(n, 0, `${nome} deixou linha em ${t}`);
        }
      }
    });
  });

  test('entrar no meio da exclusão não deixa sessão, e o link de senha não é gravado', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const r = await noMeio(amb.db, LOGIN, () => amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA }), () => excluir(ana));
      assert.equal(r.status, 401);
      assert.equal(r.setCookie, null);
      const bia = await amb.pessoa('bia');
      await noMeio(
        amb.db,
        'SELECT id, nome, email FROM usuarios',
        async () => {
          await amb.cliente().post('/api/auth/esqueci-senha', { email: 'bia@exemplo.com' });
          await new Promise((ok) => setTimeout(ok, 50)); // a leitura acontece logo depois da resposta
        },
        () => excluir(bia),
      );
      await amb.emails();
      for (const t of ['sessoes', 'tokens_conta']) assert.equal((await amb.db.get(`SELECT COUNT(*) AS n FROM ${t}`)).n, 0, t);
      assert.ok(!(await amb.emails()).some((m) => m.texto.includes('/redefinir-senha#')));
    });
  });
});

describe('trocar a senha expulsa quem entrou com a antiga', () => {
  test('entrar com a senha antiga enquanto ela é redefinida pelo link não abre sessão', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const token = await linkDeSenha(amb, 'ana@exemplo.com');
      const outro = amb.cliente();
      const r = await noMeio(
        amb.db,
        LOGIN,
        () => outro.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA }),
        async () => assert.equal((await amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: NOVA })).status, 200),
      );
      assert.equal(r.status, 401);
      assert.equal(r.setCookie, null);
      assert.equal((await outro.get('/api/auth/eu')).status, 401);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM sessoes')).n, 0);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: NOVA })).status, 200);
    });
  });

  test('entrar com a senha antiga enquanto ela é trocada em Minha conta não abre sessão', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const r = await noMeio(
        amb.db,
        LOGIN,
        () => amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA }),
        async () => assert.equal((await ana.put('/api/auth/senha', { senhaAtual: SENHA, senhaNova: NOVA })).status, 200),
      );
      assert.equal(r.status, 401);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM sessoes')).n, 1);
      assert.equal((await ana.get('/api/auth/eu')).status, 200);
    });
  });

  test('troca de senha que já não tem sessão não vence a senha criada pelo link', async () => {
    await comAmbiente({}, async (amb) => {
      const outro = await amb.pessoa('ana');
      const token = await linkDeSenha(amb, 'ana@exemplo.com');
      const r = await noMeio(
        amb.db,
        SESSAO,
        () => outro.put('/api/auth/senha', { senhaAtual: SENHA, senhaNova: 'senha-do-outro-1' }),
        async () => assert.equal((await amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: NOVA })).status, 200),
      );
      assert.equal(r.status, 401);
      const entrar = (senha) => amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha });
      assert.equal((await entrar('senha-do-outro-1')).status, 401);
      assert.equal((await entrar(NOVA)).status, 200);
    });
  });

  test('ao trocar a senha a sessão deste aparelho é outra: o cookie de antes não vale mais', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const copia = amb.cliente();
      copia.cookie = ana.cookie;
      const notebook = amb.cliente();
      await notebook.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA });
      const r = await ana.put('/api/auth/senha', { senhaAtual: SENHA, senhaNova: NOVA });
      assert.deepEqual(r.body, { ok: true, outrasSessoesEncerradas: 1 });
      assert.equal((await ana.get('/api/auth/eu')).status, 200);
      assert.equal((await copia.get('/api/auth/eu')).status, 401);
      assert.equal((await notebook.get('/api/auth/eu')).status, 401);
      // Senha atual errada não mexe na sessão.
      const errada = await ana.put('/api/auth/senha', { senhaAtual: 'errada-errada', senhaNova: 'outra-senha-1' });
      assert.equal(errada.status, 400);
      assert.equal(errada.setCookie, null);
      assert.equal((await ana.get('/api/auth/eu')).status, 200);
    });
  });
});

test('pedido de uma tela de outra conta (X-Conta) é recusado e não grava nada; da própria conta, ou sem o cabeçalho, vale', async () => {
  await comAmbiente({ admins: ['bia@exemplo.com'] }, async (amb) => {
    const { db } = amb;
    const [ana, bia, caio] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
    const post = await amb.postar(caio);
    const { body: { comentario } } = await caio.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
    const { body: premio } = await bia.post('/api/admin/premios', { nome: 'Caneca', descricao: '', custo: 1, estoque: 5, tipo: 'brinde' });
    const premioId = premio.id ?? premio.premio.id;
    const tabelas = ['posts', 'comentarios', 'curtidas', 'denuncias', 'denuncias_comentarios', 'resgates', 'premios', 'lancamentos', 'sessoes', 'usuarios'];
    const foto = async () => Object.fromEntries(await Promise.all(tabelas.map(async (t) => [t, JSON.stringify(await db.all(`SELECT * FROM ${t} ORDER BY 1`))])));
    const antes = await foto();
    // a sessão já é da Bia; a tela ainda é da Ana
    const daAna = { cabecalhos: { 'x-conta': String(ana.id) } };
    const pedidos = [
      ['post', `/api/posts/${post}/comentarios`, { texto: COMENTARIO }],
      ['post', `/api/posts/${post}/curtida`, {}],
      ['post', '/api/posts', { url: 'https://dev.to/t/outra-conta', titulo: 'Outra conta' }],
      ['post', `/api/posts/${post}/denuncias`, { motivo: 'spam' }],
      ['post', `/api/posts/${post}/comentarios/${comentario.id}/denuncias`, { motivo: 'spam' }],
      ['post', `/api/premios/${premioId}/resgatar`, { custo: 1, chave: 'chave-da-tela-da-ana' }],
      ['put', '/api/auth/perfil', { nome: 'Ana', bio: 'bio da Ana' }],
      ['put', '/api/auth/senha', { senhaAtual: SENHA, senhaNova: NOVA }],
      ['post', '/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'ana2@exemplo.com' }],
      ['post', '/api/auth/sair-dos-outros', {}],
      ['post', '/api/admin/premios', { nome: 'Adesivo', descricao: '', custo: 1, estoque: 5, tipo: 'brinde' }],
      ['put', `/api/admin/premios/${premioId}`, { custo: 9 }],
      ['put', '/api/admin/regras', { 'pontos.curtir': 7 }],
    ];
    for (const [metodo, caminho, corpo] of pedidos) {
      const r = await bia[metodo](caminho, corpo, daAna);
      assert.equal(r.status, 409, `${metodo} ${caminho}: ${r.texto}`);
      assert.equal(r.body.outraConta, true, caminho);
    }
    for (const caminho of [`/api/posts/${post}`, '/api/conta']) assert.equal((await bia.del(caminho, { ...daAna, cru: JSON.stringify({ senha: SENHA }) })).status, 409, caminho);
    assert.deepEqual(await foto(), antes);

    assert.equal((await bia.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO }, { cabecalhos: { 'x-conta': String(bia.id) } })).status, 201);
    assert.equal((await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO })).status, 201);
    assert.equal((await amb.cliente().post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO }, daAna)).status, 401);
  });
});

test('entrada malformada é recusada com 400 (ou lida como o valor mais próximo), nunca 500', async () => {
  await comAmbiente({}, async (amb) => {
    const ana = await amb.pessoa('ana');
    for (const c of ['/api/posts?limite=1.5', '/api/carteira?limite=1.5', '/api/posts?limite=0.2', '/api/posts?limite=-3']) assert.equal((await ana.get(c)).status, 200, c);
    for (const c of ['/api/usuarios/%00', '/api/posts/%00', '/api/posts?antes=%00']) assert.ok([400, 404].includes((await ana.get(c)).status), c);
    const nulo = 'a\u0000b';
    assert.equal((await amb.cliente().post('/api/auth/entrar', { email: `${nulo}@exemplo.com`, senha: SENHA })).status, 400);
    assert.equal((await ana.put('/api/auth/perfil', { nome: nulo, bio: '' })).status, 400);
    assert.equal((await ana.post('/api/posts', { url: 'https://dev.to/t/nulo', titulo: `Título ${nulo}` })).status, 400);
    // Corpo com listas dentro de listas: nada do site passa de poucos níveis.
    for (const n of [50, 5000]) {
      const fundo = await amb.cliente().post('/api/auth/entrar', undefined, { cru: '['.repeat(n) + ']'.repeat(n) });
      assert.equal(fundo.status, 400, `${n} níveis`);
      const objeto = await ana.post('/api/posts', undefined, { cru: '{"a":'.repeat(n / 5) + '1' + '}'.repeat(n / 5) });
      assert.equal(objeto.status, 400, `${n / 5} níveis de objeto`);
    }
    // Falar do caractere nulo num texto continua podendo.
    assert.equal((await ana.put('/api/auth/perfil', { nome: 'Ana', bio: 'Escrevo sobre \\u0000 e %00' })).status, 200);
  });
});

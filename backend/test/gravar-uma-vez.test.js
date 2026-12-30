// Cada botão que grava, com dois pedidos iguais ao mesmo tempo (clique duplo) e com o pedido repetido depois de a resposta se
// perder: grava uma vez só. O de Comentar está em comentar-uma-vez.test.js.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';

const SENHA = 'senha-forte-123';
const tokenDo = (msg) => new URLSearchParams(new URL(msg.texto.match(/https:\/\/\S+/)[0]).hash.slice(1)).get('token');

describe('cada botão grava uma vez só', () => {
  let amb, chefe, ana, bia, n = 0;
  before(async () => {
    amb = await criarAmbiente({ admins: ['chefe@exemplo.com'] });
    chefe = await amb.pessoa('chefe');
    ana = await amb.pessoa('ana');
    bia = await amb.pessoa('bia');
  });
  after(() => amb.fechar());
  const nova = () => amb.pessoa(`gente${(n += 1)}`);
  const contar = async (tabela, onde, valores) => (await amb.db.get(`SELECT COUNT(*)::int AS n FROM ${tabela} WHERE ${onde}`, valores)).n;
  /** O pedido duas vezes ao mesmo tempo e mais uma depois. Devolve o status das duas juntas, em ordem, e o da última. */
  const tresVezes = async (pedir) => {
    const juntas = await Promise.all([pedir(), pedir()]);
    const depois = await pedir();
    for (const r of [...juntas, depois]) assert.ok(r.status < 500, r.texto);
    return { juntas: juntas.map((r) => r.status).sort(), depois: depois.status, respostas: [...juntas, depois] };
  };

  test('curtir: uma curtida, um ponto e um aviso', async () => {
    const id = await amb.postar(ana);
    const { juntas, depois, respostas } = await tresVezes(() => bia.post(`/api/posts/${id}/curtida`));
    assert.deepEqual([juntas, depois], [[200, 200], 200]);
    assert.equal(respostas.at(-1).body.post.curtidas, 1);
    await amb.avisos();
    assert.equal(await contar('curtidas', 'post_id = ? AND ativa = 1', [id]), 1);
    assert.equal(await contar('lancamentos', "post_id = ? AND ref_tipo = 'curtida' AND usuario_id = ?", [id, bia.id]), 1);
    assert.equal(await contar('notificacoes', "post_id = ? AND tipo = 'curtida'", [id]), 1);
    // e desfazer também: duas vezes, os pontos saem uma vez
    assert.deepEqual((await tresVezes(() => bia.del(`/api/posts/${id}/curtida`))).juntas, [200, 200]);
    assert.equal(await contar('curtidas', 'post_id = ? AND ativa = 1', [id]), 0);
    assert.equal(await contar('lancamentos', "post_id = ? AND ref_tipo = 'curtida'", [id]), 0);
  });

  test('seguir: um seguidor e um aviso', async () => {
    const caio = await nova();
    const { juntas, depois, respostas } = await tresVezes(() => bia.post(`/api/usuarios/gente${n}/seguir`));
    assert.deepEqual([juntas, depois], [[200, 200], 200]);
    assert.equal(respostas.at(-1).body.numeros.seguidores, 1);
    await amb.avisos();
    assert.equal(await contar('seguidores', 'seguido_id = ? AND ativa = 1', [caio.id]), 1);
    assert.equal(await contar('notificacoes', "usuario_id = ? AND tipo = 'seguidor'", [caio.id]), 1);
  });

  test('postar: um post, e as outras respostas trazem o mesmo', async () => {
    const eu = await nova();
    const { juntas, depois, respostas } = await tresVezes(() => eu.post('/api/posts', { url: 'https://dev.to/vez/unico', titulo: 'Um post só' }));
    assert.deepEqual([juntas, depois], [[200, 201], 200]);
    assert.equal(new Set(respostas.map((r) => r.body.post.id)).size, 1);
    assert.equal(await contar('posts', 'usuario_id = ?', [eu.id]), 1);
  });

  test('resgatar prêmio: um resgate, uma cobrança e uma unidade do estoque', async () => {
    const eu = await nova();
    await amb.db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, 'curtir', 'engajador', 20, ?)", [eu.id, amb.relogio.agora]);
    const premio = (await chefe.post('/api/admin/premios', { nome: 'Caneca', custo: 4, estoque: 5 })).body;
    const { respostas } = await tresVezes(() => eu.post(`/api/premios/${premio.id}/resgatar`, { chave: 'tentativa-da-vez' }));
    assert.equal(new Set(respostas.map((r) => r.body.resgate.id)).size, 1);
    const carteira = (await eu.get('/api/carteira')).body;
    assert.deepEqual([carteira.saldo, carteira.resgates.length], [16, 1]);
    assert.equal((await amb.db.get('SELECT estoque FROM premios WHERE id = ?', [premio.id])).estoque, 4);
  });

  test('denunciar post, comentário e perfil: uma denúncia de cada, e a repetida diz que já foi feita', async () => {
    const id = await amb.postar(ana);
    const { comentario } = (await ana.post(`/api/posts/${id}/comentarios`, { texto: 'um comentário da ana no post' })).body;
    for (const [caminho, motivo, tabela, onde] of [
      [`/api/posts/${id}/denuncias`, 'spam', 'denuncias', `post_id = ${id}`],
      [`/api/posts/${id}/comentarios/${comentario.id}/denuncias`, 'spam', 'denuncias_comentarios', `comentario_id = ${comentario.id}`],
      ['/api/usuarios/ana/denuncias', 'spam', 'denuncias_perfis', `perfil_id = ${ana.id}`],
    ]) {
      const { juntas, depois, respostas } = await tresVezes(() => bia.post(caminho, { motivo }));
      assert.deepEqual([juntas, depois], [[201, 409], 409], caminho);
      assert.match(respostas.at(-1).body.erro, /^Você já denunciou este/);
      assert.equal(await contar(tabela, onde), 1, caminho);
    }
  });

  test('apagar comentário: sai uma vez, e a contagem do post desce um', async () => {
    const id = await amb.postar(ana);
    const { comentario } = (await bia.post(`/api/posts/${id}/comentarios`, { texto: 'este comentário vai sair do post' })).body;
    await bia.post(`/api/posts/${id}/comentarios`, { texto: 'este comentário fica no post' });
    const { juntas, depois } = await tresVezes(() => bia.del(`/api/posts/${id}/comentarios/${comentario.id}`));
    assert.deepEqual([juntas, depois], [[200, 404], 404]);
    assert.equal(await contar('comentarios_apagados', 'comentario_id = ?', [comentario.id]), 1);
    assert.equal((await ana.get(`/api/posts/${id}?comentarios=0`)).body.post.comentarios, 1);
  });

  test('trocar foto: fica uma foto, a do endereço que a conta mostra', async () => {
    const eu = await nova();
    const { juntas, depois, respostas } = await tresVezes(() => eu.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] }));
    assert.deepEqual([juntas, depois], [[200, 200], 200]);
    assert.equal(await contar('fotos_perfil', 'usuario_id = ?', [eu.id]), 1);
    const { foto } = (await eu.get('/api/auth/eu')).body;
    assert.equal(foto, respostas.at(-1).body.foto);
    const ver = async (endereco) => (await fetch(amb.base + endereco, { headers: { cookie: eu.cookie } })).status;
    assert.equal(await ver(foto), 200);
    for (const r of respostas.slice(0, 2)) assert.equal(await ver(r.body.foto), 404, 'as de antes saíram');
  });

  test('trocar senha: muda uma vez, fica uma sessão, e só a senha nova entra', async () => {
    const eu = await nova();
    const cookie = eu.cookie;
    const pedir = () => amb.cliente().put('/api/auth/senha', { senhaAtual: SENHA, senhaNova: 'outra-senha-456' }, { cabecalhos: { cookie } });
    const { juntas, depois } = await tresVezes(pedir);
    assert.deepEqual([juntas, depois], [[200, 401], 401], 'a segunda já encontra a sessão trocada');
    assert.equal(await contar('sessoes', 'usuario_id = ?', [eu.id]), 1);
    const entrar = async (senha) => (await amb.cliente().post('/api/auth/entrar', { email: `gente${n}@exemplo.com`, senha })).status;
    assert.equal(await entrar('outra-senha-456'), 200);
    assert.equal(await entrar(SENHA), 401);
  });

  test('mudar e-mail: só o link do último pedido vale, e ele troca uma vez', async () => {
    const eu = await nova();
    const { juntas, depois } = await tresVezes(() => eu.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo.da.vez@exemplo.com' }));
    assert.deepEqual([juntas, depois], [[200, 200], 200]);
    assert.equal(await contar('tokens_conta', "usuario_id = ? AND tipo = 'email' AND usado_em IS NULL", [eu.id]), 1);
    const links = (await amb.emails()).filter((m) => m.para === 'novo.da.vez@exemplo.com' && m.texto.includes('/confirmar-email#')).map(tokenDo);
    assert.equal(links.length, 3);
    const status = [];
    for (const token of links) status.push((await amb.cliente().post('/api/auth/confirmar-email', { token })).status);
    assert.deepEqual(status, [400, 400, 200]);
    const outraVez = await amb.cliente().post('/api/auth/confirmar-email', { token: links.at(-1) });
    assert.equal(outraVez.status, 200, 'o link que valeu diz que já deu certo');
    assert.equal(await contar('usuarios', "email = 'novo.da.vez@exemplo.com'"), 1);
  });

  test('excluir conta: exclui uma vez e avisa por e-mail uma vez; o resto do site segue', async () => {
    const eu = await nova();
    const usuario = `gente${n}`;
    const doAna = await amb.postar(ana);
    await eu.post(`/api/posts/${doAna}/comentarios`, { texto: 'comentário de quem vai embora do site' });
    await ana.post(`/api/posts/${doAna}/comentarios`, { texto: 'comentário de quem fica no site' });
    await eu.post(`/api/posts/${doAna}/curtida`);
    const cookie = eu.cookie;
    const excluir = async () => {
      const r = await fetch(`${amb.base}/api/conta`, { method: 'DELETE', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ senha: SENHA }) });
      return { status: r.status, texto: await r.text() };
    };
    const { juntas, depois } = await tresVezes(excluir);
    assert.deepEqual([juntas, depois], [[204, 401], 401]);
    assert.equal((await amb.emails()).filter((m) => m.para === `${usuario}@exemplo.com`).length, 1);
    assert.equal(await contar('usuarios', 'id = ? AND excluido_em IS NOT NULL', [eu.id]), 1);
    const { post, comentarios } = (await ana.get(`/api/posts/${doAna}`)).body;
    assert.deepEqual([post.comentarios, post.curtidas, comentarios.map((c) => c.texto)], [1, 0, ['comentário de quem fica no site']]);
  });
});

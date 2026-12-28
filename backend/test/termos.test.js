import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, QUINTA_MEIO_DIA } from './ajuda.js';
import { TERMOS_VERSAO } from '../src/termos.js';
import { FOTOS } from './fotos-de-teste.js';

describe('aceite dos termos', () => {
  let amb;
  before(async () => (amb = await criarAmbiente()));
  after(() => amb.fechar());

  test('a versão em vigor é pública', async () => {
    const r = await amb.cliente().get('/api/termos');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { versao: TERMOS_VERSAO });
  });

  test('sem aceitar os termos, a conta não é criada', async () => {
    const c = amb.cliente();
    const r = await c.post('/api/auth/cadastro', { nome: 'Sem Aceite', usuario: 'sem_aceite', email: 'sem@exemplo.com', senha: 'senha-forte-123' });
    assert.equal(r.status, 400);
    assert.equal(r.body.campo, 'termos');
    assert.equal(await amb.db.get("SELECT 1 FROM usuarios WHERE usuario = 'sem_aceite'"), undefined);
  });

  test('o cadastro guarda no banco a versão aceita e quando', async () => {
    const ana = await amb.pessoa('ana');
    const linha = await amb.db.get('SELECT termos_versao, termos_aceitos_em FROM usuarios WHERE id = ?', [ana.id]);
    assert.deepEqual(linha, { termos_versao: TERMOS_VERSAO, termos_aceitos_em: QUINTA_MEIO_DIA });
    const eu = await ana.get('/api/auth/eu');
    assert.deepEqual(eu.body.termos, { versao: TERMOS_VERSAO, aceitoEm: QUINTA_MEIO_DIA, pendente: false });
  });

  test('o aceite não aparece no perfil público', async () => {
    const r = await amb.cliente().get('/api/usuarios/ana');
    assert.equal(JSON.stringify(r.body).includes('termos'), false);
  });

  test('conta com aceite antigo fica pendente e aceita a versão nova', async () => {
    const bia = await amb.pessoa('bia');
    await amb.db.run("UPDATE usuarios SET termos_versao = '2020-01-01' WHERE id = ?", [bia.id]);
    assert.equal((await bia.get('/api/auth/eu')).body.termos.pendente, true);

    const velha = await bia.post('/api/auth/termos', { versao: '2020-01-01' });
    assert.equal(velha.status, 409);
    assert.equal(velha.body.versao, TERMOS_VERSAO);

    amb.relogio.avancar(60_000);
    const r = await bia.post('/api/auth/termos', { versao: TERMOS_VERSAO });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.termos, { versao: TERMOS_VERSAO, aceitoEm: QUINTA_MEIO_DIA + 60_000, pendente: false });
  });

  // A versão que estava no ar antes da foto de perfil, de seguir pessoas e da busca dos links.
  const ANTERIOR = '2026-12-18';
  const SENHA = 'senha-forte-123';

  /** Uma conta de antes da mudança, com um pouco de tudo: foto, post, curtida, comentário, pontos e gente que segue. */
  async function contaDeAntes(nome) {
    const eu = await amb.pessoa(nome);
    const outra = await amb.pessoa(`${nome}_amiga`);
    assert.equal((await eu.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] })).status, 200);
    const post = await amb.postar(eu);
    const dela = await amb.postar(outra);
    assert.equal((await eu.post(`/api/posts/${dela}/curtida`)).status, 200);
    assert.equal((await eu.post(`/api/posts/${dela}/comentarios`, { texto: 'Comentário caprichado sobre o post, com detalhes.' })).status, 201);
    assert.equal((await outra.post(`/api/posts/${post}/curtida`)).status, 200);
    assert.equal((await eu.post(`/api/usuarios/${nome}_amiga/seguir`)).status, 200);
    assert.equal((await outra.post(`/api/usuarios/${nome}/seguir`)).status, 200);
    await amb.db.run('UPDATE usuarios SET termos_versao = ? WHERE id = ?', [ANTERIOR, eu.id]);
    return { eu, outra, dela };
  }

  /** Todas as linhas de todas as tabelas, menos as duas colunas do aceite. */
  async function banco() {
    const tabelas = await amb.db.all("SELECT table_name AS nome FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY 1");
    const tudo = {};
    for (const { nome } of tabelas) {
      const linhas = await amb.db.all(`SELECT to_jsonb(t) - 'termos_versao' - 'termos_aceitos_em' AS linha FROM "${nome}" t`);
      tudo[nome] = linhas.map((l) => JSON.stringify(l.linha)).sort();
    }
    return tudo;
  }

  test('quem aceitou a versão anterior vê o aceite uma vez só, e aceitar não muda mais nada no banco', async () => {
    const { eu } = await contaDeAntes('carla');
    const celular = amb.cliente();
    assert.equal((await celular.post('/api/auth/entrar', { email: 'carla@exemplo.com', senha: SENHA })).status, 200);
    assert.equal((await eu.get('/api/auth/eu')).body.termos.pendente, true);

    const antes = await banco();
    for (const t of ['usuarios', 'fotos_perfil', 'posts', 'curtidas', 'comentarios', 'lancamentos', 'seguidores', 'sessoes']) assert.ok(antes[t].length, `${t} vazia: o teste não prova nada`);
    assert.equal((await eu.post('/api/auth/termos', { versao: TERMOS_VERSAO })).status, 200);
    assert.deepEqual(await banco(), antes);

    // não volta: nem neste aparelho, nem no outro, nem depois de sair e entrar
    for (const c of [eu, celular]) assert.equal((await c.get('/api/auth/eu')).body.termos.pendente, false);
    assert.equal((await eu.post('/api/auth/sair')).status, 204);
    assert.equal((await eu.post('/api/auth/entrar', { email: 'carla@exemplo.com', senha: SENHA })).status, 200);
    assert.equal((await eu.get('/api/auth/eu')).body.termos.pendente, false);
  });

  test('quem não aceita continua usando a conta, pode sair e pode excluir, e o aceite segue pendente', async () => {
    const { eu, dela } = await contaDeAntes('davi');
    const antes = await banco();
    for (const rota of ['/api/auth/eu', '/api/posts', '/api/carteira', '/api/notificacoes', '/api/usuarios/davi']) assert.equal((await eu.get(rota)).status, 200, rota);
    assert.deepEqual(await banco(), antes); // só ver o aviso não apaga nem muda nada
    assert.equal((await eu.del(`/api/posts/${dela}/curtida`)).status, 200);
    assert.equal((await eu.post(`/api/posts/${dela}/curtida`)).status, 200);
    await amb.postar(eu);

    assert.equal((await eu.post('/api/auth/sair')).status, 204);
    assert.equal((await eu.post('/api/auth/entrar', { email: 'davi@exemplo.com', senha: SENHA })).status, 200);
    const linha = await amb.db.get('SELECT termos_versao FROM usuarios WHERE id = ?', [eu.id]);
    assert.equal(linha.termos_versao, ANTERIOR); // ninguém aceita sem tocar no botão
    assert.equal((await eu.get('/api/auth/eu')).body.termos.pendente, true);
    assert.equal((await eu.post('/api/conta/copia', { senha: SENHA })).status, 200);
    assert.equal((await eu.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) })).status, 204);
  });

  test('aceitar pede login', async () => {
    assert.equal((await amb.cliente().post('/api/auth/termos', { versao: TERMOS_VERSAO })).status, 401);
  });
});

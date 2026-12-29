import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, QUINTA_MEIO_DIA } from './ajuda.js';
import { TERMOS_VERSAO } from '../src/termos.js';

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

  test('aceitar pede login', async () => {
    assert.equal((await amb.cliente().post('/api/auth/termos', { versao: TERMOS_VERSAO })).status, 401);
  });
});

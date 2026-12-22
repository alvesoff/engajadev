import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, bancoDeTeste, devolverBanco } from './ajuda.js';
import { criarApp } from '../src/app.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { mascararEmail } from '../src/admins.js';

const DONA = 'dona@exemplo.com';
const cadastrar = (amb, apelido) => amb.pessoa(apelido);
const souAdmin = async (c) => (await c.get('/api/auth/eu')).body.admin;

/** Sobe a API de novo sobre o mesmo banco (um Deploy). */
async function reiniciar(amb, admins, avisos) {
  const app = await criarApp({ db: amb.db, agora: () => amb.relogio.agora, admins, avisar: (m) => avisos.push(m), regras: { limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0 } } });
  return app.locals.ctx;
}

test('lista definida antes da conta: quem cadastra o e-mail depois não vira admin e a API avisa mascarado', async () => {
  const avisos = [];
  const amb = await criarAmbiente({ admins: [], avisar: (m) => avisos.push(m) });
  try {
    const ctx = await reiniciar(amb, [DONA], avisos);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0], /ADMIN_EMAILS tem e-mail sem conta: cadastre-se primeiro e reinicie a API \(Deploy\)/);
    assert.ok(!avisos[0].includes(DONA) && avisos[0].includes('d***@e***.com'));
    amb.relogio.avancar(1000);
    const atacante = await cadastrar(amb, 'dona');
    assert.equal(await souAdmin(atacante), false);
    // Mesmo reiniciando com a lista, a conta criada depois não ganha a concessão.
    await ctx.sincronizarAdmins();
    assert.equal(ctx.ehAdmin({ id: atacante.id, email: DONA }), false);
    assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 0);
  } finally {
    await amb.fechar();
  }
});

test('conta existente + lista: vira admin no boot, sem aviso', async () => {
  const avisos = [];
  const amb = await criarAmbiente({ admins: [] });
  try {
    const dona = await cadastrar(amb, 'dona');
    assert.equal(await souAdmin(dona), false);
    const ctx = await reiniciar(amb, [DONA.toUpperCase()], avisos);
    assert.equal(avisos.length, 0);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), true);
    assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 1);
  } finally {
    await amb.fechar();
  }
});

test('tirar o e-mail da lista revoga o admin, e voltar depois exige a conta existir antes', async () => {
  const amb = await criarAmbiente({ admins: [] });
  try {
    const dona = await cadastrar(amb, 'dona');
    let ctx = await reiniciar(amb, [DONA], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), true);
    ctx = await reiniciar(amb, [], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), false);
    assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 0);
    ctx = await reiniciar(amb, [DONA], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), true);
  } finally {
    await amb.fechar();
  }
});

test('vários e-mails: quem tem conta vira admin, quem não tem fica pendente e o aviso é uma linha só', async () => {
  const avisos = [];
  const amb = await criarAmbiente({ admins: [] });
  try {
    const ana = await cadastrar(amb, 'ana');
    const bia = await cadastrar(amb, 'bia');
    const ctx = await reiniciar(amb, ['ana@exemplo.com', 'bia@exemplo.com', 'carla@exemplo.com', 'dani@exemplo.com'], avisos);
    assert.equal(ctx.ehAdmin({ id: ana.id, email: 'ana@exemplo.com' }), true);
    assert.equal(ctx.ehAdmin({ id: bia.id, email: 'bia@exemplo.com' }), true);
    assert.equal(avisos.length, 1);
    assert.ok(avisos[0].includes('c***@e***.com') && avisos[0].includes('d***@e***.com'));
    assert.ok(!avisos[0].includes('carla') && !avisos[0].includes('ana@'));
    // Tira só a Ana: a Bia continua.
    const ctx2 = await reiniciar(amb, ['bia@exemplo.com'], []);
    assert.equal(ctx2.ehAdmin({ id: ana.id, email: 'ana@exemplo.com' }), false);
    assert.equal(ctx2.ehAdmin({ id: bia.id, email: 'bia@exemplo.com' }), true);
  } finally {
    await amb.fechar();
  }
});

test('admin que troca de e-mail para fora da lista perde o admin', async () => {
  const amb = await criarAmbiente({ admins: [] });
  try {
    const dona = await cadastrar(amb, 'dona');
    const ctx = await reiniciar(amb, [DONA], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: 'outro@exemplo.com' }), false);
  } finally {
    await amb.fechar();
  }
});

test('migrations aplicam em banco já migrado sem mexer em nada', async () => {
  const db = await bancoDeTeste();
  try {
    assert.deepEqual(await migrar(db), []);
    await db.run('INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?)', ['A', 'a', 'a@exemplo.com', 'x', 1]);
    await db.run('INSERT INTO admins_concedidos (usuario_id, concedido_em) VALUES (1, 1)');
    await db.exec(MIGRACOES.find((m) => m.nome === 'admins concedidos').sql); // idempotente
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 1);
  } finally {
    await devolverBanco(db);
  }
});

test('mascararEmail esconde o miolo', () => {
  assert.equal(mascararEmail('gustavo@exemplo.com.br'), 'g***@e***.com.br'.replace('.com.br', '.br'));
});

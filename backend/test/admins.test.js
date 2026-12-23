import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, bancoDeTeste, devolverBanco } from './ajuda.js';
import { criarApp } from '../src/app.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { lerListaDeAdmins } from '../src/admins.js';

const DONA = 'dona@exemplo.com';
/** O item da lista: o e-mail e o @ da conta que vai administrar. */
const DONA_COM_ARROBA = `${DONA}=@dona`;
const cadastrar = (amb, apelido) => amb.pessoa(apelido);
const souAdmin = async (c) => (await c.get('/api/auth/eu')).body.admin;

/** Sobe a API de novo sobre o mesmo banco (um Deploy). */
async function reiniciar(amb, admins, avisos) {
  const app = await criarApp({ db: amb.db, agora: () => amb.relogio.agora, admins, avisar: (m) => avisos.push(m), regras: { limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0 } } });
  return app.locals.ctx;
}

/** O log é lido por mais gente: nada de e-mail nem de @, nem com o miolo escondido. */
const semEmail = (texto) => assert.doesNotMatch(texto, /exemplo|\*\*\*|@\w|\w@/);

test('lista definida antes da conta: quem cadastra o e-mail depois não vira admin e a API avisa sem mostrar o e-mail', async () => {
  const avisos = [];
  const amb = await criarAmbiente({ admins: [], avisar: (m) => avisos.push(m) });
  try {
    const ctx = await reiniciar(amb, [DONA_COM_ARROBA], avisos);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0], /ADMIN_EMAILS.*item 1 \(não há conta com este e-mail\)/);
    semEmail(avisos[0]);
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
    const ctx = await reiniciar(amb, [DONA_COM_ARROBA.toUpperCase()], avisos);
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
    let ctx = await reiniciar(amb, [DONA_COM_ARROBA], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), true);
    ctx = await reiniciar(amb, [], []);
    assert.equal(ctx.ehAdmin({ id: dona.id, email: DONA }), false);
    assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 0);
    ctx = await reiniciar(amb, [DONA_COM_ARROBA], []);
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
    const ctx = await reiniciar(amb, ['ana@exemplo.com=@ana', 'bia@exemplo.com = bia', 'carla@exemplo.com=@carla', 'dani@exemplo.com'], avisos);
    assert.equal(ctx.ehAdmin({ id: ana.id, email: 'ana@exemplo.com' }), true);
    assert.equal(ctx.ehAdmin({ id: bia.id, email: 'bia@exemplo.com' }), true);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0], /item 3 .*item 4 /);
    assert.doesNotMatch(avisos[0], /item [12] /);
    semEmail(avisos[0]);
    // Tira só a Ana: a Bia continua.
    const ctx2 = await reiniciar(amb, ['bia@exemplo.com=@bia'], []);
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
    const ctx = await reiniciar(amb, [DONA_COM_ARROBA], []);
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

test('acesso novo de admin pede o e-mail e o @ da mesma conta', async () => {
  const amb = await criarAmbiente({ admins: [] });
  try {
    // A conta com o e-mail da lista não é a que a dona indicou.
    const outra = await amb.pessoa('intrusa', { email: DONA });
    const ehAdmin = async (item) => {
      const avisos = [];
      const ctx = await reiniciar(amb, [item], avisos);
      return { admin: ctx.ehAdmin({ id: outra.id, email: DONA }), avisos };
    };

    const semArroba = await ehAdmin(DONA);
    assert.equal(semArroba.admin, false);
    assert.match(semArroba.avisos.join(), /item 1 \(falta o @ da conta\)/);

    const comOutro = await ehAdmin(DONA_COM_ARROBA);
    assert.equal(comOutro.admin, false);
    assert.match(comOutro.avisos.join(), /item 1 \(o @ não é o da conta com este e-mail\)/);
    for (const a of [...semArroba.avisos, ...comOutro.avisos]) semEmail(a);

    for (const torto of [`${DONA}=`, `${DONA}=@`, `${DONA}=@in trusa`]) assert.equal((await ehAdmin(torto)).admin, false, torto);
    assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM admins_concedidos')).n, 0);
    // Com o @ certo, vale.
    assert.equal((await ehAdmin(`${DONA}=@Intrusa`)).admin, true);
  } finally {
    await amb.fechar();
  }
});

test('quem já é admin continua com o e-mail na lista, com ou sem o @, e tirar o e-mail revoga', async () => {
  const amb = await criarAmbiente({ admins: [] });
  try {
    const dona = await cadastrar(amb, 'dona');
    await reiniciar(amb, [DONA_COM_ARROBA], []);
    const eAdmin = async (lista, avisos = []) => (await reiniciar(amb, lista, avisos)).ehAdmin({ id: dona.id, email: DONA });

    // A lista como está hoje em produção: só o e-mail.
    const avisos = [];
    assert.equal(await eAdmin([DONA], avisos), true);
    assert.deepEqual(avisos, []);
    // Errar o @ não tira o acesso, mas a API avisa.
    assert.equal(await eAdmin([`${DONA}=@dnoa`], avisos), true);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0], /item 1 \(continua admin, mas a conta tem outro @\)/);
    semEmail(avisos[0]);
    // Depois de sair da lista, voltar é acesso novo: pede o @.
    assert.equal(await eAdmin([]), false);
    assert.equal(await eAdmin([DONA]), false);
    assert.equal(await eAdmin([DONA_COM_ARROBA]), true);
  } finally {
    await amb.fechar();
  }
});

test('a lista aceita só o e-mail ou o e-mail com o @, sem ligar para maiúsculas e espaços', () => {
  assert.deepEqual(lerListaDeAdmins([' Dona@Exemplo.com = @Dona ', 'a=b@exemplo.com', 'bia@exemplo.com=bia', '', 'bia@exemplo.com']), [
    { posicao: 1, email: 'dona@exemplo.com', usuario: 'dona' },
    { posicao: 2, email: 'a=b@exemplo.com', usuario: null },
    { posicao: 3, email: 'bia@exemplo.com', usuario: 'bia' },
  ]);
});

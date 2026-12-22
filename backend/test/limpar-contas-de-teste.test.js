import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { abrirBanco } from '../src/db.js';
import { limparContasDeTeste, relatorio, executar } from '../scripts/limpar-contas-de-teste.js';
import { criarAmbiente } from './ajuda.js';

const SCRIPT = fileURLToPath(new URL('../scripts/limpar-contas-de-teste.js', import.meta.url));
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const TABELAS = ['usuarios', 'sessoes', 'posts', 'curtidas', 'comentarios', 'lancamentos', 'premios', 'resgates', 'denuncias', 'tokens_conta', 'admins_concedidos', 'placar_geral', 'placar_semana'];

const retrato = async (db) => {
  const r = {};
  for (const t of TABELAS) r[t] = await db.all(`SELECT * FROM ${t} ORDER BY 1, 2`);
  return r;
};
const deTeste = (n) => ({ email: `${n.toLowerCase()}@engajadev.invalid` });
const handles = async (db) => (await db.all('SELECT usuario FROM usuarios ORDER BY id')).map((u) => u.usuario);

describe('limpar contas de teste (scripts/limpar-contas-de-teste.js)', () => {
  let amb;
  beforeEach(async () => {
    amb = await criarAmbiente({ admins: ['print_chefe@exemplo.com'] });
  });
  afterEach(() => amb.fechar());

  /** Contas de teste e de verdade mexendo nos posts umas das outras. */
  async function cenario() {
    const { db } = amb;
    const c = {};
    for (const n of ['ana', 'bia']) c[n] = await amb.pessoa(n);
    for (const n of ['fumaca_ab12', 'E2E_cd34', 'print_ef56']) c[n] = await amb.pessoa(n, deTeste(n));
    c.postAna = await amb.postar(c.ana);
    c.postTeste = await amb.postar(c.fumaca_ab12);
    for (const [quem, post] of [['bia', c.postAna], ['fumaca_ab12', c.postAna], ['E2E_cd34', c.postAna], ['ana', c.postTeste], ['print_ef56', c.postTeste]]) {
      assert.equal((await c[quem].post(`/api/posts/${post}/curtida`)).status, 200);
      assert.equal((await c[quem].post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO })).status, 201);
    }
    assert.equal((await c.E2E_cd34.post(`/api/posts/${c.postAna}/denuncias`, { motivo: 'spam' })).status, 201);
    assert.equal((await c.bia.post(`/api/posts/${c.postTeste}/denuncias`, { motivo: 'spam' })).status, 201);
    await db.run("INSERT INTO tokens_conta (token_hash, usuario_id, tipo, criado_em, expira_em) VALUES ('t', ?, 'senha', 1, 2)", [c.fumaca_ab12.id]);
    const premio = await db.get("INSERT INTO premios (nome, custo, estoque, tipo, criado_em) VALUES ('Adesivo', 1, 5, 'brinde', 1) RETURNING id");
    for (const status of ['pendente', 'entregue']) {
      await db.run('INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em) VALUES (?, ?, 1, ?, 1, 1)', [c.print_ef56.id, premio.id, status]);
    }
    // Monta o resumo da semana, para os gatilhos dele também entrarem no teste.
    assert.equal((await c.ana.get('/api/rankings?periodo=semana&tipo=engajador')).status, 200);
    return c;
  }

  test('sem confirmar só lista: nenhuma linha do banco muda', async () => {
    await cenario();
    const antes = await retrato(amb.db);
    const r = await limparContasDeTeste(amb.db);
    assert.deepEqual(r.contas.map((x) => x.usuario), ['fumaca_ab12', 'E2E_cd34', 'print_ef56']);
    assert.deepEqual(await retrato(amb.db), antes);
    assert.match(relatorio(r, false), /seriam apagadas: 3[\s\S]*Nada foi apagado/);
  });

  test('confirmando, apaga as contas e tudo que depende delas; a lista prevê os mesmos números', async () => {
    const c = await cenario();
    const { db } = amb;
    const pontosAna = await amb.pontosDe(c.ana.id);
    const pontosBia = await amb.pontosDe(c.bia.id);
    const previsto = await limparContasDeTeste(db);
    const feito = await limparContasDeTeste(db, { confirmar: true });
    assert.deepEqual(feito, previsto);
    assert.equal(feito.totais.posts, 1);
    assert.equal(feito.totais.curtidas, 4);
    assert.equal(feito.totais.comentarios, 4);
    assert.equal(feito.totais.denuncias, 2);
    assert.equal(feito.totais.sessoes, 3);
    assert.equal(feito.totais.resgates, 2);

    assert.deepEqual(await handles(db), ['ana', 'bia']);
    // Nenhuma tabela (nem uma criada no futuro) guarda referência a conta que não existe mais.
    const refs = await db.all(`SELECT c.conrelid::regclass::text AS tabela, a.attname AS coluna FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND c.confrelid = 'usuarios'::regclass`);
    assert.ok(refs.length >= 10);
    for (const { tabela, coluna } of refs) {
      const { n } = await db.get(`SELECT COUNT(*) AS n FROM ${tabela} WHERE ${coluna} IS NOT NULL AND ${coluna} NOT IN (SELECT id FROM usuarios)`);
      assert.equal(n, 0, `${tabela}.${coluna}`);
    }

    // O post da Ana continua, com os contadores certos (só a Bia), e os pontos das pessoas de verdade ficam.
    const post = await c.ana.get(`/api/posts/${c.postAna}`);
    assert.equal(post.status, 200);
    const linha = await db.get('SELECT n_curtidas, n_comentarios FROM posts WHERE id = ?', [c.postAna]);
    assert.deepEqual(linha, { n_curtidas: 1, n_comentarios: 1 });
    assert.deepEqual(await amb.pontosDe(c.ana.id), pontosAna);
    assert.deepEqual(await amb.pontosDe(c.bia.id), pontosBia);
    const carteira = await c.ana.get('/api/carteira');
    assert.equal(carteira.status, 200);
    assert.equal(carteira.body.saldo, pontosAna.engajador + pontosAna.criador);
    // Só o resgate pendente devolve o estoque.
    assert.equal((await db.get('SELECT estoque FROM premios')).estoque, 6);

    const deNovo = await limparContasDeTeste(db, { confirmar: true });
    assert.deepEqual(deNovo.contas, []);
    assert.match(relatorio(deNovo, true), /Nenhuma conta de teste/);
  });

  test('não apaga admin, mesmo com o prefixo: nem com a concessão, nem só com o e-mail na lista', async () => {
    const chefe = await amb.pessoa('print_chefe');
    await amb.pessoa('e2e_lista');
    await amb.pessoa('e2e_comum', deTeste('e2e_comum'));
    await amb.db.run("INSERT INTO admin_emails_vistos (email, visto_em) VALUES ('e2e_lista@exemplo.com', 1)");
    // Só a concessão: o e-mail sai da lista vista.
    await amb.db.run("DELETE FROM admin_emails_vistos WHERE email = 'print_chefe@exemplo.com'");
    assert.ok(await amb.db.get('SELECT 1 FROM admins_concedidos WHERE usuario_id = ?', [chefe.id]));
    const r = await limparContasDeTeste(amb.db, { confirmar: true });
    assert.deepEqual(r.contas.map((x) => x.usuario), ['e2e_comum']);
    assert.deepEqual(r.protegidas.map((x) => x.usuario), ['print_chefe', 'e2e_lista']);
    assert.deepEqual(await handles(amb.db), ['print_chefe', 'e2e_lista']);
    assert.match(relatorio(r, true), /Mantida \(administra o site\): @print_chefe/);
    // Nem pedindo pelo nome.
    await assert.rejects(limparContasDeTeste(amb.db, { confirmar: true, incluirEmailsReais: ['print_chefe'] }), /administra o site\): print_chefe/);
    assert.deepEqual(await handles(amb.db), ['print_chefe', 'e2e_lista']);
  });

  test('não apaga conta parecida, fora dos prefixos', async () => {
    const parecidas = ['fumaca', 'fumacaXab', 'e2eXcd', 'printer', 'ana_e2e_', 'meu_print_1'];
    for (const n of parecidas) await amb.pessoa(n, deTeste(n));
    const r = await limparContasDeTeste(amb.db, { confirmar: true });
    assert.deepEqual(r.contas, []);
    await assert.rejects(limparContasDeTeste(amb.db, { confirmar: true, incluirEmailsReais: ['printer'] }), /fora dos prefixos/);
    assert.deepEqual(await handles(amb.db), parecidas);
  });

  test('confirmando, conta com e-mail fora de .invalid fica, com tudo dela, e aparece como mantida', async () => {
    const maria = await amb.pessoa('print_maria');
    const post = await amb.postar(maria);
    await amb.pessoa('print_falsa', { email: 'falsa@invalid.exemplo.com' });
    await amb.pessoa('e2e_robo', deTeste('e2e_robo'));
    const previsto = await limparContasDeTeste(amb.db);
    const r = await limparContasDeTeste(amb.db, { confirmar: true });
    assert.deepEqual(r, previsto);
    assert.deepEqual(r.contas.map((x) => x.usuario), ['e2e_robo']);
    assert.deepEqual(r.emailsReais.map((x) => x.usuario), ['print_maria', 'print_falsa']);
    assert.equal(r.totais.posts, 0);
    assert.deepEqual(await handles(amb.db), ['print_maria', 'print_falsa']);
    assert.equal((await maria.get(`/api/posts/${post}`)).status, 200);
    const texto = relatorio(r, true);
    assert.match(texto, /Mantida \(o e-mail não é de teste, pode ser uma pessoa\): @print_maria \(id \d+\)/);
    assert.match(texto, /apagadas: 1\n  @e2e_robo \(id \d+\)\n/);
    assert.ok(!texto.includes('exemplo.com') && !texto.includes('engajadev.invalid'));
  });

  test('e-mail fora de .invalid só sai citado pelo nome; nome errado não apaga nada', async () => {
    for (const n of ['print_Maria', 'print_joao']) await amb.pessoa(n);
    await amb.pessoa('e2e_robo', deTeste('e2e_robo'));
    await assert.rejects(limparContasDeTeste(amb.db, { confirmar: true, incluirEmailsReais: ['print_maria', 'print_jaoo'] }), /: print_jaoo$/);
    assert.deepEqual(await handles(amb.db), ['print_Maria', 'print_joao', 'e2e_robo']);
    const r = await limparContasDeTeste(amb.db, { confirmar: true, incluirEmailsReais: ['print_maria'] });
    assert.match(relatorio(r, true), /@print_Maria \(id \d+\)  <- ATENÇÃO/);
    assert.deepEqual(await handles(amb.db), ['print_joao']);
  });

  test('se falhar no meio, nada é apagado', async () => {
    await cenario();
    await amb.db.exec(`CREATE FUNCTION falhar() RETURNS trigger AS $f$ BEGIN RAISE EXCEPTION 'falha de propósito'; END $f$ LANGUAGE plpgsql;
      CREATE TRIGGER falhar BEFORE DELETE ON usuarios FOR EACH ROW EXECUTE FUNCTION falhar();`);
    const antes = await retrato(amb.db);
    await assert.rejects(limparContasDeTeste(amb.db, { confirmar: true }), /falha de propósito/);
    assert.deepEqual(await retrato(amb.db), antes);
  });
});

describe('limpar contas de teste pela linha de comando', () => {
  test('uso errado sai com código 2, sem abrir o banco', async () => {
    const env = { DATABASE_URL: 'postgres://usu:segredo-secreto@127.0.0.1:1/banco' };
    assert.equal((await executar({ args: [], env: {} })).codigo, 2);
    assert.equal((await executar({ args: ['--confirma'], env })).codigo, 2);
    assert.equal((await executar({ args: ['--dry-run', '--confirmar'], env })).codigo, 2);
    // A opção dos e-mails reais exige os nomes: não existe "todas".
    for (const a of ['', '=', '=print_a,', '=*', 's=print_a']) {
      assert.equal((await executar({ args: ['--confirmar', `--incluir-emails-reais${a}`], env })).codigo, 2, a);
    }
  });

  test('banco fora do ar: código 1, sem mostrar o endereço', async () => {
    const r = await executar({ env: { DATABASE_URL: 'postgres://usu:segredo-secreto@127.0.0.1:1/banco' } });
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /nada foi apagado/);
    assert.ok(!r.mensagem.includes('segredo-secreto'));
  });

  test('pelo DATABASE_URL (driver pg): sem opção só lista, --confirmar apaga', async () => {
    const pglite = await PGlite.create();
    const srv = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1', maxConnections: 1 });
    await srv.start();
    const url = `postgres://postgres@127.0.0.1:${srv.server.address().port}/postgres`;
    const rodar = (...args) =>
      new Promise((ok, falha) => {
        const p = spawn(process.execPath, [SCRIPT, ...args], { env: { ...process.env, DATABASE_URL: url } });
        let saida = '';
        p.stdout.on('data', (d) => (saida += d));
        p.stderr.on('data', (d) => (saida += d));
        p.on('error', falha);
        p.on('close', (codigo) => ok({ codigo, saida }));
      });
    const contas = async () => (await pglite.query('SELECT usuario FROM usuarios ORDER BY id')).rows.map((u) => u.usuario);
    try {
      const db = await abrirBanco({ url });
      for (const u of ['ana', 'fumaca_1', 'e2e_1']) {
        await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('X', ?, ?, '!', 1)", [u, `${u}@engajadev.invalid`]);
      }
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('X', 'print_maria', 'maria@exemplo.com', '!', 1)");
      await db.fechar();
      for (const args of [[], ['--dry-run']]) {
        const r = await rodar(...args);
        assert.equal(r.codigo, 0, r.saida);
        assert.match(r.saida, /seriam apagadas: 2/);
        assert.deepEqual(await contas(), ['ana', 'fumaca_1', 'e2e_1', 'print_maria']);
      }
      const r = await rodar('--confirmar');
      assert.equal(r.codigo, 0, r.saida);
      assert.match(r.saida, /apagadas: 2/);
      assert.deepEqual(await contas(), ['ana', 'print_maria']);
      const errado = await rodar('--confirmar', '--incluir-emails-reais=print_mario');
      assert.equal(errado.codigo, 1, errado.saida);
      assert.match(errado.saida, /nada foi apagado.*print_mario/);
      const citada = await rodar('--confirmar', '--incluir-emails-reais=@print_maria');
      assert.equal(citada.codigo, 0, citada.saida);
      assert.deepEqual(await contas(), ['ana']);
    } finally {
      await srv.stop();
      await pglite.close();
    }
  });
});

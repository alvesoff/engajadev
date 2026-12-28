import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { juntarNaLista, lerLista } from '../scripts/lista-de-excluidas.js';
import { executar, pareceProducao, relatorio, repetirExclusoes } from '../scripts/repetir-exclusoes.js';
import { abrirBanco } from '../src/db.js';
import { criarAmbiente, HORA, QUINTA_MEIO_DIA } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';
import { bancoComUrl } from './postgres.js';
import { FICA, sobrasDaConta } from './sobras-da-conta.js';

const SCRIPT = fileURLToPath(new URL('../scripts/repetir-exclusoes.js', import.meta.url));
let pasta;
before(() => {
  pasta = mkdtempSync(join(tmpdir(), 'engajadev-excluidas-'));
});
after(() => rmSync(pasta, { recursive: true, force: true }));
const gravar = (nome, conteudo) => {
  const arquivo = join(pasta, nome);
  writeFileSync(arquivo, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
  return arquivo;
};
const conta = (id, criado_em = 1000, excluido_em = 2000) => ({ id, criado_em, excluido_em });

describe('lista de contas excluídas (scripts/lista-de-excluidas.js)', () => {
  test('junta sem perder nem repetir, e guarda só o número e as datas', () => {
    const arquivo = join(pasta, 'junta.json');
    assert.equal(juntarNaLista(arquivo, []), 0);
    assert.deepEqual(lerLista(arquivo), []);
    assert.equal(juntarNaLista(arquivo, [conta(7), conta(3)]), 2);
    // O mesmo número com outra criação é outra conta: depois de restaurar, o banco repete números.
    assert.equal(juntarNaLista(arquivo, [conta(3), conta(3, 5000, 6000)]), 3);
    assert.deepEqual(JSON.parse(readFileSync(arquivo, 'utf8')), [conta(3), conta(7), conta(3, 5000, 6000)]);
    assert.ok(!readdirSync(pasta).some((n) => n.endsWith('.parcial')));
  });

  test('lista estragada ou com linha errada: recusa inteira e não é trocada', () => {
    const casos = ['{', '{}', [conta(1), { id: 2 }], [conta(0)], [conta(2 ** 31)], [conta('1')], [conta(1, 1_790_000_000_000, 1_790_000_100)], [conta(1, 1000, Date.now() + 3 * 86_400_000)]];
    for (const caso of casos) {
      const arquivo = gravar('ruim.json', caso);
      const antes = readFileSync(arquivo, 'utf8');
      assert.throws(() => lerLista(arquivo), /lista de contas excluídas/);
      assert.throws(() => juntarNaLista(arquivo, [conta(9)]));
      assert.equal(readFileSync(arquivo, 'utf8'), antes);
    }
    assert.throws(() => lerLista(join(pasta, 'nao-existe.json')), /não existe/);
    // O Bloco de Notas pode pôr um BOM no começo ao salvar uma linha acrescentada à mão.
    assert.deepEqual(lerLista(gravar('bom.json', `\uFEFF${JSON.stringify([conta(1)])}`)), [conta(1)]);
  });
});

describe('repetir as exclusões (scripts/repetir-exclusoes.js)', () => {
  test('exclui de novo só quem está na lista e voltou, com a data da primeira vez; na segunda, zero', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], avisar: () => {} });
    try {
      const { db } = amb;
      await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const caio = await amb.pessoa('caio');
      const postAna = await amb.postar(ana);
      const postBia = await amb.postar(bia);
      assert.equal((await ana.post(`/api/posts/${postBia}/curtida`)).status, 200);
      assert.equal((await bia.post(`/api/posts/${postAna}/curtida`)).status, 200);
      // O que nasceu depois da exclusão de conta: foto, seguir dos dois lados, denúncia de perfil dos dois lados, prévia e capa.
      for (const [quem, outra, post] of [[ana, 'bia', postAna], [bia, 'ana', postBia]]) {
        assert.equal((await quem.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] })).status, 200);
        assert.equal((await quem.post(`/api/usuarios/${outra}/seguir`)).status, 200);
        assert.equal((await quem.post(`/api/usuarios/${outra}/denuncias`, { motivo: 'spam' })).status, 201);
        await db.run("INSERT INTO previas (post_id, titulo, buscada_em) VALUES (?, 'Prévia', 1)", [post]);
        await db.run("INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES (?, ?, 'capa', 1, 1)", [`${post}.jpg`, post]);
      }
      const daBia = () => sobrasDaConta(db, bia.id, ['bia@exemplo.com']);
      const pontosBia = await amb.pontosDe(bia.id);
      const quando = QUINTA_MEIO_DIA + HORA;
      const { criado_em: criada } = await db.get('SELECT criado_em FROM usuarios WHERE id = ?', [ana.id]);
      const lista = [
        conta(ana.id, criada, quando),
        conta(bia.id, criada + 1, quando), // mesmo número, outra conta: a Bia não sai
        conta(9999, criada, quando),
      ];
      const usuarios = () => db.all('SELECT * FROM usuarios ORDER BY id');
      const antes = await usuarios();
      const so = await repetirExclusoes(db, lista);
      assert.deepEqual(so, { contas: [ana.id], jaExcluidas: 0, foraDoBanco: 2, naListaDeAdmins: [], semAdmin: false });
      assert.deepEqual(await usuarios(), antes);
      assert.match(relatorio(so, lista, false), /Seriam excluídas de novo: 1\n  conta \d+\nNada foi mudado\. Para excluir/);

      const r = await repetirExclusoes(db, lista, { confirmar: true });
      assert.deepEqual(r, so);
      const u = await db.get('SELECT nome, email, senha_hash, excluido_em FROM usuarios WHERE id = ?', [ana.id]);
      assert.match(u.email, new RegExp(`^excluida-${ana.id}-.+@excluida\\.invalid$`));
      assert.deepEqual({ ...u, email: '' }, { nome: 'Conta excluída', email: '', senha_hash: '!', excluido_em: quando });
      assert.deepEqual(await sobrasDaConta(db, ana.id, ['ana@exemplo.com']), FICA);
      const ficouDaBia = await daBia();
      for (const parte of ['fotos_perfil.usuario_id', 'prévia de post dela', 'capa de post dela', 'post dela no ar', 'usuarios: bia@exemplo.com']) assert.ok(ficouDaBia.includes(parte), parte);
      assert.equal((await ana.get('/api/auth/eu')).status, 401);
      assert.equal((await bia.get(`/api/posts/${postAna}`)).status, 404);
      assert.deepEqual((await usuarios()).filter((x) => x.id !== ana.id), antes.filter((x) => x.id !== ana.id));
      assert.deepEqual(await amb.pontosDe(bia.id), pontosBia);
      assert.equal((await caio.get('/api/auth/eu')).status, 200);
      assert.deepEqual((await amb.emails()).filter((e) => /exclu/i.test(e.assunto ?? e.subject ?? '')), []);

      const deNovo = await repetirExclusoes(db, lista, { confirmar: true });
      assert.deepEqual(deNovo, { contas: [], jaExcluidas: 1, foraDoBanco: 2, naListaDeAdmins: [], semAdmin: false });
      assert.match(relatorio(deNovo, lista, true), /Excluídas de novo: 0$/);
    } finally {
      await amb.fechar();
    }
  });

  test('avisa se a administração ficou vazia; se falhar no meio, nada muda', async () => {
    const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], avisar: () => {} });
    try {
      const { db } = amb;
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const lista = (await db.all('SELECT id, criado_em FROM usuarios ORDER BY id')).map((u) => conta(u.id, u.criado_em, u.criado_em + 1));
      await db.exec(`CREATE FUNCTION falhar() RETURNS trigger AS $f$ BEGIN RAISE EXCEPTION 'falha de propósito'; END $f$ LANGUAGE plpgsql;
        CREATE TRIGGER falhar BEFORE UPDATE ON usuarios FOR EACH ROW WHEN (OLD.id = ${ana.id}) EXECUTE FUNCTION falhar();`);
      await assert.rejects(repetirExclusoes(db, lista, { confirmar: true }), /falha de propósito/);
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE excluido_em IS NOT NULL')).n, 0);
      await db.exec('DROP TRIGGER falhar ON usuarios');
      const r = await repetirExclusoes(db, lista, { confirmar: true });
      assert.deepEqual(r.contas, [chefe.id, ana.id]);
      assert.equal(r.semAdmin, true);
      // O e-mail de quem administrava sai do banco, sem precisar do PROXY_SEGREDO, e o relatório manda tirá-lo da lista.
      assert.deepEqual(r.naListaDeAdmins, [chefe.id]);
      assert.deepEqual(await db.all("SELECT email FROM admin_emails_vistos WHERE email LIKE '%chefe%' OR email LIKE 'hmac:%'"), []);
      assert.match(relatorio(r, lista, true), new RegExp(`tire do ADMIN_EMAILS .*: conta ${chefe.id}\\.`));
      assert.ok(!relatorio(r, lista, true).includes('exemplo.com'));
      assert.match(relatorio(r, lista, true), /ficou sem ninguém na administração/);
    } finally {
      await amb.fechar();
    }
  });

  test('banco de outra versão ou de outro projeto: recusa', async () => {
    const amb = await criarAmbiente();
    try {
      await amb.db.run("INSERT INTO migracoes (versao, nome, aplicada_em) VALUES (9999, 'do futuro', 1)");
      await assert.rejects(repetirExclusoes(amb.db, []), /mais novo que este código/);
      await amb.db.run('DELETE FROM migracoes WHERE versao = 9999');
      await repetirExclusoes(amb.db, []);
      await amb.db.run('DELETE FROM migracoes WHERE versao = (SELECT MAX(versao) FROM migracoes)');
      await assert.rejects(repetirExclusoes(amb.db, []), /npm run migrar/);
      await amb.db.exec('DROP TABLE migracoes');
      await assert.rejects(repetirExclusoes(amb.db, []), /não é o do EngajaDev/);
    } finally {
      await amb.fechar();
    }
  });
});

describe('repetir as exclusões pela linha de comando', () => {
  test('o que parece produção: qualquer servidor de fora, o nome do banco da Render e o ?host= escondido', () => {
    const sim = [
      'postgres://u:s@dpg-abc123-a.virginia-postgres.render.com/ensaio?sslmode=require',
      'postgres://u:s@dpg-abc123-a/ensaio',
      'postgres://u:s@192.168.0.9/ensaio',
      'postgres://u:s@localhost.exemplo.com/ensaio',
      'postgres://u:s@127.0.0.1.exemplo.com/ensaio',
      'postgres://u:s@localhost/ensaio?host=dpg-abc123-a.virginia-postgres.render.com',
      'postgres://u:s@localhost:5433/engajadev',
    ];
    for (const url of sim) assert.equal(pareceProducao(url), true, url);
    for (const url of ['postgres://u:s@localhost:5432/ensaio', 'postgres://u:s@127.0.0.1:5432/ensaio', 'postgres://u:s@[::1]:5432/ensaio']) assert.equal(pareceProducao(url), false, url);
  });

  test('sem --producao recusa antes de ler a lista ou conectar; nenhuma mensagem mostra o endereço ou a senha', async () => {
    const segredos = ['segredo-secreto', 'servidor-secreto', 'usuario-secreto', 'banco-secreto'];
    const url = 'postgres://usuario-secreto:segredo-secreto@servidor-secreto.invalid/banco-secreto';
    const lista = gravar('ok.json', [conta(1)]);
    const rodar = async (args, DATABASE_URL = url) => {
      const r = await executar({ args, env: { DATABASE_URL } });
      for (const s of segredos) assert.ok(!r.mensagem.includes(s), r.mensagem);
      return r;
    };
    for (const args of [[lista], [lista, '--confirmar'], ['nao-existe.json']]) {
      const r = await rodar(args);
      assert.equal(r.codigo, 2);
      assert.match(r.mensagem, /parece o de produção\. Nada foi lido nem mudado/);
    }
    // Com a confirmação ele tenta mesmo: o servidor não existe, e o erro sai sem o nome dele.
    const r = await rodar([lista, '--producao']);
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /nada foi mudado: o banco não respondeu/);
    assert.equal((await rodar([lista], 'postgres://usuario-secreto:segredo-secreto@127.0.0.1:1/banco-secreto')).codigo, 1);
    assert.equal((await rodar([lista], 'isto não é endereço segredo-secreto')).codigo, 2);
    assert.equal((await rodar([lista, '--confirma'])).codigo, 2);
    assert.equal((await executar({ args: [], env: {} })).codigo, 2);
  });

  test('pelo DATABASE_URL (driver pg): mostra, exclui e na segunda vez dá zero', async () => {
    const banco = await bancoComUrl();
    try {
      const db = await abrirBanco({ url: banco.url });
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', '!', 1000)");
      await db.fechar();
      const lista = gravar('cli.json', [conta(1)]);
      const rodar = (...args) =>
        new Promise((ok, falha) => {
          const p = spawn(process.execPath, [SCRIPT, ...args], { env: { ...process.env, DATABASE_URL: banco.url } });
          let saida = '';
          p.stdout.on('data', (d) => (saida += d));
          p.stderr.on('data', (d) => (saida += d));
          p.on('error', falha);
          p.on('close', (codigo) => ok({ codigo, saida }));
        });
      assert.match((await rodar(lista)).saida, /Seriam excluídas de novo: 1/);
      const r = await rodar(lista, '--confirmar');
      assert.equal(r.codigo, 0, r.saida);
      assert.match(r.saida, /Excluídas de novo: 1\n  conta 1\n$/);
      assert.ok(!r.saida.includes('exemplo.com') && !r.saida.includes('127.0.0.1'));
      assert.match((await rodar(lista, '--confirmar')).saida, /Já estavam excluídas neste banco: 1\.[\s\S]*Excluídas de novo: 0\n$/);
      const sem = await rodar(join(pasta, 'sumiu.json'));
      assert.equal(sem.codigo, 1);
      assert.match(sem.saida, /lista de contas excluídas não existe/);
    } finally {
      await banco.fechar();
    }
  });
});

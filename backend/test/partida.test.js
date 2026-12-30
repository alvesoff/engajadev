// A partida e a saída da API de verdade (src/index.js em outro processo), com o banco atrapalhando: trava presa por outra
// conexão, banco lento, banco mudo, banco fora e SIGTERM no meio. O que precisa de várias conexões roda só num Postgres de
// verdade: npm run test:postgres -- 18 test/partida.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createServer, connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { abrirBanco as abrir, TRABALHO_LONGO } from '../src/db.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { criarPartida, limparAoSubir, motivoDaFalha } from '../src/partida.js';
import { criarPorteiro } from '../src/servidor.js';
import { criarAmbiente, criarLeitor } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';
import { abrirBanco, bancoComUrl, POSTGRES_REAL } from './postgres.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TRAVA = 7_340_021;
const PASSOS = ['configuração', 'porta', 'banco', 'migrations', 'aplicação'];
const soReal = { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function ate(condicao, ms, oque) {
  for (const fim = Date.now() + ms; Date.now() < fim; await esperar(50)) if (await condicao()) return;
  assert.fail(`não aconteceu em ${ms} ms: ${typeof oque === 'function' ? oque() : oque}`);
}

const portaLivre = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

// O Windows não entrega SIGTERM: mata o processo na hora. Lá o sinal vai por mensagem e segue a regra do Linux: chama quem
// escuta o sinal ou, sem ninguém escutando, o processo acaba.
const SINAL = "process.on('message', (s) => process.emit(s, s) || process.exit(143)); process.channel.unref();";

/** Sobe a API em outro processo. */
async function subirApi(url, env = {}) {
  const porta = await portaLivre();
  const windows = process.platform === 'win32';
  const p = spawn(process.execPath, [...(windows ? ['--import', `data:text/javascript,${encodeURIComponent(SINAL)}`] : []), 'src/index.js'], {
    cwd: RAIZ,
    env: { ...process.env, PORT: String(porta), DATABASE_URL: url, EMAIL_TRANSPORTE: 'console', ADMIN_EMAILS: 'dona@exemplo.com', ...env },
    stdio: ['ignore', 'pipe', 'pipe', ...(windows ? ['ipc'] : [])],
  });
  const api = { base: `http://127.0.0.1:${porta}`, log: '', codigo: undefined };
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (api.log += d));
  p.once('close', (codigo, sinal) => (api.codigo = codigo ?? sinal));
  api.noAr = (ms = 15_000) => ate(() => api.log.includes(`na porta ${porta}`), ms, () => `a API subir\n${api.log}`);
  api.sair = (ms) => ate(() => api.codigo !== undefined, ms, () => `a API sair\n${api.log}`);
  api.sinal = () => (windows ? p.send('SIGTERM') : p.kill('SIGTERM'));
  api.matar = async () => {
    if (api.codigo === undefined) p.kill('SIGKILL');
    await ate(() => api.codigo !== undefined, 5_000, 'o processo acabar');
  };
  /** Um pedido com prazo do próprio teste: { status, ms, corpo }. Silêncio vira status 0. */
  api.pedir = async (caminho, { ms = 30_000, corpo, cookie } = {}) => {
    const inicio = Date.now();
    try {
      const r = await fetch(api.base + caminho, {
        method: corpo ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: corpo && JSON.stringify(corpo),
        signal: AbortSignal.timeout(ms),
      });
      return { status: r.status, corpo: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0], ms: Date.now() - inicio };
    } catch (e) {
      return { status: 0, erro: e.name, ms: Date.now() - inicio };
    }
  };
  api.passos = () => api.log.split('\n').filter((l) => l.includes('"evento":"partida"')).map((l) => JSON.parse(l));
  return api;
}

/** Um banco vazio (ou já com as migrations), uma conexão à parte para segurar travas (`outra`) e uma para olhar quem está conectado. */
async function preparar({ emDia }) {
  const banco = await bancoComUrl();
  if (emDia) await (await abrir({ url: banco.url })).fechar();
  const [outra, olho] = [1, 2].map(() => new pg.Client({ connectionString: banco.url }));
  for (const c of [outra, olho]) {
    c.on('error', () => {});
    await c.connect();
  }
  return {
    url: banco.url,
    outra,
    conexoes: async () => (await olho.query("SELECT wait_event_type FROM pg_stat_activity WHERE datname = current_database() AND pid <> ALL($1::int[]) AND backend_type = 'client backend'", [[outra.processID, olho.processID]])).rows,
    fechar: async () => {
      await outra.end();
      await olho.end();
      await banco.fechar();
    },
  };
}

/** O cookie de uma conta que só lê, posta direto no banco. */
const leitorEm = (banco) => criarLeitor((sql, valores) => banco.outra.query(sql, valores));

/**
 * Um intermediário na frente do banco, que atrasa ou engole. `engolir(texto)` olha o que a API manda e devolve 'ida' (nem chega
 * ao banco), 'volta' (chega, mas a resposta se perde) ou nada; a conexão que engoliu uma vez fica muda para sempre, sem fechar.
 */
async function intermediario(url, { atrasoMs = 0, engolir = () => null } = {}) {
  const destino = new URL(url);
  const pontas = new Set();
  const meio = { engolir, recusar: false };
  const srv = createServer((daApi) => {
    const doBanco = connect(Number(destino.port), destino.hostname);
    let mudo = null;
    for (const s of [daApi, doBanco]) {
      pontas.add(s);
      s.on('error', () => {});
      s.on('close', () => [daApi, doBanco].forEach((x) => x.destroy()));
    }
    daApi.on('data', (d) => {
      mudo ??= meio.engolir(d.toString('latin1')) ?? null;
      if (mudo === 'volta') {
        mudo = 'tudo';
        doBanco.write(d);
      } else if (!mudo) doBanco.write(d);
    });
    doBanco.on('data', (d) => !mudo && setTimeout(() => daApi.writable && daApi.write(d), atrasoMs));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const endereco = new URL(url);
  endereco.port = String(srv.address().port);
  return Object.assign(meio, {
    url: endereco.href,
    fechar: () => {
      for (const s of pontas) s.destroy();
      return new Promise((ok) => srv.close(ok));
    },
  });
}

/** Nada do endereço do banco nem de e-mail no que a API escreveu. */
function semSegredo(log, url) {
  const u = new URL(url);
  for (const parte of [u.password, u.hostname, u.pathname.slice(1), `:${u.port}`, 'postgres://', 'dona@exemplo.com']) if (parte) assert.ok(!log.includes(parte), `"${parte}" apareceu no registro:\n${log}`);
}

describe('partida: prazo e registro', () => {
  test('toda conexão tem prazo, e as migrations têm um maior', soReal, async () => {
    const db = await abrirBanco({ migrar: false });
    const olhar = async (b) => (await b.get("SELECT current_setting('lock_timeout') AS trava, current_setting('statement_timeout') AS consulta, current_setting('idle_in_transaction_session_timeout') AS parada"));
    try {
      let nas;
      await migrar(db, [{ versao: 1, nome: 'olhar', rodar: async (tx) => (nas = await olhar(tx)) }]);
      assert.deepEqual(nas, { trava: '1s', consulta: '10min', parada: '15s' });
      assert.deepEqual(await olhar(db), { trava: '5s', consulta: '15s', parada: '15s' });
      assert.deepEqual(await db.transacao(olhar, TRABALHO_LONGO), { trava: '1min', consulta: '5min', parada: '15s' });
    } finally {
      await db.fechar();
    }
  });

  test('o prazo de consulta corta a consulta comum, mas não a migration nem o trabalho longo', soReal, async () => {
    const banco = await bancoComUrl();
    process.env.DATABASE_CONSULTA_MS = '300';
    const db = await abrir({ url: banco.url, migrar: false });
    try {
      const demorada = 'SELECT pg_sleep(1)';
      await assert.rejects(db.get(demorada), { code: '57014' });
      await assert.rejects(db.transacao((tx) => tx.get(demorada)), { code: '57014' });
      assert.equal((await db.get('SELECT 1 AS ok')).ok, 1, 'a conexão continua boa');
      assert.deepEqual(await migrar(db, [{ versao: 1, nome: 'demorada', sql: demorada }]), [1]);
      await db.transacao((tx) => tx.get(demorada), TRABALHO_LONGO);
    } finally {
      delete process.env.DATABASE_CONSULTA_MS;
      await db.fechar();
      await banco.fechar();
    }
  });

  test('migration andando ganha prazo próprio; depois dela volta a valer o da partida', async () => {
    const erros = [];
    let codigo;
    const partida = criarPartida({ prazoMs: 100, sair: (c) => (codigo = c), escreverErro: (m) => erros.push(m), registro: { linha: () => {} } });
    await partida.passo('migrations', async () => {
      partida.prorrogar(1_000);
      await esperar(300);
    });
    assert.equal(codigo, undefined);
    partida.passo('aplicação', () => new Promise(() => {}));
    await esperar(250);
    assert.equal(codigo, 1);
    assert.match(erros[0], /prazo de 0.1 s \[passo: aplicação/);
  });

  test('enquanto a API sobe: saúde responde 503 na hora e os outros pedidos esperam por ela, com limite', async () => {
    for (const fim of ['entregar', 'desistir', 'passar do limite']) {
      const porteiro = criarPorteiro({ esperaMs: fim === 'passar do limite' ? 150 : 5_000 });
      const servidor = http.createServer(porteiro.atender);
      await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
      const base = `http://127.0.0.1:${servidor.address().port}`;
      try {
        const saude = await fetch(`${base}/api/saude`);
        assert.equal(saude.status, 503);
        assert.equal(saude.headers.get('retry-after'), '5');
        assert.equal((await saude.json()).ok, false);
        const esperando = fetch(`${base}/api/posts?x=1`, { method: 'POST', body: 'corpo inteiro' });
        await esperar(80);
        if (fim === 'desistir') porteiro.desistir();
        if (fim === 'entregar') {
          porteiro.entregar(async (req, res) => {
            let corpo = '';
            for await (const d of req) corpo += d;
            res.end(`${req.method} ${req.url} ${corpo}`);
          });
          assert.equal(await (await esperando).text(), 'POST /api/posts?x=1 corpo inteiro');
          assert.equal((await fetch(`${base}/api/saude`)).status, 200);
        } else {
          const r = await esperando;
          assert.equal(r.status, 503, fim);
          assert.match((await r.json()).erro, /está iniciando/);
        }
      } finally {
        servidor.closeAllConnections();
        await new Promise((ok) => servidor.close(ok));
      }
    }
  });

  test('passo que não termina: no prazo, diz qual foi, solta o banco e sai com erro', async () => {
    const linhas = [];
    let soltou = 0;
    const codigo = await new Promise((sair) => {
      const partida = criarPartida({ prazoMs: 80, sair, aoDesistir: async () => (soltou += 1), escreverErro: (m) => linhas.push(m), registro: { linha: (_n, d) => linhas.push(d.passo) } });
      partida.passo('banco', async () => {}).then(() => partida.passo('migrations', () => new Promise(() => {})));
    });
    assert.equal(codigo, 1);
    assert.equal(soltou, 1);
    assert.equal(linhas[0], 'banco');
    assert.match(linhas[1], /^\[erro\] a API não subiu: a partida passou do prazo de 0.08 s \[passo: migrations, /);
    assert.equal(linhas.length, 2);
  });

  test('limpeza que falha ou não termina só avisa, e as outras rodam', async () => {
    const db = await abrirBanco();
    const avisos = [];
    try {
      await limparAoSubir(
        db,
        {
          quebrada: async (tx) => {
            await tx.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', 'x', 0)");
            await tx.run('DELETE FROM tabela_que_nao_existe');
          },
          boa: (tx) => tx.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Bia', 'bia', 'bia@exemplo.com', 'x', 0)"),
          demorada: () => esperar(600),
        },
        { prazoMs: 300, avisar: (m) => avisos.push(m) },
      );
      assert.equal(avisos.length, 2);
      assert.match(avisos[0], /a limpeza "quebrada" ficou para a próxima subida: .*tabela_que_nao_existe.*42P01/);
      assert.match(avisos[1], /a limpeza "demorada" ficou para a próxima subida: passou do prazo/);
      await esperar(400);
      assert.deepEqual(await db.all('SELECT usuario FROM usuarios'), [{ usuario: 'bia' }], 'a que falhou é desfeita inteira');
    } finally {
      await db.fechar();
    }
  });

  test('o motivo da falha não leva endereço, usuário nem e-mail', () => {
    const erro = (mensagem, campos) => Object.assign(new Error(mensagem), campos);
    for (const [e, esperado] of [
      [erro('getaddrinfo ENOTFOUND dpg-abc-a', { code: 'ENOTFOUND' }), 'o banco não aceitou a conexão (ENOTFOUND)'],
      [erro('connect EHOSTUNREACH 10.1.2.3:5432', { code: 'EHOSTUNREACH' }), 'falha EHOSTUNREACH'],
      [erro('no pg_hba.conf entry for host "10.1.2.3", user "dona"', { code: '28000', severity: 'FATAL' }), 'o banco recusou o acesso (28000)'],
      [erro('password authentication failed for user "dona"', { code: '28P01', severity: 'FATAL' }), 'o banco recusou a senha (28P01)'],
      [erro('valor ana@exemplo.com inválido', { code: '22P02', severity: 'ERROR' }), 'valor [e-mail-removido] inválido (22P02)'],
    ]) assert.equal(motivoDaFalha(e), esperado);
  });
});

test('denunciar perfil e seguir, com a tabela presa no banco: 503 no prazo, nada gravado, e voltam sozinhos', soReal, async () => {
  const antes = process.env.DATABASE_CONSULTA_MS;
  process.env.DATABASE_CONSULTA_MS = '1000';
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], seguirNoAr: true });
  try {
    const [chefe, ana, bia] = [await amb.pessoa('chefe'), await amb.pessoa('ana'), await amb.pessoa('bia')];
    const denunciar = () => ana.post('/api/usuarios/bia/denuncias', { motivo: 'spam' });
    const seguir = () => ana.post('/api/usuarios/bia/seguir', {});
    const pedidos = {
      denunciar,
      seguir,
      'deixar de seguir': () => ana.del('/api/usuarios/bia/seguir'),
      seguidores: () => ana.get('/api/usuarios/bia/seguidores'),
      seguindo: () => ana.get('/api/usuarios/bia/seguindo'),
      'fila da moderação': () => chefe.get('/api/admin/denuncias'),
      manter: () => chefe.post(`/api/admin/denuncias/perfis/${bia.id}/manter`),
      limpar: () => chefe.post(`/api/admin/denuncias/perfis/${bia.id}/limpar`),
    };
    await amb.db.transacao(async (tx) => {
      await tx.exec('LOCK TABLE denuncias_perfis, seguidores IN ACCESS EXCLUSIVE MODE');
      await Promise.all(
        Object.entries(pedidos).map(async ([nome, pedir]) => {
          const inicio = Date.now();
          const r = await pedir();
          assert.equal(r.status, 503, `${nome}: ${r.texto}`);
          assert.ok(Date.now() - inicio < 5_000, `${nome} levou ${Date.now() - inicio} ms`);
        }),
      );
    });
    const n = await amb.db.get('SELECT (SELECT COUNT(*) FROM denuncias_perfis) + (SELECT COUNT(*) FROM seguidores) AS n');
    assert.equal(Number(n.n), 0);
    assert.equal((await denunciar()).status, 201);
    assert.equal((await seguir()).status, 200);
    assert.equal((await chefe.get('/api/admin/denuncias')).body.perfis.length, 1);
  } finally {
    if (antes === undefined) delete process.env.DATABASE_CONSULTA_MS;
    else process.env.DATABASE_CONSULTA_MS = antes;
    await amb.fechar();
  }
});

test('foto, histórico e prévia, com as tabelas presas no banco: 503 no prazo, nada gravado, e voltam sozinhos', soReal, async () => {
  const antes = process.env.DATABASE_CONSULTA_MS;
  process.env.DATABASE_CONSULTA_MS = '1000';
  let responder;
  const rede = new Promise((ok) => (responder = ok));
  const falhas = [];
  const amb = await criarAmbiente({
    seguirNoAr: true,
    previaNoAr: true,
    previa: { buscar: () => rede.then(() => new Response(JSON.stringify({ title: 'Filas no Node' }), { headers: { 'content-type': 'application/json' } })) },
    escreverLog: (linha) => falhas.push(linha),
  });
  try {
    const [ana, bia] = [await amb.pessoa('ana'), await amb.pessoa('bia')];
    const foto = { pequena: FOTOS[192], grande: FOTOS[320] };
    const { body: daAna } = await ana.put('/api/conta/foto', foto);
    await bia.post('/api/usuarios/ana/seguir', {});
    assert.equal((await ana.post('/api/posts', { url: 'https://dev.to/ana/filas-1ab', titulo: 'Filas' })).status, 201);
    const quantas = async () => Number((await amb.db.get('SELECT (SELECT COUNT(*) FROM fotos_perfil) * 10 + (SELECT COUNT(*) FROM previas) AS n')).n);
    const pedidos = {
      'ver a foto': () => bia.get(daAna.foto),
      'pôr a foto': () => bia.put('/api/conta/foto', foto),
      'remover a foto': () => ana.del('/api/conta/foto'),
      histórico: () => ana.get('/api/historico'),
      feed: () => bia.get('/api/posts'),
      'capa da prévia': () => bia.get(`/api/previa/imagens/${'a'.repeat(22)}.jpg`),
    };
    await amb.db.transacao(async (tx) => {
      await tx.exec('LOCK TABLE fotos_perfil, previas, previa_imagens, notificacoes IN ACCESS EXCLUSIVE MODE');
      responder(); // a busca em segundo plano termina agora e também encontra a tabela presa
      await Promise.all(
        Object.entries(pedidos).map(async ([nome, pedir]) => {
          const inicio = Date.now();
          const r = await pedir();
          assert.equal(r.status, 503, `${nome}: ${r.texto}`);
          assert.ok(Date.now() - inicio < 5_000, `${nome} levou ${Date.now() - inicio} ms`);
        }),
      );
      await ate(() => falhas.some((l) => l.includes('"previa"')), 5_000, () => `a busca em segundo plano desistir\n${falhas.join('\n')}`);
    });
    assert.equal(await quantas(), 10, 'só a foto que já estava');
    assert.equal((await fetch(amb.base + daAna.foto, { headers: { cookie: bia.cookie } })).status, 200);
    assert.equal((await pedidos['pôr a foto']()).status, 200);
    assert.equal((await pedidos.feed()).status, 200);
    await ate(async () => (await quantas()) === 21, 5_000, 'a prévia entrar na visita seguinte');
    const historico = await pedidos.histórico();
    assert.equal(historico.status, 200);
    assert.equal(historico.body.seguidores.length, 1);
    assert.equal((await pedidos['remover a foto']()).status, 200);
    assert.equal((await pedidos['capa da prévia']()).status, 404);
  } finally {
    if (antes === undefined) delete process.env.DATABASE_CONSULTA_MS;
    else process.env.DATABASE_CONSULTA_MS = antes;
    await amb.fechar();
  }
});

describe('partida e saída num Postgres de verdade', soReal, () => {
  const cenario = (nome, opcoes, fn) =>
    test(nome, { timeout: 60_000 }, async () => {
      const banco = await preparar(opcoes);
      const abertos = [];
      try {
        await fn(banco, async (url, env) => {
          const api = await subirApi(url, env);
          abertos.push(() => api.matar());
          return api;
        }, async (op) => {
          const meio = await intermediario(banco.url, op);
          abertos.push(() => meio.fechar());
          return meio;
        });
      } finally {
        for (const fechar of abertos) await fechar();
        await banco.fechar();
      }
    });
  const prender = (banco) => banco.outra.query(`SELECT pg_advisory_lock(${TRAVA})`);

  cenario('trava das migrations presa por outra conexão e banco em dia: sobe sem pedir a trava', { emDia: true }, async (banco, subir) => {
    await prender(banco);
    const api = await subir(banco.url);
    await api.noAr();
    assert.equal((await fetch(`${api.base}/api/saude`)).status, 200);
    const passos = api.passos();
    assert.deepEqual(passos.map((p) => p.passo), PASSOS, 'uma linha por passo, na ordem');
    assert.deepEqual(passos[3].aplicadas, []);
    semSegredo(api.log, banco.url);
  });

  cenario('trava presa e migrations por aplicar: avisa, tenta de novo e aplica quando a trava é solta', { emDia: false }, async (banco, subir) => {
    await prender(banco);
    const api = await subir(banco.url);
    await ate(() => api.passos().length >= 3, 10_000, 'o banco conectar');
    const saude = await api.pedir('/api/saude');
    assert.equal(saude.status, 503);
    assert.ok(saude.ms < 1_000, 'com a API subindo, a saúde responde na hora');
    const quemChegou = api.pedir('/api/termos');
    await ate(() => api.log.includes('nova tentativa 1/5'), 12_000, () => `o aviso da trava\n${api.log}`);
    await banco.outra.query(`SELECT pg_advisory_unlock(${TRAVA})`);
    await api.noAr();
    assert.equal((await quemChegou).status, 200, 'quem chegou antes foi atendido');
    assert.deepEqual(api.passos()[3].aplicadas, MIGRACOES.map((m) => m.versao));
  });

  cenario('trava que nunca é solta: a migração desiste com o motivo', { emDia: false }, async (banco) => {
    await prender(banco);
    const db = await abrir({ url: banco.url, migrar: false });
    const avisos = [];
    try {
      const prazo = esperar(8_000).then(() => assert.fail('continua esperando a trava'));
      await assert.rejects(Promise.race([migrar(db, MIGRACOES, { esperaTravaMs: 200, tentativas: 3, pausaMs: 20, avisar: (m) => avisos.push(m) }), prazo]), { message: 'outra conexão segura a trava das migrations há tempo demais' });
      assert.equal(avisos.length, 2);
    } finally {
      await db.encerrar(0);
    }
  });

  cenario('trava presa além do prazo da partida: sai com erro claro e não deixa conexão no banco', { emDia: false }, async (banco, subir) => {
    await prender(banco);
    const api = await subir(banco.url, { PARTIDA_PRAZO_SEGUNDOS: '3' });
    await api.sair(12_000);
    assert.equal(api.codigo, 1);
    assert.match(api.log, /a API não subiu: a partida passou do prazo de 3 s \[passo: migrations, 3 s de partida\]/);
    await ate(async () => (await banco.conexoes()).length === 0, 2_000, 'as conexões saírem do banco');
    semSegredo(api.log, banco.url);
  });

  cenario('limpeza da partida que falha ou espera uma tabela em uso: só avisa, e a API abre', { emDia: true }, async (banco, subir) => {
    await banco.outra.query('ALTER TABLE seguidores RENAME TO seguidores_fora');
    await banco.outra.query('BEGIN; LOCK TABLE denuncias_perfis IN ACCESS EXCLUSIVE MODE');
    const api = await subir(banco.url);
    await api.noAr();
    assert.equal((await fetch(`${api.base}/api/saude`)).status, 200);
    assert.match(api.log, /a limpeza "seguir pessoas" ficou para a próxima subida: .*\(42P01\)/);
    assert.match(api.log, /a limpeza "denúncias de perfil" ficou para a próxima subida: outra conexão está segurando a trava do banco/);
    assert.doesNotMatch(api.log, /a limpeza "fotos de perfil" ficou/, 'a que não depende delas roda');
    semSegredo(api.log, banco.url);
  });

  cenario('banco lento, que responde: sobe', { emDia: true }, async (banco, subir, porNoMeio) => {
    const lento = await porNoMeio({ atrasoMs: 200 });
    const api = await subir(lento.url);
    await api.noAr(20_000);
    const passos = api.passos();
    assert.deepEqual(passos.map((p) => p.passo), PASSOS);
    assert.ok(passos[2].ms >= 200, 'a linha do passo mostra onde o tempo foi');
  });

  cenario('banco que se cala no meio da migração: sai no prazo e diz em que passo parou', { emDia: false }, async (banco, subir, porNoMeio) => {
    const mudo = await porNoMeio({ engolir: (t) => (t.includes('pg_advisory') ? 'ida' : null) });
    const api = await subir(mudo.url, { PARTIDA_PRAZO_SEGUNDOS: '3' });
    await api.sair(15_000);
    assert.equal(api.codigo, 1);
    assert.match(api.log, /a partida passou do prazo de 3 s \[passo: migrations/);
    semSegredo(api.log, mudo.url);
  });

  cenario('banco fora do ar: avisa, sai no prazo com erro e sem mostrar o endereço', { emDia: true }, async (banco, subir) => {
    const fora = new URL(banco.url);
    fora.port = String(await portaLivre());
    const api = await subir(fora.href, { PARTIDA_PRAZO_SEGUNDOS: '7' });
    await api.sair(15_000);
    assert.equal(api.codigo, 1);
    assert.match(api.log, /ainda não aceita conexão \(ECONNREFUSED\); nova tentativa 1\/11/);
    assert.match(api.log, /a API não subiu: a partida passou do prazo de 7 s \[passo: banco/);
    semSegredo(api.log, fora.href);
  });

  cenario('senha do banco errada: sai na hora com o motivo', { emDia: true }, async (banco, subir) => {
    const errada = new URL(banco.url);
    errada.password = 'senha-errada';
    const api = await subir(errada.href);
    await api.sair(15_000);
    assert.equal(api.codigo, 1);
    assert.match(api.log, /a API não subiu: o banco recusou a senha \(28P01\) \[passo: banco/);
    semSegredo(api.log, errada.href);
  });

  cenario('com a API no ar, o banco emudece: a saúde diz isso em segundos, nada fica sem resposta e tudo volta sozinho', { emDia: true }, async (banco, subir, porNoMeio) => {
    const meio = await porNoMeio();
    const api = await subir(meio.url, { DATABASE_CONSULTA_MS: '1000', DATABASE_ESPERA_MS: '3000' });
    await api.noAr();
    const cookie = await leitorEm(banco);
    meio.engolir = () => 'ida';
    const [saude, feed, premios] = await Promise.all([api.pedir('/api/saude'), api.pedir('/api/posts', { cookie }), api.pedir('/api/premios', { cookie })]);
    assert.equal(saude.status, 503);
    assert.ok(saude.ms < 4_500, `a saúde levou ${saude.ms} ms`);
    for (const r of [feed, premios]) assert.equal(r.status, 503, JSON.stringify(r));
    meio.engolir = () => null;
    assert.equal((await api.pedir('/api/premios', { cookie })).status, 200, 'as conexões mudas foram trocadas');
    assert.equal((await api.pedir('/api/saude')).status, 200);
    assert.equal(api.codigo, undefined);
  });

  cenario('a resposta do COMMIT se perde: 503, e repetir o pedido não publica nem cobra de novo', { emDia: true }, async (banco, subir, porNoMeio) => {
    const meio = await porNoMeio();
    const api = await subir(meio.url, { DATABASE_CONSULTA_MS: '500' });
    await api.noAr();
    const conta = await api.pedir('/api/auth/cadastro', { corpo: { nome: 'Ana', usuario: 'ana', email: 'ana@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true } });
    assert.equal(conta.status, 201);
    const { cookie } = conta;
    await banco.outra.query("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES ($1, 'curtida_recebida', 'criador', 10, 1)", [conta.corpo.id]);
    await banco.outra.query("INSERT INTO premios (nome, custo, estoque, tipo, criado_em) VALUES ('Caneca', 4, 5, 'brinde', 1)");
    const perderCommit = () => {
      let perdeu = false;
      meio.engolir = (t) => (!perdeu && t.includes('COMMIT') ? ((perdeu = true), 'volta') : null);
    };
    const quantos = async (tabela) => Number((await banco.outra.query(`SELECT COUNT(*) AS n FROM ${tabela}`)).rows[0].n);

    const post = { url: 'https://dev.to/ana/filas', titulo: 'Filas' };
    perderCommit();
    assert.equal((await api.pedir('/api/posts', { corpo: post, cookie })).status, 503);
    assert.equal(await quantos('posts'), 1, 'o COMMIT chegou ao banco');
    const denovo = await api.pedir('/api/posts', { corpo: post, cookie });
    assert.equal(await quantos('posts'), 1);
    assert.deepEqual([denovo.status, denovo.corpo.repetido], [200, true], JSON.stringify(denovo));

    const resgate = { chave: 'tentativa-0001', custo: 4 };
    perderCommit();
    assert.equal((await api.pedir('/api/premios/1/resgatar', { corpo: resgate, cookie })).status, 503);
    assert.equal((await api.pedir('/api/premios/1/resgatar', { corpo: resgate, cookie })).status, 200, 'devolve o que já foi feito');
    assert.equal(await quantos('resgates'), 1);
  });

  cenario('SIGTERM no meio da partida, esperando a trava: sai e a conexão some do banco', { emDia: false }, async (banco, subir) => {
    await prender(banco);
    const api = await subir(banco.url);
    await ate(async () => (await banco.conexoes()).some((c) => c.wait_event_type === 'Lock'), 15_000, () => `a API esperar a trava\n${api.log}`);
    api.sinal();
    await api.sair(5_000);
    await ate(async () => (await banco.conexoes()).length === 0, 2_000, 'as conexões saírem do banco');
    assert.doesNotMatch(api.log, /não subiu/);
  });

  cenario('SIGTERM com a API parada: sai sem erro e fecha todas as conexões', { emDia: true }, async (banco, subir) => {
    const api = await subir(banco.url);
    await api.noAr();
    const cookie = await leitorEm(banco);
    for (const r of await Promise.all(Array.from({ length: 5 }, () => api.pedir('/api/premios', { cookie })))) assert.equal(r.status, 200);
    assert.ok((await banco.conexoes()).length > 0);
    api.sinal();
    await api.sair(5_000);
    assert.equal(api.codigo, 0, api.log);
    assert.deepEqual(await banco.conexoes(), []);
  });

  cenario('busca de prévia que nunca responde: não segura a partida nem a saída', { emDia: true }, async (banco, subir) => {
    await banco.outra.query("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', 'x', 0)");
    for (let i = 0; i < 30; i += 1) {
      const url = `https://dev.to/ana/filas-${i}ab`;
      await banco.outra.query("INSERT INTO posts (usuario_id, url, rede, titulo, criado_em) VALUES (1, $1, 'devto', 'Filas', $2)", [url, Date.now()]);
    }
    // A internet deste processo é de mentira: avisa que foi chamada e se cala.
    const muda = `data:text/javascript,${encodeURIComponent("globalThis.fetch = () => (console.log('BUSCA'), new Promise(() => {}))")}`;
    const api = await subir(banco.url, { PREVIA_BUSCA: '1', NODE_OPTIONS: `--import ${muda}` });
    await api.noAr();
    assert.doesNotMatch(api.log, /BUSCA/, 'a partida não busca nada');
    const feed = await api.pedir('/api/posts', { cookie: await leitorEm(banco) });
    assert.equal(feed.status, 200);
    assert.ok(feed.ms < 2_000, `o feed levou ${feed.ms} ms`);
    await ate(() => api.log.includes('BUSCA'), 5_000, () => `a busca começar\n${api.log}`);
    const inicio = Date.now();
    api.sinal();
    await api.sair(5_000);
    assert.equal(api.codigo, 0, api.log);
    assert.ok(Date.now() - inicio < 2_000, `a saída levou ${Date.now() - inicio} ms`);
    assert.deepEqual(await banco.conexoes(), []);
  });

  cenario('SIGTERM com um pedido preso no banco: sai em menos de 10 s e a conexão some do banco', { emDia: true }, async (banco, subir) => {
    const api = await subir(banco.url);
    await api.noAr();
    const cookie = await leitorEm(banco);
    await banco.outra.query('BEGIN; LOCK TABLE premios IN ACCESS EXCLUSIVE MODE');
    api.pedir('/api/premios', { cookie });
    await ate(async () => (await banco.conexoes()).some((c) => c.wait_event_type === 'Lock'), 5_000, 'o pedido esperar a tabela');
    api.sinal();
    await api.sair(9_800);
    await ate(async () => (await banco.conexoes()).length === 0, 1_000, 'as conexões saírem do banco');
  });
});

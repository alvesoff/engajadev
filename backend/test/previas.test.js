import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco } from './postgres.js';
import { analisarLink } from '../src/redes.js';
import { hostInterno } from '../src/endereco.js';
import { FONTES, textoPuro, siteDoLink } from '../src/previa-fontes.js';
import { criarPrevias } from '../src/previas.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';

const enderecoDe = (bruto) => {
  const { url, rede } = analisarLink(bruto);
  return FONTES[rede]?.endereco(new URL(url)) ?? null;
};
const vazia = (site) => ({ titulo: null, descricao: null, imagem: null, site });
const VIDEO = 'https://youtu.be/dQw4w9WgXcQ';
const ate = async (cond) => {
  for (let i = 0; i < 100; i++) {
    if (await cond()) return;
    await new Promise((ok) => setTimeout(ok, 20));
  }
  assert.fail('não aconteceu a tempo');
};

/** As APIs das redes, de mentira, neste computador. `buscar` troca só o host: redirecionamento, prazo e bytes são de verdade. */
async function redesFalsas() {
  const pedidos = [];
  let responder = () => {};
  const srv = createServer((req, res) => {
    pedidos.push({ url: req.url, headers: req.headers });
    responder(req, res);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return {
    base,
    pedidos,
    chamadas: [],
    responder: (fn) => (responder = fn),
    json: (dados, status = 200) => (responder = (_req, res) => res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(dados))),
    buscar(endereco, opcoes) {
      this.chamadas.push(endereco);
      const u = new URL(endereco);
      return fetch(base + u.pathname + u.search, opcoes);
    },
    zerar() {
      pedidos.length = 0;
      this.chamadas.length = 0;
    },
    fechar: () => {
      srv.closeAllConnections();
      return new Promise((ok) => srv.close(ok));
    },
  };
}

describe('link com endereço interno', () => {
  test('IP escrito (em qualquer forma) e nome de rede interna são recusados', () => {
    for (const link of [
      'https://127.0.0.1', 'http://2130706433', 'http://0x7f.1', 'http://0177.0.0.1', 'http://127.1', 'http://169.254.169.254/latest/meta-data',
      'http://10.0.0.5/x', 'http://100.64.0.1', 'https://8.8.8.8', 'http://127.0.0.1.', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[fe80::1]/',
      'http://intranet.local', 'http://api.internal/x', 'http://a.localhost', 'http://x.lan', 'http://roteador.home.arpa', 'http://LOCAL.LOCAL.',
      'http://ana:senha@dev.to/x', 'ftp://dev.to/x', 'http://１２７.0.0.1',
    ]) {
      assert.equal(analisarLink(link), null, link);
    }
  });

  test('site público com nome parecido continua valendo', () => {
    for (const link of ['https://local.dev/x', 'https://internal.com.br/x', 'https://meulocal.com', 'https://1.1.1.1.com/x', 'https://homelan.net', 'https://teste.dev']) {
      assert.ok(analisarLink(link), link);
    }
    assert.equal(hostInterno('dev.to'), false);
  });
});

describe('de onde sai a prévia', () => {
  test('o endereço é sempre fixo, montado com o código do post', () => {
    const yt = 'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ';
    for (const link of [VIDEO, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://youtube.com/live/dQw4w9WgXcQ']) {
      assert.equal(enderecoDe(link), yt, link);
    }
    assert.equal(enderecoDe('https://dev.to/ana_dev/filas-no-node-1ab'), 'https://dev.to/api/articles/ana_dev/filas-no-node-1ab');
    assert.equal(enderecoDe('https://github.com/nodejs/node'), 'https://api.github.com/repos/nodejs/node');
    assert.equal(enderecoDe('https://github.com/nodejs/node/pull/12'), 'https://api.github.com/repos/nodejs/node/issues/12');
    assert.equal(enderecoDe('https://www.tabnews.com.br/ana/um-post'), 'https://www.tabnews.com.br/api/v1/contents/ana/um-post');
  });

  test('link que não é de post, tentativa de sair do endereço e redes sem busca não geram pedido', () => {
    for (const link of [
      'https://youtube.com/@canal', 'https://youtube.com/watch?v=abc', 'https://youtu.be/..%2F..%2Fx', 'https://youtu.be/dQw4w9WgXcQ%26x', 'https://x.com/jack/status/20', 'https://twitter.com/jack/status/20',
      'https://dev.to/ana', 'https://sub.dev.to/ana/x', 'https://dev.to/ana/x%2F..%2F..%2Fusers', 'https://dev.to/ana/x%3Fa=1', 'https://github.com/nodejs', 'https://github.com/a/%2e%2e',
      'https://github.com/a/..%2f..', 'https://github.com/nodejs/node/blob/main/README.md', 'https://gist.github.com/a/b', 'https://tabnews.com.br/ana',
      'https://linkedin.com/posts/ana_x-1', 'https://lnkd.in/p/abc', 'https://instagram.com/p/abc', 'https://medium.com/@ana/x', 'https://blog.com.br/x',
    ]) {
      assert.equal(enderecoDe(link), null, link);
    }
  });

  test('o nome do site sai do endereço', () => {
    assert.equal(siteDoLink('https://lnkd.in/p/abc', 'linkedin'), 'LinkedIn');
    assert.equal(siteDoLink('https://blog.exemplo.com/x', 'outra'), 'blog.exemplo.com');
  });

  test('texto puro: sem controle, sem inverter a direção, uma linha só, tamanho certo e emoji inteiro', () => {
    assert.equal(textoPuro('  a\u0000b\n\tc\u202Ed\u200Be\u001b[31m ', 50), 'a b c d e [31m');
    assert.equal(textoPuro('👩‍💻 dev', 50), '👩‍💻 dev');
    assert.equal(textoPuro('😀😀😀😀', 3), '😀😀…');
    assert.equal(textoPuro('x\ud800y', 9), 'x\ufffdy');
    assert.equal([...textoPuro('a'.repeat(1e6), 200)].length, 200);
    assert.equal(textoPuro('a\u200cb\u3164c\u{e0041}\u{e007f}d', 50), 'a b c d');
    assert.equal(textoPuro('Ação à toa, 1️⃣ e Việt', 50), 'Ação à toa, 1️⃣ e Việt'.normalize('NFC'));
    assert.equal(textoPuro('açaí'.normalize('NFD'), 50), 'açaí');
    assert.equal(textoPuro(`e${'\u0336'.repeat(80)}fim`, 200), 'e\u0336\u0336fim');
    for (const v of ['\u3164\u200c', '\u{e0020}\u{e0041}', '\u200d', '\u0301\u0301\u0301', '\u2800 \u115f']) assert.equal(textoPuro(v, 10), null, escape(v));
    for (const v of [null, undefined, 5, {}, ['a'], '', ' \n ']) assert.equal(textoPuro(v, 10), null);
  });
});

describe('busca da prévia', () => {
  let redes;
  before(async () => {
    redes = await redesFalsas();
  });
  after(() => redes.fechar());
  beforeEach(() => redes.zerar());

  const montar = (ajustes = {}) => {
    const relogio = { agora: 1_000_000 };
    const anotado = [];
    const p = criarPrevias({ db: null, agora: () => relogio.agora, buscar: (u, o) => redes.buscar(u, o), anotar: (rede, r) => anotado.push(`${rede} ${r}`), ...ajustes });
    return { p, relogio, anotado, obter: (url, pessoa = 1) => p.obter(analisarLink(url), pessoa) };
  };

  test('traz o título e guarda: o segundo pedido não sai de novo', async () => {
    redes.json({ title: 'Um\u0000 vídeo', thumbnail_url: 'https://fora.com/x.jpg' });
    const { obter, anotado } = montar();
    const esperado = { titulo: 'Um vídeo', descricao: null, imagem: null, site: 'YouTube' };
    assert.deepEqual(await Promise.all([obter(VIDEO), obter(VIDEO, 2)]), [esperado, esperado]);
    assert.deepEqual(await obter(VIDEO), esperado);
    assert.equal(redes.pedidos.length, 1);
    assert.deepEqual(anotado, ['youtube ok']);
    const { headers } = redes.pedidos[0];
    assert.equal(headers['user-agent'], 'EngajaDev/1.0 (previa de link)');
    for (const h of ['cookie', 'authorization', 'referer', 'origin', 'x-forwarded-for']) assert.equal(headers[h], undefined, h);
  });

  test('cada rede: título e descrição da resposta', async () => {
    const { obter } = montar();
    redes.json({ title: 'Filas', description: 'No Node' });
    assert.deepEqual(await obter('https://dev.to/ana/filas'), { titulo: 'Filas', descricao: 'No Node', imagem: null, site: 'Dev.to' });
    redes.json({ full_name: 'ana/repo', description: null, title: 'outro' });
    assert.deepEqual(await obter('https://github.com/ana/repo'), { titulo: 'ana/repo', descricao: null, imagem: null, site: 'GitHub' });
    redes.json({ title: 'Um bug', body: 'x' });
    assert.deepEqual(await obter('https://github.com/ana/repo/issues/3'), { titulo: 'Um bug', descricao: null, imagem: null, site: 'GitHub' });
    redes.json({ title: 'Post', body: '# Oi\n\n**negrito** e [link](https://x.com)' });
    assert.deepEqual(await obter('https://tabnews.com.br/ana/post'), { titulo: 'Post', descricao: 'Oi negrito e link', imagem: null, site: 'TabNews' });
  });

  test('LinkedIn, Instagram, X, Medium e site comum: só o nome do site, e nenhum pedido sai', async () => {
    const { obter } = montar();
    assert.deepEqual(await obter('https://lnkd.in/p/abc'), vazia('LinkedIn'));
    assert.deepEqual(await obter('https://www.instagram.com/p/abc'), vazia('Instagram'));
    assert.deepEqual(await obter('https://x.com/jack/status/20'), vazia('X'));
    assert.deepEqual(await obter('https://medium.com/@ana/x'), vazia('Medium'));
    assert.deepEqual(await obter('https://blog.com.br/x'), vazia('blog.com.br'));
    assert.equal(redes.chamadas.length, 0);
  });

  test('redirecionamento não é seguido, nem para 127.0.0.1 nem para o mesmo host', async () => {
    for (const destino of [`${redes.base}/segredo`, 'http://169.254.169.254/latest/meta-data', '/outro']) {
      redes.zerar();
      redes.responder((_req, res) => res.writeHead(302, { location: destino }).end());
      const { obter } = montar();
      assert.equal(await obter(VIDEO), null);
      assert.equal(redes.pedidos.length, 1, destino);
    }
  });

  test('resposta infinita, gigante ou bomba compactada: para no limite de bytes', async () => {
    let enviados = 0;
    let fechou = false;
    redes.responder((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.on('close', () => (fechou = true));
      const mandar = () => {
        while (!res.destroyed) {
          enviados += 65536;
          if (!res.write(Buffer.alloc(65536, 32))) return res.once('drain', mandar);
        }
      };
      mandar();
    });
    const a = montar();
    assert.equal(await a.obter(VIDEO), null);
    assert.deepEqual(a.anotado, ['youtube grande']);
    await ate(() => fechou);
    assert.ok(enviados < 20 * 1024 * 1024, `leu ${enviados}`);

    const bomba = gzipSync(Buffer.alloc(50 * 1024 * 1024, 32));
    redes.responder((_req, res) => res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }).end(bomba));
    const b = montar();
    assert.equal(await b.obter(VIDEO), null);
    assert.deepEqual(b.anotado, ['youtube grande']);
  });

  test('servidor que não responde ou pinga um byte por vez: para no prazo total', async () => {
    let pingo;
    for (const responder of [
      () => {},
      (_req, res) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        pingo = setInterval(() => res.write(' '), 20);
      },
    ]) {
      redes.responder(responder);
      const { obter, anotado } = montar({ prazoMs: 300 });
      const inicio = Date.now();
      assert.equal(await obter(VIDEO), null);
      assert.ok(Date.now() - inicio < 2000);
      assert.deepEqual(anotado, ['youtube tempo']);
    }
    clearInterval(pingo);
  });

  test('o prazo não depende do fetch: vale mesmo que ele ignore o sinal, no corpo ou antes da resposta', async () => {
    let fechou = false;
    redes.responder((_q, res) => {
      res.on('close', () => (fechou = true));
      res.writeHead(200, { 'content-type': 'application/json' }).flushHeaders();
    });
    const presa = new Promise((ok) => setTimeout(ok, 2000, 'presa').unref());
    for (const buscar of [(u, { signal: _fora, ...o }) => redes.buscar(u, o), () => new Promise(() => {})]) {
      const { obter, anotado } = montar({ buscar, prazoMs: 200, simultaneos: 1 });
      assert.equal(await Promise.race([obter(VIDEO), presa]), null);
      assert.equal(await Promise.race([obter('https://youtu.be/aaaaaaaaaaa'), presa]), null);
      assert.deepEqual(anotado, ['youtube tempo', 'youtube tempo'], 'a segunda busca achou a vaga livre');
    }
    await ate(() => fechou);
  });

  test('o prazo vale mesmo com o coletor de lixo rodando no meio da resposta, e as vagas voltam', async () => {
    const { stdout } = await promisify(execFile)(process.execPath, ['--expose-gc', fileURLToPath(new URL('./previas-coletor.mjs', import.meta.url))], { timeout: 20_000 });
    const r = JSON.parse(stdout);
    assert.deepEqual(r.resultados, Array(8).fill(null));
    assert.ok(r.demora <= 5000, `demorou ${r.demora} ms`);
    assert.equal(r.cheio, true);
    assert.equal(r.depois, 'Voltou');
    assert.deepEqual(r.motivos, [...Array(8).fill('tempo'), 'ok']);
    assert.equal(r.abertas, 0, 'a conexão de quem passou do prazo é fechada');
  });

  test('uma pessoa só não gasta os pedidos de todos no GitHub', async () => {
    redes.json({ full_name: 'a/b' });
    const { p, obter, anotado, relogio } = montar({ porPessoaMin: 1000 });
    const { porPessoa, maximo } = FONTES.github.limite;
    assert.ok(porPessoa * 4 <= maximo);
    for (let i = 0; i < porPessoa; i++) assert.equal((await obter(`https://github.com/a/r${i}`)).titulo, 'a/b');
    assert.equal(await obter('https://github.com/a/outro'), null);
    assert.equal(anotado.at(-1), 'github limite_pessoa');
    assert.equal((await obter('https://github.com/a/outro', 2)).titulo, 'a/b');
    redes.json({ title: 'x', full_name: 'a/b' });
    assert.equal((await obter(VIDEO)).titulo, 'x');
    relogio.agora += 61 * 60_000;
    p.limpar();
    assert.equal((await obter('https://github.com/a/outro')).titulo, 'a/b');
  });

  test('resposta que não é JSON, lista, vazia ou erro: null, e tenta de novo depois de um minuto', async () => {
    const casos = [
      [(_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('{"title":"x"}'), 'formato'],
      [(_q, r) => r.writeHead(200, { 'content-type': 'application/json' }).end('{"title"'), 'formato'],
      [(_q, r) => r.writeHead(200, { 'content-type': 'application/json' }).end('["a"]'), 'formato'],
      [(_q, r) => r.writeHead(200, { 'content-type': 'application/json' }).end('{"title":{"a":1}}'), 'vazia'],
      [(_q, r) => r.writeHead(200, { 'content-type': 'application/json' }).end('{"title":"\\u3164\\u200c"}'), 'vazia'],
      [(_q, r) => r.writeHead(404, { 'content-type': 'application/json' }).end('{"title":"x"}'), 'status_404'],
      [(_q, r) => r.destroy(), 'conexao'],
    ];
    for (const [responder, motivo] of casos) {
      redes.responder(responder);
      const { obter, anotado, relogio } = montar();
      assert.equal(await obter(VIDEO), null);
      assert.equal(await obter(VIDEO), null);
      assert.deepEqual(anotado, [`youtube ${motivo}`]);
      redes.json({ title: 'Voltou' });
      relogio.agora += 61_000;
      assert.equal((await obter(VIDEO)).titulo, 'Voltou');
    }
  });

  test('limite por pessoa, por rede e ao mesmo tempo; a rede que recusa ganha uma pausa', async () => {
    redes.json({ title: 'x' });
    const a = montar({ porPessoaMin: 2 });
    for (const [n, titulo] of [[1, 'x'], [2, 'x'], [3, undefined]]) assert.equal((await a.obter(`https://dev.to/a/p${n}`))?.titulo, titulo);
    assert.equal((await a.obter('https://dev.to/a/p3', 2)).titulo, 'x');
    assert.equal((await a.obter('https://dev.to/a/p1')).titulo, 'x'); // guardada não conta

    const b = montar({ porPessoaMin: 1000 });
    for (let i = 0; i < FONTES.devto.limite.maximo; i++) await b.obter(`https://dev.to/a/p${i}`, i);
    assert.equal(await b.obter('https://dev.to/a/outro', 99), null);
    assert.equal(b.anotado.at(-1), 'devto limite_rede');

    const c = montar({ simultaneos: 1 });
    const [um, dois] = await Promise.all([c.obter('https://dev.to/a/p1'), c.obter('https://dev.to/a/p2', 2)]);
    assert.equal(um.titulo, 'x');
    assert.equal(dois, null);

    redes.json({}, 429);
    const d = montar();
    await d.obter('https://dev.to/a/p1');
    redes.json({ title: 'x' });
    assert.equal(await d.obter('https://dev.to/a/p2'), null);
    assert.equal((await d.obter(VIDEO)).titulo, 'x');
    d.relogio.agora += 11 * 60_000;
    assert.equal((await d.obter('https://dev.to/a/p2')).titulo, 'x');

    // 403: no GitHub é recusa ao servidor; no YouTube é só um vídeo privado, que não pode parar os outros.
    redes.json({}, 403);
    const e = montar();
    await e.obter(VIDEO);
    await e.obter('https://github.com/a/b');
    redes.json({ title: 'x', full_name: 'a/c' });
    assert.equal((await e.obter('https://youtu.be/aaaaaaaaaaa')).titulo, 'x');
    assert.equal(await e.obter('https://github.com/a/c'), null);
  });
});

describe('prévia na API', () => {
  let redes, amb, ana, linhas;
  before(async () => {
    redes = await redesFalsas();
    linhas = [];
    amb = await criarAmbiente({ admins: ['dona@exemplo.com'], registrar: true, escreverLog: (l) => linhas.push(l), previa: { buscar: (u, o) => redes.buscar(u, o), porPessoaMin: 100 } });
    ana = await amb.pessoa('ana');
  });
  after(async () => {
    await amb.fechar();
    await redes.fechar();
  });
  beforeEach(() => redes.zerar());
  const previaNoBanco = (id) => amb.db.get('SELECT * FROM previas WHERE post_id = ?', [id]);

  test('pede sessão, e link que não serve responde 200 com null', async () => {
    assert.equal((await amb.cliente().post('/api/previa', { url: VIDEO })).status, 401);
    for (const url of ['https://127.0.0.1/x', 'nada', '', null, 5, { a: 1 }, ['https://dev.to/a/b']]) {
      const r = await ana.post('/api/previa', { url });
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { previa: null });
    }
    assert.equal(redes.chamadas.length, 0);
  });

  test('publicar usa a prévia que o servidor buscou e ignora a que vem no corpo', async () => {
    redes.json({ title: 'Título da rede', description: 'Descrição da rede' });
    const url = 'https://dev.to/ana/um';
    const esperado = { titulo: 'Título da rede', descricao: 'Descrição da rede', imagem: null, site: 'Dev.to' };
    assert.deepEqual((await ana.post('/api/previa', { url: `${url}?utm_source=x` })).body, { previa: esperado });
    const r = await ana.post('/api/posts', { url, titulo: 'O meu título', previa: { titulo: 'falso', imagem: { url: 'https://fora.com/x.png' } } });
    assert.equal(r.status, 201);
    assert.equal(r.body.post.titulo, 'O meu título');
    assert.deepEqual(r.body.post.previa, esperado);
    assert.equal(redes.pedidos.length, 1);
    const id = r.body.post.id;
    const feed = await ana.get('/api/posts');
    const perfil = await ana.get('/api/usuarios/ana');
    assert.deepEqual(feed.body.posts.find((p) => p.id === id).previa, esperado);
    assert.deepEqual(perfil.body.posts.find((p) => p.id === id).previa, esperado);
    assert.deepEqual((await ana.get(`/api/posts/${id}`)).body.post.previa, esperado);
  });

  test('publicou sem esperar: a resposta sai na hora e a prévia entra depois', async () => {
    let soltar;
    redes.responder((_q, res) => (soltar = () => res.writeHead(200, { 'content-type': 'application/json' }).end('{"title":"Chegou"}')));
    const r = await ana.post('/api/posts', { url: 'https://dev.to/ana/dois', titulo: 'Sem esperar' });
    assert.equal(r.status, 201);
    assert.deepEqual(r.body.post.previa, vazia('Dev.to'));
    await ate(() => soltar);
    soltar();
    await ate(() => previaNoBanco(r.body.post.id));
    assert.equal((await ana.get(`/api/posts/${r.body.post.id}`)).body.post.previa.titulo, 'Chegou');
  });

  test('rede fora do ar: publica do mesmo jeito', async () => {
    redes.responder((_q, res) => res.destroy());
    const url = 'https://dev.to/ana/tres';
    assert.deepEqual((await ana.post('/api/previa', { url })).body, { previa: null });
    const r = await ana.post('/api/posts', { url, titulo: 'Publicado' });
    assert.equal(r.status, 201);
    assert.deepEqual(r.body.post.previa, vazia('Dev.to'));
  });

  test('link com IP não é publicado, e post antigo ganha o nome do site pelo endereço', async () => {
    assert.equal((await ana.post('/api/posts', { url: 'https://127.0.0.1/x', titulo: 'Interno' })).status, 400);
    const { rows } = await amb.db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (?, 'https://lnkd.in/p/antigo', 'Antigo', 'linkedin', 1) RETURNING id", [ana.id]);
    assert.deepEqual((await ana.get(`/api/posts/${rows[0].id}`)).body.post.previa, vazia('LinkedIn'));
  });

  test('remover o post e excluir a conta apagam a prévia e a imagem', async () => {
    redes.json({ title: 'x' });
    const bia = await amb.pessoa('bia');
    const dona = await amb.pessoa('dona');
    const novo = async (n) => {
      const url = `https://dev.to/bia/p${n}`;
      await bia.post('/api/previa', { url });
      const { id } = (await bia.post('/api/posts', { url, titulo: `Post ${n}` })).body.post;
      await amb.db.run("INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES (?, ?, '\\x00', 1, 1)", [`img${n}`, id]);
      return id;
    };
    const sobrou = async () => {
      const { p } = await amb.db.get('SELECT COUNT(*) AS p FROM previas pr JOIN posts po ON po.id = pr.post_id WHERE po.usuario_id = ?', [bia.id]);
      const { i } = await amb.db.get('SELECT COUNT(*) AS i FROM previa_imagens');
      return [p, i];
    };
    const [a, b] = [await novo(1), await novo(2), await novo(3)];
    assert.deepEqual(await sobrou(), [3, 3]);
    await bia.del(`/api/posts/${a}`);
    assert.deepEqual(await sobrou(), [2, 2]);
    await ana.post(`/api/posts/${b}/denuncias`, { motivo: 'spam' });
    assert.equal((await dona.get('/api/admin/denuncias')).body.fila.find((g) => g.post.id === b).post.previa.titulo, 'x');
    await dona.del(`/api/posts/${b}`);
    assert.deepEqual(await sobrou(), [1, 1]);
    assert.equal((await fetch(`${amb.base}/api/conta`, { method: 'DELETE', headers: { cookie: bia.cookie, 'content-type': 'application/json' }, body: '{"senha":"senha-forte-123"}' })).status, 204);
    assert.deepEqual(await sobrou(), [0, 0]);
  });

  test('prévia que chega depois da remoção não volta para o banco', async () => {
    let soltar;
    redes.responder((_q, res) => (soltar = () => res.writeHead(200, { 'content-type': 'application/json' }).end('{"title":"Tarde"}')));
    const { id } = (await ana.post('/api/posts', { url: 'https://dev.to/ana/quatro', titulo: 'Some já' })).body.post;
    await ate(() => soltar);
    await ana.del(`/api/posts/${id}`);
    const oks = () => linhas.filter((l) => l.includes('"evento":"previa"') && l.includes('"ok"')).length;
    const antes = oks();
    soltar();
    await ate(() => oks() > antes);
    await new Promise((ok) => setTimeout(ok, 50));
    assert.equal(await previaNoBanco(id), undefined);
  });

  test('o log diz a rede e o resultado, nunca o link', async () => {
    redes.json({ title: 'x' });
    linhas.length = 0;
    await ana.post('/api/previa', { url: 'https://dev.to/ana/segredo?chave=abc123' });
    assert.ok(linhas.some((l) => l.includes('"evento":"previa","rede":"devto","resultado":"ok"')));
    assert.ok(linhas.some((l) => l.includes('"rota":"/api/previa"')));
    assert.ok(!linhas.join().includes('segredo') && !linhas.join().includes('abc123'));
  });
});

describe('migration 19', () => {
  const sino = { versao: 13, nome: 'notificações do sino', sql: 'CREATE TABLE notificacoes_teste (id INTEGER PRIMARY KEY)' };

  test('entra num banco com dados, não muda os posts, e a 13 entra depois', async () => {
    const db = await abrirBanco({ migrar: false });
    try {
      await migrar(db, MIGRACOES.filter((m) => m.versao < 19));
      await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'a@exemplo.com', 'x', 0)");
      await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) VALUES (1, 'https://dev.to/a/b', 'T', 'devto', 0)");
      const antes = await db.all('SELECT * FROM posts');
      assert.deepEqual(await migrar(db), [19]);
      assert.deepEqual(await db.all('SELECT * FROM posts'), antes);
      // A versão anterior do código (sem a 19 na lista) sobe com este banco e remove posts como sempre.
      assert.deepEqual(await migrar(db, MIGRACOES.filter((m) => m.versao < 19)), []);
      await db.run("INSERT INTO previas (post_id, titulo, buscada_em) VALUES (1, 'x', 0)");
      await db.run("UPDATE posts SET removido_em = 1, removido_motivo = 'autor' WHERE id = 1");
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM previas')).n, 0);
      const comSino = [...MIGRACOES.filter((m) => m.versao < 13), sino, ...MIGRACOES.filter((m) => m.versao > 13)];
      assert.deepEqual(await migrar(db, comSino), [13]);
      assert.deepEqual(await migrar(db, comSino), []);
    } finally {
      await db.fechar();
    }
  });
});

import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco, bancoComUrl } from './postgres.js';
import { analisarLink } from '../src/redes.js';
import { hostInterno } from '../src/endereco.js';
import { FONTES, textoPuro, siteDoLink } from '../src/previa-fontes.js';
import { criarPrevias, PREVIA_NO_AR } from '../src/previas.js';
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

  // Títulos de verdade. Os caracteres invisíveis estão escritos como \u para dar para ler o teste.
  for (const [escrita, ...titulos] of [
    ['hindi e outras do norte da Índia', 'हिन्दी में प्रोग्रामिंग सीखें', 'ज़िंदगी में ज़ीं और फ़ॉर्म', 'क्\u200dष और क्\u200cष अलग हैं', 'র\u200d\u09cd\u09afাব ও র\u200d\u09cd\u09afাম', 'ગુજરાતીમાં કોડ', 'ਪੰਜਾਬੀ ਵਿੱਚ ਕੋਡ'],
    ['tâmil, telugo, canarês, malaiala e cingalês', 'தமிழில் நிரலாக்கம்', 'సాఫ్ట్\u200cవేర్ పరిచయం', 'ಸಾಫ್ಟ್\u200cವೇರ್ ಅಭಿವೃದ್ಧಿ', 'സോഫ്റ്റ്\u200cവെയർ വികസനം', 'ශ්\u200dරී ලංකා'],
    ['persa, árabe e urdu', 'می\u200cخواهم برنامه\u200cنویسی یاد بگیرم', 'آموزش HTML\u200cها و ۲۰\u200cساله\u200cها', 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', 'مُحَمَّدٌ رَّسُولُ ٱللَّهِ', 'اردو میں پروگرامنگ', 'سال ۱۴۰۴ ه\u200d.ش', 'زبان C++\u200e و C#\u200e برای همه'],
    ['hebraico', 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים', 'שָּׁ֣ב', 'מדריך C++\u200e למתחילים'],
    ['tailandês, laosiano, khmer e birmanês', 'การเขียนโปรแกรมที่นี่ น้ำ กี๊', 'ภาษา\u200bไทย\u200bไม่\u200bเว้น\u200bวรรค', 'ພາສາລາວ ຂຽນໂປຣແກຣມ', 'ភាសា\u200bខ្មែរ ខ្ញុំ', 'မြန်မာဘာသာ လျှော့ မျှော် လွှဲ', 'ညွှံ့'],
    ['tibetano e mongol', 'བོད་སྐད་ བསྒྲུབས་ ཧཱུྃ', 'ཧྐྵྨླྺྼྻྂ', 'ᠮᠣᠩᠭᠣᠯ ᠪᠢᠴᠢᠭ', 'ᠬᠠᠷ\u180eᠠ ᠭ\u180bᠠ'],
    ['chinês, japonês e coreano', '学习编程', 'プログラミング入門 がぎぐ', '葛\u{e0100}城市と葛\u{e0101}飾区', '한국어 프로그래밍'],
    ['latino, grego e cirílico', 'Lập trình tiếng Việt', 'Ação, São João e naïve', 'ọ̀rọ̀ Yorùbá', 'ᾧ ἄνδρα μοι', 'Программирование с нуля'],
    ['emoji', '👨‍👩‍👧‍👦 👩🏽‍💻 🏳️‍🌈 🏴‍☠️ ❤️‍🔥 🐈‍⬛ 🙅🏾‍♀️ 👩🏻‍❤️‍💋‍👨🏿', '🇧🇷 1️⃣ #️⃣ ☎︎ ☎️', ...['gbeng', 'gbsct', 'gbwls'].map((r) => `\u{1f3f4}${[...r].map((l) => String.fromCodePoint(0xe0000 + l.charCodeAt(0))).join('')}\u{e007f} fim`)],
  ]) {
    test(`texto puro não mexe no que é da escrita: ${escrita}`, () => {
      for (const t of titulos) {
        const certo = t.normalize('NFC');
        assert.equal(textoPuro(t, 200), certo, escape(t));
        assert.equal(textoPuro(t.normalize('NFD'), 200), certo, `decomposto: ${escape(t)}`);
      }
    });
  }

  test('texto puro tira o que é perigoso em qualquer escrita', () => {
    // Todo caractere de controle ou de formatação que não aparece, colado numa letra latina. O U+034F e os seletores
    // U+FE00 a U+FE0F contam como marcas da letra.
    const some = /[\p{Cc}\p{Default_Ignorable_Code_Point}\p{Bidi_Control}\u2028\u2029\ufff9-\ufffb]/u;
    let vistos = 0;
    for (let n = 0; n < 0x110000; n += 1) {
      const c = String.fromCodePoint(n);
      if (!some.test(c) || n === 0x34f || (n >= 0xfe00 && n <= 0xfe0f)) continue;
      vistos += 1;
      assert.match(textoPuro(`a${c}${c}b`, 9), /^a ?b$/, `U+${n.toString(16)}`);
    }
    assert.ok(vistos > 4000);

    for (const letra of ['ا', 'ש', 'ह', 'ก', 'ᠮ', '葛', '😀']) {
      for (const c of '\u0000\u001b\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u{e0041}') {
        assert.ok(!textoPuro(`${letra}${c}${letra}`, 9).includes(c), `${letra} U+${c.codePointAt(0).toString(16)}`);
      }
    }
    assert.equal(textoPuro('زبان \u2068C++\u2069!', 50), 'زبان C++!');
    assert.equal(textoPuro('pro\u00adgra\u00adma\u00adção', 50), 'programação');

    // Dados escondidos: fila de juntores ou de seletores, e etiquetas fora das três bandeiras.
    assert.equal(textoPuro(`می${'\u200c\u200d'.repeat(50)}خواهم`, 50), 'می\u200cخواهم');
    assert.equal(textoPuro(`ا${'\u200e\u200f'.repeat(50)}ب`, 50), 'ا\u200eب');
    assert.equal(textoPuro(`ا${'\u061c\u200c'.repeat(50)}ب`, 200).match(/\u200c/g).length, 1);
    assert.equal(textoPuro(`葛${'\u{e0100}'.repeat(50)}城`, 50), '葛\u{e0100} 城');
    assert.equal(textoPuro('\u{1f3f4}\u{e0061}\u{e0062}\u{e0063}\u{e007f}fim', 50), '\u{1f3f4} fim');
    assert.equal(textoPuro('😀\u200da 😀\u200d', 50), '😀 a 😀');
  });

  test('texto puro limita as marcas empilhadas, no máximo que cada escrita usa', () => {
    const marcas = (t) => [...t].filter((c) => /[\p{Mn}\p{Me}]/u.test(c)).length;
    for (const [letra, marca, maximo] of [['e', '\u0301\u0336', 2], ['😀', '\u20dd', 2], ['ก', '\u0e47\u0e49', 3], ['ह', '\u0941\u0902', 5], ['ا', '\u064e\u0651', 5], ['ש', '\u05b8\u05c1', 5], ['ཧ', '\u0f90\u0f72', 9]]) {
      for (const meio of ['', '\u200d', '\u200b', '\u200e', '\u2060']) {
        const limpo = textoPuro(`${letra}${`${marca}${meio}`.repeat(60)}fim`, 200);
        assert.ok(limpo.startsWith(letra.normalize('NFC')) || letra === 'e', escape(limpo));
        // Seja qual for o invisível no meio, nenhum trecho sem espaço passa do limite.
        for (const pedaco of limpo.split(' ')) assert.ok(marcas(pedaco) <= maximo, `${letra} ${escape(meio)}: ${marcas(pedaco)}`);
      }
    }
  });

  test('texto puro corta no tamanho sem partir a letra, a sílaba nem o emoji', () => {
    assert.equal(textoPuro('हिन्दी में', 3), 'हि…');
    assert.equal(textoPuro('ก็ที่นี่', 5), 'ก็…');
    assert.equal(textoPuro('👨‍👩‍👧‍👦👨‍👩‍👧‍👦', 10), '👨‍👩‍👧‍👦…');
    assert.equal(textoPuro('🇧🇷🇵🇹🇦🇴', 4), '🇧🇷…');
    assert.equal(textoPuro('👩🏽‍💻 dev', 5), '👩🏽‍💻…');
    assert.equal(textoPuro('1️⃣2️⃣', 5), '1️⃣…');
    assert.equal(textoPuro('👨‍👩‍👧‍👦 família', 5), null, 'nem o primeiro emoji cabe');
    assert.equal(textoPuro('हिन्दी', 6), 'हिन्दी', 'o que cabe não ganha reticências');

    const letras = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });
    const partes = (t) => [...letras.segment(t)].map((l) => l.segment);
    for (const t of ['می\u200cخواهم برنامه\u200cنویسی', 'ज़िंदगी में क्\u200dष', 'บ้านที่นี่น้ำ', 'མན་བསྒྲུབས་', 'မြန်မာလျှော့', '👨‍👩‍👧‍👦🏳️‍🌈1️⃣🇧🇷', '葛\u{e0100}がぎ']) {
      const texto = t.repeat(400);
      const inteiras = partes(texto);
      for (let max = 20; max <= 60; max += 1) {
        const cortado = textoPuro(texto, max);
        assert.ok([...cortado].length <= max);
        assert.ok(cortado.endsWith('…') && !cortado.includes('\ufffd'));
        const ficaram = partes(cortado.slice(0, -1));
        assert.deepEqual(ficaram, inteiras.slice(0, ficaram.length));
        assert.equal(textoPuro(cortado, max), cortado, 'limpar de novo não muda nada');
      }
    }
    // O começo do texto é cortado antes da limpeza: nem ali um emoji sai pela metade, e as reticências dizem que faltou.
    for (let n = 70; n < 80; n += 1) assert.equal(textoPuro(`a${' '.repeat(n)}👩🏽‍💻${'b'.repeat(50)}`, 10).includes('\ufffd'), false);
    assert.equal(textoPuro(`a${' '.repeat(500)}b`, 10), 'a…');
  });

  test('texto puro continua rápido com texto enorme feito para travar', () => {
    const inicio = performance.now();
    for (const t of ['\u0301', 'e\u0336', '\u200d', 'ह\u200d', '😀\u200d', '\u202e', '\u{1f3f4}\u{e0067}', 'ا\u200e', 'ก\u0e47\u200b', ' ']) {
      textoPuro(t.repeat(500_000), 300);
      FONTES.tabnews.ler({ title: 'x', body: t.repeat(500_000) });
    }
    const demora = performance.now() - inicio;
    assert.ok(demora < 1000, `demorou ${demora} ms`);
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
    amb = await criarAmbiente({ admins: ['dona@exemplo.com'], registrar: true, escreverLog: (l) => linhas.push(l), previaNoAr: true, previa: { buscar: (u, o) => redes.buscar(u, o), porPessoaMin: 100 } });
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

describe('prévia desligada, como vai ao ar', () => {
  test('PREVIA_NO_AR é false: a rota dá 404, os posts saem sem o campo previa e nenhum pedido sai, em nenhuma rede', async () => {
    assert.equal(PREVIA_NO_AR, false);
    const pedidos = [];
    const anotar = (u) => {
      pedidos.push(String(u?.url ?? u));
      return Promise.reject(new Error('nenhum pedido pode sair'));
    };
    const linhas = [];
    const amb = await criarAmbiente({ admins: ['dona@exemplo.com'], registrar: true, escreverLog: (l) => linhas.push(l), previa: { buscar: anotar } });
    const fetchDeVerdade = globalThis.fetch;
    // Além do `buscar` da prévia, vigia o fetch do processo: só os pedidos do teste para a API local passam.
    globalThis.fetch = (u, o) => (String(u?.url ?? u).startsWith(amb.base) ? fetchDeVerdade(u, o) : anotar(u));
    try {
      const [ana, bia, dona] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('dona')];
      assert.equal((await ana.post('/api/previa', { url: VIDEO })).status, 404);
      assert.equal((await amb.cliente().post('/api/previa', { url: VIDEO })).status, 404);
      const links = [VIDEO, 'https://dev.to/ana/um', 'https://github.com/a/b', 'https://www.tabnews.com.br/ana/um', 'https://x.com/ana/status/1', 'https://www.linkedin.com/posts/ana-1', 'https://lnkd.in/abc', 'https://www.instagram.com/p/abc/', 'https://medium.com/@ana/um', 'https://exemplo.com/um'];
      const ids = [];
      const semCampo = (post) => assert.ok(!Object.hasOwn(post, 'previa'));
      for (const [i, url] of links.entries()) {
        const r = await (i % 2 ? bia : ana).post('/api/posts', { url, titulo: `Post número ${i}`, previa: { titulo: 'falso' } });
        assert.equal(r.status, 201, url);
        semCampo(r.body.post);
        ids.push(r.body.post.id);
      }
      // Uma prévia que já esteja no banco também não aparece.
      await amb.db.run("INSERT INTO previas (post_id, titulo, buscada_em) VALUES (?, 'x', 0)", [ids[0]]);
      semCampo((await ana.get(`/api/posts/${ids[0]}`)).body.post);
      semCampo((await ana.put(`/api/posts/${ids[0]}`, { titulo: 'Outro título', descricao: '' })).body.post);
      for (const p of [...(await ana.get('/api/posts')).body.posts, ...(await bia.get('/api/usuarios/ana')).body.posts]) semCampo(p);
      await bia.post(`/api/posts/${ids[0]}/denuncias`, { motivo: 'spam' });
      semCampo((await dona.get('/api/admin/denuncias')).body.fila[0].post);
      // Remover o post apaga a prévia dele, com a trava ligada ou não.
      assert.equal((await ana.del(`/api/posts/${ids[0]}`)).status, 200);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM previas')).n, 0);
      await new Promise((ok) => setTimeout(ok, 100)); // a busca de quem publica sem esperar sairia depois da resposta
      assert.deepEqual(pedidos, []);
      assert.ok(!linhas.some((l) => l.includes('"evento":"previa"')));
    } finally {
      globalThis.fetch = fetchDeVerdade;
      await amb.fechar();
    }
  });

  test('a API de verdade, em produção e com PREVIA_BUSCA=1, publica sem abrir conexão nenhuma para fora', async () => {
    const { url, fechar } = await bancoComUrl();
    try {
      const { stdout } = await promisify(execFile)(process.execPath, ['--import', new URL('./previas-sem-rede.mjs', import.meta.url).href, fileURLToPath(new URL('../src/index.js', import.meta.url))], {
        env: { ...process.env, NODE_ENV: 'production', PREVIA_BUSCA: '1', DATABASE_URL: url, PGLITE_DIR: '', PORT: '0', PROXY_SEGREDO: 'segredo-de-teste-com-mais-de-32-letras', LOG_PEDIDOS: '0', ADMIN_EMAILS: '', RESEND_API_KEY: '', EMAIL_TRANSPORTE: 'resend', TRUST_PROXY: '1', SITE_URL: 'https://engajadev.exemplo' },
        timeout: 30_000,
      });
      const r = JSON.parse(stdout.split('\n').find((l) => l.startsWith('RESULTADO ')).slice(10));
      assert.deepEqual(r, { status: [201, 201, 201, 201, 404], fora: [], vigia: true });
    } finally {
      await fechar();
    }
  });
});

describe('migration 19: entra depois da 22, volta e entra de novo', () => {
  const DEZENOVE = MIGRACOES.find((m) => m.versao === 19);
  const sem = (...versoes) => MIGRACOES.filter((m) => !versoes.includes(m.versao));
  const banco = async (fn) => {
    const db = await abrirBanco({ migrar: false });
    try {
      await fn(db);
    } finally {
      await db.fechar();
    }
  };
  const semear = async (db) => {
    await db.run("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) SELECT 'P' || i, 'p' || i, i || '@exemplo.com', 'x', i FROM generate_series(1, 3) i");
    await db.run("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) SELECT 1, 'https://dev.to/a/' || i, 'T' || i, 'devto', i FROM generate_series(1, 4) i");
    await db.run("UPDATE posts SET removido_em = 5, removido_motivo = 'autor' WHERE id = 4");
    await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (1, 2, 'oi', 6)");
    await db.run("INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, criado_em) VALUES (2, 'comentar', 'engajador', 3, 1, 6)");
    if ((await db.get("SELECT to_regclass('seguidores') IS NOT NULL AS tem")).tem) await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) VALUES (2, 1, 7), (3, 1, 8)');
  };
  // Tudo o que existe no banco: estrutura (tabelas, colunas, índices, restrições, gatilhos e funções) e as linhas de cada tabela.
  const estrutura = async (db) => ({
    colunas: await db.all("SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2"),
    indices: await db.all("SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1"),
    restricoes: await db.all("SELECT conrelid::regclass::text AS tabela, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2"),
    gatilhos: await db.all('SELECT tgrelid::regclass::text AS tabela, tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2'),
    funcoes: await db.all("SELECT proname, prosrc FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY 1"),
  });
  const linhasDe = async (db) => {
    const tabelas = (await db.all("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name NOT IN ('migracoes', 'previas', 'previa_imagens') ORDER BY 1")).map((l) => l.t);
    const tudo = {};
    for (const t of tabelas) tudo[t] = (await db.get(`SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text), '[]') AS l FROM ${t} x`)).l;
    return tudo;
  };
  const aplicadas = async (db) => (await db.all('SELECT versao FROM migracoes ORDER BY versao')).map((l) => l.versao);

  for (const [caso, antes] of [['com a 22 já no banco', sem(19)], ['sem a 22 no banco', sem(19, 22)]]) {
    test(`${caso}, com dados: ida, volta duas vezes e ida de novo, sem mudar nada do resto`, () =>
      banco(async (db) => {
        await migrar(db, antes);
        await semear(db);
        const [estruturaAntes, linhasAntes, versoesAntes] = [await estrutura(db), await linhasDe(db), await aplicadas(db)];
        assert.equal(versoesAntes.includes(22), caso.startsWith('com'));
        const comDezenove = [...antes, DEZENOVE];
        const usar = async () => {
          assert.deepEqual(await linhasDe(db), linhasAntes);
          await db.run("INSERT INTO previas (post_id, titulo, buscada_em) VALUES (1, 'x', 0), (2, 'y', 0)");
          await db.run("INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES ('i', 1, '\\x00', 1, 1)");
          // A versão anterior do código, que não conhece a 19, sobe com o banco assim, e o post removido por ela perde a prévia.
          assert.deepEqual(await migrar(db, antes), []);
          await db.run("UPDATE posts SET removido_em = 9, removido_motivo = 'autor' WHERE id = 1");
          assert.deepEqual((await db.all('SELECT post_id FROM previas')).map((l) => l.post_id), [2]);
          assert.equal((await db.get('SELECT COUNT(*) AS n FROM previa_imagens')).n, 0);
          await db.run('UPDATE posts SET removido_em = NULL, removido_motivo = NULL WHERE id = 1');
        };

        assert.deepEqual(await migrar(db, comDezenove), [19]);
        const estruturaDepois = await estrutura(db);
        await usar();
        for (let i = 0; i < 2; i += 1) {
          await db.transacao((tx) => tx.exec(DEZENOVE.volta));
          assert.deepEqual(await estrutura(db), estruturaAntes, 'a volta não deixa nada da 19');
          assert.deepEqual(await linhasDe(db), linhasAntes);
          assert.deepEqual(await aplicadas(db), versoesAntes);
        }
        await db.run("UPDATE posts SET removido_em = 9, removido_motivo = 'autor' WHERE id = 2");
        await db.run('UPDATE posts SET removido_em = NULL, removido_motivo = NULL WHERE id = 2');

        assert.deepEqual(await migrar(db, comDezenove), [19]);
        assert.deepEqual(await estrutura(db), estruturaDepois);
        await usar();
        assert.deepEqual(await migrar(db), caso.startsWith('com') ? [] : [22]);
        assert.deepEqual(await migrar(db), []);
      }));
  }

  test('antes ou depois da 22, o banco fica igual', async () => {
    const jeitos = [];
    for (const primeiro of [sem(19), sem(22)]) {
      await banco(async (db) => {
        await migrar(db, primeiro);
        await migrar(db);
        jeitos.push([await estrutura(db), await aplicadas(db)]);
      });
    }
    assert.deepEqual(jeitos[0], jeitos[1]);
  });
});

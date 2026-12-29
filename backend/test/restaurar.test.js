// Ensaio de backup e restauração num Postgres de verdade, descartável: sobe numa porta livre, numa pasta temporária, e some no fim.
// Precisa do Postgres instalado (initdb, pg_ctl, pg_dump, pg_restore e psql) no PATH, na pasta PG_BIN ou em /usr/lib/postgresql.
// Sem ele, só o ensaio é pulado. Nunca lê o DATABASE_URL do ambiente.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fazerBackup, nomeDoArquivo } from '../scripts/backup.js';
import { restaurar } from '../scripts/restaurar.js';
import { criarApp } from '../src/app.js';
import { abrirBanco } from '../src/db.js';
import { MIGRACOES, migrar } from '../src/migracoes.js';
import { terminarAvisos } from '../src/notificacoes.js';
import { semear } from '../src/semear.js';
import { FOTOS } from './fotos-de-teste.js';
import { FICA, sobrasDaConta } from './sobras-da-conta.js';

const exe = process.platform === 'win32' ? '.exe' : '';
const DEBIAN = '/usr/lib/postgresql';
const candidatas = [
  process.env.PG_BIN,
  ...(process.env.PATH ?? '').split(delimiter),
  ...(existsSync(DEBIAN) ? readdirSync(DEBIAN).sort((a, b) => b - a).map((v) => join(DEBIAN, v, 'bin')) : []),
].filter(Boolean);
const bin = candidatas.find((p) => ['initdb', 'pg_ctl', 'pg_dump', 'pg_restore', 'psql'].every((c) => existsSync(join(p, c + exe))));

const temBash = spawnSync('bash', ['-c', 'echo ok']).stdout?.toString().trim() === 'ok';

describe('restaurar: o que confere antes de mexer no banco', () => {
  const arquivo = resolve('package.json');
  test('pede o arquivo, o destino e o nome do banco', () => {
    assert.match(restaurar({ env: {} }).mensagem, /qual backup restaurar/);
    assert.match(restaurar({ env: {}, arquivo }).mensagem, /Falta o DATABASE_URL/);
    assert.match(restaurar({ env: { DATABASE_URL: 'postgres://u:segredo@h' }, arquivo }).mensagem, /nome do banco/);
  });
  test('sem o cliente do Postgres avisa, sem mostrar o endereço', () => {
    const r = restaurar({ env: { DATABASE_URL: 'postgres://u:segredo@servidor/b', PATH: '' }, arquivo, confirmar: true });
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /Não achei o pg_restore/);
    assert.doesNotMatch(r.mensagem, /segredo|servidor/);
  });
});

describe('ensaio de backup e restauração num Postgres de verdade', { skip: bin ? false : 'sem o Postgres instalado (PG_BIN)' }, () => {
  const SENHA = 'p@ss/x descartavel';
  let pasta;
  let porta;
  let env;
  let arquivo;
  let antes;
  const url = (banco) => `postgres://dona:${encodeURIComponent(SENHA)}@127.0.0.1:${porta}/${banco}`;
  // stdio 'ignore': no Windows o servidor herdaria o pipe e o spawnSync nunca terminaria.
  const pgCtl = (...args) => spawnSync(join(bin, `pg_ctl${exe}`), ['-D', join(pasta, 'dados'), '-w', ...args], { stdio: 'ignore' }).status;

  async function comBanco(banco, fn) {
    const db = await abrirBanco({ url: url(banco), migrar: false });
    try {
      return await fn(db);
    } finally {
      await db.fechar();
    }
  }
  /** Todas as linhas de todas as tabelas, mais gatilhos, índices e sequências. */
  const retrato = (banco) => comBanco(banco, async (db) => {
    const r = {};
    for (const { t } of await db.all("SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")) {
      r[t] = (await db.all(`SELECT x::text AS linha FROM "${t}" x ORDER BY 1`)).map((l) => l.linha);
    }
    r.gatilhos = await db.all('SELECT tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1');
    r.indices = await db.all("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1");
    r.sequencias = await db.all('SELECT sequencename, last_value FROM pg_sequences ORDER BY 1');
    return r;
  });
  const rodarRestauracao = (banco, confirmar = true) => restaurar({ env: { ...env, DATABASE_URL: url(banco) }, arquivo, confirmar });

  /** O Dev.to de mentira: todo artigo tem título e capa. */
  const devto = async (endereco) =>
    String(endereco).includes('/api/articles/')
      ? new Response(JSON.stringify({ title: 'Artigo', description: 'Resumo', cover_image: 'https://media2.dev.to/dynamic/image/width=1000/https%3A%2F%2Fa.com%2Fx.png' }), { headers: { 'content-type': 'application/json' } })
      : new Response(Buffer.from(FOTOS[320], 'base64'), { headers: { 'content-type': 'image/jpeg' } });

  /** Usa o site pela API, como uma pessoa. */
  async function noSite(banco, fn) {
    const db = await abrirBanco({ url: url(banco) });
    const app = await criarApp({ db, avisar: () => {}, email: { enviar: async () => {} }, previa: { buscar: devto }, regras: { limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0 } } });
    const servidor = await new Promise((ok) => {
      const s = app.listen(0, '127.0.0.1', () => ok(s));
    });
    const pedir = async (metodo, caminho, corpo, cookie = '') => {
      const res = await fetch(`http://127.0.0.1:${servidor.address().port}${caminho}`, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) });
      const texto = await res.text();
      return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], corpo: texto ? JSON.parse(texto) : null };
    };
    try {
      return await fn(pedir, db);
    } finally {
      await new Promise((ok) => servidor.close(ok));
      await terminarAvisos(app.locals.ctx);
      await db.fechar();
    }
  }
  const entrar = (pedir, nome) => pedir('POST', '/api/auth/entrar', { email: `${nome}@exemplo.com`, senha: 'senha-forte-123' });
  async function excluirNoSite(banco, nomes) {
    await noSite(banco, async (pedir) => {
      for (const nome of nomes) {
        const { cookie } = await entrar(pedir, nome);
        assert.equal((await pedir('DELETE', '/api/conta', { senha: 'senha-forte-123' }, cookie)).status, 204);
      }
    });
  }
  /** Roda o scripts/repetir-exclusoes.js de verdade e devolve o que ele escreveu. */
  function repetirExclusoes(banco, lista, { args = [], codigo = 0 } = {}) {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/repetir-exclusoes.js', import.meta.url)), lista, ...args], { env: { ...env, DATABASE_URL: url(banco) }, encoding: 'utf8' });
    const saida = r.stdout + r.stderr;
    assert.equal(r.status, codigo, saida);
    for (const s of [SENHA, encodeURIComponent(SENHA), '127.0.0.1', String(porta), 'dona', 'exemplo.com']) assert.ok(!saida.includes(s), saida);
    return saida;
  }

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'engajadev-ensaio-'));
    writeFileSync(join(pasta, 'senha'), SENHA);
    const init = spawnSync(join(bin, `initdb${exe}`), ['-D', join(pasta, 'dados'), '-U', 'dona', '-A', 'scram-sha-256', '--pwfile', join(pasta, 'senha'), '-E', 'UTF8', '--no-locale', '--no-sync'], { encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);
    porta = await new Promise((ok) => {
      const s = createServer().listen(0, '127.0.0.1', () => {
        const p = s.address().port;
        s.close(() => ok(p));
      });
    });
    const socket = exe ? '' : ` -c unix_socket_directories=${pasta}`;
    assert.equal(pgCtl('-l', join(pasta, 'log'), '-o', `-p ${porta} -c listen_addresses=127.0.0.1${socket}`, 'start'), 0);
    // No Windows a variável pode se chamar Path; duas grafias juntas confundiriam o PATH.
    env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|database_url|pg.*)$/i.test(k)));
    env.PATH = `${bin}${delimiter}${process.env.PATH}`;

    await comBanco('postgres', async (db) => {
      for (const b of ['origem', 'novo']) await db.exec(`CREATE DATABASE ${b}`);
    });
    const db = await abrirBanco({ url: url('origem') });
    await semear(db);
    // O placar da semana só é montado na primeira leitura; aqui, uma janela que cobre os dados de exemplo.
    await db.get('SELECT placar_semana_montar(?, ?)', [Date.now() - 30 * 86_400_000, Date.now() + 86_400_000]);
    await db.fechar();
    antes = await retrato('origem');
  });
  after(() => {
    if (!pasta) return;
    pgCtl('-m', 'immediate', 'stop');
    rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  test('o backup sai e conta o que há no banco, sem mostrar a senha', () => {
    const r = fazerBackup({ env: { ...env, DATABASE_URL: url('origem') }, pasta: join(pasta, 'meus backups') });
    assert.equal(r.codigo, 0, r.mensagem);
    assert.match(r.mensagem, /No banco: 6 contas, 8 posts, 14 curtidas, 17 comentários, \d+ pontos no placar geral, migration \d+/);
    assert.ok(!r.mensagem.includes(SENHA));
    assert.match(r.mensagem, /Contas excluídas na lista: 0/);
    const [copia, lista, ...resto] = readdirSync(join(pasta, 'meus backups')).sort();
    assert.deepEqual([lista, resto], ['excluidas.json', []]);
    arquivo = join(pasta, 'meus backups', copia);
    for (const t of ['usuarios', 'posts', 'curtidas', 'lancamentos', 'placar_geral', 'placar_semana', 'migracoes']) assert.ok(antes[t].length > 0, `${t} sem dados: o ensaio não provaria nada`);
  });

  test('num banco novo e vazio volta tudo, igual, e a API não acha migration para aplicar', async () => {
    const r = rodarRestauracao('novo');
    assert.equal(r.codigo, 0, r.mensagem);
    assert.match(r.mensagem, /6 contas, 8 posts, 14 curtidas/);
    assert.deepEqual(await retrato('novo'), antes);
    const db = await abrirBanco({ url: url('novo') });
    try {
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM migracoes')).n, MIGRACOES.length);
      // Sequências e gatilhos vivos: uma curtida nova não repete id e soma no post.
      const { id, n_curtidas: n } = await db.get('SELECT id, n_curtidas FROM posts WHERE id NOT IN (SELECT post_id FROM curtidas WHERE usuario_id = 1) LIMIT 1');
      await db.run('INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em) VALUES (?, 1, 1, ?)', [id, Date.now()]);
      assert.equal((await db.get('SELECT n_curtidas FROM posts WHERE id = ?', [id])).n_curtidas, n + 1);
    } finally {
      await db.fechar();
    }
  });

  test('--sem-previas: a cópia restaura sem as prévias, o Feed abre assim mesmo e a capa volta sozinha', async () => {
    await comBanco('postgres', (db) => db.exec('CREATE DATABASE diaria TEMPLATE origem'));
    await comBanco('postgres', (db) => db.exec('CREATE DATABASE diaria_nova'));
    // Um post com capa e uma foto de perfil, que ninguém consegue refazer.
    const foto = Buffer.from(FOTOS[320], 'base64');
    await comBanco('diaria', async (db) => {
      const { id } = await db.get("INSERT INTO posts (usuario_id, url, titulo, descricao, rede, criado_em) VALUES (1, 'https://dev.to/ana/capa-do-ensaio', 'Post com capa', 'x', 'devto', ?) RETURNING id", [Date.now()]);
      await db.run("INSERT INTO previas (post_id, titulo, descricao, tentativas, buscada_em) VALUES (?, 'Artigo', 'Resumo', 0, ?) ON CONFLICT DO NOTHING", [id, Date.now()]);
      await db.run("INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES ('capa-do-ensaio.jpg', ?, ?, 320, 320)", [id, foto]);
    });
    const completo = await retrato('diaria');
    assert.ok(completo.previas.length > 0 && completo.previa_imagens.length > 0);

    const copiar = (nome, opcoes) => {
      const r = fazerBackup({ env: { ...env, DATABASE_URL: url('diaria') }, pasta: join(pasta, nome), ...opcoes });
      assert.equal(r.codigo, 0, r.mensagem);
      return { mensagem: r.mensagem, dump: join(pasta, nome, readdirSync(join(pasta, nome)).find((a) => a.endsWith('.dump'))) };
    };
    const comDados = (dump) => spawnSync(join(bin, `pg_restore${exe}`), ['--list', dump], { encoding: 'utf8' }).stdout.match(/TABLE DATA public \S+/g).map((l) => l.split(' ').at(-1)).sort();
    const inteira = copiar('completa');
    const diaria = copiar('do dia', { semPrevias: true });
    assert.doesNotMatch(inteira.mensagem, /Sem as prévias/);
    assert.match(diaria.mensagem, /Sem as prévias dos links/);
    // Sem a opção vai tudo; com ela só faltam os dados destas duas.
    assert.deepEqual(comDados(inteira.dump).filter((t) => !comDados(diaria.dump).includes(t)), ['previa_imagens', 'previas']);
    assert.ok(comDados(diaria.dump).includes('fotos_perfil'));

    const r = restaurar({ env: { ...env, DATABASE_URL: url('diaria_nova') }, arquivo: diaria.dump, confirmar: true });
    assert.equal(r.codigo, 0, r.mensagem);
    assert.deepEqual(await retrato('diaria_nova'), { ...completo, previas: [], previa_imagens: [] });

    await noSite('diaria_nova', async (pedir, db) => {
      const { cookie } = await pedir('POST', '/api/auth/cadastro', { nome: 'Quem Vê', usuario: 'quem_ve', email: 'quem_ve@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true });
      const feed = async () => {
        const { status, corpo } = await pedir('GET', '/api/posts', undefined, cookie);
        assert.equal(status, 200);
        return corpo.posts;
      };
      const posts = await feed();
      const noAr = (await db.get('SELECT COUNT(*) AS n FROM posts WHERE removido_em IS NULL')).n;
      assert.equal(posts.length, noAr);
      const doEnsaio = (lista) => lista.find((p) => p.titulo === 'Post com capa').previa;
      assert.deepEqual([doEnsaio(posts).titulo, doEnsaio(posts).imagem], [null, null]);
      // Ter aberto o Feed já basta: a capa volta sozinha.
      for (const fim = Date.now() + 10_000; !doEnsaio(await feed()).imagem && Date.now() < fim; ) await new Promise((ok) => setTimeout(ok, 50));
      const previa = doEnsaio(await feed());
      assert.equal(previa.titulo, 'Artigo');
      assert.match(previa.imagem, /^\/api\/previa\/imagens\//);
    });
  });

  test('por cima de um banco estragado: sem --confirmar nada muda; com --confirmar volta tudo', async () => {
    await comBanco('origem', (db) => db.exec("DELETE FROM curtidas; DELETE FROM comentarios; DELETE FROM lancamentos; UPDATE usuarios SET nome = 'estragado'; UPDATE posts SET titulo = 'estragado'; DROP TABLE migracoes"));
    const estragado = await retrato('origem');
    const so = rodarRestauracao('origem', false);
    assert.equal(so.codigo, 1);
    assert.match(so.mensagem, /Nada foi mudado/);
    assert.deepEqual(await retrato('origem'), estragado);
    const r = rodarRestauracao('origem');
    assert.equal(r.codigo, 0, r.mensagem);
    assert.deepEqual(await retrato('origem'), antes);
  });

  test('destino mais novo que o backup: recusa e não muda nada', async () => {
    await comBanco('origem', (db) => db.exec('CREATE TABLE tabela_nova (usuario_id INTEGER REFERENCES usuarios(id))'));
    const com = await retrato('origem');
    const r = rodarRestauracao('origem');
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /tabela_nova.*banco novo e vazio/);
    assert.deepEqual(await retrato('origem'), com);
  });

  test('arquivo cortado ou senha errada: erro claro, sem mudar o destino nem mostrar a senha', async () => {
    const ruim = join(pasta, 'ruim.dump');
    writeFileSync(ruim, 'não é backup');
    assert.match(restaurar({ env: { ...env, DATABASE_URL: url('novo') }, arquivo: ruim, confirmar: true }).mensagem, /não abre como backup/);
    const errada = restaurar({ env: { ...env, DATABASE_URL: `postgres://dona:senha-errada@127.0.0.1:${porta}/novo` }, arquivo, confirmar: true });
    assert.equal(errada.codigo, 1);
    assert.match(errada.mensagem, /Não deu para abrir o banco de destino: .*password authentication failed/s);
    assert.ok(!errada.mensagem.includes('senha-errada'));
  });

  test('limpar as cópias antigas: com a mais nova cortada ou estragada por dentro nada sai; inteira, as velhas saem', () => {
    const copias = join(pasta, 'copias para limpar');
    mkdirSync(copias);
    const de = (dias) => join(copias, nomeDoArquivo(new Date(Date.now() - dias * 86_400_000)));
    const [nova, velha] = [de(0), de(20)];
    const inteira = readFileSync(arquivo);
    writeFileSync(velha, inteira);
    const limpar = () => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/limpar-copias-antigas.js', import.meta.url)), copias, '--confirmar'], { env, encoding: 'utf8' });
    const trocada = Buffer.from(inteira);
    trocada[inteira.length - 30] ^= 0xff; // no fim ficam os dados; no começo, a lista e o SQL das tabelas
    for (const [caso, bytes] of [['sem o último byte', inteira.subarray(0, -1)], ['pela metade', inteira.subarray(0, inteira.length >> 1)], ['com um byte trocado nos dados', trocada]]) {
      writeFileSync(nova, bytes);
      const r = limpar();
      assert.equal(r.status, 1, caso);
      assert.match(r.stderr, /Nada foi apagado\. Não dá para confiar na cópia mais nova/, caso);
      assert.equal(readdirSync(copias).length, 2, caso);
    }
    writeFileSync(nova, inteira);
    const r = limpar();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Apagadas, com mais de 14 dias: 1\n/);
    assert.deepEqual(readdirSync(copias), [nova.slice(copias.length + 1)]);
  });

  test('limpar as cópias antigas: se a mais nova é de um banco sem contas, nada sai', async () => {
    await comBanco('postgres', async (db) => {
      for (const b of ['vazio', 'sem_contas']) await db.exec(`CREATE DATABASE ${b}`);
    });
    await (await abrirBanco({ url: url('sem_contas') })).fechar(); // as tabelas existem, mas ninguém se cadastrou
    const velha = nomeDoArquivo(new Date(Date.now() - 20 * 86_400_000));
    for (const banco of ['vazio', 'sem_contas']) {
      const copias = join(pasta, `copias de ${banco}`);
      mkdirSync(copias);
      writeFileSync(join(copias, velha), readFileSync(arquivo));
      assert.match(fazerBackup({ env: { ...env, DATABASE_URL: url(banco) }, pasta: copias }).mensagem, /^Backup pronto/, banco);
      const antes = readdirSync(copias).sort();
      for (const args of [[], ['--confirmar']]) {
        const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/limpar-copias-antigas.js', import.meta.url)), copias, ...args], { env, encoding: 'utf8' });
        assert.deepEqual(readdirSync(copias).sort(), antes, `${banco}: apagou uma cópia boa`);
        assert.equal(r.status, 1, banco);
        assert.match(r.stderr, /^Nada foi apagado\. Não dá para confiar na cópia mais nova, .*: ela não tem nenhuma conta/, banco);
      }
    }
  });

  test('o backup em bash atualiza o excluidas.json igual ao do Node, sem perder quem já estava na lista', { skip: temBash ? false : 'sem o bash' }, async () => {
    await comBanco('postgres', (db) => db.exec('CREATE DATABASE em_bash'));
    const pastas = { node: join(pasta, 'lista do node'), bash: join(pasta, 'lista do bash') };
    for (const p of Object.values(pastas)) mkdirSync(p);
    const doBash = (p) => (exe ? p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`) : p);
    const script = fileURLToPath(new URL('../../scripts/backup-banco.sh', import.meta.url));
    const rodar = {
      node: () => fazerBackup({ env: { ...env, DATABASE_URL: url('em_bash') }, pasta: pastas.node }),
      bash: (banco = 'em_bash') => {
        const r = spawnSync('bash', [doBash(script), doBash(pastas.bash)], { env: { ...env, DATABASE_URL: url(banco) }, encoding: 'utf8' });
        return { codigo: r.status, mensagem: r.stdout + r.stderr };
      },
    };
    const ler = (qual) => readFileSync(join(pastas[qual], 'excluidas.json'), 'utf8');
    /** Roda os dois com a mesma lista na pasta e confere que o arquivo sai igual, byte a byte. */
    const osDois = (total) => {
      for (const qual of ['node', 'bash']) {
        const r = rodar[qual]();
        assert.equal(r.codigo, 0, r.mensagem);
        assert.ok(r.mensagem.includes(`Contas excluídas na lista: ${total} (`), r.mensagem);
        assert.ok(!r.mensagem.includes(SENHA) && !r.mensagem.includes('127.0.0.1'), r.mensagem);
      }
      assert.equal(ler('bash'), ler('node'));
      assert.ok(!readdirSync(pastas.bash).some((n) => n.endsWith('.parcial')));
    };

    const db = await abrirBanco({ url: url('em_bash') });
    try {
      await semear(db);
      osDois(0);
      const criadas = await db.all('SELECT id, criado_em FROM usuarios ORDER BY id');
      const em = Date.now();
      await db.run('UPDATE usuarios SET excluido_em = ? WHERE id = ?', [em, criadas[2].id]);
      await db.run('UPDATE usuarios SET excluido_em = ? WHERE id = ?', [em - 5000, criadas[0].id]);
      osDois(2);
      // Já na lista, escrita à mão: uma conta que o banco não tem mais, a de cima com outra data e uma repetida. O banco vale mais.
      const fora = { id: 900, criado_em: 1_790_000_000_000, excluido_em: 1_790_000_500_000 };
      const aMao = [fora, { ...fora, excluido_em: 1_790_000_600_000 }, { excluido_em: em - 9000, id: criadas[0].id, criado_em: criadas[0].criado_em, nota: 'x' }];
      for (const p of Object.values(pastas)) writeFileSync(join(p, 'excluidas.json'), `\uFEFF${JSON.stringify(aMao, null, '\t').replace(/\n/g, '\r\n')}`);
      osDois(3);
      assert.ok(ler('bash').includes('"id":900,"criado_em":1790000000000,"excluido_em":1790000600000}'));

      // Lista estragada: os dois recusam com erro, a cópia sai e a lista fica como estava.
      const boa = ler('bash');
      const antigas = [['{"id":1}', /./], ['', /estragado/], ['[1,', /./], ["[]'); DROP TABLE usuarios; --", /estragado/], ['[] $lista$', /estragado/], ['[{"id":1,"criado_em":5,"excluido_em":9},{"id":2,"criado_em":1790000000,"excluido_em":17}]', /linha 2 da lista/],
        [`[{"id":1,"criado_em":5,"excluido_em":${em + 3 * 86_400_000}}]`, /linha 1 da lista/], ['[{"id":1.5,"criado_em":5,"excluido_em":9}]', /linha 1 da lista/], ['[null]', /linha 1 da lista/]];
      for (const [texto, motivo] of antigas) {
        for (const qual of ['node', 'bash']) {
          writeFileSync(join(pastas[qual], 'excluidas.json'), texto);
          const r = rodar[qual]();
          assert.equal(r.codigo, 1, `${qual}: ${texto}`);
          assert.match(r.mensagem, /Backup pronto[\s\S]*ATENÇÃO: a lista de contas excluídas/, `${qual}: ${texto}`);
          if (qual === 'bash') assert.match(r.mensagem, motivo, texto);
          assert.equal(ler(qual), texto, `${qual} mudou a lista estragada`);
        }
      }
      assert.equal((await db.get('SELECT COUNT(*) AS n FROM usuarios')).n, criadas.length);

      // Sem o banco, nada muda na lista.
      writeFileSync(join(pastas.bash, 'excluidas.json'), boa);
      const semBanco = rodar.bash('nao_existe');
      assert.equal(semBanco.codigo, 1);
      assert.match(semBanco.mensagem, /O backup falhou[\s\S]*ATENÇÃO/);
      assert.ok(!semBanco.mensagem.includes(SENHA));
      assert.equal(ler('bash'), boa);
    } finally {
      await db.fechar();
    }
  });

  test('ensaio completo: criar contas, copiar, excluir, restaurar e repetir a exclusão deixa o banco como antes de restaurar', async () => {
    await comBanco('postgres', (db) => db.exec('CREATE DATABASE ensaio'));
    const copias = join(pasta, 'copias do ensaio');
    const copiar = (agora) => {
      const r = fazerBackup({ env: { ...env, DATABASE_URL: url('ensaio') }, pasta: copias, agora });
      assert.equal(r.codigo, 0, r.mensagem);
      return r.mensagem;
    };
    // 1. Criar: três contas que curtem, comentam, se seguem e se denunciam, com foto, prévia do link, capa e avisos.
    const ids = {};
    await noSite('ensaio', async (pedir, db) => {
      const cookies = {};
      const posts = {};
      for (const nome of ['ana', 'bia', 'caio']) {
        const r = await pedir('POST', '/api/auth/cadastro', { nome: `Pessoa ${nome}`, usuario: nome, email: `${nome}@exemplo.com`, senha: 'senha-forte-123', aceitouTermos: true });
        assert.equal(r.status, 201);
        ids[nome] = r.corpo.id;
        cookies[nome] = r.cookie;
        posts[nome] = (await pedir('POST', '/api/posts', { url: `https://dev.to/${nome}/post`, titulo: `Post de ${nome}` }, r.cookie)).corpo.post.id;
      }
      for (const quem of ['ana', 'bia', 'caio']) for (const dono of ['ana', 'bia', 'caio']) {
        if (quem === dono) continue;
        assert.equal((await pedir('POST', `/api/posts/${posts[dono]}/curtida`, {}, cookies[quem])).status, 200);
        assert.equal((await pedir('POST', `/api/posts/${posts[dono]}/comentarios`, { texto: 'Comentário caprichado, com detalhes.' }, cookies[quem])).status, 201);
        assert.equal((await pedir('POST', `/api/usuarios/${dono}/seguir`, {}, cookies[quem])).status, 200);
        assert.equal((await pedir('POST', `/api/usuarios/${dono}/denuncias`, { motivo: 'spam', detalhe: `Dito por Pessoa ${quem}` }, cookies[quem])).status, 201);
      }
      for (const nome of ['ana', 'bia', 'caio']) {
        assert.equal((await pedir('PUT', '/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] }, cookies[nome])).status, 200);
        await db.run("INSERT INTO notificacoes (usuario_id, tipo, criado_em) VALUES (?, 'denuncia_com_remocao', ?)", [ids[nome], Date.now()]);
      }
      for (let i = 0; i < 200 && (await db.get('SELECT COUNT(*) AS n FROM previa_imagens')).n < 3; i++) await new Promise((ok) => setTimeout(ok, 25));
      assert.equal((await pedir('GET', '/api/rankings?periodo=semana&tipo=engajador', undefined, cookies.ana)).status, 200);
    });

    // Se alguma destas partes estivesse vazia, o ensaio não provaria nada.
    const DELA = ['fotos_perfil.usuario_id', 'seguidores.seguidor_id', 'seguidores.seguido_id', 'seguir_numeros.usuario_id', 'denuncias_perfis.usuario_id', 'denuncias_perfis.perfil_id', 'notificacoes.usuario_id',
      'prévia de post dela', 'capa de post dela', 'aviso de que ela seguiu alguém', 'denúncia aberta contra o perfil dela'];
    const sobras = (nome) => comBanco('ensaio', (db) => sobrasDaConta(db, ids[nome], [`${nome}@exemplo.com`, `Pessoa ${nome}`]));
    const conferirInteiras = async () => {
      for (const nome of ['ana', 'caio']) {
        const tem = await sobras(nome);
        for (const parte of DELA) assert.ok(tem.includes(parte), `${nome}: ${parte}`);
      }
    };
    await conferirInteiras();

    // 2. Copiar. 3. Excluir duas contas pelo site. Depois, a cópia do estado atual, que atualiza a lista.
    const ontem = new Date(Date.now() - 86_400_000);
    assert.match(copiar(ontem), /Contas excluídas na lista: 0/);
    await excluirNoSite('ensaio', ['ana', 'caio']);
    for (const nome of ['ana', 'caio']) assert.deepEqual(await sobras(nome), FICA, nome);
    // O e-mail neutro de cada conta excluída tem uma parte sorteada, diferente a cada exclusão.
    const semSorteio = (r) => ({ ...r, usuarios: r.usuarios.map((l) => l.replace(/(excluida-\d+)-[0-9a-f-]{36}@/, '$1@')) });
    const excluidas = semSorteio(await retrato('ensaio'));
    assert.match(copiar(new Date()), /Contas excluídas na lista: 2/);
    const lista = join(copias, 'excluidas.json');
    const textoDaLista = readFileSync(lista, 'utf8');
    assert.ok(!/ana|caio|exemplo|@/i.test(textoDaLista), textoDaLista);

    // 4. Restaurar a cópia de ontem: as duas voltam inteiras e entram de novo.
    const [copiaDeOntem] = readdirSync(copias).sort();
    const volta = restaurar({ env: { ...env, DATABASE_URL: url('ensaio') }, arquivo: join(copias, copiaDeOntem), confirmar: true });
    assert.equal(volta.codigo, 0, volta.mensagem);
    assert.match(volta.mensagem, /repetir-exclusoes\.js/);
    await conferirInteiras();

    // 5. Repetir a exclusão, pelo comando de verdade.
    const repetir = (...args) => repetirExclusoes('ensaio', lista, { args });
    assert.match(repetir(), /Seriam excluídas de novo: 2/);
    assert.match(repetir('--confirmar'), new RegExp(`Excluídas de novo: 2\\n  conta ${ids.ana}\\n  conta ${ids.caio}\\n`));
    // Tabela por tabela, o banco é o mesmo de antes de restaurar: nem sobrou dado das duas, nem saiu nada da Bia.
    assert.deepEqual(semSorteio(await retrato('ensaio')), excluidas);
    for (const nome of ['ana', 'caio']) assert.deepEqual(await sobras(nome), FICA, nome);
    assert.match(repetir('--confirmar'), /Excluídas de novo: 0/);
    assert.deepEqual(semSorteio(await retrato('ensaio')), excluidas);
    await noSite('ensaio', async (pedir) => {
      assert.equal((await entrar(pedir, 'ana')).status, 401);
      assert.equal((await entrar(pedir, 'caio')).status, 401);
      assert.equal((await entrar(pedir, 'bia')).status, 200);
    });
  });

  test('cópia de antes do Feed Retrato: só entra num banco novo, pede as migrations, e quem excluiu a conta depois não volta', async () => {
    const ANTES = MIGRACOES.filter((m) => m.versao <= 16 || m.versao === 21); // o que estava no ar antes da foto, da prévia e do seguir
    await comBanco('postgres', async (db) => {
      for (const b of ['no_ar', 'novo_no_ar']) await db.exec(`CREATE DATABASE ${b}`);
    });
    await comBanco('no_ar', async (db) => {
      await migrar(db, ANTES);
      await semear(db);
    });
    const copias = join(pasta, 'copias de antes');
    const copiar = (agora) => fazerBackup({ env: { ...env, DATABASE_URL: url('no_ar') }, pasta: copias, agora });
    const antiga = copiar(new Date(Date.now() - 86_400_000));
    assert.equal(antiga.codigo, 0, antiga.mensagem);
    assert.match(antiga.mensagem, /migration 21\./);
    const [arquivoAntigo] = readdirSync(copias).sort();

    // A versão nova sobe, a pessoa ganha foto e seguidora, e exclui a conta.
    const { id, email, nome } = await comBanco('no_ar', (db) => db.get("SELECT id, email, nome FROM usuarios WHERE usuario = 'ana_dev'"));
    const apelido = email.split('@')[0];
    await noSite('no_ar', async (pedir) => {
      const { cookie } = await entrar(pedir, apelido);
      assert.equal((await pedir('PUT', '/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] }, cookie)).status, 200);
      assert.equal((await pedir('POST', '/api/usuarios/brunolima/seguir', {}, cookie)).status, 200);
    });
    await excluirNoSite('no_ar', [apelido]);
    assert.match(copiar(new Date()).mensagem, /Contas excluídas na lista: 1/);
    const lista = join(copias, 'excluidas.json');

    const restaurarEm = (banco) => restaurar({ env: { ...env, DATABASE_URL: url(banco) }, arquivo: join(copias, arquivoAntigo), confirmar: true });
    const recusada = restaurarEm('no_ar');
    assert.equal(recusada.codigo, 1);
    assert.match(recusada.mensagem, /fotos_perfil.*banco novo e vazio/);
    assert.equal(restaurarEm('novo_no_ar').codigo, 0);
    const sobras = () => comBanco('novo_no_ar', (db) => sobrasDaConta(db, id, [email, nome]));
    assert.match(repetirExclusoes('novo_no_ar', lista, { args: ['--confirmar'], codigo: 1 }), /npm run migrar/);
    await (await abrirBanco({ url: url('novo_no_ar') })).fechar(); // o mesmo que npm run migrar
    assert.ok((await sobras()).includes(`usuarios: ${email}`), 'voltou inteira com a cópia');
    assert.match(repetirExclusoes('novo_no_ar', lista, { args: ['--confirmar'] }), new RegExp(`Excluídas de novo: 1\\n  conta ${id}\\n`));
    assert.deepEqual(await sobras(), ['posts.usuario_id']);
    await noSite('novo_no_ar', async (pedir) => assert.equal((await entrar(pedir, apelido)).status, 401));
  });
});

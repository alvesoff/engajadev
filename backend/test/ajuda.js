import { createHash } from 'node:crypto';
import { abrirBanco, POSTGRES_REAL } from './postgres.js';
import { migrar } from '../src/migracoes.js';
import { criarApp } from '../src/app.js';
import { transporteMemoria } from '../src/email.js';
import { terminarAvisos } from '../src/notificacoes.js';
import { fecharServidor, manterConexoes } from '../src/servidor.js';

export const MIN = 60_000;
export const HORA = 60 * MIN;
export const DIA = 24 * HORA;
/** Quinta-feira, 19/11/2026, 12:00 em Brasília (15:00 UTC). */
export const QUINTA_MEIO_DIA = Date.UTC(2026, 10, 19, 15, 0, 0);

// Bancos de teste (PGlite na memória). Abrir um leva cerca de 1 s, então eles são reaproveitados:
// ao devolver, o esquema é apagado e criado de novo (leva milissegundos).
const livres = [];
export async function bancoDeTeste() {
  const db = livres.pop();
  if (!db) return abrirBanco();
  await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrar(db);
  return db;
}
// Num Postgres de verdade criar um banco é rápido, e guardar conexões abertas seguraria o fim do teste: fecha e apaga.
export const devolverBanco = async (db) => (POSTGRES_REAL ? db.fechar() : void livres.push(db));

/** Põe direto no banco uma conta que só lê, já com a sessão aberta. Devolve o cookie. `rodar(sql, valores)`: $1, $2... no SQL. */
export async function criarLeitor(rodar) {
  await rodar("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Leitor', 'leitor_dos_testes', 'leitor@exemplo.com', 'x', 0)");
  await rodar("INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em) SELECT $1, id, 0, 9000000000000000 FROM usuarios WHERE usuario = 'leitor_dos_testes'", [createHash('sha256').update('leitor').digest('hex')]);
  return 'engajadev_sessao=leitor';
}

/** Sobe a API numa porta livre, com banco em memória e relógio controlado. */
export async function criarAmbiente({ limites, regras, inicio, arquivoRegras, admins, avisar, limitesEmail, limitesApi, limitesFotos, segredoProxy, trustProxy, versao, contato, registrar, escreverLog, seguirNoAr, previa, previaNoAr } = {}) {
  const relogio = {
    agora: inicio ?? QUINTA_MEIO_DIA,
    avancar(ms) {
      this.agora += ms;
    },
  };
  const db = await bancoDeTeste();
  // Nos testes o cooldown e o limite de cadastros ficam desligados, a não ser que o teste peça.
  const regrasTeste = { ...regras, limites: { cooldownSegundos: 0, cadastrosPorIpHora: 0, ...regras?.limites } };
  const email = transporteMemoria();
  const app = await criarApp({
    db,
    agora: () => relogio.agora,
    limites,
    regras: regrasTeste,
    arquivoRegras,
    // Quem o teste põe só pelo e-mail administra com a conta que pessoa() cria: o @ é o começo do e-mail.
    admins: admins?.map((a) => (a.includes('=') ? a : `${a}=@${a.split('@')[0]}`)),
    avisar,
    email,
    siteUrl: 'https://engajadev.exemplo/',
    limitesEmail,
    limitesApi,
    limitesFotos,
    segredoProxy,
    trustProxy,
    versao,
    contato,
    registrar,
    escreverLog,
    seguirNoAr,
    previa,
    previaNoAr,
  });
  const servidor = await new Promise((ok) => {
    const s = app.listen(0, '127.0.0.1', () => ok(s));
  });
  // Como no servidor de verdade. Com o padrão do Node, a conexão parada fecha em 5 s: o teste que passa disso calculando manda
  // o pedido seguinte por uma conexão que já fechou e recebe ECONNRESET.
  manterConexoes(servidor);
  const base = `http://127.0.0.1:${servidor.address().port}`;

  /** Um "navegador": guarda o cookie entre as chamadas. */
  function cliente() {
    let cookie = '';
    async function req(metodo, caminho, corpo, { cru, cabecalhos } = {}) {
      const res = await fetch(base + caminho, {
        method: metodo,
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...cabecalhos },
        body: cru ?? (corpo === undefined ? undefined : JSON.stringify(corpo)),
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) {
        const par = setCookie.split(';')[0];
        cookie = par.endsWith('=') ? '' : par;
      }
      const txt = await res.text();
      return { status: res.status, headers: res.headers, setCookie, texto: txt, body: txt ? JSON.parse(txt) : null };
    }
    return {
      get: (c, o) => req('GET', c, undefined, o),
      post: (c, b = {}, o) => req('POST', c, b, o),
      put: (c, b = {}, o) => req('PUT', c, b, o),
      del: (c, o) => req('DELETE', c, undefined, o),
      get cookie() {
        return cookie;
      },
      set cookie(v) {
        cookie = v;
      },
    };
  }

  /**
   * Quem só lê posts, perfis e placar, que pedem conta. A conta vai direto para o banco na primeira leitura: não gasta os limites
   * do cadastro nem aparece na lista de ninguém.
   */
  function leitor() {
    const c = cliente();
    const { get } = c;
    c.get = async (...a) => {
      c.cookie = await cookieDeLeitor();
      return get(...a);
    };
    return c;
  }
  let sessaoDoLeitor;
  const cookieDeLeitor = () => (sessaoDoLeitor ??= criarLeitor((sql, valores) => db.run(sql.replace(/\$\d/g, '?'), valores)));

  /** Cria a conta de uma pessoa e devolve o "navegador" já conectado. */
  async function pessoa(apelido, extra = {}) {
    const c = cliente();
    const r = await c.post('/api/auth/cadastro', {
      nome: apelido[0].toUpperCase() + apelido.slice(1),
      usuario: apelido,
      email: `${apelido}@exemplo.com`,
      senha: 'senha-forte-123',
      aceitouTermos: true,
      ...extra,
    });
    if (r.status !== 201) throw new Error(`cadastro de ${apelido} falhou: ${r.texto}`);
    c.id = r.body.id;
    // Nos testes, a conta com e-mail da lista é a "dona": simulamos a lista posta depois da conta e o Deploy.
    if (admins?.some((a) => a.toLowerCase() === `${apelido}@exemplo.com`)) {
      await db.run('DELETE FROM admin_emails_vistos WHERE email = ?', [`${apelido}@exemplo.com`]);
      await app.locals.ctx.sincronizarAdmins();
    }
    return c;
  }

  /** Publica um post e devolve o id. */
  let nPost = 0;
  async function postar(c, extra = {}) {
    nPost += 1;
    const r = await c.post('/api/posts', { url: `https://dev.to/teste/post-${nPost}`, titulo: `Post ${nPost}`, ...extra });
    if (r.status !== 201) throw new Error(`postar falhou: ${r.texto}`);
    return r.body.post.id;
  }

  /** Soma dos pontos de uma pessoa no livro-razão, por papel. */
  async function pontosDe(id) {
    const linhas = await db.all(`SELECT papel, COALESCE(SUM(pontos), 0) AS s FROM lancamentos WHERE usuario_id = ? GROUP BY papel`, [id]);
    const out = { engajador: 0, criador: 0 };
    for (const l of linhas) out[l.papel] = l.s;
    return out;
  }

  /** Espera os e-mails mandados depois da resposta: até ficar um tempo sem sair nenhum (pela rede o banco demora mais). */
  async function emails() {
    let antes;
    do {
      antes = email.enviados.length;
      await new Promise((ok) => setTimeout(ok, POSTGRES_REAL ? 400 : 50));
    } while (email.enviados.length !== antes);
    return email.enviados;
  }

  /** Espera as notificações, que são gravadas depois da resposta. */
  const avisos = () => terminarAvisos(app.locals.ctx);

  return {
    db,
    base,
    avisos,
    emails,
    app,
    transporteEmail: email,
    relogio,
    cliente,
    leitor,
    cookieDeLeitor,
    pessoa,
    postar,
    pontosDe,
    fechar: async () => {
      await fecharServidor(servidor);
      await avisos();
      await devolverBanco(db);
    },
  };
}

export const ANA = { nome: 'Ana Souza', usuario: 'ana_dev', email: 'ana@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true };

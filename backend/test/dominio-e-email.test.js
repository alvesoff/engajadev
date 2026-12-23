// Domínio e e-mail: preencher SITE_URL e CONTATO_EMAIL (e a chave do Resend) basta. O envio é sempre simulado.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { identidadeDoAmbiente, avisosDoAmbiente, problemasDoAmbiente } from '../src/ambiente.js';
import { transporteDoAmbiente, transporteResend } from '../src/email.js';

const CHAVE = 're_CHAVE_FALSA_123';
const PROD = { NODE_ENV: 'production', DATABASE_URL: 'postgres://h/d', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32) };
const remetente = (env) => identidadeDoAmbiente(env).remetente;

describe('os valores de domínio e e-mail', () => {
  test('o remetente sai do domínio de SITE_URL, sem o www', () => {
    for (const site of ['https://example.com', 'https://example.com/', 'https://www.example.com', ' https://example.com\n']) {
      assert.equal(remetente({ SITE_URL: site }), 'EngajaDev <nao-responda@example.com>', site);
    }
  });

  test('EMAIL_REMETENTE, se preenchido, vale no lugar', () => {
    assert.equal(remetente({ SITE_URL: 'https://example.com', EMAIL_REMETENTE: ' Time <oi@avisos.example.com> ' }), 'Time <oi@avisos.example.com>');
  });

  test('sem domínio próprio não há remetente inventado', () => {
    for (const site of [undefined, '', ' ', 'https://projeto.vercel.app', 'https://api.onrender.com', 'http://localhost:5410', 'https://127.0.0.1', 'example.com']) {
      assert.equal(remetente({ SITE_URL: site }), '', String(site));
    }
  });

  test('só domínio, contato e chave: a API sobe sem nenhum aviso', () => {
    const env = { ...PROD, SITE_URL: 'https://example.com', CONTATO_EMAIL: 'contato@example.com', RESEND_API_KEY: CHAVE };
    assert.deepEqual(problemasDoAmbiente(env), []);
    assert.deepEqual(avisosDoAmbiente(env), []);
  });

  test('sem nada preenchido, ou como está no ar, a API sobe', () => {
    for (const extra of [{}, { SITE_URL: 'https://projeto.vercel.app' }, { SITE_URL: ' ' }]) assert.deepEqual(problemasDoAmbiente({ ...PROD, ...extra }), []);
  });

  test('contato ou remetente errado só avisa, e o aviso não mostra o valor (pode ser a chave no campo errado)', () => {
    const env = { ...PROD, SITE_URL: 'https://example.com', RESEND_API_KEY: CHAVE, CONTATO_EMAIL: CHAVE, EMAIL_REMETENTE: CHAVE };
    assert.deepEqual(problemasDoAmbiente(env), []);
    const avisos = avisosDoAmbiente(env).join('\n');
    assert.match(avisos, /CONTATO_EMAIL não parece/);
    assert.match(avisos, /EMAIL_REMETENTE não parece/);
    assert.doesNotMatch(avisos, /re_/);
    assert.equal(identidadeDoAmbiente(env).contato, '');
  });

  test('a chave não aparece no erro, nem quando a resposta do Resend a repete', async () => {
    const fetch = async () => new Response(JSON.stringify({ message: `key ${CHAVE} and re_outra_456 are invalid` }), { status: 401 });
    await assert.rejects(transporteResend({ chave: CHAVE, remetente: 'a@example.com', fetch }).enviar({ para: 'a@example.com' }), (e) => /401: key \[chave\] and \[chave\]/.test(e.message));
  });

  test('sem chave o envio falha com o motivo e não chama o Resend', async () => {
    const t = transporteDoAmbiente({ ...PROD, SITE_URL: 'https://example.com' });
    await assert.rejects(t.enviar({ para: 'a@example.com' }), /RESEND_API_KEY não foi definida/);
  });
});

const portaLivre = () => new Promise((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});

/** Sobe a API de verdade (src/index.js) só com as variáveis dadas, com o Resend trocado pelo falso. */
async function comApi(extra, fn) {
  const pasta = mkdtempSync(path.join(tmpdir(), 'engajadev-email-'));
  const arquivo = path.join(pasta, 'enviados.txt');
  const porta = await portaLivre();
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  const { PATH, SystemRoot, TEMP, TMP } = process.env;
  const api = spawn(process.execPath, ['--import', pathToFileURL(path.join(raiz, 'test/resend-falso.mjs')).href, 'src/index.js'], {
    cwd: raiz,
    env: { PATH, SystemRoot, TEMP, TMP, PORT: String(porta), PGLITE_DIR: path.join(pasta, 'banco'), EMAIL_TRANSPORTE: 'resend', RESEND_FALSO_ARQUIVO: arquivo, ...extra },
  });
  let log = '';
  for (const s of [api.stdout, api.stderr]) s.on('data', (d) => (log += d));
  const esperar = async (pronto, oque) => {
    for (let i = 0; i < 300; i++) {
      const v = await pronto();
      if (v) return v;
      await new Promise((ok) => setTimeout(ok, 100));
    }
    throw new Error(`não aconteceu: ${oque}\n${log}`);
  };
  let cookie = '';
  const pedir = async (metodo, rota, corpo) => {
    const r = await fetch(`http://127.0.0.1:${porta}/api${rota}`, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(corpo) });
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return r.status;
  };
  const enviados = () => (existsSync(arquivo) ? readFileSync(arquivo, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  const esperarEmails = (n) => esperar(() => enviados().length >= n && enviados(), `${n} e-mails`);
  try {
    await esperar(() => fetch(`http://127.0.0.1:${porta}/api/saude`).then((r) => r.ok, () => false), 'a API subir');
    await fn({ pedir, enviados, esperarEmails, esperarLog: (re) => esperar(() => re.test(log), String(re)), log: () => log });
  } finally {
    const saiu = new Promise((ok) => api.once('exit', ok));
    if (api.exitCode === null) {
      api.kill();
      await saiu;
    }
    rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const SENHA = 'senha-forte-123';
const CONTA = { nome: 'Ana Souza', usuario: 'ana', email: 'ana@example.org', senha: SENHA, aceitouTermos: true };

describe('a API de verdade, com o Resend simulado', { concurrency: 2 }, () => {
  test('com domínio, contato e chave de exemplo, os cinco e-mails saem certos e a chave não vai para o log', async () => {
    await comApi({ SITE_URL: 'https://www.example.com', CONTATO_EMAIL: 'contato@example.com', RESEND_API_KEY: `${CHAVE}\n` }, async (api) => {
      assert.equal(await api.pedir('POST', '/auth/cadastro', CONTA), 201);
      await api.pedir('POST', '/auth/esqueci-senha', { email: CONTA.email });
      await api.esperarEmails(1);
      assert.equal(await api.pedir('POST', '/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'nova@example.org' }), 200);
      const pedidos = await api.esperarEmails(3);
      const token = pedidos.find((e) => /Confirme/.test(e.subject)).text.match(/#token=(\S+)/)[1];
      assert.equal(await api.pedir('POST', '/auth/confirmar-email', { token }), 200);
      await api.esperarEmails(4);
      // Confirmar o e-mail novo desconecta todo mundo: entra de novo, já com ele.
      assert.equal(await api.pedir('POST', '/auth/entrar', { email: 'nova@example.org', senha: SENHA }), 200);
      assert.equal(await api.pedir('DELETE', '/conta', { senha: SENHA }), 204);
      const todos = await api.esperarEmails(5);
      assert.equal(todos.length, 5);
      for (const e of todos) {
        assert.equal(e.url, 'https://api.resend.com/emails');
        assert.equal(e.autorizacao, `Bearer ${CHAVE}`);
        assert.equal(e.from, 'EngajaDev <nao-responda@example.com>', e.subject);
        const links = [...`${e.text} ${e.html}`.matchAll(/https?:\/\/[^\s"<]+/g)].map((m) => new URL(m[0]).origin);
        assert.ok(links.length >= 2 && links.every((l) => l === 'https://www.example.com'), e.subject);
        assert.doesNotMatch(e.text + e.html, /localhost|undefined|null|vercel/, e.subject);
      }
      for (const assunto of [/O e-mail da sua conta .* mudou/, /foi excluída/]) {
        assert.match(todos.find((e) => assunto.test(e.subject)).text, /Escreva o quanto antes para contato@example\.com/);
      }
      assert.doesNotMatch(api.log(), /re_CHAVE|\[configuração\]|\[e-mail\]/);
    });
  });

  test('sem nenhum valor a API funciona, nada chega ao Resend e o log diz o que falta', async () => {
    await comApi({}, async (api) => {
      assert.equal(await api.pedir('POST', '/auth/cadastro', CONTA), 201);
      assert.equal(await api.pedir('POST', '/auth/esqueci-senha', { email: CONTA.email }), 200);
      await api.esperarLog(/não deu para enviar o link de senha nova: RESEND_API_KEY não foi definida/);
      assert.equal(await api.pedir('POST', '/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'nova@example.org' }), 502);
      assert.deepEqual(api.enviados(), []);
    });
  });

  test('chave recusada pelo Resend: o motivo vai para o log sem a chave', async () => {
    await comApi({ SITE_URL: 'https://example.com', RESEND_API_KEY: CHAVE, RESEND_FALSO_RECUSA: '1' }, async (api) => {
      assert.equal(await api.pedir('POST', '/auth/cadastro', CONTA), 201);
      assert.equal(await api.pedir('POST', '/auth/esqueci-senha', { email: CONTA.email }), 200);
      await api.esperarLog(/Resend respondeu 401: API key Bearer \[segredo-removido\] is invalid/);
      assert.doesNotMatch(api.log(), /re_CHAVE/);
    });
  });
});

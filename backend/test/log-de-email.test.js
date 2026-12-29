// Falha de e-mail no log: código, tipo e motivo, sem o e-mail da pessoa, em todas as rotas que enviam.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registrarFalhaDeEmail, transporteResend } from '../src/email.js';
import { criarAmbiente } from './ajuda.js';

const linhaDe = (e) => {
  let linha;
  registrarFalhaDeEmail('enviar o teste', e, (l) => (linha = l));
  return linha;
};
const falhaDoResend = (status, corpo) =>
  transporteResend({ chave: 're_teste', remetente: 'E <e@example.com>', fetch: async () => new Response(corpo, { status }) })
    .enviar({ para: 'ana@example.org' })
    .then(() => assert.fail('devia falhar'), linhaDe);

describe('a linha da falha de e-mail', () => {
  test('guarda código, tipo e motivo do Resend', async () => {
    const motivo = 'The example.com domain is not verified. Please, add and verify your domain.';
    assert.equal(
      await falhaDoResend(403, JSON.stringify({ statusCode: 403, name: 'validation_error', message: motivo })),
      `[e-mail] não deu para enviar o teste: Resend respondeu 403 (validation_error): ${motivo}`,
    );
  });

  test('tira o e-mail citado, em qualquer formato aceito no cadastro', async () => {
    for (const email of ['ana@example.org', 'Ana.Souza+x@mail.example.org', 'ana%40example.org', 'ana,souza@example.org', '"ana"@example.org', "o'ana@example.org", '<ana@example.org>', 'ana@localhost']) {
      const linha = await falhaDoResend(422, JSON.stringify({ name: 'validation_error', message: `Invalid \`to\` field: ${email} is not allowed` }));
      assert.equal(linha, '[e-mail] não deu para enviar o teste: Resend respondeu 422 (validation_error): Invalid `to` field: [e-mail-removido] is not allowed', email);
    }
  });

  test('o corte de tamanho não deixa meio e-mail na linha', () => {
    for (let n = 270; n <= 300; n++) assert.doesNotMatch(linhaDe(new Error(`${'x'.repeat(n - 1)} ana.souza@example.org`)), /ana|souza/);
  });

  test('resposta sem JSON ou com tipo estranho ainda mostra o código', async () => {
    assert.equal(await falhaDoResend(502, '<html>'), '[e-mail] não deu para enviar o teste: Resend respondeu 502');
    assert.match(await falhaDoResend(400, JSON.stringify({ name: 'ana@example.org', message: 'x' })), /Resend respondeu 400: x$/);
  });

  test('erro do banco leva o código, numa linha só; erro sem mensagem não quebra', () => {
    assert.equal(
      linhaDe(Object.assign(new Error('duplicate key\n(email)=(ana@example.org) exists'), { code: '23505' })),
      '[e-mail] não deu para enviar o teste: 23505: duplicate key [e-mail-removido] exists',
    );
    assert.match(linhaDe(undefined), /não deu para enviar o teste/);
  });
});

test('as cinco falhas de envio das rotas vão para o log sem o e-mail da pessoa', async (t) => {
  const amb = await criarAmbiente({});
  const linhas = [];
  t.mock.method(console, 'error', (l) => linhas.push(String(l)));
  const recusar = async (msg) => {
    throw new Error(`Resend respondeu 403 (validation_error): cannot send to ${msg.para}`);
  };
  const enviar = amb.transporteEmail.enviar;
  const esperar = async (n) => {
    for (let i = 0; i < 100 && linhas.length < n; i++) await new Promise((ok) => setTimeout(ok, 20));
    assert.equal(linhas.length, n, linhas.join('\n'));
  };
  const senhaAtual = 'senha-forte-123';
  try {
    const ana = await amb.pessoa('ana');
    amb.transporteEmail.enviar = recusar;
    await ana.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
    await esperar(1);
    assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual, emailNovo: 'nova@exemplo.com' })).status, 502);
    await esperar(2);
    // A confirmação sai e só os avisos falham.
    amb.transporteEmail.enviar = (msg) => (/Confirme/.test(msg.assunto) ? enviar(msg) : recusar(msg));
    assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual, emailNovo: 'nova@exemplo.com' })).status, 200);
    await esperar(3);
    const token = amb.transporteEmail.enviados.at(-1).texto.match(/#token=(\S+)/)[1];
    assert.equal((await ana.post('/api/auth/confirmar-email', { token })).status, 200);
    await esperar(4);
    const bia = await amb.pessoa('bia');
    assert.equal((await bia.del('/api/conta', { cru: JSON.stringify({ senha: senhaAtual }) })).status, 204);
    await esperar(5);
  } finally {
    await amb.fechar();
  }
  for (const l of linhas) {
    assert.match(l, /^\[e-mail\] não deu para .+: Resend respondeu 403 \(validation_error\): cannot send to \[e-mail-removido\]$/);
    assert.doesNotMatch(l, /exemplo\.com|ana@|nova@|bia@/);
  }
  assert.equal(new Set(linhas).size, 5);
});

test('nenhuma rota escreve a falha de e-mail por conta própria', () => {
  const pasta = new URL('../src/rotas/', import.meta.url);
  for (const f of readdirSync(pasta)) assert.doesNotMatch(readFileSync(new URL(f, pasta), 'utf8'), /\[e-mail\]|console\.(error|log|warn)\([^)]*\.message/, f);
});

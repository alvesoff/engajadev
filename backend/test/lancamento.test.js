import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { transporteResend, transporteDoAmbiente } from '../src/email.js';
import { problemasDoAmbiente, avisosDoAmbiente } from '../src/ambiente.js';
import { abrirBancoComEspera } from '../src/db.js';

const msg = { para: 'a@exemplo.com', assunto: 'oi', texto: 'oi', html: '<p>oi</p>' };

describe('e-mail em produção', () => {
  test('sem SITE_URL o transporte recusa o envio com motivo claro (nada de link para localhost)', async () => {
    const t = transporteDoAmbiente({ NODE_ENV: 'production', RESEND_API_KEY: 'k', EMAIL_REMETENTE: 'E <e@d.com>' });
    await assert.rejects(t.enviar(msg), /SITE_URL não foi definida/);
    const ok = transporteDoAmbiente({ NODE_ENV: 'production', RESEND_API_KEY: 'k', EMAIL_REMETENTE: 'E <e@d.com>', SITE_URL: 'https://s.com' });
    assert.equal(ok.nome, 'resend');
  });

  test('sem chave do Resend o envio falha dizendo qual variável falta', async () => {
    const t = transporteDoAmbiente({ NODE_ENV: 'production', SITE_URL: 'https://s.com' });
    await assert.rejects(t.enviar(msg), /RESEND_API_KEY/);
    assert.ok(avisosDoAmbiente({ NODE_ENV: 'production', SITE_URL: 'https://s.com' }).some((a) => /RESEND_API_KEY/.test(a)));
  });

  test('erro do Resend leva o motivo para o log, sem a chave', async () => {
    const fetch = async () => new Response(JSON.stringify({ message: 'The domain is not verified' }), { status: 403 });
    const t = transporteResend({ chave: 'SEGREDO-123', remetente: 'E <e@d.com>', fetch });
    await assert.rejects(t.enviar(msg), (e) => /403: The domain is not verified/.test(e.message) && !/SEGREDO/.test(e.message));
  });

  test('Resend que não responde não pendura o pedido', async () => {
    const fetch = (_u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(signal.reason)));
    const t = transporteResend({ chave: 'k', remetente: 'r', fetch, limiteMs: 30 });
    await assert.rejects(t.enviar(msg), /não respondeu/);
  });

  test('SITE_URL em produção precisa ser https', () => {
    const base = { NODE_ENV: 'production', DATABASE_URL: 'postgres://x', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32) };
    assert.ok(problemasDoAmbiente({ ...base, SITE_URL: 'http://s.com' }).some((p) => /https/.test(p)));
    assert.deepEqual(problemasDoAmbiente({ ...base, SITE_URL: 'https://s.com' }), []);
  });
});

describe('banco na primeira subida', () => {
  const opts = { avisar: () => {}, dormir: async () => {}, esperaMs: 1 };
  test('espera o Postgres aceitar conexão e tenta de novo', async () => {
    let n = 0;
    const abrir = async () => {
      if (++n < 3) throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
      return 'banco';
    };
    assert.equal(await abrirBancoComEspera({}, { ...opts, abrir }), 'banco');
    assert.equal(n, 3);
  });

  test('erro que não é de conexão (migration, senha) sobe na hora, sem repetir', async () => {
    let n = 0;
    const abrir = async () => {
      n++;
      throw new Error('password authentication failed');
    };
    await assert.rejects(abrirBancoComEspera({}, { ...opts, abrir }), /password/);
    assert.equal(n, 1);
  });

  test('desiste depois de todas as tentativas', async () => {
    let n = 0;
    const abrir = async () => {
      n++;
      throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' });
    };
    await assert.rejects(abrirBancoComEspera({}, { ...opts, abrir, tentativas: 4 }), /x/);
    assert.equal(n, 4);
  });
});

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import './senha-de-verdade.js';
import { criarAmbiente, HORA, MIN } from './ajuda.js';
import { RESPOSTA_ESQUECI } from '../src/rotas/recuperar.js';
import { transporteResend, transporteDoAmbiente, mensagemComLink } from '../src/email.js';
import { avisosDoAmbiente, problemasDoAmbiente } from '../src/ambiente.js';

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente(opcoes);
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}
// O token vem no #fragmento do link (o de senha nova) ou na query.
const tokenDo = (msg) => {
  const u = new URL(msg.texto.match(/https:\/\/\S+/)[0]);
  return new URLSearchParams(u.hash.slice(1)).get('token') ?? u.searchParams.get('token');
};

describe('recuperar a senha por e-mail', () => {
  test('manda o link para quem tem conta; a senha nova vale e a antiga não', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const r = await amb.cliente().post('/api/auth/esqueci-senha', { email: ' ANA@exemplo.com ' });
      assert.equal(r.status, 200);
      assert.equal(r.body.mensagem, RESPOSTA_ESQUECI);
      const [msg] = await amb.emails();
      assert.equal(msg.para, 'ana@exemplo.com');
      assert.equal(msg.assunto, 'Crie uma senha nova no EngajaDev');
      // O token vai no #fragmento: o navegador não o manda ao servidor do site (não cai nos logs).
      assert.match(msg.texto, /https:\/\/engajadev\.exemplo\/redefinir-senha#token=/);
      assert.match(msg.html, /href="https:\/\/engajadev\.exemplo\/redefinir-senha#token=/);

      const ok = await amb.cliente().post('/api/auth/redefinir-senha', { token: tokenDo(msg), senhaNova: 'senha-nova-789' });
      assert.equal(ok.status, 200);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' })).status, 401);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-nova-789' })).status, 200);
      // sai de todos os aparelhos
      assert.equal((await ana.get('/api/auth/eu')).status, 401);
    });
  });

  test('errou a senha até bloquear: criar a senha nova pelo link libera a entrada daquele e-mail, e só dele', async () => {
    await comAmbiente({ limites: { porEmail: 3 } }, async (amb) => {
      await amb.pessoa('ana');
      await amb.pessoa('bia');
      const c = amb.cliente();
      const entrar = (email, senha) => c.post('/api/auth/entrar', { email, senha });
      for (const email of ['ana@exemplo.com', 'bia@exemplo.com']) {
        for (let i = 0; i < 3; i++) assert.equal((await entrar(email, 'senha-errada-1')).status, 401);
        assert.equal((await entrar(email, 'senha-forte-123')).status, 429);
      }
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      // Pedir o link, inventar um link ou mandar uma senha que não serve não libera nada.
      assert.equal((await entrar('ana@exemplo.com', 'senha-forte-123')).status, 429);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: 'inventado', senhaNova: 'senha-nova-789' })).status, 400);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token, senhaNova: 'curta' })).status, 400);
      assert.equal((await entrar('ana@exemplo.com', 'senha-forte-123')).status, 429);

      assert.equal((await c.post('/api/auth/redefinir-senha', { token, senhaNova: 'senha-nova-789' })).status, 200);
      assert.equal((await entrar('ana@exemplo.com', 'senha-nova-789')).status, 200);
      assert.equal((await entrar('bia@exemplo.com', 'senha-forte-123')).status, 429, 'o bloqueio dos outros continua');
      // Usar o mesmo link de novo não libera um bloqueio novo.
      for (let i = 0; i < 3; i++) assert.equal((await entrar('ana@exemplo.com', 'senha-errada-1')).status, 401);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token, senhaNova: 'senha-nova-000' })).status, 400);
      assert.equal((await entrar('ana@exemplo.com', 'senha-nova-789')).status, 429);
    });
  });

  test('e-mail sem conta: mesma resposta e nenhum e-mail', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ninguem@exemplo.com' });
      assert.equal(r.status, 200);
      assert.equal(r.body.mensagem, RESPOSTA_ESQUECI);
      assert.deepEqual(await amb.emails(), []);
    });
  });

  test('o link vale uma vez só, por 1 hora, e só o mais novo vale', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const c = amb.cliente();
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      await amb.emails(); // o link é gravado depois da resposta: espera o 1º sair para o 2º ser mesmo o mais novo
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const [velho, novo] = (await amb.emails()).map(tokenDo);
      const r1 = await c.post('/api/auth/redefinir-senha', { token: velho, senhaNova: 'senha-nova-789' });
      assert.equal(r1.status, 400);
      assert.equal(r1.body.campo, 'token');
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: novo, senhaNova: 'senha-nova-789' })).status, 200);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: novo, senhaNova: 'outra-senha-000' })).status, 400);

      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const vencido = tokenDo((await amb.emails())[2]);
      amb.relogio.avancar(HORA + MIN);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: vencido, senhaNova: 'senha-nova-789' })).status, 400);
    });
  });

  test('dois envios juntos com o mesmo link: só um troca a senha', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      const juntos = await Promise.all(['senha-um-1111', 'senha-dois-2222'].map((s) => amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: s })));
      assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 400]);
    });
  });

  test('a resposta se perdeu: o mesmo link com a mesma senha diz que deu certo, sem mexer em nada; com outra senha, não vale', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const c = amb.cliente();
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      const criar = (senhaNova) => c.post('/api/auth/redefinir-senha', { token, senhaNova });
      const primeira = await criar('senha-nova-789');
      assert.equal(primeira.status, 200);
      const ana = amb.cliente();
      assert.equal((await ana.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-nova-789' })).status, 200);
      const antes = await amb.db.get('SELECT senha_hash FROM usuarios WHERE email = ?', ['ana@exemplo.com']);

      const deNovo = await criar('senha-nova-789');
      assert.deepEqual([deNovo.status, deNovo.body], [200, primeira.body]);
      assert.deepEqual(await amb.db.get('SELECT senha_hash FROM usuarios WHERE email = ?', ['ana@exemplo.com']), antes);
      assert.equal((await ana.get('/api/auth/eu')).status, 200, 'quem já entrou com a senha nova continua conectada');

      const outra = await criar('senha-do-invasor-1');
      assert.deepEqual([outra.status, outra.body.campo], [400, 'token']);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-nova-789' })).status, 200);

      // Passada a hora do link, nem com a mesma senha.
      amb.relogio.avancar(HORA + MIN);
      assert.equal((await criar('senha-nova-789')).status, 400);
    });
  });

  test('link já usado: não serve à conta de outra pessoa, não abre sessão e não deixa adivinhar a senha', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const bia = await amb.pessoa('bia', { senha: 'senha-da-bia-1' });
      const visita = amb.cliente();
      await visita.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      const criar = (c, senhaNova) => c.post('/api/auth/redefinir-senha', { token, senhaNova });
      assert.equal((await criar(visita, 'senha-nova-789')).status, 200);
      const hashes = () => amb.db.all('SELECT usuario, senha_hash FROM usuarios ORDER BY id', []);
      const antes = await hashes();

      assert.equal((await criar(bia, 'senha-da-bia-1')).status, 400, 'com a senha de outra conta');
      assert.equal((await bia.get('/api/auth/eu')).body.usuario, 'bia', 'a sessão dela não muda');
      assert.equal((await criar(visita, 'senha-nova-789')).status, 200);
      assert.equal((await visita.get('/api/auth/eu')).status, 401, 'dizer que deu certo não conecta ninguém');

      for (let i = 0; i < 3; i += 1) assert.equal((await criar(visita, `chute-numero-${i}`)).status, 400);
      assert.equal((await criar(visita, 'senha-nova-789')).status, 400, 'depois de 5 repetições o link não responde mais nada');
      assert.deepEqual(await hashes(), antes);
    });
  });

  test('link derrubado sem ter sido usado não diz que criou a senha, nem com a senha que já vale', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const c = amb.cliente();
      const pedir = async () => {
        await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
        return tokenDo((await amb.emails()).at(-1));
      };
      const criar = (token, senhaNova) => c.post('/api/auth/redefinir-senha', { token, senhaNova });
      const primeiro = await pedir();
      const segundo = await pedir();
      assert.equal((await criar(primeiro, 'senha-forte-123')).status, 400, 'um link mais novo o derrubou');
      assert.equal((await ana.put('/api/auth/senha', { senhaAtual: 'senha-forte-123', senhaNova: 'senha-nova-789' })).status, 200);
      assert.equal((await criar(segundo, 'senha-nova-789')).status, 400, 'a troca pela conta o derrubou');
    });
  });

  test('dois envios juntos com o mesmo link e a mesma senha: os dois dizem que deu certo', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      const juntos = await Promise.all([1, 2].map(() => amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: 'senha-nova-789' })));
      assert.deepEqual(juntos.map((r) => r.status), [200, 200]);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-nova-789' })).status, 200);
    });
  });

  test('valida e-mail, token e senha nova', async () => {
    await comAmbiente({}, async (amb) => {
      const c = amb.cliente();
      assert.equal((await c.post('/api/auth/esqueci-senha', {})).body.campo, 'email');
      assert.equal((await c.post('/api/auth/esqueci-senha', { email: 'sem-arroba' })).body.campo, 'email');
      assert.equal((await c.post('/api/auth/redefinir-senha', { senhaNova: 'senha-nova-789' })).body.campo, 'token');
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: 'x', senhaNova: 'curta' })).body.campo, 'senhaNova');
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: 'nao-existe', senhaNova: 'senha-nova-789' })).status, 400);
    });
  });

  test('criar a senha nova pelo link libera a entrada em qualquer rede, mesmo com o teto do e-mail estourado', async () => {
    await comAmbiente({ trustProxy: 1, limites: { porEmail: 2, porEmailTotal: 4 } }, async (amb) => {
      await amb.pessoa('ana');
      const entrar = (rede, senha) => amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha }, { cabecalhos: { 'x-forwarded-for': rede } });
      for (const rede of ['203.0.113.1', '203.0.113.2']) for (let i = 0; i < 2; i++) assert.equal((await entrar(rede, 'senha-errada-1')).status, 401);
      for (const rede of ['203.0.113.1', '203.0.113.3']) assert.equal((await entrar(rede, 'senha-forte-123')).status, 429);
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      assert.equal((await amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: 'senha-nova-789' })).status, 200);
      for (const rede of ['203.0.113.1', '203.0.113.3']) assert.equal((await entrar(rede, 'senha-nova-789')).status, 200);
    });
  });

  test('limite por e-mail: passou, a resposta é a mesma mas nada é enviado; limite por rede dá 429', async () => {
    await comAmbiente({ limitesEmail: { porEmailHora: 2, porIpHora: 4 } }, async (amb) => {
      await amb.pessoa('ana');
      const c = amb.cliente();
      for (let i = 0; i < 3; i++) assert.equal((await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' })).status, 200);
      assert.equal((await amb.emails()).length, 2);
      assert.equal((await c.post('/api/auth/esqueci-senha', { email: 'outra@exemplo.com' })).status, 200);
      const barrado = await c.post('/api/auth/esqueci-senha', { email: 'mais@exemplo.com' });
      assert.equal(barrado.status, 429);
      assert.ok(Number(barrado.headers.get('retry-after')) > 0);
    });
  });

  test('link inventado é recusado sem calcular o hash da senha, e cada rede tem limite de tentativas', async () => {
    await comAmbiente({ limitesEmail: { porEmailHora: 3, porIpHora: 4 } }, async (amb) => {
      const c = amb.cliente();
      const inicio = performance.now();
      for (let i = 0; i < 4; i++) {
        const r = await c.post('/api/auth/redefinir-senha', { token: `inventado-${i}`, senhaNova: 'senha-nova-789' });
        assert.equal(r.status, 400);
        assert.equal(r.body.campo, 'token');
      }
      // O hash da senha leva perto de 250 ms cada; sem ele, quatro tentativas passam bem rápido.
      assert.ok(performance.now() - inicio < 600, `levou ${Math.round(performance.now() - inicio)} ms`);
      const barrado = await c.post('/api/auth/redefinir-senha', { token: 'mais-um', senhaNova: 'senha-nova-789' });
      assert.equal(barrado.status, 429);
      assert.ok(Number(barrado.headers.get('retry-after')) > 0);
      amb.relogio.avancar(HORA + MIN);
      assert.equal((await c.post('/api/auth/redefinir-senha', { token: 'depois', senhaNova: 'senha-nova-789' })).status, 400);
    });
  });

  test('trocar a senha logado derruba o link de senha nova pedido antes', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      assert.equal((await ana.put('/api/auth/senha', { senhaAtual: 'senha-forte-123', senhaNova: 'senha-nova-456' })).status, 200);
      const r = await amb.cliente().post('/api/auth/redefinir-senha', { token, senhaNova: 'senha-do-invasor-1' });
      assert.equal(r.status, 400);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-nova-456' })).status, 200);
    });
  });

  test('links vencidos há mais de uma semana são apagados quando sai um novo', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const c = amb.cliente();
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      await amb.emails();
      amb.relogio.avancar(8 * 24 * HORA);
      await c.post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      await amb.emails();
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM tokens_conta')).n, 1);
    });
  });

  test('o token não fica puro no banco', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      assert.equal(await amb.db.get('SELECT 1 FROM tokens_conta WHERE token_hash = ?', [token]), undefined);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM tokens_conta')).n, 1);
    });
  });
});

describe('transporte de e-mail', () => {
  test('Resend: manda remetente, destinatário, assunto, texto e HTML com a chave no cabeçalho', async () => {
    const pedidos = [];
    const t = transporteResend({
      chave: 're_teste',
      remetente: 'EngajaDev <nao-responda@exemplo.com>',
      fetch: async (url, init) => {
        pedidos.push({ url, init });
        return new Response('{}', { status: 200 });
      },
    });
    await t.enviar(mensagemComLink({ para: 'ana@exemplo.com', assunto: 'Oi', saudacao: 'Oi <Ana>', paragrafos: ['p'], rotuloLink: 'Abrir', link: 'https://x.com/?a=1&b=2', rodape: 'r' }));
    assert.equal(pedidos[0].url, 'https://api.resend.com/emails');
    assert.equal(pedidos[0].init.headers.authorization, 'Bearer re_teste');
    const corpo = JSON.parse(pedidos[0].init.body);
    assert.deepEqual(corpo.to, ['ana@exemplo.com']);
    assert.equal(corpo.from, 'EngajaDev <nao-responda@exemplo.com>');
    assert.match(corpo.html, /Oi &lt;Ana&gt;/);
    assert.match(corpo.html, /a=1&amp;b=2/);
    assert.match(corpo.text, /Abrir:\nhttps:\/\/x.com\/\?a=1&b=2/);
  });

  test('Resend com erro: o envio falha com o status', async () => {
    const t = transporteResend({ chave: 'x', remetente: 'y', fetch: async () => new Response('{}', { status: 401 }) });
    await assert.rejects(() => t.enviar({ para: 'a@b.com', assunto: 's', texto: 't', html: 'h' }), /401/);
  });

  test('escolha pelo ambiente: resend em produção, console no desenvolvimento', () => {
    assert.equal(transporteDoAmbiente({ NODE_ENV: 'production', SITE_URL: 'https://s.com' }).nome, 'resend');
    assert.equal(transporteDoAmbiente({}).nome, 'console');
    assert.equal(transporteDoAmbiente({ EMAIL_TRANSPORTE: 'console' }).nome, 'console');
    assert.throws(() => transporteDoAmbiente({ EMAIL_TRANSPORTE: 'pombo' }));
  });

  test('Resend sem chave ou sem remetente: o envio falha dizendo o que falta, sem chamar o Resend', async () => {
    let chamou = false;
    const buscar = async () => {
      chamou = true;
      return new Response('{}');
    };
    const msg = { para: 'a@b.com', assunto: 's', texto: 't', html: 'h' };
    await assert.rejects(() => transporteResend({ remetente: 'y', fetch: buscar }).enviar(msg), /RESEND_API_KEY/);
    await assert.rejects(() => transporteResend({ chave: 'x', fetch: buscar }).enviar(msg), /EMAIL_REMETENTE/);
    assert.equal(chamou, false);
  });

  test('console em produção impede a API de subir (os links iriam para o log)', () => {
    const prod = { NODE_ENV: 'production', DATABASE_URL: 'postgres://h/d', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32) };
    assert.match(problemasDoAmbiente({ ...prod, EMAIL_TRANSPORTE: 'console' }).join(' '), /console em produção/);
    assert.deepEqual(problemasDoAmbiente({ ...prod, EMAIL_TRANSPORTE: 'resend' }), []);
  });

  test('avisa o que falta para o e-mail sem impedir a API de subir', () => {
    const prod = { NODE_ENV: 'production', DATABASE_URL: 'postgres://h/d', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32) };
    assert.deepEqual(problemasDoAmbiente(prod), []);
    assert.equal(avisosDoAmbiente(prod).length, 3);
    assert.deepEqual(avisosDoAmbiente({ ...prod, RESEND_API_KEY: 're_x', EMAIL_REMETENTE: 'a <a@b.com>', SITE_URL: 'https://site.com' }), []);
    assert.equal(problemasDoAmbiente({ SITE_URL: 'site.com' }).length, 1);
    assert.equal(problemasDoAmbiente({ EMAIL_TRANSPORTE: 'pombo' }).length, 1);
  });

  test('avisa ao subir se a API roda com mais de um processo (os limites ficam na memória)', () => {
    const ok = { NODE_ENV: 'production', DATABASE_URL: 'postgres://h/d', TRUST_PROXY: '2', PROXY_SEGREDO: 'x'.repeat(32), RESEND_API_KEY: 're_x', EMAIL_REMETENTE: 'a <a@b.com>', SITE_URL: 'https://site.com' };
    assert.deepEqual(avisosDoAmbiente({ ...ok, WEB_CONCURRENCY: '1' }), []);
    const [aviso, ...resto] = avisosDoAmbiente({ ...ok, WEB_CONCURRENCY: '2' });
    assert.deepEqual(resto, []);
    assert.match(aviso, /WEB_CONCURRENCY=2/);
    assert.match(aviso, /1 processo e 1 instância/);
  });
});

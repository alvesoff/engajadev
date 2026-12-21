import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, HORA, MIN } from './ajuda.js';

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente(opcoes);
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}
// O token vem no #fragmento do link.
const tokenDo = (msg) => new URLSearchParams(new URL(msg.texto.match(/https:\/\/\S+/)[0]).hash.slice(1)).get('token');
const SENHA = 'senha-forte-123';

describe('trocar o e-mail com confirmação no e-mail novo', () => {
  test('pede a senha, manda o link ao e-mail novo e só troca ao confirmar', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const r = await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: ' Ana.Nova@Exemplo.com ' });
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { ok: true, emailNovo: 'ana.nova@exemplo.com' });

      const [msg] = await amb.emails();
      assert.equal(msg.para, 'ana.nova@exemplo.com');
      assert.equal(msg.assunto, 'Confirme seu e-mail novo no EngajaDev');
      assert.match(msg.texto, /https:\/\/engajadev\.exemplo\/confirmar-email#token=/);

      // Antes de confirmar: o e-mail da conta continua o mesmo, e o novo aparece como pendente.
      const antes = await ana.get('/api/auth/eu');
      assert.equal(antes.body.email, 'ana@exemplo.com');
      assert.equal(antes.body.emailPendente, 'ana.nova@exemplo.com');

      // Confirma de outro aparelho, sem estar conectado.
      const ok = await amb.cliente().post('/api/auth/confirmar-email', { token: tokenDo(msg) });
      assert.equal(ok.status, 200);
      assert.deepEqual(ok.body, { ok: true, email: 'ana.nova@exemplo.com' });

      const depois = await ana.get('/api/auth/eu');
      assert.equal(depois.body.email, 'ana.nova@exemplo.com');
      assert.equal(depois.body.emailPendente, null);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA })).status, 401);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana.nova@exemplo.com', senha: SENHA })).status, 200);

      // O e-mail antigo recebe o aviso.
      const aviso = (await amb.emails())[1];
      assert.equal(aviso.para, 'ana@exemplo.com');
      assert.equal(aviso.assunto, 'O e-mail da sua conta no EngajaDev mudou');
      assert.match(aviso.texto, /ana\.nova@exemplo\.com/);
    });
  });

  test('sem pedido, o e-mail pendente é null', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, null);
    });
  });

  test('exige estar conectado', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'x@exemplo.com' });
      assert.equal(r.status, 401);
    });
  });

  test('valida senha atual e e-mail novo', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await amb.pessoa('bia');
      const campo = async (corpo) => {
        const r = await ana.post('/api/auth/mudar-email', corpo);
        return [r.status, r.body.campo];
      };
      assert.deepEqual(await campo({ emailNovo: 'x@exemplo.com' }), [400, 'senhaAtual']);
      assert.deepEqual(await campo({ senhaAtual: SENHA }), [400, 'emailNovo']);
      assert.deepEqual(await campo({ senhaAtual: SENHA, emailNovo: 'sem-arroba' }), [400, 'emailNovo']);
      assert.deepEqual(await campo({ senhaAtual: 'errada-errada', emailNovo: 'x@exemplo.com' }), [400, 'senhaAtual']);
      assert.deepEqual(await campo({ senhaAtual: SENHA, emailNovo: 'ANA@exemplo.com' }), [400, 'emailNovo']);
      assert.deepEqual(await campo({ senhaAtual: SENHA, emailNovo: 'Bia@exemplo.com' }), [409, 'email']);
      assert.deepEqual(await amb.emails(), []);
    });
  });

  test('errar a senha divide o limite com a troca de senha', async () => {
    await comAmbiente({ limites: { porEmail: 3, porIp: 50, janelaMs: 15 * MIN } }, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.put('/api/auth/senha', { senhaAtual: 'errada-1111', senhaNova: 'senha-nova-789' });
      await ana.put('/api/auth/senha', { senhaAtual: 'errada-2222', senhaNova: 'senha-nova-789' });
      await ana.post('/api/auth/mudar-email', { senhaAtual: 'errada-3333', emailNovo: 'x@exemplo.com' });
      const r = await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'x@exemplo.com' });
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('retry-after')) > 0);
    });
  });

  test('o link vale uma vez só, por 24 horas, e só o pedido mais novo vale', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'um@exemplo.com' });
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'dois@exemplo.com' });
      const [velho, novo] = (await amb.emails()).map(tokenDo);
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, 'dois@exemplo.com');

      const c = amb.cliente();
      const r1 = await c.post('/api/auth/confirmar-email', { token: velho });
      assert.equal(r1.status, 400);
      assert.equal(r1.body.campo, 'token');
      assert.equal((await c.post('/api/auth/confirmar-email', { token: novo })).body.email, 'dois@exemplo.com');
      assert.equal((await c.post('/api/auth/confirmar-email', { token: novo })).status, 400);

      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'tres@exemplo.com' });
      const vencido = tokenDo((await amb.emails()).at(-1));
      amb.relogio.avancar(24 * HORA + MIN);
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, null);
      assert.equal((await c.post('/api/auth/confirmar-email', { token: vencido })).status, 400);
      assert.equal((await ana.get('/api/auth/eu')).body.email, 'dois@exemplo.com');
    });
  });

  test('outra conta pegou o e-mail antes da confirmação: 409 e nada muda', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'disputado@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      await amb.pessoa('bia', { email: 'disputado@exemplo.com' });
      const r = await amb.cliente().post('/api/auth/confirmar-email', { token });
      assert.equal(r.status, 409);
      assert.equal(r.body.campo, 'email');
      assert.equal((await ana.get('/api/auth/eu')).body.email, 'ana@exemplo.com');
    });
  });

  test('dois cliques juntos no mesmo link: só um confirma', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const token = tokenDo((await amb.emails())[0]);
      const juntos = await Promise.all([1, 2].map(() => amb.cliente().post('/api/auth/confirmar-email', { token })));
      assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 400]);
    });
  });

  test('confirmar o e-mail novo derruba o link de senha nova mandado ao antigo', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const [senha, email] = (await amb.emails()).map(tokenDo);
      assert.equal((await amb.cliente().post('/api/auth/confirmar-email', { token: email })).status, 200);
      assert.equal((await amb.cliente().post('/api/auth/redefinir-senha', { token: senha, senhaNova: 'senha-nova-789' })).status, 400);
    });
  });

  test('limite de pedidos por hora e e-mail que não sai', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const pedir = (n) => ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: `n${n}@exemplo.com` });

      // Se o envio falha, o pedido é desfeito e não conta no limite.
      const enviar = amb.transporteEmail.enviar;
      amb.transporteEmail.enviar = async () => {
        throw new Error('fora do ar');
      };
      const falhou = await pedir(0);
      assert.equal(falhou.status, 502);
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, null);
      amb.transporteEmail.enviar = enviar;

      for (let i = 1; i <= 5; i++) assert.equal((await pedir(i)).status, 200);
      const barrado = await pedir(6);
      assert.equal(barrado.status, 429);
      assert.ok(Number(barrado.headers.get('retry-after')) > 0);
      amb.relogio.avancar(HORA + MIN);
      assert.equal((await pedir(7)).status, 200);
    });
  });

  test('confirmar tem limite por rede', async () => {
    await comAmbiente({ limites: { porEmail: 5, porIp: 50, janelaMs: 15 * MIN, confirmacoesPorIpHora: 3 } }, async (amb) => {
      const c = amb.cliente();
      for (let i = 0; i < 3; i++) assert.equal((await c.post('/api/auth/confirmar-email', { token: `inventado-${i}` })).status, 400);
      const barrado = await c.post('/api/auth/confirmar-email', { token: 'mais-um' });
      assert.equal(barrado.status, 429);
      assert.ok(Number(barrado.headers.get('retry-after')) > 0);
      amb.relogio.avancar(HORA + MIN);
      assert.equal((await c.post('/api/auth/confirmar-email', { token: 'depois' })).status, 400);
    });
  });

  test('valida o token', async () => {
    await comAmbiente({}, async (amb) => {
      const c = amb.cliente();
      assert.equal((await c.post('/api/auth/confirmar-email', {})).body.campo, 'token');
      assert.equal((await c.post('/api/auth/confirmar-email', { token: 'x'.repeat(300) })).status, 400);
      assert.equal((await c.post('/api/auth/confirmar-email', { token: 'nao-existe' })).status, 400);
    });
  });
});

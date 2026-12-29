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
/** Só os e-mails com o link de confirmação (os avisos ao e-mail atual ficam de fora). */
const confirmacoes = async (amb) => (await amb.emails()).filter((m) => m.assunto === 'Confirme seu e-mail novo no EngajaDev');
const emailDaConta = async (amb, usuario) => (await amb.db.get('SELECT email FROM usuarios WHERE usuario = ?', [usuario])).email;

describe('trocar o e-mail com confirmação no e-mail novo', () => {
  test('pede a senha, manda o link ao e-mail novo e só troca ao confirmar', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const r = await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: ' Ana.Nova@Exemplo.com ' });
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { ok: true, emailNovo: 'ana.nova@exemplo.com' });

      const [msg, avisoDoPedido] = await amb.emails();
      assert.equal(msg.para, 'ana.nova@exemplo.com');
      // O e-mail atual fica sabendo já no pedido, com o jeito de cancelar.
      assert.equal(avisoDoPedido.para, 'ana@exemplo.com');
      assert.equal(avisoDoPedido.assunto, 'Pediram para trocar o e-mail da sua conta no EngajaDev');
      assert.match(avisoDoPedido.texto, /ana\.nova@exemplo\.com/);
      assert.match(avisoDoPedido.texto, /https:\/\/engajadev\.exemplo\/conta/);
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

      // Sai de todos os aparelhos: entra de novo com o e-mail novo.
      assert.equal((await ana.get('/api/auth/eu')).status, 401);
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA })).status, 401);
      const denovo = amb.cliente();
      assert.equal((await denovo.post('/api/auth/entrar', { email: 'ana.nova@exemplo.com', senha: SENHA })).status, 200);
      const depois = await denovo.get('/api/auth/eu');
      assert.equal(depois.body.email, 'ana.nova@exemplo.com');
      assert.equal(depois.body.emailPendente, null);

      // O e-mail antigo recebe o aviso da troca.
      const aviso = (await amb.emails())[2];
      assert.equal(aviso.para, 'ana@exemplo.com');
      assert.equal(aviso.assunto, 'O e-mail da sua conta no EngajaDev mudou');
      assert.match(aviso.texto, /ana\.nova@exemplo\.com/);
      assert.match(aviso.texto, /Fale com quem administra o EngajaDev/);
    });
  });

  test('com CONTATO_EMAIL, o aviso ao e-mail antigo diz a quem escrever', async () => {
    await comAmbiente({ contato: 'suporte@engajadev.exemplo' }, async (amb) => {
      const ana = await amb.pessoa('ana');
      assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'ana.nova@exemplo.com' })).status, 200);
      const [msg] = await confirmacoes(amb);
      assert.equal((await amb.cliente().post('/api/auth/confirmar-email', { token: tokenDo(msg) })).status, 200);
      const aviso = (await amb.emails()).find((m) => m.assunto === 'O e-mail da sua conta no EngajaDev mudou');
      assert.equal(aviso.para, 'ana@exemplo.com');
      assert.match(aviso.texto, /Escreva o quanto antes para suporte@engajadev\.exemplo/);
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

  test('o link troca uma vez só, por 24 horas, e só o pedido mais novo vale', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'um@exemplo.com' });
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'dois@exemplo.com' });
      const [velho, novo] = (await confirmacoes(amb)).map(tokenDo);
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, 'dois@exemplo.com');

      const c = amb.cliente();
      const r1 = await c.post('/api/auth/confirmar-email', { token: velho });
      assert.equal(r1.status, 400);
      assert.equal(r1.body.campo, 'token');
      assert.equal((await c.post('/api/auth/confirmar-email', { token: novo })).body.email, 'dois@exemplo.com');
      // Aberto de novo, ou repetido porque a resposta se perdeu: diz que deu certo, e nada muda.
      const entrou = amb.cliente();
      await entrou.post('/api/auth/entrar', { email: 'dois@exemplo.com', senha: SENHA });
      const enviados = (await amb.emails()).length;
      const deNovo = await c.post('/api/auth/confirmar-email', { token: novo });
      assert.deepEqual([deNovo.status, deNovo.body.email], [200, 'dois@exemplo.com']);
      assert.equal((await entrou.get('/api/auth/eu')).status, 200, 'quem já entrou com o e-mail novo continua conectada');
      assert.equal((await amb.emails()).length, enviados, 'o aviso ao e-mail antigo não sai outra vez');

      const ana2 = amb.cliente();
      await ana2.post('/api/auth/entrar', { email: 'dois@exemplo.com', senha: SENHA });
      await ana2.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'tres@exemplo.com' });
      const vencido = tokenDo((await confirmacoes(amb)).at(-1));
      amb.relogio.avancar(24 * HORA + MIN);
      assert.equal((await ana2.get('/api/auth/eu')).body.emailPendente, null);
      assert.equal((await c.post('/api/auth/confirmar-email', { token: vencido })).status, 400);
      assert.equal(await emailDaConta(amb, 'ana'), 'dois@exemplo.com');

      // A conta já tem outro e-mail: o link que valeu antes não diz mais que deu certo.
      await ana2.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'quatro@exemplo.com' });
      assert.equal((await c.post('/api/auth/confirmar-email', { token: tokenDo((await confirmacoes(amb)).at(-1)) })).status, 200);
      assert.equal((await c.post('/api/auth/confirmar-email', { token: novo })).status, 400);
    });
  });

  test('outra conta pegou o e-mail antes da confirmação: 409 e nada muda', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'disputado@exemplo.com' });
      const token = tokenDo((await confirmacoes(amb))[0]);
      await amb.pessoa('bia', { email: 'disputado@exemplo.com' });
      const r = await amb.cliente().post('/api/auth/confirmar-email', { token });
      assert.equal(r.status, 409);
      assert.equal(r.body.campo, 'email');
      assert.equal((await ana.get('/api/auth/eu')).body.email, 'ana@exemplo.com');
    });
  });

  test('link já usado: não abre sessão, não mexe na conta de quem o abre e para de responder no prazo dele', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const token = tokenDo((await confirmacoes(amb))[0]);
      const visita = amb.cliente();
      const abrir = async (c) => (await c.post('/api/auth/confirmar-email', { token })).status;
      assert.deepEqual([await abrir(visita), await abrir(visita), await abrir(bia)], [200, 200, 200]);
      assert.equal((await visita.get('/api/auth/eu')).status, 401);
      assert.equal((await bia.get('/api/auth/eu')).body.email, 'bia@exemplo.com');
      amb.relogio.avancar(24 * HORA + MIN);
      assert.equal(await abrir(visita), 400, 'passadas as 24 horas');
      assert.equal(await emailDaConta(amb, 'ana'), 'novo@exemplo.com');
    });
  });

  test('dois cliques juntos no mesmo link: a troca é uma só, e os dois dizem que deu certo', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const token = tokenDo((await confirmacoes(amb))[0]);
      const juntos = await Promise.all([1, 2].map(() => amb.cliente().post('/api/auth/confirmar-email', { token })));
      assert.deepEqual(juntos.map((r) => [r.status, r.body.email]), Array(2).fill([200, 'novo@exemplo.com']));
      assert.equal((await amb.emails()).filter((m) => m.assunto === 'O e-mail da sua conta no EngajaDev mudou').length, 1);
    });
  });

  test('confirmar o e-mail novo derruba o link de senha nova mandado ao antigo', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const [senha, email] = (await amb.emails()).filter((m) => m.texto.includes('#token=')).map(tokenDo);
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

  // Quem tomou a conta pede a troca para um e-mail dele; a dona da conta reage.
  for (const [caso, reagir] of [
    ['trocar a senha logado', (amb, ana) => ana.put('/api/auth/senha', { senhaAtual: SENHA, senhaNova: 'senha-nova-456' })],
    ['sair dos outros aparelhos', (amb, ana) => ana.post('/api/auth/sair-dos-outros')],
    ['cancelar a troca em Minha conta', (amb, ana) => ana.post('/api/auth/cancelar-email')],
    [
      'criar senha nova pelo link do e-mail',
      async (amb) => {
        await amb.cliente().post('/api/auth/esqueci-senha', { email: 'ana@exemplo.com' });
        const link = (await amb.emails()).find((m) => m.assunto === 'Crie uma senha nova no EngajaDev');
        return amb.cliente().post('/api/auth/redefinir-senha', { token: tokenDo(link), senhaNova: 'senha-nova-456' });
      },
    ],
  ]) {
    test(`${caso} derruba a troca de e-mail pedida antes`, async () => {
      await comAmbiente({}, async (amb) => {
        const ana = await amb.pessoa('ana');
        const invasor = amb.cliente();
        invasor.cookie = ana.cookie;
        await invasor.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'invasor@exemplo.com' });
        const [link] = await confirmacoes(amb);
        assert.equal((await reagir(amb, ana)).status, 200);
        const r = await amb.cliente().post('/api/auth/confirmar-email', { token: tokenDo(link) });
        assert.equal(r.status, 400);
        assert.equal(await emailDaConta(amb, 'ana'), 'ana@exemplo.com');
      });
    });
  }

  test('cancelar a troca: o pendente some', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'novo@exemplo.com' });
      const r = await ana.post('/api/auth/cancelar-email');
      assert.equal(r.status, 200);
      assert.equal(r.body.emailPendente, null);
      assert.equal((await amb.cliente().post('/api/auth/cancelar-email')).status, 401);
    });
  });

  test('o limite de pedidos vale antes de dizer se o e-mail tem conta', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      for (let i = 0; i < 5; i++) await amb.pessoa(`pessoa${i}`);
      const status = [];
      for (let i = 0; i < 5; i++) status.push((await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: `pessoa${i}@exemplo.com` })).status);
      assert.deepEqual(status, [409, 409, 409, 409, 409]);
      assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'pessoa0@exemplo.com' })).status, 429);
    });
  });

  test('um endereço recebe no máximo 3 links por hora, somando todas as contas e o "esqueci a senha"', async () => {
    await comAmbiente({}, async (amb) => {
      const alvo = 'caixa@exemplo.com';
      const pedir = (c, emailNovo = alvo) => c.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo });
      const [ana, bia, caio] = [await amb.pessoa('ana'), await amb.pessoa('bia'), await amb.pessoa('caio')];
      assert.equal((await amb.cliente().post('/api/auth/esqueci-senha', { email: 'Caixa@exemplo.com' })).status, 200);
      const status = [];
      for (const c of [ana, bia, caio, ana]) status.push((await pedir(c)).status);
      assert.deepEqual(status, [200, 200, 429, 429]);
      const r = await pedir(caio);
      assert.equal(r.body.erro, 'Já mandamos muitos e-mails para este endereço. Espere 60 minutos e tente de novo.');
      assert.equal(r.headers.get('retry-after'), '3600');
      assert.equal((await confirmacoes(amb)).filter((m) => m.para === alvo).length, 2);
      // O pedido que não saiu não derruba o que estava valendo, e outro endereço segue livre.
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, alvo);
      assert.equal((await pedir(caio, 'livre@exemplo.com')).status, 200);
      amb.relogio.avancar(HORA);
      assert.equal((await pedir(caio)).status, 200);
    });
  });

  test('endereço que já recebeu links demais não gasta os pedidos da conta', async () => {
    await comAmbiente({}, async (amb) => {
      const alvo = 'cheia@exemplo.com';
      const pedir = (c, emailNovo) => c.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo });
      for (let i = 0; i < 3; i++) await amb.cliente().post('/api/auth/esqueci-senha', { email: alvo });
      const ana = await amb.pessoa('ana');
      for (let i = 0; i < 6; i++) assert.match((await pedir(ana, alvo)).body.erro, /para este endereço/);
      // Os cinco pedidos da hora continuam dela, e o sexto é recusado pelo limite da conta.
      const status = [];
      for (let i = 0; i < 6; i++) status.push((await pedir(ana, `nova${i}@exemplo.com`)).status);
      assert.deepEqual(status, [200, 200, 200, 200, 200, 429]);
    });
  });

  test('tentar mudar para o e-mail de outra conta não gasta os links de senha nova da dona dele', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await amb.pessoa('bia');
      for (let i = 0; i < 4; i++) assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'bia@exemplo.com' })).status, 409);
      await amb.cliente().post('/api/auth/esqueci-senha', { email: 'bia@exemplo.com' });
      assert.deepEqual((await amb.emails()).map((m) => m.para), ['bia@exemplo.com']);
    });
  });

  test('pedidos de troca ao mesmo tempo: só o último link vale', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await Promise.all(['a1', 'a2', 'a3'].map((n) => ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: `${n}@exemplo.com` })));
      const { n } = await amb.db.get("SELECT COUNT(*) AS n FROM tokens_conta WHERE tipo = 'email' AND usado_em IS NULL");
      assert.equal(n, 1);
    });
  });

  test('pedido de troca em andamento durante a troca de senha: nenhum link sobra', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      let senha = SENHA;
      const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
      for (let atraso = 0; atraso <= 500; atraso += 50) {
        amb.relogio.avancar(HORA + MIN); // limites de pedidos e de tentativas zerados a cada rodada
        const invasor = amb.cliente();
        assert.equal((await invasor.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha })).status, 200);
        const nova = `senha-nova-${atraso}-xyz`;
        const [troca] = await Promise.all([
          ana.put('/api/auth/senha', { senhaAtual: senha, senhaNova: nova }),
          espera(atraso).then(() => invasor.post('/api/auth/mudar-email', { senhaAtual: senha, emailNovo: `invasor${atraso}@exemplo.com` })),
        ]);
        assert.equal(troca.status, 200, `atraso ${atraso}`);
        senha = nova;
        const { n } = await amb.db.get("SELECT COUNT(*) AS n FROM tokens_conta WHERE tipo = 'email' AND usado_em IS NULL");
        assert.equal(n, 0, `atraso ${atraso} ms: link do invasor sobreviveu à troca de senha`);
      }
    });
  });

  test('o e-mail do pedido novo não sai: o link anterior continua valendo', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'um@exemplo.com' });
      const [primeiro] = await confirmacoes(amb);
      const enviar = amb.transporteEmail.enviar;
      amb.transporteEmail.enviar = async () => {
        throw new Error('fora do ar');
      };
      assert.equal((await ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'dois@exemplo.com' })).status, 502);
      amb.transporteEmail.enviar = enviar;
      assert.equal((await ana.get('/api/auth/eu')).body.emailPendente, 'um@exemplo.com');
      assert.equal((await amb.cliente().post('/api/auth/confirmar-email', { token: tokenDo(primeiro) })).body.email, 'um@exemplo.com');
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

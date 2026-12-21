import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';

const SITE = 'https://engajadev.vercel.app';
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente(opcoes);
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}

describe('saúde da API', () => {
  test('GET /api/saude responde 200 quando o banco está no ar, sem login', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().get('/api/saude');
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { ok: true });
      assert.equal(r.headers.get('cache-control'), 'no-store');
    });
  });
});

describe('CORS (site em outro domínio)', () => {
  test('origem liberada recebe os cabeçalhos e o preflight; outra origem não', async () => {
    await comAmbiente({ origens: [`${SITE}/`] }, async (amb) => {
      const c = amb.cliente();
      const ok = await c.get('/api/regras', { cabecalhos: { origin: SITE } });
      assert.equal(ok.headers.get('access-control-allow-origin'), SITE);
      assert.equal(ok.headers.get('access-control-allow-credentials'), 'true');
      assert.match(ok.headers.get('vary') ?? '', /Origin/);

      const estranho = await c.get('/api/regras', { cabecalhos: { origin: 'https://outro-site.com' } });
      assert.equal(estranho.headers.get('access-control-allow-origin'), null);
    });
  });

  test('preflight da origem liberada responde 204 com métodos e cabeçalhos', async () => {
    await comAmbiente({ origens: [SITE] }, async (amb) => {
      const r = await fetch(`${amb.base}/api/posts`, {
        method: 'OPTIONS',
        headers: { origin: SITE, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
      });
      assert.equal(r.status, 204);
      assert.equal(r.headers.get('access-control-allow-origin'), SITE);
      assert.match(r.headers.get('access-control-allow-methods'), /POST/);
      assert.match(r.headers.get('access-control-allow-headers'), /Content-Type/);
    });
  });

  test('pedido que muda dados vindo de outro site: passa só se a origem está liberada', async () => {
    await comAmbiente({ origens: [SITE] }, async (amb) => {
      const ana = await amb.pessoa('ana');
      const liberado = await ana.post('/api/posts', { url: 'https://dev.to/ana/um', titulo: 'Um post' }, {
        cabecalhos: { origin: SITE, 'sec-fetch-site': 'cross-site' },
      });
      assert.equal(liberado.status, 201);
      const bloqueado = await ana.post('/api/posts', { url: 'https://dev.to/ana/dois', titulo: 'Outro post' }, {
        cabecalhos: { origin: 'https://outro-site.com', 'sec-fetch-site': 'cross-site' },
      });
      assert.equal(bloqueado.status, 403);
    });
  });

  test('sem CORS_ORIGENS, nenhuma origem é liberada', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().get('/api/regras', { cabecalhos: { origin: SITE } });
      assert.equal(r.headers.get('access-control-allow-origin'), null);
    });
  });
});

describe('cookie da sessão em produção', () => {
  test('Secure em produção; SameSite=None só com COOKIE_SAMESITE=none', async () => {
    const antes = { NODE_ENV: process.env.NODE_ENV, COOKIE_SAMESITE: process.env.COOKIE_SAMESITE };
    try {
      await comAmbiente({}, async (amb) => {
        process.env.NODE_ENV = 'production';
        delete process.env.COOKIE_SAMESITE;
        const lax = await amb.pessoa('ana');
        const r1 = await lax.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' });
        assert.match(r1.setCookie, /SameSite=Lax/);
        assert.match(r1.setCookie, /; Secure/);

        process.env.COOKIE_SAMESITE = 'none';
        const r2 = await amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' });
        assert.match(r2.setCookie, /SameSite=None/);
        assert.match(r2.setCookie, /; Secure/);
      });
    } finally {
      for (const [k, v] of Object.entries(antes)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});

describe('ações ao mesmo tempo', () => {
  test('dois resgates juntos não gastam os mesmos pontos', async () => {
    await comAmbiente({ admins: ['chefe@exemplo.com'], regras: { limites: { comentariosPontuadosPorPost: 0 } } }, async (amb) => {
      const chefe = await amb.pessoa('chefe');
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const post = await amb.postar(bia);
      await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO }); // 3 pontos
      const premio = (await chefe.post('/api/admin/premios', { nome: 'Adesivo', custo: 3 })).body;
      const juntos = await Promise.all([1, 2, 3].map(() => ana.post(`/api/premios/${premio.id}/resgatar`)));
      assert.deepEqual(juntos.map((r) => r.status).sort(), [201, 400, 400]);
      assert.equal((await ana.get('/api/carteira')).body.saldo, 0);
    });
  });

  test('duas curtidas juntas no mesmo post contam uma vez', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const bia = await amb.pessoa('bia');
      const post = await amb.postar(bia);
      const juntos = await Promise.all([1, 2].map(() => ana.post(`/api/posts/${post}/curtida`)));
      assert.deepEqual(juntos.map((r) => r.status), [200, 200]);
      assert.equal((await ana.get(`/api/posts/${post}`)).body.post.curtidas, 1);
      assert.deepEqual(await amb.pontosDe(ana.id), { engajador: 1, criador: 0 });
    });
  });

  test('o mesmo link publicado duas vezes ao mesmo tempo entra uma vez só', async () => {
    await comAmbiente({}, async (amb) => {
      const ana = await amb.pessoa('ana');
      const juntos = await Promise.all([1, 2].map(() => ana.post('/api/posts', { url: 'https://dev.to/ana/igual', titulo: 'Mesmo link' })));
      assert.deepEqual(juntos.map((r) => r.status).sort(), [201, 409]);
    });
  });
});

describe('id fora do formato', () => {
  test('id com ponto, letras ou grande demais dá 404, não erro do servidor', async () => {
    await comAmbiente({}, async (amb) => {
      const c = amb.cliente();
      for (const id of ['1.5', 'abc', '99999999999']) {
        assert.equal((await c.get(`/api/posts/${id}`)).status, 404, id);
      }
      const ana = await amb.pessoa('ana');
      assert.equal((await ana.get('/api/carteira?antes=1e999')).status, 200);
      assert.equal((await c.get('/api/posts?antes=99999999999')).status, 200);
    });
  });
});

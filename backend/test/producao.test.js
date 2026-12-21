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

describe('sem CORS', () => {
  test('a API não libera nenhum outro site, e pedido que muda dados vindo de outro site é recusado', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().get('/api/regras', { cabecalhos: { origin: SITE } });
      assert.equal(r.headers.get('access-control-allow-origin'), null);
      const pre = await fetch(`${amb.base}/api/posts`, { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST' } });
      assert.equal(pre.headers.get('access-control-allow-origin'), null);
      const ana = await amb.pessoa('ana');
      const bloqueado = await ana.post('/api/posts', { url: 'https://dev.to/ana/um', titulo: 'Um post' }, {
        cabecalhos: { origin: SITE, 'sec-fetch-site': 'cross-site' },
      });
      assert.equal(bloqueado.status, 403);
    });
  });
});

describe('cookie da sessão em produção', () => {
  test('Secure e SameSite=Lax', async () => {
    const antes = process.env.NODE_ENV;
    try {
      await comAmbiente({}, async (amb) => {
        process.env.NODE_ENV = 'production';
        const c = await amb.pessoa('ana');
        const r = await c.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' });
        assert.match(r.setCookie, /SameSite=Lax/);
        assert.match(r.setCookie, /; Secure/);
      });
    } finally {
      if (antes === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = antes;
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

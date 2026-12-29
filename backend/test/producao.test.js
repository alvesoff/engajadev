import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

  test('GET /api/saude mostra o commit em produção, sem precisar do segredo do proxy', async () => {
    await comAmbiente({ versao: 'abc1234', segredoProxy: 'segredo-de-teste-com-mais-de-32-caracteres' }, async (amb) => {
      const r = await amb.cliente().get('/api/saude');
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { ok: true, versao: 'abc1234' });
    });
  });
});

describe('a API só responde pelo site', () => {
  const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
  test('sem o segredo do proxy: 403, mesmo com X-Forwarded-For inventado; /api/saude continua aberta', async () => {
    await comAmbiente({ segredoProxy: SEGREDO, trustProxy: 2 }, async (amb) => {
      const c = amb.cliente();
      assert.equal((await c.get('/api/saude')).status, 200);
      const direto = await c.get('/api/regras', { cabecalhos: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } });
      assert.equal(direto.status, 403);
      assert.match(direto.body.erro, /endereço do site/);
      assert.equal((await c.get('/api/regras', { cabecalhos: { 'x-engajadev-proxy': 'errado' } })).status, 403);
      const entrar = await c.post('/api/auth/entrar', { email: 'a@exemplo.com', senha: 'x' }, { cabecalhos: { 'x-engajadev-proxy': `${SEGREDO}x` } });
      assert.equal(entrar.status, 403);
    });
  });

  test('com o segredo certo, tudo funciona', async () => {
    await comAmbiente({ segredoProxy: SEGREDO, trustProxy: 2 }, async (amb) => {
      const c = amb.cliente();
      assert.equal((await c.get('/api/regras', { cabecalhos: { 'x-engajadev-proxy': SEGREDO } })).status, 200);
      const cadastro = await c.post(
        '/api/auth/cadastro',
        { nome: 'Ana', usuario: 'ana', email: 'ana@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true },
        { cabecalhos: { 'x-engajadev-proxy': SEGREDO } },
      );
      assert.equal(cadastro.status, 201);
    });
  });
});

describe('IP de quem acessa, com TRUST_PROXY=2 e o segredo', () => {
  test('o limite por IP usa o IP que a Vercel põe no X-Forwarded-For, não o IP de saída da Vercel', async () => {
    const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
    // Na produção: X-Forwarded-For = "<quem acessa>, <saída da Vercel>" e quem conecta na API é o balanceador da Render.
    await comAmbiente({ segredoProxy: SEGREDO, trustProxy: 2, limites: { porEmail: 50, porIp: 3, janelaMs: 15 * 60_000 } }, async (amb) => {
      const de = (ip) => ({ cabecalhos: { 'x-engajadev-proxy': SEGREDO, 'x-forwarded-for': `${ip}, 76.76.21.21` } });
      const entrar = (ip, i) => amb.cliente().post('/api/auth/entrar', { email: `x${i}@exemplo.com`, senha: 'qualquer1' }, de(ip));
      for (let i = 0; i < 3; i++) assert.equal((await entrar('1.1.1.1', i)).status, 401);
      assert.equal((await entrar('1.1.1.1', 9)).status, 429);
      // Outra pessoa, que chega pela mesma saída da Vercel, não fica bloqueada.
      assert.equal((await entrar('2.2.2.2', 10)).status, 401);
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
      assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 201]);
      assert.equal(juntos[0].body.post.id, juntos[1].body.post.id);
      assert.equal((await amb.db.get('SELECT COUNT(*) AS n FROM posts')).n, 1);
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

test('o render.yaml fixa uma instância só da API (os limites de tentativas ficam na memória)', () => {
  const blueprint = readFileSync(new URL('../../render.yaml', import.meta.url), 'utf8');
  const api = blueprint.slice(blueprint.indexOf('name: engajadev-api'));
  assert.match(api, /^\s+numInstances: 1$/m);
  assert.doesNotMatch(blueprint, /WEB_CONCURRENCY|scaling:/);
});

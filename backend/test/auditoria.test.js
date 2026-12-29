import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { analisarLink } from '../src/redes.js';

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente(opcoes);
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}

describe('auditoria de segurança', () => {
  test('a API manda HSTS e Cross-Origin-Resource-Policy', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await amb.cliente().get('/api/regras');
      assert.match(r.headers.get('strict-transport-security'), /max-age=31536000/);
      assert.equal(r.headers.get('cross-origin-resource-policy'), 'same-origin');
    });
  });

  test('em produção o cookie leva __Host-, Secure, HttpOnly, Path=/ e sem Domain; sair apaga os dois nomes', async () => {
    const antes = process.env.NODE_ENV;
    try {
      await comAmbiente({}, async (amb) => {
        process.env.NODE_ENV = 'production';
        const c = await amb.pessoa('ana');
        assert.match(c.cookie, /^__Host-engajadev_sessao=/);
        const r = await c.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' });
        assert.match(r.setCookie, /^__Host-engajadev_sessao=[^;]+; HttpOnly; SameSite=Lax; Path=\/; Max-Age=\d+; Secure/);
        assert.doesNotMatch(r.setCookie, /Domain=/i);
        assert.equal((await c.get('/api/auth/eu')).status, 200);
        const sair = await c.post('/api/auth/sair');
        assert.equal(sair.status, 204);
        assert.match(sair.setCookie, /__Host-engajadev_sessao=; .*Max-Age=0/);
        assert.equal((await c.get('/api/auth/eu')).status, 401);
      });
    } finally {
      if (antes === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = antes;
    }
  });

  test('em produção, quem entrou com o cookie sem prefixo continua conectada', async () => {
    const antes = process.env.NODE_ENV;
    try {
      await comAmbiente({}, async (amb) => {
        const c = await amb.pessoa('ana'); // fora de produção: cookie engajadev_sessao
        process.env.NODE_ENV = 'production';
        assert.match(c.cookie, /^engajadev_sessao=/);
        assert.equal((await c.get('/api/auth/eu')).status, 200);
      });
    } finally {
      if (antes === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = antes;
    }
  });

  test('limite geral por IP: passou de leituras ou escritas por minuto, 429 com Retry-After', async () => {
    await comAmbiente({ limitesApi: { leiturasPorMin: 5, escritasPorMin: 3 } }, async (amb) => {
      const c = amb.cliente();
      for (let i = 0; i < 5; i += 1) assert.equal((await c.get('/api/regras')).status, 200);
      const r = await c.get('/api/regras');
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('retry-after')) >= 1);
      for (let i = 0; i < 3; i += 1) assert.equal((await c.post('/api/auth/entrar', { email: 'x@exemplo.com', senha: 'abc' })).status, 401);
      assert.equal((await c.post('/api/auth/entrar', { email: 'x@exemplo.com', senha: 'abc' })).status, 429);
      amb.relogio.avancar(61_000);
      assert.equal((await c.get('/api/regras')).status, 200);
    });
  });

  test('cadastro: depois de 20 "já existe" na mesma rede, vira 429 (sem revelar mais contas)', async () => {
    await comAmbiente({}, async (amb) => {
      await amb.pessoa('ana');
      const c = amb.cliente();
      const tentar = () => c.post('/api/auth/cadastro', { nome: 'Outra', usuario: 'outra', email: 'ana@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true });
      for (let i = 0; i < 20; i += 1) assert.equal((await tentar()).status, 409);
      const r = await tentar();
      assert.equal(r.status, 429);
      assert.ok(r.headers.get('retry-after'));
      assert.doesNotMatch(r.texto, /já existe/i);
    });
  });

  test('JSON quebrado, corpo grande e codificação desconhecida dão 4xx sem pilha nem detalhes', async () => {
    await comAmbiente({}, async (amb) => {
      const c = amb.cliente();
      const quebrado = await c.post('/api/auth/entrar', undefined, { cru: '{"email":' });
      assert.equal(quebrado.status, 400);
      const grande = await c.post('/api/auth/entrar', undefined, { cru: JSON.stringify({ email: 'a'.repeat(20_000) }) });
      assert.equal(grande.status, 413);
      const estranho = await c.post('/api/auth/entrar', undefined, { cru: '{}', cabecalhos: { 'content-encoding': 'xyz' } });
      assert.equal(estranho.status, 415);
      for (const r of [quebrado, grande, estranho]) assert.doesNotMatch(r.texto, /at |node_modules|SELECT|stack/);
    });
  });

  test('tipos errados no corpo (lista, número, objeto) dão erro de validação, não 500', async () => {
    await comAmbiente({}, async (amb) => {
      const c = await amb.pessoa('ana');
      assert.equal((await c.post('/api/posts', { url: { a: 1 }, titulo: ['x'] })).status, 400);
      assert.equal((await c.post('/api/posts', [1, 2, 3])).status, 400);
      assert.equal((await c.put('/api/auth/perfil', { nome: 5, bio: {} })).status, 400);
      assert.equal((await c.post('/api/auth/entrar', { email: ['a@b.co'], senha: 1 })).status, 400);
      assert.equal((await c.post('/api/auth/esqueci-senha', { email: { $ne: 1 } })).status, 400);
    });
  });
});

describe('link do post', () => {
  test('só http e https; javascript:, data:, file: e link gigante são recusados', () => {
    for (const ruim of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>1</script>', 'file:///etc/passwd', 'ftp://a.com/x', '//evil.com/x', `https://a.com/${'x'.repeat(2100)}`]) {
      assert.equal(analisarLink(ruim), null, ruim);
    }
    assert.equal(analisarLink('http://Dev.to/ana/post/')?.url, 'https://dev.to/ana/post');
  });

  test('título, bio e comentário com HTML ou script são guardados como texto puro e devolvidos em JSON', async () => {
    await comAmbiente({}, async (amb) => {
      const c = await amb.pessoa('ana');
      const xss = '<img src=x onerror=alert(1)><script>alert(2)</script>';
      const p = await c.post('/api/posts', { url: 'https://dev.to/ana/xss', titulo: xss, descricao: xss });
      assert.equal(p.status, 201);
      assert.equal(p.body.post.titulo, xss);
      assert.match(p.headers.get('content-type'), /application\/json/);
      assert.equal(p.headers.get('x-content-type-options'), 'nosniff');
      const bad = await c.post('/api/posts', { url: 'javascript:alert(1)', titulo: 'Titulo valido' });
      assert.equal(bad.status, 400);
      assert.equal((await c.put('/api/auth/perfil', { nome: 'Ana', bio: xss })).status, 200);
    });
  });
});

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { limparTexto } from '../src/registro.js';

describe('log estruturado e id do pedido', () => {
  const linhas = [];
  let amb;
  let ana;
  before(async () => {
    amb = await criarAmbiente({ registrar: true, escreverLog: (l, nivel) => linhas.push({ l, nivel }) });
    ana = await amb.pessoa('ana');
  });
  after(() => amb.fechar());

  const json = () => linhas.map((x) => JSON.parse(x.l));
  const limpar = () => (linhas.length = 0);
  // A linha do pedido sai quando a resposta termina, um instante depois de o cliente a receber.
  const esperar = () => new Promise((r) => setTimeout(r, 30));

  test('toda resposta devolve X-Request-Id, também as de erro e as recusadas', async () => {
    const ids = new Set();
    for (const r of [await ana.get('/api/auth/eu'), await amb.cliente().get('/api/rota-que-nao-existe'), await amb.cliente().get('/api/saude')]) {
      const id = r.headers.get('x-request-id');
      assert.match(id, /^[0-9a-f-]{36}$/);
      ids.add(id);
    }
    assert.equal(ids.size, 3);
  });

  test('aproveita o id da hospedagem se for simples e troca o que não presta', async () => {
    const bom = await ana.get('/api/saude', { cabecalhos: { 'x-request-id': 'abc12345-req' } });
    assert.equal(bom.headers.get('x-request-id'), 'abc12345-req');
    const ruim = await ana.get('/api/saude', { cabecalhos: { 'x-request-id': 'x falso","nivel":"erro' } });
    assert.match(ruim.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
  });

  test('uma linha JSON por pedido, com método, rota, status, duração e id', async () => {
    limpar();
    const r = await ana.post('/api/posts', { link: 'https://exemplo.com.br/a?token=segredo123', legenda: 'texto' });
    await esperar();
    const pedidos = json().filter((x) => x.evento === 'pedido');
    assert.equal(pedidos.length, 1);
    const p = pedidos[0];
    assert.equal(p.nivel, 'info');
    assert.equal(p.metodo, 'POST');
    assert.equal(p.rota, '/api/posts');
    assert.equal(p.status, r.status);
    assert.equal(p.id, r.headers.get('x-request-id'));
    assert.ok(Number.isInteger(p.ms) && p.ms >= 0);
    assert.ok(!Number.isNaN(Date.parse(p.ts)));
    assert.deepEqual(Object.keys(p).sort(), ['evento', 'id', 'metodo', 'ms', 'nivel', 'rota', 'status', 'ts']);
  });

  test('a rota é o padrão (sem ids nem nomes) e a query nunca aparece', async () => {
    limpar();
    await ana.get('/api/posts/123?token=abc-segredo');
    await ana.get('/api/usuarios/ana');
    await ana.get('/api/rota-que-nao-existe?senha=x&email=ana@exemplo.com');
    await ana.get('/api/usuarios/ana@exemplo.com');
    await esperar();
    const rotas = json().map((x) => x.rota);
    assert.deepEqual(rotas, ['/api/posts/:id', '/api/usuarios/:usuario', '/api/:x', '/api/usuarios/:usuario']);
  });

  test('nunca registra senha, cookie, token, e-mail completo nem corpo', async () => {
    limpar();
    const outra = amb.cliente();
    await outra.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-forte-123' });
    await outra.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'senha-errada-999' }, { cabecalhos: { 'x-forwarded-for': '203.0.113.9' } });
    await ana.get('/api/auth/eu?t=tokenzao');
    await esperar();
    const tudo = linhas.map((x) => x.l).join('\n');
    for (const proibido of ['senha-forte-123', 'senha-errada-999', 'ana@exemplo.com', 'tokenzao', 'sessao', ana.cookie, '203.0.113.9', 'cookie']) {
      assert.ok(proibido && !tudo.includes(proibido), `vazou: ${proibido}`);
    }
  });

  test('erro 500 registra id, rota e pilha, sem e-mail nem endereço de banco, e o cliente não vê a pilha', async () => {
    limpar();
    const original = amb.db.all;
    amb.db.all = async () => {
      throw new Error('falhou para ana@exemplo.com em postgres://engajadev:s3nh4@banco.interno:5432/engajadev');
    };
    let r;
    try {
      r = await amb.cliente().get('/api/posts');
    } finally {
      amb.db.all = original;
    }
    await esperar();
    assert.equal(r.status, 500);
    assert.doesNotMatch(r.texto, /ana@|postgres|at /);
    const id = r.headers.get('x-request-id');
    const erro = json().find((x) => x.evento === 'erro');
    assert.ok(erro, 'sem linha de erro');
    assert.equal(erro.nivel, 'erro');
    assert.equal(erro.id, id);
    assert.equal(erro.status, 500);
    assert.equal(erro.metodo, 'GET');
    assert.match(erro.rota, /^\/api\/posts/);
    assert.equal(erro.erro, 'Error');
    assert.match(erro.pilha, /falhou para \[e-mail-removido\]/);
    assert.match(erro.pilha, /\n\s+at /);
    assert.doesNotMatch(erro.pilha, /ana@exemplo|s3nh4|banco\.interno/);
    assert.equal(linhas.find((x) => JSON.parse(x.l).evento === 'erro').nivel, 'erro');
    // a linha do pedido tem o mesmo id e o status 500
    assert.ok(json().some((x) => x.evento === 'pedido' && x.id === id && x.status === 500));
  });

  test('erro 4xx não gera linha de erro', async () => {
    limpar();
    await ana.get('/api/posts/999999');
    await amb.cliente().post('/api/auth/entrar', undefined, { cru: '{quebrado' });
    await esperar();
    assert.equal(json().filter((x) => x.evento === 'erro').length, 0);
  });
});

describe('sem registrar pedidos', () => {
  test('o id sai igual, mas só erros viram linha', async () => {
    const linhas = [];
    const amb = await criarAmbiente({ escreverLog: (l) => linhas.push(l) });
    try {
      const r = await amb.cliente().get('/api/saude');
      assert.match(r.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
      await new Promise((ok) => setTimeout(ok, 30));
      assert.equal(linhas.length, 0);
    } finally {
      await amb.fechar();
    }
  });
});

test('limparTexto remove e-mail, endereço de banco e valores longos', () => {
  assert.equal(limparTexto('x a.b+c@d-e.com.br y'), 'x [e-mail-removido] y');
  assert.equal(limparTexto('url postgresql://u:p@h:5432/db fim'), 'url [endereço-removido] fim');
  assert.match(limparTexto('re_' + 'A'.repeat(30)), /segredo-removido/);
  assert.match(limparTexto('tok ' + 'a1'.repeat(30)), /valor-removido/);
  assert.equal(limparTexto('a'.repeat(5000)).length <= 4000, true);
  assert.equal(limparTexto(undefined), '');
});

describe('rota de pedido barrado antes de casar não vaza handle nem id', () => {
  const rotas = async (opcoes, pedidos) => {
    const linhas = [];
    const amb = await criarAmbiente({ registrar: true, escreverLog: (l) => linhas.push(l), ...opcoes });
    try {
      await pedidos(amb);
      await new Promise((ok) => setTimeout(ok, 50));
      return linhas.map((l) => JSON.parse(l).rota);
    } finally {
      await amb.fechar();
    }
  };

  test('404 com handle e id', async () => {
    const r = await rotas({}, async (amb) => {
      await amb.cliente().get('/api/usuarios/ana_silva/nada');
      await amb.cliente().get('/api/coisa/123456/outra');
    });
    assert.deepEqual(r, ['/api/usuarios/:x/:x', '/api/:x/:x/:x']);
  });

  test('404 nas rotas de comentário e de post removido: os trechos fixos aparecem, os ids não', async () => {
    const r = await rotas({}, async (amb) => {
      await amb.cliente().get('/api/posts/123/comentarios/456/denuncias');
      await amb.cliente().get('/api/admin/denuncias/comentarios/456/manter');
      await amb.cliente().get('/api/admin/posts/123/devolver');
      await amb.cliente().get('/api/admin/posts-removidos/123');
      await amb.cliente().get('/api/posts/123/curtida');
    });
    assert.deepEqual(r, ['/api/posts/:x/comentarios/:x/denuncias', '/api/admin/denuncias/comentarios/:x/manter', '/api/admin/posts/:x/devolver', '/api/admin/posts-removidos/:x', '/api/posts/:x/curtida']);
  });

  test('403 do proxy com handle e id de post', async () => {
    const r = await rotas({ segredoProxy: 'segredo-do-proxy-de-teste' }, async (amb) => {
      assert.equal((await amb.cliente().get('/api/usuarios/ana_silva')).status, 403);
      await amb.cliente().get('/api/posts/987654');
    });
    assert.deepEqual(r, ['/api/usuarios/:x', '/api/posts/:x']);
  });

  test('429 com handle e id de post', async () => {
    const r = await rotas({ limitesApi: { leiturasPorMin: 1, escritasPorMin: 1 } }, async (amb) => {
      const c = amb.cliente();
      let status;
      for (let i = 0; i < 4; i++) status = (await c.get('/api/usuarios/ana_silva')).status;
      assert.equal(status, 429);
      await c.get('/api/posts/987654');
    });
    assert.ok(r.length >= 5);
    for (const rota of r) assert.doesNotMatch(rota, /ana_silva|987654/);
  });
});

test('limparTexto filtra senha=..., token=... e Bearer ...', () => {
  const t = limparTexto('falhou senha=abc123 e password: xyz token=t0k Authorization: Bearer eyJhbGci.x.y fim');
  assert.doesNotMatch(t, /abc123|xyz|t0k|eyJhbGci/);
  assert.match(t, /fim$/);
});

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { criarAmbiente } from './ajuda.js';

const ADMIN = 'chefe@exemplo.com';
const COMENTARIO = 'Comentário caprichado sobre o post, com detalhes.';
const PASTA = new URL('../src/rotas/', import.meta.url);

/** Todas as rotas /admin/... escritas em src/rotas: uma rota nova entra sozinha na conferência de permissão. */
const ROTAS_ADMIN = readdirSync(PASTA).flatMap((arquivo) =>
  [...readFileSync(new URL(arquivo, PASTA), 'utf8').matchAll(/\br\.(get|post|put|patch|delete)\(\s*['"`](\/admin[^'"`]*)/g)].map((m) => ({
    metodo: m[1] === 'delete' ? 'del' : m[1],
    caminho: `/api${m[2].replace(/:\w+/g, '1')}`,
  })),
);
const chamar = (c, { metodo, caminho }) => (metodo === 'get' || metodo === 'del' ? c[metodo](caminho) : c[metodo](caminho, { status: 'entregue', nome: 'Invadido', custo: 1 }));

/** Bia publica dois posts; Ana junta pontos comentando e denuncia o primeiro. Há um prêmio e um resgate pendente. */
async function montar(opcoes = {}) {
  const amb = await criarAmbiente({ admins: [ADMIN], regras: { limites: { comentariosPontuadosPorPost: 0 } }, ...opcoes });
  const chefe = await amb.pessoa('chefe');
  const ana = await amb.pessoa('ana');
  const bia = await amb.pessoa('bia');
  const post = await amb.postar(bia, { titulo: 'Post suspeito' });
  const outro = await amb.postar(bia, { titulo: 'Post bom' });
  for (let i = 0; i < 5; i++) await ana.post(`/api/posts/${post}/comentarios`, { texto: COMENTARIO });
  await ana.post(`/api/posts/${post}/denuncias`, { motivo: 'outro', detalhe: 'Detalhe particular da denúncia' });
  await ana.post(`/api/posts/${outro}/denuncias`, { motivo: 'spam' });
  const premio = (await chefe.post('/api/admin/premios', { nome: 'Caneca', custo: 1, estoque: 10 })).body;
  const resgate = (await ana.post(`/api/premios/${premio.id}/resgatar`)).body.resgate;
  return { amb, chefe, ana, bia, post, outro, premio, resgate };
}

describe('permissão conferida no servidor', () => {
  let m;
  before(async () => (m = await montar()));
  after(() => m.amb.fechar());

  const retrato = async () => {
    const r = {};
    for (const t of ['premios', 'resgates', 'denuncias', 'posts', 'regras_override', 'admin_acoes']) r[t] = await m.amb.db.all(`SELECT * FROM ${t} ORDER BY 1`);
    return r;
  };

  test('a lista lida do código tem as rotas conhecidas', () => {
    const lidas = ROTAS_ADMIN.map((r) => `${r.metodo} ${r.caminho}`);
    for (const r of [
      'get /api/admin/premios', 'post /api/admin/premios', 'put /api/admin/premios/1', 'get /api/admin/resgates', 'put /api/admin/resgates/1',
      'get /api/admin/denuncias', 'post /api/admin/denuncias/1/manter', 'get /api/admin/regras', 'put /api/admin/regras', 'get /api/admin/auditoria',
    ]) assert.ok(lidas.includes(r), `faltou ${r}`);
  });

  test('sem login 401 e sem ser admin 403 em todas, sem mudar nada', async () => {
    const antes = await retrato();
    const remover = { metodo: 'del', caminho: `/api/posts/${m.post}` };
    for (const rota of [...ROTAS_ADMIN, remover]) {
      assert.equal((await chamar(m.amb.cliente(), rota)).status, 401, `${rota.metodo} ${rota.caminho} sem login`);
      const r = await chamar(m.ana, rota);
      assert.equal(r.status, 403, `${rota.metodo} ${rota.caminho} sem ser admin`);
      assert.deepEqual(Object.keys(r.body), ['erro']);
    }
    assert.deepEqual(await retrato(), antes);
  });

  test('quem deixa de ser admin perde o acesso na hora, com a mesma sessão', async () => {
    assert.equal((await m.chefe.get('/api/admin/auditoria')).status, 200);
    await m.amb.db.run("UPDATE usuarios SET email = 'fora-da-lista@exemplo.com' WHERE id = ?", [m.chefe.id]);
    try {
      for (const rota of ROTAS_ADMIN) assert.equal((await chamar(m.chefe, rota)).status, 403, `${rota.metodo} ${rota.caminho}`);
      assert.equal((await m.chefe.del(`/api/posts/${m.post}`)).status, 403);
    } finally {
      await m.amb.db.run('UPDATE usuarios SET email = ? WHERE id = ?', [ADMIN, m.chefe.id]);
    }
  });
});

describe('auditoria das ações de admin', () => {
  test('cada ação fica registrada uma vez, com quem fez e em quê, sem dado pessoal no histórico nem no log', async () => {
    const linhas = [];
    const m = await montar({ registrar: true, escreverLog: (l) => linhas.push(l) });
    try {
      const segundo = (await m.ana.post(`/api/premios/${m.premio.id}/resgatar`)).body.resgate;
      await m.chefe.put(`/api/admin/premios/${m.premio.id}`, { custo: 2, ativo: false });
      await m.chefe.put(`/api/admin/resgates/${m.resgate.id}`, { status: 'entregue' });
      await m.chefe.put(`/api/admin/resgates/${segundo.id}`, { status: 'cancelado' });
      await m.chefe.post(`/api/admin/denuncias/${m.outro}/manter`);
      await m.chefe.del(`/api/posts/${m.post}`);
      await m.chefe.put('/api/admin/regras', { 'pontos.curtir': 2 });

      // O que não mudou nada ou foi recusado não entra.
      await m.chefe.put(`/api/admin/premios/${m.premio.id}`, { custo: 2 });
      await m.chefe.put(`/api/admin/premios/${m.premio.id}`, { custo: 0 });
      await m.chefe.put(`/api/admin/resgates/${segundo.id}`, { status: 'cancelado' });
      await m.chefe.post(`/api/admin/denuncias/${m.outro}/manter`);
      await m.chefe.del(`/api/posts/${m.post}`);
      await m.chefe.put('/api/admin/regras', { 'pontos.curtir': -5 });
      await m.chefe.put('/api/admin/regras', {});

      const r = await m.chefe.get('/api/admin/auditoria');
      assert.equal(r.status, 200);
      assert.equal(r.body.proximo, null);
      const esperado = [
        ['premio_criado', { tipo: 'premio', id: m.premio.id }, []],
        ['premio_editado', { tipo: 'premio', id: m.premio.id }, ['custo', 'ativo']],
        ['resgate_entregue', { tipo: 'resgate', id: m.resgate.id }, []],
        ['resgate_cancelado', { tipo: 'resgate', id: segundo.id }, []],
        ['denuncias_mantidas', { tipo: 'post', id: m.outro }, []],
        ['post_removido', { tipo: 'post', id: m.post }, []],
        ['regras_mudadas', null, ['pontos.curtir']],
      ];
      assert.deepEqual(r.body.acoes.map((a) => [a.acao, a.alvo, a.campos]).reverse(), esperado);
      assert.ok(r.body.acoes.every((a) => a.adminId === m.chefe.id && a.criadoEm === m.amb.relogio.agora));

      await new Promise((ok) => setTimeout(ok, 30));
      const doLog = linhas.map((l) => JSON.parse(l)).filter((l) => l.evento === 'admin');
      assert.deepEqual(doLog.map((l) => l.acao), esperado.map(([acao]) => acao));
      for (const l of doLog) assert.deepEqual(Object.keys(l).sort(), ['acao', 'evento', 'id', 'nivel', 'ts']);

      const tudo = r.texto + linhas.join('\n') + JSON.stringify(await m.amb.db.all('SELECT * FROM admin_acoes'));
      for (const proibido of ['@exemplo.com', '"ana"', '"bia"', '"chefe"', 'Ana', 'Bia', 'Chefe', 'Post suspeito', 'Detalhe particular', 'Caneca']) {
        assert.ok(!tudo.includes(proibido), `vazou: ${proibido}`);
      }
    } finally {
      await m.amb.fechar();
    }
  });

  test('o autor que apaga o próprio post não entra no histórico de admin', async () => {
    const m = await montar();
    try {
      assert.equal((await m.bia.del(`/api/posts/${m.post}`)).status, 200);
      const { n } = await m.amb.db.get("SELECT COUNT(*) AS n FROM admin_acoes WHERE acao = 'post_removido'");
      assert.equal(n, 0);
    } finally {
      await m.amb.fechar();
    }
  });

  test('se o registro falhar, a ação também não acontece', async () => {
    const m = await montar();
    try {
      await m.amb.db.exec('ALTER TABLE admin_acoes RENAME TO admin_acoes_fora');
      const original = console.error;
      console.error = () => {};
      try {
        assert.equal((await m.chefe.put(`/api/admin/resgates/${m.resgate.id}`, { status: 'entregue' })).status, 500);
        assert.equal((await m.chefe.del(`/api/posts/${m.post}`)).status, 500);
        assert.equal((await m.chefe.post(`/api/admin/denuncias/${m.outro}/manter`)).status, 500);
      } finally {
        console.error = original;
      }
      assert.equal((await m.amb.db.get('SELECT status FROM resgates WHERE id = ?', [m.resgate.id])).status, 'pendente');
      assert.equal((await m.ana.get(`/api/posts/${m.post}`)).status, 200);
      assert.equal((await m.chefe.get('/api/admin/denuncias')).body.fila.length, 2);
    } finally {
      await m.amb.fechar();
    }
  });

  test('páginas do histórico: sem repetir nem pular', async () => {
    const m = await montar();
    try {
      for (let i = 0; i < 4; i++) await m.chefe.put(`/api/admin/premios/${m.premio.id}`, { custo: 10 + i });
      const vistos = [];
      let antes = '';
      do {
        const { acoes, proximo } = (await m.chefe.get(`/api/admin/auditoria?limite=2${antes && `&antes=${antes}`}`)).body;
        vistos.push(...acoes.map((a) => a.id));
        antes = proximo;
      } while (antes);
      assert.equal(vistos.length, 5);
      assert.deepEqual(vistos, [...new Set(vistos)].sort((a, b) => b - a));
      assert.equal((await m.chefe.get('/api/admin/auditoria?limite=abc&antes=abc')).status, 200);
    } finally {
      await m.amb.fechar();
    }
  });
});

describe('atender resgates', () => {
  test('filtra por situação, pagina e diz quantos faltam atender', async () => {
    const m = await montar();
    try {
      for (let i = 0; i < 4; i++) assert.equal((await m.ana.post(`/api/premios/${m.premio.id}/resgatar`)).status, 201);
      await m.chefe.put(`/api/admin/resgates/${m.resgate.id}`, { status: 'entregue' });

      const p1 = (await m.chefe.get('/api/admin/resgates?status=pendente&limite=3')).body;
      assert.equal(p1.pendentes, 4);
      assert.equal(p1.resgates.length, 3);
      const p2 = (await m.chefe.get(`/api/admin/resgates?status=pendente&limite=3&antes=${p1.proximo}`)).body;
      assert.equal(p2.resgates.length, 1);
      assert.equal(p2.proximo, null);
      assert.equal(new Set([...p1.resgates, ...p2.resgates].map((r) => r.id)).size, 4);

      const todos = (await m.chefe.get('/api/admin/resgates')).body;
      assert.deepEqual(todos.resgates.map((r) => r.status), ['pendente', 'pendente', 'pendente', 'pendente', 'entregue']);
      assert.equal(todos.proximo, null);
      const semStatus = await m.chefe.get('/api/admin/resgates?antes=3');
      assert.equal(semStatus.status, 400);
      assert.equal(semStatus.body.campo, 'status');
    } finally {
      await m.amb.fechar();
    }
  });

  test('mudar o preço enquanto há resgates não devolve o estoque que saiu', async () => {
    const m = await montar();
    try {
      // Se a edição ler o prêmio fora de uma transação, um resgate inteiro acontece antes de ela gravar.
      const original = m.amb.db.get;
      const resgatar = () => m.ana.post(`/api/premios/${m.premio.id}/resgatar`);
      m.amb.db.get = async (sql, ...resto) => {
        const lido = await original.call(m.amb.db, sql, ...resto);
        if (/^SELECT \* FROM premios WHERE id/.test(sql)) await resgatar();
        return lido;
      };
      try {
        const [editado, resgatado] = await Promise.all([m.chefe.put(`/api/admin/premios/${m.premio.id}`, { descricao: 'Outra' }), resgatar()]);
        assert.deepEqual([editado.status, resgatado.status], [200, 201]);
      } finally {
        m.amb.db.get = original;
      }
      const { n } = await m.amb.db.get('SELECT COUNT(*) AS n FROM resgates');
      assert.equal((await m.chefe.get('/api/admin/premios')).body.premios[0].estoque, 10 - n);
    } finally {
      await m.amb.fechar();
    }
  });
});

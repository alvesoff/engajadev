// Um pedido de resgate cobra uma vez só, mesmo quando a resposta se perde ou o pedido chega repetido, e nunca cobra mais
// do que a tela mostrou. No PGlite (npm test) e num Postgres de verdade (npm run test:postgres).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { connect, createServer } from 'node:net';
import { criarAmbiente, bancoDeTeste, devolverBanco } from './ajuda.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';

const ADMIN = 'chefe@exemplo.com';
const CHAVE = 'tentativa-0001';

/** Ana com `pontos` na carteira e um prêmio de 4 pontos. */
async function montar(fn, { pontos = 18, premio = {} } = {}) {
  const amb = await criarAmbiente({ admins: [ADMIN] });
  try {
    const chefe = await amb.pessoa('chefe');
    const ana = await amb.pessoa('ana');
    await amb.db.run(`INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, 'curtir', 'engajador', ?, ?)`, [ana.id, pontos, amb.relogio.agora]);
    const criar = async (extra) => (await chefe.post('/api/admin/premios', { nome: 'Caneca', custo: 4, estoque: 5, ...extra })).body;
    const caneca = await criar(premio);
    const conta = async () => {
      const c = (await ana.get('/api/carteira')).body;
      return { saldo: c.saldo, resgates: c.resgates.length };
    };
    await fn({ amb, chefe, ana, caneca, criar, conta, resgatar: (corpo, id = caneca.id) => ana.post(`/api/premios/${id}/resgatar`, corpo) });
  } finally {
    await amb.fechar();
  }
}

/** Um caminho até a API que entrega o pedido inteiro e derruba a conexão quando a resposta começa a voltar. */
async function redeQueCaiNaResposta(base) {
  const { port } = new URL(base);
  let respondeu;
  const resposta = new Promise((ok) => (respondeu = ok));
  const srv = createServer((daPessoa) => {
    const daApi = connect(Number(port), '127.0.0.1');
    daPessoa.on('error', () => {});
    daApi.on('error', () => {});
    daPessoa.pipe(daApi);
    daApi.once('data', (d) => {
      respondeu(d.toString());
      daPessoa.destroy();
      daApi.destroy();
    });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${srv.address().port}`, resposta, fechar: () => new Promise((ok) => srv.close(ok)) };
}

describe('um pedido de resgate cobra uma vez só', () => {
  test('a conexão cai depois que o servidor cobrou e a pessoa tenta de novo: um resgate, uma cobrança', () =>
    montar(async ({ amb, ana, caneca, conta, resgatar }) => {
      const rede = await redeQueCaiNaResposta(amb.base);
      try {
        await assert.rejects(
          fetch(`${rede.base}/api/premios/${caneca.id}/resgatar`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', cookie: ana.cookie },
            body: JSON.stringify({ chave: CHAVE }),
          }),
        );
        assert.match(await rede.resposta, /^HTTP\/1\.1 201/); // o servidor cobrou; quem pediu não ficou sabendo
      } finally {
        await rede.fechar();
      }
      assert.deepEqual(await conta(), { saldo: 14, resgates: 1 });

      const denovo = await resgatar({ chave: CHAVE });
      assert.equal(denovo.status, 200);
      assert.equal(denovo.body.repetido, true);
      assert.equal(denovo.body.saldo, 14);
      assert.deepEqual(await conta(), { saldo: 14, resgates: 1 });
      assert.equal((await ana.get('/api/premios')).body.premios[0].estoque, 4);
      // a tela confere por aqui se a tentativa foi feita
      assert.equal((await ana.get('/api/carteira')).body.resgates[0].chave, CHAVE);
    }));

  test('oito pedidos iguais ao mesmo tempo: um resgate, uma cobrança, e todos recebem o mesmo resgate', () =>
    montar(async ({ ana, conta, resgatar }) => {
      const respostas = await Promise.all(Array.from({ length: 8 }, () => resgatar({ chave: CHAVE })));
      assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 200, 200, 201]);
      assert.equal(new Set(respostas.map((r) => r.body.resgate.id)).size, 1);
      assert.deepEqual(await conta(), { saldo: 14, resgates: 1 });
      assert.equal((await ana.get('/api/premios')).body.premios[0].estoque, 4);
    }));

  test('repetir devolve o resgate feito mesmo que o prêmio tenha acabado, mudado de preço ou o saldo não cubra outro', () =>
    montar(
      async ({ chefe, caneca, conta, resgatar }) => {
        assert.equal((await resgatar({ chave: CHAVE, custo: 4 })).status, 201);
        await chefe.put(`/api/admin/premios/${caneca.id}`, { custo: 9 });
        assert.equal((await resgatar({ chave: CHAVE, custo: 4 })).status, 200);
        await chefe.put(`/api/admin/premios/${caneca.id}`, { ativo: false });
        assert.equal((await resgatar({ chave: CHAVE })).status, 200);
        assert.deepEqual(await conta(), { saldo: 1, resgates: 1 });
      },
      { pontos: 5, premio: { estoque: 1 } },
    ));

  test('outra chave é outro resgate; sem chave (site antigo) continua como era; a chave de uma pessoa não vale para outra', () =>
    montar(async ({ amb, conta, resgatar, caneca }) => {
      assert.equal((await resgatar({ chave: CHAVE })).status, 201);
      assert.equal((await resgatar({ chave: 'tentativa-0002' })).status, 201);
      assert.equal((await resgatar({})).status, 201);
      assert.equal((await resgatar()).status, 201);
      assert.deepEqual(await conta(), { saldo: 2, resgates: 4 });
      const bia = await amb.pessoa('bia');
      assert.equal((await bia.post(`/api/premios/${caneca.id}/resgatar`, { chave: CHAVE })).status, 400); // sem saldo: não recebe o resgate da Ana
    }));

  test('dois aparelhos ao mesmo tempo, com saldo para um: um resgate, uma cobrança, e o outro é recusado', () =>
    montar(
      async ({ conta, resgatar }) => {
        const r = await Promise.all([resgatar({ chave: 'no-celular-1' }), resgatar({ chave: 'no-computador-1' })]);
        assert.deepEqual(r.map((x) => x.status).sort(), [201, 400]);
        assert.deepEqual(await conta(), { saldo: 1, resgates: 1 });
      },
      { pontos: 5 },
    ));

  test('chave inválida ou já usada em outro prêmio é recusada, sem cobrar', () =>
    montar(async ({ criar, conta, resgatar }) => {
      for (const chave of ['', 'curta', 'x'.repeat(101), 'com espaço no meio', 12345678, {}]) {
        assert.equal((await resgatar({ chave })).status, 400, JSON.stringify(chave));
      }
      const adesivo = await criar({ nome: 'Adesivo' });
      assert.equal((await resgatar({ chave: CHAVE })).status, 201);
      assert.equal((await resgatar({ chave: CHAVE }, adesivo.id)).status, 409);
      assert.deepEqual(await conta(), { saldo: 14, resgates: 1 });
    }));
});

describe('o preço que a pessoa viu é o que ela paga', () => {
  test('preço mudou entre abrir e confirmar: recusa, diz o preço novo e não cobra; com o novo, cobra o novo', () =>
    montar(
      async ({ chefe, caneca, conta, resgatar }) => {
        await chefe.put(`/api/admin/premios/${caneca.id}`, { custo: 7 });
        const r = await resgatar({ custo: 2 });
        assert.equal(r.status, 409);
        assert.equal(r.body.erro, 'O preço mudou: agora são 7 pontos. Confira antes de confirmar.');
        assert.equal(r.body.custo, 7);
        assert.deepEqual(await conta(), { saldo: 18, resgates: 0 });
        assert.equal((await resgatar({ custo: 7 })).status, 201);
        assert.deepEqual(await conta(), { saldo: 11, resgates: 1 });
      },
      { premio: { custo: 2 } },
    ));

  test('site antigo, que não manda o custo, continua resgatando', () =>
    montar(async ({ conta, resgatar }) => {
      assert.equal((await resgatar({})).status, 201);
      assert.deepEqual(await conta(), { saldo: 14, resgates: 1 });
    }));
});

test('migração 21: só acrescenta, e o resgate gravado pela versão anterior continua entrando', async () => {
  const db = await bancoDeTeste();
  try {
    await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrar(db, MIGRACOES.filter((m) => m.versao < 21));
    await db.run(`INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Ana', 'ana', 'ana@exemplo.com', 'x', 1)`);
    await db.run(`INSERT INTO premios (nome, descricao, custo, tipo, ativo, criado_em) VALUES ('Caneca', '', 4, 'brinde', 1, 1)`);
    // o INSERT da versão 40d92b4
    const antigo = () =>
      db.run(
        `INSERT INTO resgates (usuario_id, premio_id, custo, status, post_id, destaque_ate, criado_em, atualizado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        [1, 1, 4, 'pendente', null, null, 1, 1],
      );
    await antigo();
    assert.deepEqual(await migrar(db, MIGRACOES.filter((m) => m.versao <= 21)), [21]);
    await antigo();
    await antigo();
    assert.deepEqual(await db.all('SELECT custo, chave FROM resgates ORDER BY id'), Array(3).fill({ custo: 4, chave: null }));
    assert.deepEqual(await migrar(db, MIGRACOES.filter((m) => m.versao < 21)), []); // a versão anterior sobe com o banco novo
    // o índice é quem garante: a mesma chave da mesma pessoa não entra duas vezes
    await db.run(`UPDATE resgates SET chave = 'tentativa-0001' WHERE id = 1`);
    await assert.rejects(() => db.run(`UPDATE resgates SET chave = 'tentativa-0001' WHERE id = 2`), { code: '23505' });
  } finally {
    await devolverBanco(db);
  }
});

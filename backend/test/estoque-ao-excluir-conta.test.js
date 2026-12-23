// A pessoa exclui a conta no mesmo instante em que o admin atende o resgate dela, ou em que alguém gera um aviso para ela.
// O estoque volta uma vez só (e só do que estava pendente) e não sobra notificação de quem saiu.
// Precisa de várias conexões ao mesmo tempo: npm run test:postgres
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mudarStatus } from '../src/premios.js';
import { excluirConta } from '../src/rotas/conta.js';
import { notificar, terminarAvisos } from '../src/notificacoes.js';
import { limparContasDeTeste } from '../scripts/limpar-contas-de-teste.js';
import { criarAmbiente } from './ajuda.js';
import { POSTGRES_REAL } from './postgres.js';

const RODADAS = 300;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

describe('excluir a conta junto com o admin e com os avisos', { skip: POSTGRES_REAL ? false : 'precisa de várias conexões: npm run test:postgres' }, () => {
  let amb;
  let ctx;
  let chefe;
  before(async () => {
    amb = await criarAmbiente({ admins: ['chefe@exemplo.com'] });
    ctx = amb.app.locals.ctx;
    chefe = await ctx.db.get('SELECT * FROM usuarios WHERE id = ?', [(await amb.pessoa('chefe')).id]);
  });
  after(() => amb.fechar());

  let n = 0;
  const criarPessoa = (prefixo = 'sai_') => {
    n += 1;
    return ctx.db.get("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES ('Sai', ?, ?, 'x', 1) RETURNING *", [`${prefixo}${n}`, `${prefixo}${n}@teste.invalid`]);
  };
  /** Um prêmio que tinha 10 e a pessoa resgatou um. */
  async function resgatado(pessoa) {
    const premio = await ctx.db.get("INSERT INTO premios (nome, descricao, custo, estoque, tipo, criado_em) VALUES ('Brinde', '', 1, 9, 'brinde', 0) RETURNING id");
    const resgate = await ctx.db.get("INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em) VALUES (?, ?, 1, 'pendente', 0, 0) RETURNING id", [pessoa.id, premio.id]);
    return { premio: premio.id, resgate: resgate.id };
  }
  const estoque = async (id) => (await ctx.db.get('SELECT estoque FROM premios WHERE id = ?', [id])).estoque;
  /** Espera haver `quantas` consultas paradas numa trava deste banco. */
  async function paradas(quantas) {
    for (let i = 0; i < 100; i += 1) {
      const { total } = await ctx.db.get("SELECT COUNT(*) AS total FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'");
      if (total >= quantas) return;
      await esperar(20);
    }
    assert.fail(`esperava ${quantas} consultas paradas numa trava`);
  }
  /** O admin já pegou o resgate e espera o prêmio (preso aqui); só então a conta sai. Devolve o estoque no fim. */
  async function adminPrimeiro(status, sair) {
    const pessoa = await criarPessoa(sair === limparTudo ? 'e2e_' : undefined);
    const { premio, resgate } = await resgatado(pessoa);
    let juntos;
    await ctx.db.transacao(async (tx) => {
      // entregar não mexe no prêmio: o que segura o admin é a linha do resgate, presa aqui
      await tx.get(status === 'cancelado' ? 'SELECT 1 FROM premios WHERE id = ? FOR UPDATE' : 'SELECT 1 FROM resgates WHERE id = ? FOR UPDATE', [status === 'cancelado' ? premio : resgate]);
      const admin = mudarStatus(ctx, resgate, status, chefe);
      await paradas(1);
      juntos = Promise.all([admin, sair(pessoa)]);
      await paradas(2);
    });
    await juntos;
    assert.equal((await ctx.db.get('SELECT COUNT(*) AS n FROM resgates WHERE id = ?', [resgate])).n, 0);
    return estoque(premio);
  }
  const limparTudo = () => limparContasDeTeste(ctx.db, { confirmar: true });
  const excluir = (pessoa) => excluirConta(ctx, pessoa);

  for (const [nome, sair] of [['excluir a conta', excluir], ['limpar contas de teste', limparTudo]]) {
    test(`${nome} enquanto o admin cancela: o estoque volta uma vez só`, async () => {
      assert.equal(await adminPrimeiro('cancelado', sair), 10);
    });
    test(`${nome} enquanto o admin entrega: o prêmio entregue não volta ao estoque`, async () => {
      assert.equal(await adminPrimeiro('entregue', sair), 9);
    });
  }

  test('o aviso que chega no meio da exclusão espera por ela e não é gravado', async () => {
    const pessoa = await criarPessoa();
    await ctx.db.run("INSERT INTO sessoes VALUES ('presa', ?, 0, 1)", [pessoa.id]);
    let saida;
    await ctx.db.transacao(async (tx) => {
      // a exclusão para aqui: já apagou as notificações e ainda não terminou
      await tx.get("SELECT 1 FROM sessoes WHERE usuario_id = ? FOR UPDATE", [pessoa.id]);
      saida = excluir(pessoa);
      await paradas(1);
      notificar(ctx, { para: pessoa.id, por: chefe.id, tipo: 'resgate', refId: 1 });
      await Promise.race([paradas(2), terminarAvisos(ctx)]);
    });
    await saida;
    await terminarAvisos(ctx);
    assert.equal((await ctx.db.get('SELECT COUNT(*) AS n FROM notificacoes WHERE usuario_id = ?', [pessoa.id])).n, 0);
  });

  test(`${RODADAS} rodadas no mesmo instante: estoque certo, nenhum aviso sobrando e nenhum impasse`, async () => {
    const antes = await ctx.db.get('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    const erros = { estoque: 0, avisos: 0 };
    const ganhou = { admin: 0, exclusao: 0 };
    for (let i = 0; i < RODADAS; i += 1) {
      const pessoa = await criarPessoa();
      const [a, b] = [await resgatado(pessoa), await resgatado(pessoa)];
      const status = i % 2 ? 'entregue' : 'cancelado';
      // idas ao banco em vez de setTimeout: menos de 1 ms cada, para os três caírem em momentos diferentes da transação do outro
      const atraso = async (max) => {
        for (let k = Math.floor(Math.random() * max); k > 0; k -= 1) await ctx.db.get('SELECT 1 AS um');
      };
      const admin = async ({ resgate }) => {
        await atraso(12);
        try {
          await mudarStatus(ctx, resgate, status, chefe);
        } catch (e) {
          if (e.status !== 404) throw e;
          ganhou.exclusao += 1;
          return false;
        }
        notificar(ctx, { para: pessoa.id, por: chefe.id, tipo: 'resgate', refId: resgate });
        ganhou.admin += 1;
        return true;
      };
      const [fezA, fezB] = await Promise.all([admin(a), admin(b), atraso(8).then(() => excluir(pessoa))]);
      await terminarAvisos(ctx);
      for (const [{ premio }, fez] of [[a, fezA], [b, fezB]]) if ((await estoque(premio)) !== (fez && status === 'entregue' ? 9 : 10)) erros.estoque += 1;
      erros.avisos += (await ctx.db.get('SELECT COUNT(*) AS n FROM notificacoes WHERE usuario_id = ?', [pessoa.id])).n;
    }
    await esperar(1200); // o Postgres soma as estatísticas de tempos em tempos
    const depois = await ctx.db.get('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    console.log(`# ${RODADAS} rodadas: ${JSON.stringify({ ...erros, impasses: Number(depois.deadlocks) - Number(antes.deadlocks), ganhou })}`);
    assert.deepEqual({ ...erros, impasses: Number(depois.deadlocks) - Number(antes.deadlocks) }, { estoque: 0, avisos: 0, impasses: 0 });
    assert.ok(ganhou.admin && ganhou.exclusao, `as duas ordens precisam acontecer: ${JSON.stringify(ganhou)}`);
  });
});

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { criarCache } from '../src/cache.js';
import { calcularRanking, posicaoNoRanking, voceNoRanking } from '../src/rankings.js';

const TAMANHO = 50;
const PLACARES = [['semana', 'engajador'], ['semana', 'criador'], ['geral', 'engajador'], ['geral', 'criador'], ['geral', 'total']];
const url = ([periodo, tipo]) => `/api/rankings?periodo=${periodo}&tipo=${tipo}`;
const resumo = (voce) => voce && { posicao: voce.posicao, pontos: voce.pontos, vizinhos: voce.vizinhos.map((v) => `${v.posicao} ${v.usuario}:${v.pontos}`) };

describe('minha posição no placar, também depois do 50º', () => {
  let amb, eu, zerado, empatado;
  const ids = {};
  const lancar = (id, pontos, em, papel = 'engajador') =>
    amb.db.run('INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em) VALUES (?, ?, ?, ?, ?)', [id, papel === 'criador' ? 'curtida_recebida' : 'curtir', papel, pontos, amb.relogio.agora + em]);

  before(async () => {
    amb = await criarAmbiente();
    eu = await amb.pessoa('logada');
    zerado = await amb.pessoa('zerado');
    empatado = await amb.pessoa('empatado');
    // p1 a p60: 200, 199... 141 pontos, nos dois papéis. Eu entro no fim da fila, fora da lista de 50.
    for (let i = 1; i <= 60; i++) {
      const { id } = await amb.db.get("INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, 'x', 1) RETURNING id", [`Pessoa ${i}`, `p${i}`, `p${i}@ex.com`]);
      ids[`p${i}`] = id;
      for (const papel of ['engajador', 'criador']) await lancar(id, 201 - i, 10, papel);
    }
    // Empate a três em 145 pontos: p56 chegou no instante 10, eu no 20 e "empatado" no 30.
    for (const papel of ['engajador', 'criador']) {
      await lancar(eu.id, 145, 20, papel);
      await lancar(empatado.id, 145, 30, papel);
    }
  });
  after(() => amb.fechar());

  test('fora da lista: posição, pontos e dois vizinhos de cada lado, em todos os placares', async () => {
    for (const placar of PLACARES) {
      const vezes = placar[1] === 'total' ? 2 : 1;
      const r = await eu.get(url(placar));
      assert.equal(r.status, 200);
      assert.equal(r.body.pessoas.length, TAMANHO, 'a lista continua com 50 pessoas');
      assert.ok(!r.body.pessoas.some((p) => p.id === eu.id));
      assert.deepEqual(resumo(r.body.voce), {
        posicao: 57,
        pontos: 145 * vezes,
        vizinhos: [`55 p55:${146 * vezes}`, `56 p56:${145 * vezes}`, `58 empatado:${145 * vezes}`, `59 p57:${144 * vezes}`],
      }, placar.join(' '));
    }
  });

  test('empate: quem chegou primeiro fica na frente, com a mesma ordem da lista inteira', async () => {
    const r = await empatado.get(url(['semana', 'engajador']));
    assert.deepEqual(resumo(r.body.voce), { posicao: 58, pontos: 145, vizinhos: ['56 p56:145', '57 logada:145', '59 p57:144', '60 p58:143'] });
  });

  test('empate também na hora: desempata pelo número da conta, igual à lista inteira', async () => {
    // p59 e p60 passam a ter os mesmos pontos, no mesmo instante
    await lancar(ids.p60, 1, 10);
    const ctx = await contexto();
    const inteira = (await calcularRanking(ctx, { periodo: 'semana', tipo: 'engajador', limite: -1 })).pessoas;
    const lista = await calcularRanking(ctx, { periodo: 'semana', tipo: 'engajador' });
    for (const p of inteira) {
      const voce = await voceNoRanking(ctx, p.id, { periodo: 'semana', tipo: 'engajador' }, lista);
      const i = p.posicao - 1;
      assert.deepEqual(voce, { posicao: p.posicao, pontos: p.pontos, vizinhos: [...inteira.slice(Math.max(0, i - 2), i), ...inteira.slice(i + 1, i + 3)] }, p.usuario);
    }
    assert.ok(ids.p59 < ids.p60);
    assert.deepEqual(inteira.slice(-2).map((p) => `${p.usuario}:${p.pontos}`), ['p59:142', 'p60:142']);
  });

  test('os vizinhos vêm com nome e @usuário, e nunca com e-mail', async () => {
    const r = await eu.get(url(['semana', 'engajador']));
    const [v] = r.body.voce.vizinhos;
    assert.equal(v.nome, 'Pessoa 55');
    assert.deepEqual(Object.keys(v).sort(), Object.keys(r.body.pessoas[0]).sort());
    assert.ok(!r.texto.includes('@ex.com'));
  });

  test('quem não pontuou recebe null', async () => {
    for (const placar of PLACARES) assert.equal((await zerado.get(url(placar))).body.voce, null, placar.join(' '));
  });

  test('no Top Geral, quem não chegou ao mínimo recebe null; na semana, aparece em último', async () => {
    const novo = await amb.pessoa('novo');
    await lancar(novo.id, 4, 40);
    assert.equal((await novo.get(url(['geral', 'total']))).body.voce, null);
    const { voce } = (await novo.get(url(['semana', 'engajador']))).body;
    assert.deepEqual([voce.posicao, voce.pontos, voce.vizinhos.length], [63, 4, 2]);
  });

  test('sem login: a mesma lista, com voce null', async () => {
    for (const placar of PLACARES) {
      const semLogin = await amb.cliente().get(url(placar));
      assert.equal(semLogin.status, 200);
      assert.equal(semLogin.body.voce, null);
      assert.deepEqual(semLogin.body.pessoas, (await eu.get(url(placar))).body.pessoas);
    }
  });

  test('com o placar guardado na memória, a linha de uma pessoa não vai na resposta de outra', async () => {
    const ctx = await contexto(criarCache({ ttlMs: 10_000, agora: () => 1 }));
    const placar = { periodo: 'semana', tipo: 'engajador' };
    const lista = await calcularRanking(ctx, placar);
    const antes = JSON.stringify(lista);
    const [a, b, a2] = [await voceNoRanking(ctx, eu.id, placar, lista), await voceNoRanking(ctx, empatado.id, placar, lista), await voceNoRanking(ctx, eu.id, placar, lista)];
    assert.deepEqual([a.posicao, b.posicao, a2.posicao], [57, 58, 57]);
    assert.equal(await voceNoRanking(ctx, zerado.id, placar, lista), null);
    assert.equal(JSON.stringify(await calcularRanking(ctx, placar)), antes, 'o placar guardado não muda');
  });

  test('muita gente vendo a própria linha não tira da memória o placar de todos, e a memória das linhas tem limite próprio', async () => {
    const cache = criarCache({ ttlMs: 10_000, maximo: 3, maximoPessoas: 4, agora: () => 1 });
    const ctx = await contexto(cache);
    let consultas = 0;
    const db = ctx.db;
    ctx.db = { ...db, get: (...a) => ((consultas += 1), db.get(...a)), all: (...a) => ((consultas += 1), db.all(...a)) };
    const custo = async (fn) => {
      const antes = consultas;
      await fn();
      return consultas - antes;
    };
    const placar = { periodo: 'geral', tipo: 'engajador' };
    const lista = await calcularRanking(ctx, placar);
    const linha = (id) => () => voceNoRanking(ctx, id, placar, lista);
    const foraDaLista = [eu.id, empatado.id, ids.p56, ids.p57, ids.p58, ids.p59];
    for (const id of foraDaLista) {
      assert.ok(await custo(linha(id)), 'a primeira vez vai ao banco');
      await posicaoNoRanking(ctx, id, placar);
    }
    assert.equal(await custo(() => calcularRanking(ctx, placar)), 0, 'o placar continua guardado');
    assert.equal(await custo(linha(ids.p59)), 0, 'a linha mais nova continua guardada');
    assert.ok(await custo(linha(eu.id)), 'a mais antiga saiu: o limite das linhas vale');

    // Quem exclui a conta ou troca a foto limpa tudo: nem o placar nem a linha de ninguém fica com o que era antes.
    cache.limpar();
    assert.ok(await custo(() => calcularRanking(ctx, placar)));
    assert.ok(await custo(linha(ids.p59)));
  });

  test('memória limpa no meio de um cálculo: o que ele traz é de antes e não fica guardado, nem apaga o cálculo novo', async () => {
    for (const obter of ['obter', 'obterDaPessoa']) {
      const cache = criarCache({ ttlMs: 10_000, agora: () => 1 });
      const lento = (valor) => {
        let soltar;
        const espera = new Promise((ok, falha) => (soltar = () => (valor instanceof Error ? falha(valor) : ok(valor))));
        return { calcular: () => espera, soltar };
      };
      const antigo = lento('com quem saiu');
      const pedido = cache[obter]('placar', antigo.calcular);
      cache.limpar();
      antigo.soltar();
      assert.equal(await pedido, 'com quem saiu', 'quem já esperava recebe a resposta');
      assert.equal(await cache[obter]('placar', async () => 'sem quem saiu'), 'sem quem saiu');

      cache.limpar();
      const falho = lento(new Error('banco'));
      const caiu = assert.rejects(cache[obter]('placar', falho.calcular), /banco/);
      cache.limpar();
      assert.equal(await cache[obter]('placar', async () => 'novo'), 'novo');
      falho.soltar();
      await caiu;
      assert.equal(await cache[obter]('placar', async () => 'de novo'), 'novo', 'a falha do cálculo antigo não apaga o novo');
    }
  });

  // O que as funções do placar usam do app, sobre o mesmo banco
  async function contexto(cache = criarCache()) {
    const regras = { periodo: { fusoHorarioMinutos: -180, inicioSemanaDia: 1, inicioSemanaHora: 0 }, ranking: { tamanho: TAMANHO, limiarTopGeral: 10 } };
    return { db: amb.db, cache, agora: () => amb.relogio.agora, regras: () => regras };
  }
});

// As consultas reescritas para não ler a tabela inteira dão o mesmo que as de antes. As de antes estão aqui, como eram.
// Em `npm test` roda no PGlite; `npm run test:postgres -- 18 test/mesmo-resultado-com-volume.test.js` roda num Postgres de verdade.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, DIA } from './ajuda.js';
import { criarCache } from '../src/cache.js';
import { TABELAS } from '../src/copia-dos-dados.js';
import { escolherDestaque } from '../src/destaque.js';
import { listarResgates } from '../src/premios.js';
import { calcularRanking, posicaoNoRanking } from '../src/rankings.js';
import { contarNaoLidas, listarNotificacoes, GUARDA_MS } from '../src/notificacoes.js';
import { RECALCULAR_CONTADORES_POSTS } from '../src/migracoes.js';
import { janela } from '../src/tempo.js';

const PESSOAS = 300;
const POSTS = 600;
const REGRAS = { periodo: { fusoHorarioMinutos: -180, inicioSemanaDia: 1, inicioSemanaHora: 0 }, ranking: { tamanho: 50, limiarTopGeral: 10 } };

const DESTAQUE_ANTES = `
  SELECT p.id FROM posts p JOIN usuarios u ON u.id = p.usuario_id
  CROSS JOIN LATERAL (SELECT
    p.n_curtidas - (SELECT COUNT(*) FROM curtidas c WHERE c.post_id = p.id AND c.usuario_id = p.usuario_id AND c.ativa = 1) AS curtidas,
    p.n_comentarios - (SELECT COUNT(*) FROM comentarios co WHERE co.post_id = p.id AND co.usuario_id = p.usuario_id) AS comentarios
  ) outros
  WHERE p.removido_em IS NULL AND u.excluido_em IS NULL AND p.criado_em >= @inicio AND p.criado_em < @fim
    AND p.n_curtidas + p.n_comentarios > 0 AND outros.curtidas + outros.comentarios > 0
  ORDER BY outros.curtidas + outros.comentarios DESC, outros.comentarios DESC, p.criado_em ASC, p.id ASC LIMIT 1`;

const AVISOS_ANTES = `
  FROM notificacoes n
  LEFT JOIN posts p ON p.id = n.post_id
  LEFT JOIN comentarios c ON n.tipo = 'comentario' AND c.id = n.ref_id
  LEFT JOIN resgates r ON n.tipo = 'resgate' AND r.id = n.ref_id
  LEFT JOIN seguidores s ON n.tipo = 'seguidor' AND s.seguidor_id = n.ref_id AND s.seguido_id = n.usuario_id AND s.ativa = 1
  LEFT JOIN LATERAL (
    SELECT cu.usuario_id, cu.criado_em FROM curtidas cu
    WHERE n.tipo = 'curtida' AND cu.post_id = n.post_id AND cu.ativa = 1 AND cu.usuario_id <> n.usuario_id
    ORDER BY cu.criado_em DESC, cu.id DESC LIMIT 1
  ) ultima ON true
  WHERE n.usuario_id = @eu AND n.criado_em >= @desde AND CASE n.tipo
    WHEN 'curtida' THEN p.removido_em IS NULL AND ultima.criado_em >= @desde
    WHEN 'comentario' THEN p.removido_em IS NULL AND c.id IS NOT NULL
    WHEN 'seguidor' THEN s.seguidor_id IS NOT NULL
    WHEN 'resgate' THEN r.id IS NOT NULL
    WHEN 'denuncia_com_remocao' THEN true
    WHEN 'denuncia_sem_remocao' THEN true
    ELSE p.removido_motivo = 'moderacao' AND n.criado_em >= p.removido_em END`;
const NOVA_ANTES = `(n.lida_ate IS NULL OR (n.tipo = 'curtida' AND n.lida_ate < n.criado_em AND ultima.criado_em > n.lida_ate))`;

describe('consultas que não leem mais a tabela inteira', () => {
  let amb, ctx, agora;
  before(async () => {
    amb = await criarAmbiente({ admins: ['chefe@exemplo.com'] });
    agora = amb.relogio.agora;
    ctx = { db: amb.db, cache: criarCache(), agora: () => agora, regras: () => REGRAS, seguirNoAr: true };
    // Tudo "sorteado" por conta fixa: sai igual toda vez. Poucos valores diferentes, para haver muitos empates.
    await amb.db.exec(`
      INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em, excluido_em)
        SELECT 'Pessoa ' || i, 'p' || i, 'p' || i || '@ex.com', 'x', 1, CASE WHEN i % 11 = 0 THEN 1 END FROM generate_series(1, ${PESSOAS}) i;
      INSERT INTO posts (usuario_id, url, titulo, rede, criado_em, removido_em, removido_motivo)
        SELECT 1 + (i * 7) % 60, 'https://dev.to/p/' || i, 'Post ' || i, 'x', ${agora - 9 * DIA} + (i % 40) * ${(9 * DIA) / 40},
          CASE WHEN i % 9 = 0 THEN ${agora - DIA} END, CASE WHEN i % 9 = 0 THEN CASE WHEN i % 2 = 0 THEN 'moderacao' ELSE 'autor' END END FROM generate_series(1, ${POSTS}) i;
      INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em)
        SELECT p.id, 1 + (p.id * 13 + k * 17) % ${PESSOAS}, CASE WHEN (p.id + k) % 7 = 0 THEN 0 ELSE 1 END, p.criado_em + k FROM posts p, generate_series(1, 12) k WHERE k <= p.id % 13 ON CONFLICT DO NOTHING;
      INSERT INTO curtidas (post_id, usuario_id, criado_em) SELECT id, usuario_id, criado_em FROM posts WHERE id % 3 = 0 ON CONFLICT DO NOTHING;
      INSERT INTO comentarios (post_id, usuario_id, texto, criado_em)
        SELECT p.id, CASE WHEN p.id % 5 = 0 THEN p.usuario_id ELSE 1 + (p.id * 3 + k) % ${PESSOAS} END, 'oi', p.criado_em + k FROM posts p, generate_series(1, 6) k WHERE k <= p.id % 7;
      INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, criado_em)
        SELECT i, 'curtir', CASE k WHEN 1 THEN 'engajador' ELSE 'criador' END, 1 + (i * 31 + k) % 23, ${agora} - (i % 4) * ${3 * DIA} FROM generate_series(1, ${PESSOAS}) i, generate_series(1, 2) k;
      INSERT INTO premios (nome, custo, tipo, criado_em) VALUES ('Adesivo', 5, 'brinde', 1);
      INSERT INTO seguidores (seguidor_id, seguido_id, ativa, criado_em)
        SELECT i, 1 + i % 9, CASE WHEN i % 4 = 0 THEN 0 ELSE 1 END, 1 FROM generate_series(20, ${PESSOAS}) i;
    `);
    await amb.db.exec(RECALCULAR_CONTADORES_POSTS);
  });
  after(() => amb.fechar());

  test('destaque da semana: o mesmo post, com empates, engajamento do próprio autor, posts removidos e contas excluídas', async () => {
    const semana = janela('semana', agora, REGRAS.periodo);
    const escolhidos = new Set();
    // A cada volta o vencedor sai do ar, e o próximo tem de ser o mesmo nas duas, até não sobrar nenhum.
    for (let volta = 0; ; volta += 1) {
      const antes = await amb.db.get(DESTAQUE_ANTES, { inicio: semana.inicio, fim: semana.fim });
      const novo = await escolherDestaque(ctx);
      assert.equal(novo?.id, antes?.id, `volta ${volta}`);
      if (!novo) break;
      escolhidos.add(novo.id);
      await amb.db.run("UPDATE posts SET removido_em = ?, removido_motivo = 'autor' WHERE id = ?", [agora, novo.id]);
    }
    assert.ok(escolhidos.size >= 50, `${escolhidos.size} posts diferentes`);
  });

  test('destaque da semana: quando os 20 com mais números não valem (tudo do autor, ou conta excluída), ganha o de baixo', async () => {
    const outra = await criarAmbiente();
    try {
      await outra.db.exec(`
        INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em, excluido_em) SELECT 'P' || i, 'p' || i, 'p' || i || '@ex.com', 'x', 1, CASE WHEN i = 2 THEN 1 END FROM generate_series(1, 5) i;
        INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) SELECT CASE WHEN i <= 15 THEN 1 WHEN i <= 30 THEN 2 ELSE 3 END, 'https://dev.to/p/' || i, 'P', 'x', ${agora} - i FROM generate_series(1, 31) i;
        INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) SELECT p.id, CASE WHEN p.id <= 15 THEN 1 ELSE 4 END, 'oi', 1 FROM posts p, generate_series(1, 9) k WHERE p.id <= 30;
        INSERT INTO curtidas (post_id, usuario_id, criado_em) VALUES (31, 4, 1);`);
      const { id } = await outra.db.get("SELECT id FROM posts WHERE url = 'https://dev.to/p/31'");
      assert.equal((await escolherDestaque({ ...ctx, db: outra.db }))?.id, id);
    } finally {
      await outra.fechar();
    }
  });

  test('resgates do admin: a mesma lista, na mesma ordem, em cada situação e em todas juntas', async () => {
    const SITUACOES = ['pendente', 'entregue', 'cancelado'];
    const conferir = async (nome) => {
      for (const limite of [1, 7, 200]) {
        for (const status of [undefined, ...SITUACOES]) {
          const todos = await amb.db.all(`SELECT id FROM resgates ${status ? 'WHERE status = @status' : ''} ORDER BY status = 'pendente' DESC, id DESC`, status ? { status } : []);
          const r = await listarResgates(ctx, { status, limite });
          assert.deepEqual(r.resgates.map((x) => x.id), todos.slice(0, limite).map((x) => x.id), `${nome}, ${status ?? 'todas'}, ${limite}`);
          assert.equal(r.proximo, status && todos.length > limite ? todos[limite - 1].id : null);
        }
      }
    };
    await conferir('sem nenhum');
    // Pendentes no meio dos outros, e mais linhas do que cabem numa página de 200.
    await amb.db.run(`INSERT INTO resgates (usuario_id, premio_id, custo, status, criado_em, atualizado_em)
      SELECT 1 + i % 50, (SELECT MIN(id) FROM premios), 5, CASE WHEN i % 10 = 3 THEN 'pendente' WHEN i % 4 = 0 THEN 'cancelado' ELSE 'entregue' END, i, i FROM generate_series(1, 700) i`);
    await conferir('700 resgates');
    let antes;
    const lidos = [];
    do {
      const pagina = await listarResgates(ctx, { status: 'entregue', antes, limite: 60 });
      lidos.push(...pagina.resgates.map((x) => x.id));
      antes = pagina.proximo;
    } while (antes);
    assert.deepEqual(lidos, (await amb.db.all("SELECT id FROM resgates WHERE status = 'entregue' ORDER BY id DESC")).map((x) => x.id), 'página por página');

    // Pela rota, uma página antiga de cada situação. Sem situação (ou com uma que não existe) o pedido é recusado, como antes:
    // a ordem mistura situações, o corte de COMECO_DA_FILA não conhece o "antes", e a lista sairia com menos linhas.
    const chefe = await amb.pessoa('chefe', { email: 'chefe@exemplo.com' });
    const meio = lidos[Math.floor(lidos.length / 2)];
    for (const antes of [1, 2, meio, lidos[0], 999999]) {
      for (const limite of [1, 7, 200]) {
        for (const status of SITUACOES) {
          const eram = await amb.db.all("SELECT id FROM resgates WHERE status = @status AND id < @antes ORDER BY status = 'pendente' DESC, id DESC LIMIT @limite", { status, antes, limite });
          const r = await chefe.get(`/api/admin/resgates?status=${status}&antes=${antes}&limite=${limite}`);
          assert.deepEqual(r.body.resgates.map((x) => x.id), eram.map((x) => x.id), `${status}, antes de ${antes}, ${limite}`);
        }
        for (const sem of ['', 'status=&', 'status=outra&']) {
          const r = await chefe.get(`/api/admin/resgates?${sem}antes=${antes}&limite=${limite}`);
          assert.deepEqual([r.status, r.body.campo, r.body.resgates], [400, 'status', undefined], `${sem}antes de ${antes}`);
        }
      }
    }
  });

  test('posição no perfil: a mesma do placar inteiro para todas as pessoas', async () => {
    for (const periodo of ['semana', 'geral']) {
      for (const tipo of ['engajador', 'criador']) {
        const { pessoas } = await calcularRanking(ctx, { periodo, tipo, limite: -1 });
        assert.ok(pessoas.length > 50);
        const por = new Map(pessoas.map((p) => [p.id, { posicao: p.posicao, pontos: p.pontos }]));
        for (let id = 1; id <= PESSOAS; id += 1) assert.deepEqual(await posicaoNoRanking(ctx, id, { periodo, tipo }), por.get(id) ?? null, `${periodo} ${tipo}, pessoa ${id}`);
      }
    }
  });

  test('sino: a mesma lista e a mesma conta de não lidas, com avisos de todo tipo, vencidos, lidos e que apontam para nada', async () => {
    await amb.db.run('DELETE FROM notificacoes');
    await amb.db.run(
      `INSERT INTO notificacoes (usuario_id, tipo, post_id, ref_id, criado_em, lida_ate)
       SELECT u, t, p, r, em, CASE id % 3 WHEN 0 THEN em WHEN 1 THEN em - 2 END FROM (
         SELECT id, usuario_id AS u, 'curtida' AS t, id AS p, NULL::int AS r, criado_em + 12 AS em FROM posts
         UNION ALL SELECT c.id, p.usuario_id, 'comentario', p.id, CASE WHEN c.id % 6 = 0 THEN 900000 + c.id ELSE c.id END, c.criado_em FROM comentarios c JOIN posts p ON p.id = c.post_id
         UNION ALL SELECT id, seguido_id, 'seguidor', NULL, seguidor_id, @agora::bigint - id FROM seguidores
         UNION ALL SELECT id, usuario_id, 'post_removido', id, NULL, COALESCE(removido_em, criado_em) + id % 3 - 1 FROM posts WHERE id % 2 = 0
         UNION ALL SELECT i, 1 + i % 60, CASE WHEN i % 2 = 0 THEN 'resgate' ELSE 'denuncia_com_remocao' END, NULL, i, @agora::bigint - i * ${DIA / 4}::bigint FROM generate_series(1, 200) i
       ) x`,
      { agora },
    );
    const regra = { desde: agora - GUARDA_MS };
    let itens = 0;
    let novas = 0;
    for (let eu = 1; eu <= 60; eu += 1) {
      const lista = await amb.db.all(`SELECT n.id, ${NOVA_ANTES} AS nova ${AVISOS_ANTES} ORDER BY n.id DESC`, { eu, ...regra });
      const { n } = await amb.db.get(`SELECT COUNT(*) AS n ${AVISOS_ANTES} AND ${NOVA_ANTES}`, { eu, ...regra });
      const agoraVem = [];
      let antes;
      do {
        const pagina = await listarNotificacoes(ctx, eu, { antes, limite: 50 });
        agoraVem.push(...pagina.notificacoes.map((x) => ({ id: x.id, nova: !x.lida })));
        antes = pagina.proximo;
      } while (antes);
      assert.deepEqual(agoraVem, lista.map((l) => ({ id: l.id, nova: Boolean(l.nova) })), `lista da pessoa ${eu}`);
      assert.equal(await contarNaoLidas(ctx, eu), n, `não lidas da pessoa ${eu}`);
      itens += lista.length;
      novas += n;
    }
    assert.ok(itens > 500 && novas > 100 && novas < itens, `${itens} avisos, ${novas} novos`);
  });

  test('cópia dos dados: sai o aviso de quem ainda segue, não o de quem deixou de seguir', async () => {
    const ana = await amb.pessoa('ana');
    const { onde } = TABELAS.notificacoes;
    await amb.db.run(`INSERT INTO seguidores (seguidor_id, seguido_id, ativa, criado_em) SELECT i, @id::int, i % 2, 1 FROM generate_series(1, 40) i`, { id: ana.id });
    await amb.db.run(`INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) SELECT @id::int, CASE WHEN i > 45 THEN 'resgate' ELSE 'seguidor' END, i, 1 FROM generate_series(1, 50) i`, { id: ana.id });
    const ids = async (w) => (await amb.db.all(`SELECT t.id FROM notificacoes t WHERE ${w} ORDER BY t.id`, { id: ana.id })).map((l) => l.id);
    const antes = await ids(`t.usuario_id = @id AND (t.tipo <> 'seguidor'
      OR EXISTS (SELECT 1 FROM seguidores s WHERE s.seguidor_id = t.ref_id AND s.seguido_id = t.usuario_id AND s.ativa = 1))`);
    assert.equal(antes.length, 25);
    assert.deepEqual(await ids(onde), antes);
  });
});

/** Semeia um banco vazio (já migrado) com bastante dado, direto por SQL. Usado por carga.js e explicar.js. */
import { createHash } from 'node:crypto';
import { RECALCULAR_PLACAR_GERAL, RECALCULAR_CONTADORES_POSTS } from '../src/migracoes.js';

const DIA = 86_400_000;

export async function semearCarga(db, { U, P, C, COM }) {
  const agora = Date.now();
  const t0 = performance.now();
  const hash = 'x'.repeat(60);
  // carga em massa: os gatilhos dos contadores e dos resumos ficam desligados e os resumos são refeitos no fim
  await db.exec(`
  ALTER TABLE curtidas DISABLE TRIGGER USER;
  ALTER TABLE comentarios DISABLE TRIGGER USER;
  INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em)
    SELECT 'Pessoa ' || i, 'pessoa' || i, 'p' || i || '@ex.com', '${hash}', ${agora} - ${60 * DIA} FROM generate_series(1, ${U}) i;
  -- 20% dos posts são das 10 primeiras pessoas (perfis grandes); o resto se espalha.
  INSERT INTO posts (usuario_id, url, titulo, descricao, rede, criado_em)
    SELECT CASE WHEN i % 5 = 0 THEN (i % 10) + 1 ELSE (i % ${U}) + 1 END,
      'https://dev.to/p/' || i, 'Título do post ' || i, repeat('descrição ', 12),
      (ARRAY['linkedin','instagram','youtube','github','x'])[1 + i % 5],
      ${agora} - ((${P} - i) * ${60 * DIA} / ${P})
    FROM generate_series(1, ${P}) i;
  UPDATE posts SET removido_em = ${agora} WHERE id % 50 = 0;
  INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em)
    SELECT p, ((p * 7 + k * 1237) % ${U}) + 1, CASE WHEN i % 10 = 0 THEN 0 ELSE 1 END, ${agora} - ((i * 7919::bigint) % ${60 * DIA})
    FROM (SELECT i, ((i % ${P}) + 1)::int AS p, (i / ${P})::int AS k FROM generate_series(0::bigint, ${C - 1}::bigint) i) s;
  INSERT INTO comentarios (post_id, usuario_id, texto, criado_em)
    SELECT ((i % ${P}) + 1)::int, ((i * 31) % ${U})::int + 1, 'Comentário bem legal número ' || i, ${agora} - ((i * 104729::bigint) % ${60 * DIA})
    FROM generate_series(1::bigint, ${COM}::bigint) i;
  ALTER TABLE lancamentos DISABLE TRIGGER USER; -- carga em massa: o resumo do placar é refeito no fim
    -- Livro-razão: cada curtida e cada comentário gera uma linha de quem engajou e uma do autor.
  INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, ref_tipo, ref_id, criado_em)
    SELECT c.usuario_id, 'curtir', 'engajador', 1, c.post_id, 'curtida', c.id, c.criado_em FROM curtidas c WHERE c.ativa = 1
    UNION ALL SELECT p.usuario_id, 'curtida_recebida', 'criador', 1, c.post_id, 'curtida', c.id, c.criado_em
      FROM curtidas c JOIN posts p ON p.id = c.post_id WHERE c.ativa = 1
    UNION ALL SELECT c.usuario_id, 'comentar', 'engajador', 3, c.post_id, 'comentario', c.id, c.criado_em FROM comentarios c
    UNION ALL SELECT p.usuario_id, 'comentario_recebido', 'criador', 2, c.post_id, 'comentario', c.id, c.criado_em
      FROM comentarios c JOIN posts p ON p.id = c.post_id;
  INSERT INTO premios (nome, descricao, custo, estoque, tipo, dias_destaque, ativo, criado_em) VALUES
    ('Adesivos', 'Kit', 15, NULL, 'brinde', NULL, 1, ${agora}), ('Destaque', 'Topo', 25, NULL, 'destaque', 3, 1, ${agora}),
    ('Camiseta', 'Camiseta', 120, 10, 'brinde', NULL, 1, ${agora});
  INSERT INTO resgates (usuario_id, premio_id, custo, status, post_id, destaque_ate, criado_em, atualizado_em)
    SELECT (i % ${U}) + 1, 1 + i % 3, 15, 'entregue', NULL, NULL, ${agora} - i * 1000, ${agora} FROM generate_series(1, 2000) i;
  INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em)
    VALUES ('${createHash('sha256').update('tok-top').digest('hex')}', 1, ${agora}, ${agora + DIA}),
           ('${createHash('sha256').update('tok-comum').digest('hex')}', 2500, ${agora}, ${agora + DIA});

  `);
  await db.exec('ALTER TABLE lancamentos ENABLE TRIGGER USER; ALTER TABLE curtidas ENABLE TRIGGER USER; ALTER TABLE comentarios ENABLE TRIGGER USER');
  if ((await db.get("SELECT 1 AS ok FROM information_schema.columns WHERE table_name = 'posts' AND column_name = 'n_curtidas'"))) await db.exec(RECALCULAR_CONTADORES_POSTS);
  if ((await db.get("SELECT to_regclass('placar_geral') AS t")).t) await db.exec(RECALCULAR_PLACAR_GERAL);
  await db.exec('VACUUM ANALYZE');
  const n = await db.get(`SELECT (SELECT COUNT(*) FROM posts) p, (SELECT COUNT(*) FROM curtidas) c, (SELECT COUNT(*) FROM lancamentos) l`);
  console.log(`semeado em ${((performance.now() - t0) / 1000).toFixed(1)}s: ${U} usuários, ${n.p} posts, ${n.c} curtidas, ${n.l} lançamentos`);

}

// Várias contas excluídas no mesmo instante. Precisa de um Postgres de verdade (o PGlite tem uma conexão só, e duas transações
// nunca se cruzam nele): npm run test:postgres -- 18 test/excluir-contas-juntas.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { POSTGRES_REAL } from './postgres.js';
import { diferencasDosResumos } from '../bench/conferir-resumos.js';

const SENHA = JSON.stringify({ senha: 'senha-forte-123' });
const JUNTAS = 10; // o tanto de conexões da API
const RODADAS = 4;
const LIVRE = { limites: { postsPorDia: 0, pontosDiariosEngajador: 0, pontosDiariosCriador: 0 } };

/** Anota cada transação que o Postgres desfez por travamento cruzado: a API tenta de novo, e quem pediu só vê a demora. */
function anotarTravamentos(db) {
  const vistos = [];
  const { transacao } = db;
  db.transacao = (fn, prazos) =>
    transacao((tx) => {
      const um = (m) => async (sql, params) => {
        try {
          return await tx[m](sql, params);
        } catch (e) {
          if (e.code === '40P01') vistos.push(sql.replace(/\s+/g, ' ').trim().slice(0, 90));
          throw e;
        }
      };
      return fn({ ...tx, get: um('get'), all: um('all'), run: um('run') });
    }, prazos);
  return vistos;
}

/**
 * Cada grupo de dez comenta e curte os mesmos posts, cada pessoa numa ordem. `ligar` cria o resto que elas têm entre si.
 * Com `emComum: false`, cada uma só comenta e curte os próprios posts: ninguém espera nos posts, e o que `ligar` cria é posto à prova sozinho.
 */
async function excluirJuntas(ligar, { emComum = true, enquanto = () => [] } = {}) {
  const amb = await criarAmbiente({ regras: LIVRE, limitesApi: { leiturasPorMin: 1e6, escritasPorMin: 1e6 }, admins: ['chefe@exemplo.com'] });
  try {
    const { db } = amb;
    const chefe = await amb.pessoa('chefe');
    const fica = [];
    for (const nome of ['fica1', 'fica2', 'fica3', 'fica4']) fica.push(await amb.pessoa(nome));
    const posts = (await db.all("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) SELECT ?, 'https://dev.to/x/' || i, 'Post ' || i, 'devto', 1 FROM generate_series(1, 80) i RETURNING id", [fica[0].id])).map((p) => p.id);
    const travamentos = anotarTravamentos(db);
    for (let r = 0; r < RODADAS; r += 1) {
      const saem = [];
      for (let i = 0; i < JUNTAS; i += 1) saem.push(await amb.pessoa(`sai${r}x${i}`));
      const ids = saem.map((p) => p.id);
      // Cada uma também tem dois posts, que as outras curtem e comentam.
      const delas = (await db.all("INSERT INTO posts (usuario_id, url, titulo, rede, criado_em) SELECT u, 'https://dev.to/y/' || u || '-' || i, 'Delas', 'devto', 1 FROM unnest(?::int[]) u, generate_series(1, 2) i RETURNING id", [ids])).map((p) => p.id);
      const daPessoa = async (id) => (emComum ? [...posts, ...delas] : (await db.all('SELECT id FROM posts WHERE usuario_id = ?', [id])).map((p) => p.id));
      // A ordem em que as linhas entram é a ordem em que o banco as apaga: diferente em cada pessoa.
      for (const id of ids) {
        const alvo = { id, posts: await daPessoa(id) };
        await db.run("INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) SELECT p, @id::int, 'Um comentário.', 1 FROM unnest(@posts::int[]) p ORDER BY (p::bigint * (@id::int * 7919 + 13)) % 1009", alvo);
        await db.run('INSERT INTO curtidas (post_id, usuario_id, ativa, criado_em) SELECT p, @id::int, p % 2, 1 FROM unnest(@posts::int[]) p ORDER BY (p::bigint * (@id::int * 104729 + 7)) % 997', alvo);
      }
      await ligar({ db, ids, delas });
      const exclusoes = saem.map((p) => p.del('/api/conta', { cru: SENHA }));
      const outras = enquanto({ fica, chefe, posts, r });
      assert.deepEqual((await Promise.all(exclusoes)).map((x) => x.status), ids.map(() => 204), `todas saem na primeira vez; travamentos: ${travamentos}`);
      for (const x of await Promise.all(outras)) assert.ok(x.status < 500, `${x.status} ${x.texto}`);
      await amb.avisos();
      const { n } = await db.get(
        `SELECT (SELECT COUNT(*) FROM comentarios WHERE usuario_id = ANY(@ids::int[])) + (SELECT COUNT(*) FROM curtidas WHERE usuario_id = ANY(@ids::int[]))
              + (SELECT COUNT(*) FROM seguidores WHERE seguidor_id = ANY(@ids::int[]) OR seguido_id = ANY(@ids::int[])) + (SELECT COUNT(*) FROM notificacoes WHERE usuario_id = ANY(@ids::int[]) OR (tipo = 'seguidor' AND ref_id = ANY(@ids::int[])))
              + (SELECT COUNT(*) FROM denuncias WHERE usuario_id = ANY(@ids::int[])) + (SELECT COUNT(*) FROM denuncias_comentarios WHERE usuario_id = ANY(@ids::int[]))
              + (SELECT COUNT(*) FROM denuncias_perfis WHERE usuario_id = ANY(@ids::int[]) OR (perfil_id = ANY(@ids::int[]) AND resolvida_em IS NULL)) AS n`,
        { ids },
      );
      assert.equal(n, 0, 'nada das contas fica');
    }
    assert.equal((await chefe.get('/api/rankings')).status, 200);
    assert.deepEqual(await diferencasDosResumos(db), { placarGeral: 0, placarSemana: 0, curtidas: 0, comentarios: 0, seguir: 0 });
    return travamentos;
  } finally {
    await amb.fechar();
  }
}

describe('contas excluídas ao mesmo tempo', { skip: POSTGRES_REAL ? false : 'precisa de um Postgres de verdade: npm run test:postgres' }, () => {
  test('comentaram e curtiram os mesmos posts: nenhuma trava a outra', async () => {
    assert.deepEqual(await excluirJuntas(async () => {}), []);
  });

  for (const [emComum, onde] of [[true, ''], [false, ', sem posts em comum']]) {
    test(`todas se seguem e têm o aviso disso no sino${onde}: nenhuma trava a outra`, async () => {
      assert.deepEqual(
        await excluirJuntas(async ({ db, ids }) => {
          await db.run('INSERT INTO seguidores (seguidor_id, seguido_id, criado_em) SELECT a, b, 1 FROM unnest(@ids::int[]) a, unnest(@ids::int[]) b WHERE a <> b ORDER BY (a * 31 + b * 17) % 23', { ids });
          await db.run("INSERT INTO notificacoes (usuario_id, tipo, ref_id, criado_em) SELECT b, 'seguidor', a, 1 FROM unnest(@ids::int[]) a, unnest(@ids::int[]) b WHERE a <> b", { ids });
        }, { emComum }),
        [],
      );
    });

    test(`todas denunciaram o perfil, os posts e os comentários umas das outras${onde}: nenhuma trava a outra`, async () => {
      assert.deepEqual(
        await excluirJuntas(async ({ db, ids, delas }) => {
          await db.run("INSERT INTO denuncias (post_id, usuario_id, motivo, criado_em) SELECT p.id, a, 'spam', 1 FROM unnest(@ids::int[]) a JOIN posts p ON p.id = ANY(@delas::int[]) AND p.usuario_id <> a ORDER BY (a * 31 + p.id * 17) % 23", { ids, delas });
          await db.run("INSERT INTO denuncias_perfis (perfil_id, usuario_id, motivo, criado_em) SELECT b, a, 'spam', 1 FROM unnest(@ids::int[]) a, unnest(@ids::int[]) b WHERE a <> b", { ids });
          await db.run("INSERT INTO denuncias_comentarios (comentario_id, usuario_id, motivo, criado_em) SELECT c.id, a, 'spam', 1 FROM unnest(@ids::int[]) a JOIN (SELECT MIN(id) AS id, usuario_id FROM comentarios WHERE usuario_id = ANY(@ids::int[]) GROUP BY 2) c ON c.usuario_id <> a", { ids });
        }, { emComum }),
        [],
      );
    });
  }

  test('com gente curtindo, comentando, descurtindo e a moderação removendo os mesmos posts: ninguém recebe erro', async () => {
    const travamentos = await excluirJuntas(
      async () => {},
      { enquanto: ({ fica, chefe, posts, r }) => [
        ...fica.slice(1).flatMap((p, i) => posts.slice(r * 5, r * 5 + 5).flatMap((id, k) => [
          p.post(`/api/posts/${id}/curtida`),
          ...(k === i ? [p.post(`/api/posts/${id}/comentarios`, { texto: `Um comentário com mais de vinte letras, ${r}.` })] : []),
          p.del(`/api/posts/${id}/curtida`),
        ])),
        chefe.del(`/api/posts/${posts[70 + r]}`),
      ] },
    );
    assert.deepEqual(travamentos, []);
  });
});

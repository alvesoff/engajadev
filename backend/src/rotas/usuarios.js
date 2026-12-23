import { Router } from 'express';
import { erro } from '../erros.js';
import { listarPosts } from './posts.js';
import { resumoCarteira } from '../carteira.js';
import { posicaoNoRanking, PERIODOS, TIPOS } from '../rankings.js';
import { listarSeguir, mudarSeguir, numerosDeSeguir, sigo } from '../seguir.js';
import { fotosDaPessoa } from '../fotos.js';
import { exigirLogin } from './auth.js';

/** Perfil público: um mini-portfólio com posts, pontos e posição nos rankings. Nunca mostra o e-mail. */
export async function perfilPublico(ctx, u, eu = 0) {
  const carteira = await resumoCarteira(ctx, u.id);
  const posicoes = {};
  for (const periodo of PERIODOS) {
    posicoes[periodo] = {};
    for (const tipo of TIPOS) posicoes[periodo][tipo] = await posicaoNoRanking(ctx, u.id, { periodo, tipo });
  }
  const n = await ctx.db.get(
    `SELECT p.posts, p.curtidas_recebidas, p.comentarios_recebidos,
         (SELECT COUNT(*) FROM curtidas WHERE usuario_id = @id AND ativa = 1) AS curtidas_feitas,
         (SELECT COUNT(*) FROM comentarios WHERE usuario_id = @id) AS comentarios_feitos
       FROM (SELECT COUNT(*) AS posts, COALESCE(SUM(n_curtidas), 0) AS curtidas_recebidas, COALESCE(SUM(n_comentarios), 0) AS comentarios_recebidos
             FROM posts WHERE usuario_id = @id AND removido_em IS NULL) p`,
    { id: u.id },
  );
  return {
    usuario: { id: u.id, nome: u.nome, usuario: u.usuario, bio: u.bio ?? '', criadoEm: u.criado_em, ...(await fotosDaPessoa(ctx.db, u.id)) },
    // total = tudo o que a pessoa já ganhou (resgatar prêmios não diminui o que aparece no perfil)
    pontos: { total: carteira.totalGanho, semana: carteira.semana, porPapel: carteira.porPapel },
    posicoes,
    numeros: {
      posts: n.posts,
      curtidasRecebidas: n.curtidas_recebidas,
      comentariosRecebidos: n.comentarios_recebidos,
      curtidasFeitas: n.curtidas_feitas,
      comentariosFeitos: n.comentarios_feitos,
      ...(await numerosDeSeguir(ctx.db, u.id)),
    },
    sigo: await sigo(ctx.db, eu, u.id),
    posts: await listarPosts(ctx, { eu, autorId: u.id, limite: 50 }),
  };
}

export function rotasUsuarios(ctx) {
  const r = Router();
  async function buscarPessoa(req) {
    const u = await ctx.db.get('SELECT * FROM usuarios WHERE lower(usuario) = lower(?) AND excluido_em IS NULL', [String(req.params.usuario).replace(/^@/, '')]);
    if (!u) throw erro(404, 'Pessoa não encontrada.');
    return u;
  }

  r.get('/:usuario', async (req, res) => {
    res.json(await perfilPublico(ctx, await buscarPessoa(req), req.usuario?.id ?? 0));
  });

  if (!ctx.seguirNoAr) return r;

  for (const lista of ['seguidores', 'seguindo']) {
    r.get(`/:usuario/${lista}`, async (req, res) => {
      const { antes, limite } = req.query;
      res.json(await listarSeguir(ctx, lista, await buscarPessoa(req), { eu: req.usuario?.id, antes, limite }));
    });
  }

  const mudar = (seguir) => async (req, res) => {
    const { resposta, avisar } = await mudarSeguir(ctx, req.usuario.id, await buscarPessoa(req), seguir);
    res.json(resposta);
    avisar();
  };
  r.post('/:usuario/seguir', exigirLogin, mudar(true));
  r.delete('/:usuario/seguir', exigirLogin, mudar(false));
  return r;
}

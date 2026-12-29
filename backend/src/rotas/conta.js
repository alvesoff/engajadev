import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { erro, naoConectado } from '../erros.js';
import { conferirSenha } from '../senha.js';
import { criarContadorJanela, criarLimitador } from '../limite.js';
import { transacao, travarPessoas, TRABALHO_LONGO } from '../db.js';
import { apagarResgates } from '../premios.js';
import { registrarFalhaDeEmail } from '../email.js';
import { emailContaExcluida } from '../emails.js';
import { esquecerEmailVisto } from '../admins.js';
import { apagarSeguir } from '../seguir.js';
import { apagarFoto } from '../fotos.js';
import { copiaDosDados } from '../copia-dos-dados.js';
import { exigirLogin, cookieDeSaida, tokenAtual } from './auth.js';

const MIN = 60_000;

/**
 * Apaga os dados pessoais de uma conta e a deixa "excluída". Roda dentro de uma transação, com a pessoa travada.
 *
 * Regras (docs/excluir-conta.md):
 * - a linha em `usuarios` fica, mas sem nada pessoal (nome, @usuário, e-mail, bio, senha, termos) e com `excluido_em`;
 * - o e-mail sai também de `admin_emails_vistos` (fica só um resumo, veja esquecerEmailVisto em admins.js);
 * - sessões, links de e-mail, a foto de perfil, concessão de admin, notificações recebidas, quem segue e quem é seguido, curtidas, comentários, denúncias feitas e o extrato de pontos são apagados;
 * - os posts saem do ar (como quando a própria pessoa remove), sem título nem descrição; o link continua bloqueado
 *   para ninguém ganhar pontos repostando o mesmo post;
 * - as denúncias abertas contra os posts e o perfil dela são fechadas, sem avisar quem denunciou;
 * - a prévia do link de cada post é apagada pelo banco, junto com a remoção do post (gatilho da migration 19);
 * - resgates pendentes são cancelados (o estoque volta) e todos os resgates somem junto com a carteira;
 * - os pontos que OUTRAS pessoas ganharam com curtidas, comentários ou posts dela continuam: foram ganhos de verdade.
 */
export async function excluirConta(ctx, usuario) {
  const agora = ctx.agora();
  return transacao(ctx.db, async (tx) => {
    await travarPessoas(tx, usuario.id);
    // A senha foi conferida antes da trava: se ela mudou nesse meio tempo (ou a conta já foi excluída), o pedido não vale.
    const atual = await tx.get('SELECT senha_hash, email FROM usuarios WHERE id = ? AND excluido_em IS NULL', [usuario.id]);
    if (atual?.senha_hash !== usuario.senha_hash) throw naoConectado();
    // O último admin não exclui a conta: o sistema ficaria sem admin até o operador recriar a conta e fazer Deploy.
    // Trava as concessões antes de contar, para dois admins excluindo juntos não passarem os dois.
    if (ctx.ehAdmin?.(usuario)) {
      // Quem trocou de e-mail saiu da lista e já não administra, mas a concessão só é apagada no próximo Deploy: não conta.
      const admins = await tx.all('SELECT u.id, u.email FROM admins_concedidos a JOIN usuarios u ON u.id = a.usuario_id WHERE u.excluido_em IS NULL FOR UPDATE OF a');
      if (!admins.some((a) => a.id !== usuario.id && ctx.ehAdmin(a))) {
        throw erro(409, 'Você é a única pessoa admin. Se excluir a conta, o sistema fica sem admin. Dê o acesso a outra pessoa (ADMIN_EMAILS, na Render) antes de excluir.');
      }
    }
    const id = usuario.id;
    // Prêmios pendentes não vão ser entregues a ninguém: o estoque volta.
    await apagarResgates(tx, [id]);
    // Pontos: some do livro-razão (e, pelo gatilho, do Top Geral). Antes de apagar, fecha as denúncias dos posts dela.
    await tx.run(
      `UPDATE denuncias SET resolvida_em = ?, resolvida_por = NULL, resultado = 'removido'
        WHERE resolvida_em IS NULL AND post_id IN (SELECT id FROM posts WHERE usuario_id = ?)`,
      [agora, id],
    );
    await tx.run('DELETE FROM lancamentos WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM posts_removidos WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM placar_geral WHERE usuario_id = ?', [id]);
    // Apagar curtida e comentário mexe no contador do post. Todos os posts são travados antes, do menor id para o maior: duas contas
    // que curtiram ou comentaram os mesmos posts, saindo juntas, esperam a vez em vez de travarem uma à outra. A lista não muda no
    // meio, porque a pessoa já está travada. Depois dos pontos, que podem demorar: quem curte estes posts espera menos.
    await tx.all(
      `SELECT id FROM posts WHERE id = ANY(ARRAY(
         SELECT id FROM posts WHERE usuario_id = @id
         UNION SELECT post_id FROM curtidas WHERE usuario_id = @id
         UNION SELECT post_id FROM comentarios WHERE usuario_id = @id
       )) ORDER BY id FOR NO KEY UPDATE`,
      { id },
    );
    await tx.run('DELETE FROM curtidas WHERE usuario_id = ?', [id]);
    // Primeiro saem os comentários, depois fecham as denúncias deles: a que entrou no meio também é achada.
    const { rows: apagados } = await tx.run('DELETE FROM comentarios WHERE usuario_id = ? RETURNING id', [id]);
    await tx.run(
      `UPDATE denuncias_comentarios SET resolvida_em = ?, resolvida_por = NULL, resultado = 'removido'
        WHERE resolvida_em IS NULL AND comentario_id = ANY(?::int[])`,
      [agora, apagados.map((c) => c.id)],
    );
    await tx.run('DELETE FROM comentarios_apagados WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM denuncias WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM denuncias_comentarios WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM denuncias_perfis WHERE usuario_id = ?', [id]);
    await tx.run(
      `UPDATE denuncias_perfis SET resolvida_em = ?, resolvida_por = NULL, resultado = 'removido'
        WHERE resolvida_em IS NULL AND perfil_id = ?`,
      [agora, id],
    );
    // As que ela recebeu. Nas dos outros ela some sozinha: a notificação não guarda quem agiu (src/notificacoes.js).
    await tx.run('DELETE FROM notificacoes WHERE usuario_id = ?', [id]);
    await apagarSeguir(tx, id);
    await apagarFoto(tx, id);
    await tx.run(
      `UPDATE posts SET titulo = 'Post removido', descricao = '', removido_em = COALESCE(removido_em, ?),
              removido_motivo = COALESCE(removido_motivo, 'autor'), removido_por = NULL
        WHERE usuario_id = ?`,
      [agora, id],
    );
    await tx.run('DELETE FROM tokens_conta WHERE usuario_id = ?', [id]);
    await tx.run('DELETE FROM admins_concedidos WHERE usuario_id = ?', [id]);
    await esquecerEmailVisto(tx, atual.email, ctx.chaveDosResumos);
    await tx.run('DELETE FROM sessoes WHERE usuario_id = ?', [id]);
    await tx.run(
      `UPDATE usuarios SET nome = 'Conta excluída', usuario = ?, email = ?, bio = '', senha_hash = '!',
              termos_versao = NULL, termos_aceitos_em = NULL, excluido_em = ?
        WHERE id = ?`,
      // Nomes que ninguém consegue cadastrar antes: o cadastro recusa hífen no @usuário, e o e-mail tem uma parte sorteada.
      [`excluida-${id}`, `excluida-${id}-${randomUUID()}@excluida.invalid`, agora, id],
    );
  }, TRABALHO_LONGO);
}

const minutosDe = (segundos) => {
  const n = Math.ceil(segundos / 60);
  return `${n} ${n === 1 ? 'minuto' : 'minutos'}`;
};

/**
 * DELETE /api/conta: a pessoa exclui a própria conta. POST /api/conta/copia: ela baixa uma cópia dos próprios dados.
 * As duas pedem a senha e dividem o mesmo limite de erros.
 */
export function rotasConta(ctx, { tentativas = 5, janelaMs = 15 * MIN, copiasPorDia = 3 } = {}) {
  const r = Router();
  // Errar a senha muitas vezes bloqueia (quem pegou um aparelho conectado não fica chutando a senha).
  const limite = criarLimitador({ maximo: tentativas, janelaMs, agora: ctx.agora });
  // A cópia lê tudo o que é da pessoa: poucas por dia bastam para quem precisa e não deixam ninguém pesar no servidor.
  const copias = criarContadorJanela({ janelaMs: 24 * 60 * MIN, agora: ctx.agora });

  async function pedirSenha(req, res, paraQue) {
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!senha) throw erro(400, `Informe sua senha para ${paraQue}.`, { campo: 'senha' });
    const chave = `senha:${req.usuario.id}`;
    // Conta a tentativa antes do hash da senha (pedidos juntos não passam do limite).
    const espera = limite.tentar(chave);
    if (espera > 0) {
      res.setHeader('Retry-After', String(espera));
      throw erro(429, `Muitas tentativas com a senha errada. Espere ${minutosDe(espera)} e tente de novo.`, { esperarSegundos: espera });
    }
    if (senha.length > 128 || !(await conferirSenha(senha, req.usuario.senha_hash))) {
      throw erro(400, 'A senha está errada.', { campo: 'senha' });
    }
    limite.limpar(chave);
  }

  r.delete('/', exigirLogin, async (req, res) => {
    await pedirSenha(req, res, 'excluir a conta');
    const { nome, usuario, email } = req.usuario;
    await excluirConta(ctx, req.usuario);
    ctx.cache.limpar();
    ctx.previas.limpar();
    res.setHeader('Set-Cookie', cookieDeSaida());
    res.status(204).end();
    // Avisa o e-mail antigo depois da resposta (quem tomou a conta não apaga o aviso).
    setImmediate(() =>
      ctx.email
        .enviar(emailContaExcluida({ para: email, nome, usuario, siteUrl: ctx.siteUrl, contato: ctx.contato }))
        .catch((e) => registrarFalhaDeEmail('avisar a exclusão da conta', e)),
    );
  });

  // POST, e não GET: a senha vai no corpo (nunca no endereço) e o pedido passa pela proteção contra outros sites.
  r.post('/copia', exigirLogin, async (req, res) => {
    await pedirSenha(req, res, 'baixar a cópia');
    const vaga = copias.reservar(req.usuario.id, copiasPorDia);
    if (vaga.esperaSegundos) {
      const horas = Math.ceil(vaga.esperaSegundos / 3600);
      res.setHeader('Retry-After', String(vaga.esperaSegundos));
      throw erro(429, `Você já baixou ${copiasPorDia} cópias nas últimas 24 horas. Espere ${horas} ${horas === 1 ? 'hora' : 'horas'} para baixar outra.`, {
        esperarSegundos: vaga.esperaSegundos,
      });
    }
    let copia;
    try {
      copia = await copiaDosDados(ctx, req.usuario, tokenAtual(req));
    } catch (e) {
      vaga.desfazer(); // o servidor falhou, não a pessoa: o pedido não conta
      throw e;
    }
    res.attachment(`engajadev-meus-dados-${copia.sobre.geradaEm.slice(0, 10)}.json`); // também põe o Content-Type
    res.set('Cache-Control', 'no-store, private');
    res.send(`${JSON.stringify(copia, null, 2)}\n`);
  });

  return r;
}

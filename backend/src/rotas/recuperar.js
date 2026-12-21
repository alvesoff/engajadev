/**
 * Recuperar a senha por e-mail.
 * 1. POST /esqueci-senha { email }: se houver conta, manda um link com um token de uso único, válido por 1 hora.
 *    A resposta é sempre a mesma e sai na hora (o envio vem depois), para não revelar quem tem conta.
 * 2. POST /redefinir-senha { token, senhaNova }: troca a senha e encerra a conta em todos os aparelhos.
 * No banco fica só o sha256 do token: quem ler o banco não consegue usar o link.
 */
import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { erro } from '../erros.js';
import { gerarHash } from '../senha.js';
import { criarContadorJanela } from '../limite.js';
import { transacao } from '../db.js';
import { mensagemComLink } from '../email.js';
import { validarSenhaNova } from './auth.js';

const HORA = 3_600_000;
export const VALIDADE_LINK_MS = HORA;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RESPOSTA_ESQUECI = 'Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Confira também o spam.';
const LINK_INVALIDO = 'Este link não vale mais: ele já foi usado ou passou de 1 hora. Peça um novo.';

/**
 * @param {object} ctx { db, agora, email (transporte), siteUrl }
 * @param {object} [limites] { porEmailHora, porIpHora }
 */
export function rotasRecuperar(ctx, { porEmailHora = 3, porIpHora = 20 } = {}) {
  const r = Router();
  const porEmail = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });
  const porIp = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });

  async function enviarLink(email) {
    const u = await ctx.db.get('SELECT id, nome, email FROM usuarios WHERE lower(email) = ?', [email]);
    if (!u) return;
    const token = randomBytes(32).toString('base64url');
    const agora = ctx.agora();
    await transacao(ctx.db, async (tx) => {
      // Só o link mais novo vale.
      await tx.run("UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND tipo = 'senha' AND usado_em IS NULL", [agora, u.id]);
      await tx.run("INSERT INTO tokens_conta (token_hash, usuario_id, tipo, criado_em, expira_em) VALUES (?, ?, 'senha', ?, ?)", [
        hashToken(token),
        u.id,
        agora,
        agora + VALIDADE_LINK_MS,
      ]);
    });
    const link = `${ctx.siteUrl}/redefinir-senha?token=${token}`;
    await ctx.email.enviar(
      mensagemComLink({
        para: u.email,
        assunto: 'Crie uma senha nova no EngajaDev',
        saudacao: `Oi, ${u.nome}!`,
        paragrafos: ['Alguém pediu para criar uma senha nova para a sua conta no EngajaDev. Se foi você, use o botão abaixo. O link vale por 1 hora e funciona uma vez só.'],
        rotuloLink: 'Criar senha nova',
        link,
        rodape: 'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
      }),
    );
  }

  r.post('/esqueci-senha', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) throw erro(400, 'Informe seu e-mail.', { campo: 'email' });
    if (email.length > 254 || !EMAIL_OK.test(email)) throw erro(400, 'Este e-mail não parece válido. Confira se digitou certo.', { campo: 'email' });

    const ip = porIp.reservar(req.ip, porIpHora);
    if (ip.esperaSegundos) {
      res.setHeader('Retry-After', String(ip.esperaSegundos));
      const minutos = Math.ceil(ip.esperaSegundos / 60);
      throw erro(429, `Muitos pedidos a partir desta rede. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: ip.esperaSegundos,
      });
    }
    // Passou do limite do e-mail: a resposta é a mesma, mas nada é enviado (ninguém usa o site para lotar a caixa de alguém).
    const vaga = porEmail.reservar(email, porEmailHora);
    if (!vaga.esperaSegundos) {
      setImmediate(() => enviarLink(email).catch((e) => console.error(`[e-mail] não deu para enviar o link de senha nova: ${e.message}`)));
    }
    res.json({ ok: true, mensagem: RESPOSTA_ESQUECI });
  });

  r.post('/redefinir-senha', async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const nova = typeof req.body?.senhaNova === 'string' ? req.body.senhaNova : '';
    if (!token || token.length > 200) throw erro(400, LINK_INVALIDO, { campo: 'token' });
    validarSenhaNova(nova, 'senhaNova');
    const hash = await gerarHash(nova);
    const agora = ctx.agora();
    await transacao(ctx.db, async (tx) => {
      // Marca o token como usado na mesma instrução que confere: dois envios juntos não usam o mesmo link.
      const t = await tx.get(
        `UPDATE tokens_conta SET usado_em = ? WHERE token_hash = ? AND tipo = 'senha' AND usado_em IS NULL AND expira_em > ?
         RETURNING usuario_id`,
        [agora, hashToken(token), agora],
      );
      if (!t) throw erro(400, LINK_INVALIDO, { campo: 'token' });
      await tx.run('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [hash, t.usuario_id]);
      // Quem pediu a senha nova pode ter perdido o aparelho: sai de todos.
      await tx.run('DELETE FROM sessoes WHERE usuario_id = ?', [t.usuario_id]);
    });
    res.json({ ok: true, mensagem: 'Senha nova criada. Entre com ela.' });
  });

  return r;
}

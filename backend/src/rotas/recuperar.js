/**
 * Recuperar a senha por e-mail.
 * 1. POST /esqueci-senha { email }: se houver conta, manda um link com um token de uso único, válido por 1 hora.
 *    A resposta é sempre a mesma e sai na hora (o envio vem depois), para não revelar quem tem conta.
 * 2. POST /redefinir-senha { token, senhaNova }: troca a senha e encerra a conta em todos os aparelhos.
 *    Repetir o mesmo pedido (a resposta se perdeu) diz que deu certo, sem mexer em nada.
 * No banco fica só o sha256 do token: quem ler o banco não consegue usar o link.
 * O token vai no #fragmento do link (/redefinir-senha#token=...): o navegador não manda o fragmento ao servidor,
 * então ele não aparece nos logs da hospedagem do site.
 */
import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { erro } from '../erros.js';
import { conferirSenha, gerarHash } from '../senha.js';
import { criarContadorJanela, redeDoIp } from '../limite.js';
import { transacao, travarPessoas } from '../db.js';
import { registrarFalhaDeEmail } from '../email.js';
import { emailSenhaNova } from '../emails.js';
import { validarSenhaNova } from './auth.js';

const HORA = 3_600_000;
export const VALIDADE_LINK_MS = HORA;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RESPOSTA_ESQUECI = 'Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Confira também o spam.';
const LINK_INVALIDO = 'Este link não vale mais: ele já foi usado ou passou de 1 hora. Peça um novo.';
/** Tokens usados ou vencidos ficam guardados por este tempo e depois são apagados. */
const GUARDAR_TOKENS_MS = 7 * 24 * HORA;
/** Quantas vezes o link já usado ainda responde, certo ou errado. Poucas: ele não pode servir para adivinhar a senha. */
const REPETICOES = 5;

/** Apaga os links que já venceram há mais de uma semana (a tabela não cresce sem fim). */
export const limparTokensVelhos = (db, agora) => db.run('DELETE FROM tokens_conta WHERE expira_em < ?', [agora - GUARDAR_TOKENS_MS]);

/**
 * Trava a dona do link antes de usá-lo. Quem derruba os links (trocar a senha, sair dos outros aparelhos, link novo) trava
 * a pessoa e depois mexe nos links; usar o link na ordem contrária faria um esperar pelo outro.
 */
export async function travarDonoDoLink(tx, tokenHash) {
  const t = await tx.get('SELECT usuario_id FROM tokens_conta WHERE token_hash = ?', [tokenHash]);
  if (t) await travarPessoas(tx, t.usuario_id);
}

/** Muito pedido de uma rede: 429 com Retry-After. */
function barrarRede(res, esperaSegundos) {
  res.setHeader('Retry-After', String(esperaSegundos));
  const minutos = Math.ceil(esperaSegundos / 60);
  return erro(429, `Muitos pedidos a partir desta rede. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
    esperarSegundos: esperaSegundos,
  });
}

/**
 * @param {object} ctx { db, agora, email (transporte), siteUrl }
 * @param {object} [limites] { porEmailHora, porIpHora }
 */
export function rotasRecuperar(ctx, { porEmailHora = 3, porIpHora = 20 } = {}) {
  const r = Router();
  // Links mandados a um endereço por hora. A troca de e-mail (auth.js) usa a mesma conta: para quem recebe, é a mesma caixa.
  const porEmail = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });
  ctx.reservarLinkPara = (email) => porEmail.reservar(email, porEmailHora);
  const porIp = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });
  const redefinirPorIp = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });

  async function enviarLink(email) {
    const u = await ctx.db.get('SELECT id, nome, email FROM usuarios WHERE lower(email) = ? AND excluido_em IS NULL', [email]);
    if (!u) return;
    const token = randomBytes(32).toString('base64url');
    const agora = ctx.agora();
    await limparTokensVelhos(ctx.db, agora);
    const gravado = await transacao(ctx.db, async (tx) => {
      // Pessoa travada: dois pedidos ao mesmo tempo não deixam dois links valendo. Só o mais novo vale.
      await travarPessoas(tx, u.id);
      // A conta pode ter sido excluída, ou trocado de e-mail, enquanto o pedido andava.
      if (!(await tx.get('SELECT 1 FROM usuarios WHERE id = ? AND lower(email) = ? AND excluido_em IS NULL', [u.id, email]))) return false;
      await tx.run("UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND tipo = 'senha' AND usado_em IS NULL", [agora, u.id]);
      await tx.run("INSERT INTO tokens_conta (token_hash, usuario_id, tipo, criado_em, expira_em) VALUES (?, ?, 'senha', ?, ?)", [
        hashToken(token),
        u.id,
        agora,
        agora + VALIDADE_LINK_MS,
      ]);
      return true;
    });
    if (!gravado) return;
    await ctx.email.enviar(emailSenhaNova({ para: u.email, nome: u.nome, siteUrl: ctx.siteUrl, token }));
  }

  r.post('/esqueci-senha', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) throw erro(400, 'Informe seu e-mail.', { campo: 'email' });
    if (email.length > 254 || !EMAIL_OK.test(email)) throw erro(400, 'Este e-mail não parece válido. Confira se digitou certo.', { campo: 'email' });

    const ip = porIp.reservar(redeDoIp(req.ip), porIpHora);
    if (ip.esperaSegundos) throw barrarRede(res, ip.esperaSegundos);
    // Passou do limite do e-mail: a resposta é a mesma, mas nada é enviado (ninguém usa o site para lotar a caixa de alguém).
    const vaga = ctx.reservarLinkPara(email);
    if (!vaga.esperaSegundos) {
      setImmediate(() => enviarLink(email).catch((e) => registrarFalhaDeEmail('enviar o link de senha nova', e)));
    }
    res.json({ ok: true, mensagem: RESPOSTA_ESQUECI });
  });

  /**
   * O link já foi usado e a senha enviada é a que vale na conta: é o mesmo pedido outra vez, porque a resposta se perdeu.
   * Só dentro do prazo do link. Um link usado com outra senha continua recusado, e um derrubado sem uso (por outro mais novo,
   * ou pela troca na conta) também. Fica na memória: se o servidor reinicia, o link usado volta a ser só recusado.
   */
  const usados = new Map(); // hash do link que trocou a senha -> { em, vezes }
  function lembrarUso(link, em) {
    for (const [outro, uso] of usados) if (em - uso.em > VALIDADE_LINK_MS) usados.delete(outro);
    usados.set(link, { em, vezes: 0 });
  }
  async function jaCriouEsta(token, nova) {
    const uso = usados.get(hashToken(token));
    if (!uso || uso.vezes >= REPETICOES) return false;
    uso.vezes += 1;
    const t = await ctx.db.get(
      `SELECT u.senha_hash FROM tokens_conta t JOIN usuarios u ON u.id = t.usuario_id
       WHERE t.token_hash = ? AND t.tipo = 'senha' AND t.usado_em IS NOT NULL AND t.expira_em > ?`,
      [hashToken(token), ctx.agora()],
    );
    return Boolean(t) && conferirSenha(nova, t.senha_hash);
  }
  const SENHA_CRIADA = { ok: true, mensagem: 'Senha nova criada. Entre com ela.' };

  r.post('/redefinir-senha', async (req, res) => {
    // Limite por rede: cada tentativa calcula o hash da senha nova, que é caro de propósito.
    const ip = redefinirPorIp.reservar(redeDoIp(req.ip), porIpHora);
    if (ip.esperaSegundos) throw barrarRede(res, ip.esperaSegundos);
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const nova = typeof req.body?.senhaNova === 'string' ? req.body.senhaNova : '';
    if (!token || token.length > 200) throw erro(400, LINK_INVALIDO, { campo: 'token' });
    validarSenhaNova(nova, 'senhaNova');
    // Confere o link antes do hash: link inventado não gasta o servidor.
    const valido = await ctx.db.get("SELECT 1 FROM tokens_conta WHERE token_hash = ? AND tipo = 'senha' AND usado_em IS NULL AND expira_em > ?", [
      hashToken(token),
      ctx.agora(),
    ]);
    if (!valido) {
      if (await jaCriouEsta(token, nova)) return res.json(SENHA_CRIADA);
      throw erro(400, LINK_INVALIDO, { campo: 'token' });
    }
    const hash = await gerarHash(nova);
    const agora = ctx.agora();
    const dona = await transacao(ctx.db, async (tx) => {
      await travarDonoDoLink(tx, hashToken(token));
      // Marca o token como usado na mesma instrução que confere: dois envios juntos não usam o mesmo link.
      const t = await tx.get(
        `UPDATE tokens_conta SET usado_em = ? WHERE token_hash = ? AND tipo = 'senha' AND usado_em IS NULL AND expira_em > ?
         RETURNING usuario_id`,
        [agora, hashToken(token), agora],
      );
      if (!t) return null;
      lembrarUso(hashToken(token), agora);
      const dona = await tx.get('UPDATE usuarios SET senha_hash = ? WHERE id = ? RETURNING email', [hash, t.usuario_id]);
      // Quem pediu a senha nova pode ter perdido o aparelho: sai de todos.
      await tx.run('DELETE FROM sessoes WHERE usuario_id = ?', [t.usuario_id]);
      // E um pedido de troca de e-mail feito por quem tomou a conta deixa de valer.
      await tx.run('UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL', [agora, t.usuario_id]);
      return dona;
    });
    // Outro envio usou o link enquanto este calculava o hash.
    if (!dona && !(await jaCriouEsta(token, nova))) throw erro(400, LINK_INVALIDO, { campo: 'token' });
    // Só aqui, com o link conferido e a troca gravada: quem errou a senha até bloquear entra já com a nova.
    if (dona) ctx.liberarEntrada?.(dona.email);
    res.json(SENHA_CRIADA);
  });

  return r;
}

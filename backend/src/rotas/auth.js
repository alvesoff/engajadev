import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { erro, naoConectado } from '../erros.js';
import { conferirSenha, conferirSenhaFalsa, gerarHash } from '../senha.js';
import { criarLimitador, criarContadorJanela, redeDoIp } from '../limite.js';
import { emailDeConta } from '../ambiente.js';
import { TERMOS_VERSAO, aceiteDosTermos } from '../termos.js';
import { limparNome, temLink } from '../nome.js';
import { transacao, travarPessoas } from '../db.js';
import { fotosDaPessoa } from '../fotos.js';
import { registrarFalhaDeEmail } from '../email.js';
import { emailConfirmarEmailNovo, emailAvisoTrocaPedida, emailAvisoEmailMudou } from '../emails.js';
// recuperar.js também importa daqui; as duas só se usam dentro das rotas, então a ordem de carga não importa.
import { limparTokensVelhos, travarDonoDoLink } from './recuperar.js';

const PRODUCAO = () => process.env.NODE_ENV === 'production';
export const COOKIE_ANTIGO = 'engajadev_sessao';
/**
 * Em produção o cookie leva o prefixo __Host-: o navegador só o aceita com Secure, Path=/ e sem Domain,
 * e nenhum subdomínio consegue plantar um cookie com esse nome.
 */
export const nomeDoCookie = () => (PRODUCAO() ? `__Host-${COOKIE_ANTIGO}` : COOKIE_ANTIGO);
const SESSAO_DIAS = 30;
const MIN = 60_000;
const ESPERA_FILA_S = 5;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const HORA = 60 * MIN;
/** Quanto tempo vale o link de confirmação do e-mail novo. */
export const VALIDADE_EMAIL_NOVO_MS = 24 * HORA;
const LINK_EMAIL_INVALIDO = 'Este link não vale mais: ele já foi usado, foi trocado por um mais novo ou passou de 24 horas. Peça a troca de novo.';

/**
 * Nomes que todo objeto do JavaScript já tem (constructor, __proto__, toString...), em minúsculas. Como @usuário, um deles
 * confunde quem guarda dados por @. Só o cadastro recusa: quem já tem conta continua entrando.
 */
const RESERVADOS = new Set(Object.getOwnPropertyNames(Object.prototype).map((n) => n.toLowerCase()));

/** Confere o formato de um e-mail novo (já sem espaços e em minúsculas). Entrar e recuperar a senha não passam por aqui: conta antiga vale com o e-mail que tem. */
function validarEmail(email, campo) {
  if (!email) throw erro(400, 'Informe seu e-mail.', { campo });
  if (email.length > 254 || !emailDeConta(email)) {
    throw erro(400, 'Este e-mail não parece válido. Confira se digitou certo.', { campo });
  }
}

function lerCookie(req, nome) {
  const cab = req.headers.cookie ?? '';
  for (const parte of cab.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) {
      try {
        return decodeURIComponent(v.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const tokenDoCookie = (req) => lerCookie(req, nomeDoCookie()) ?? lerCookie(req, COOKIE_ANTIGO);
/** Como a sessão deste pedido está guardada em `sessoes.token_hash`. */
export const tokenAtual = (req) => hashToken(tokenDoCookie(req) ?? '');

/** O que pode sair do servidor sobre um usuário. Nunca inclui a senha. */
export const usuarioPublico = (u) => ({
  id: u.id,
  nome: u.nome,
  usuario: u.usuario,
  email: u.email,
  bio: u.bio ?? '',
  criadoEm: u.criado_em,
});

export const BIO_MAX = 160;

/** Confere o nome (no cadastro e no perfil) e o devolve como vai aparecer. */
function validarNome(corpo) {
  const nome = limparNome(texto(corpo?.nome));
  if (!nome) throw erro(400, 'Informe seu nome.', { campo: 'nome' });
  if (nome.length < 2 || nome.length > 60) throw erro(400, 'O nome deve ter de 2 a 60 caracteres.', { campo: 'nome' });
  if (temLink(nome)) throw erro(400, 'O nome não pode ter um link.', { campo: 'nome' });
  return nome;
}

/** Confere nome e bio do perfil. A bio vira uma linha só (sem quebras nem espaços repetidos). */
function validarPerfil(corpo) {
  const nome = validarNome(corpo);
  const bio = texto(corpo?.bio).replace(/\s+/g, ' ');
  if (bio.length > BIO_MAX) throw erro(400, `A bio pode ter até ${BIO_MAX} caracteres.`, { campo: 'bio' });
  return { nome, bio };
}

/**
 * A sessão válida deste pedido, ou undefined: o cookie aponta para uma que não venceu, de conta que não foi excluída.
 * Traz as `colunas` pedidas; `juntar` (com seus `valores`) põe outra tabela na mesma ida ao banco. Sem cookie, nem vai a ele.
 */
export async function lerSessao(ctx, req, { colunas = 'u.*', juntar = '', valores = [] } = {}) {
  // Quem entrou antes do prefixo __Host- continua conectada (o cookie antigo também vale, e some ao sair).
  const token = tokenDoCookie(req);
  if (!token) return undefined;
  return ctx.db.get(
    `SELECT ${colunas} FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id ${juntar}
     WHERE s.token_hash = ? AND s.expira_em > ? AND u.excluido_em IS NULL`,
    [...valores, hashToken(token), ctx.agora()],
  );
}

/** Middleware: coloca req.usuario quando o cookie aponta para uma sessão válida. */
export function carregarSessao(ctx) {
  return async (req, _res, next) => {
    req.usuario = (await lerSessao(ctx, req)) ?? null;
    next();
  };
}

export function exigirLogin(req, _res, next) {
  if (!req.usuario) return next(naoConectado());
  next(deOutraConta(req));
}

/**
 * O site diz, em X-Conta, de qual conta é a tela que mandou o pedido. Se nesse meio-tempo outra aba entrou com outra conta,
 * a sessão já é dela: o pedido é recusado, em vez de valer no nome de quem não o fez. Sem o cabeçalho, nada muda.
 */
function deOutraConta(req) {
  const conta = req.get('x-conta');
  if (conta === undefined || conta === String(req.usuario.id)) return undefined;
  return erro(409, 'Você entrou com outra conta neste navegador. Atualize a página para continuar.', { outraConta: true });
}

/**
 * Middleware das rotas de quem administra: sem sessão, 401; com sessão de quem não é admin, 403.
 * Confere em todo pedido (ctx.ehAdmin: concessão no banco e e-mail em ADMIN_EMAILS); o que a tela mostra não conta.
 */
export const exigirAdmin = (ctx, mensagem) => [
  exigirLogin,
  (req, _res, next) => next(ctx.ehAdmin(req.usuario) ? undefined : erro(403, mensagem)),
];

/** Cabeçalhos Set-Cookie que apagam a sessão (o nome novo e, se for outro, o antigo). */
export const cookieDeSaida = () => (nomeDoCookie() === COOKIE_ANTIGO ? [cookie('', 0)] : [cookie('', 0), cookie('', 0, COOKIE_ANTIGO)]);

function cookie(valor, maxAge, nome = nomeDoCookie()) {
  const seguro = PRODUCAO() ? '; Secure' : '';
  return `${nome}=${valor}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${seguro}`;
}

/**
 * Sessão nova no lugar da que este navegador tinha, da mesma conta ou de outra: o cookie dela é trocado e ninguém mais
 * sairia dela. As dos outros aparelhos continuam.
 */
async function trocarSessao(tx, agora, usuarioId, req) {
  await tx.run('DELETE FROM sessoes WHERE token_hash = ?', [tokenAtual(req)]);
  return criarSessao(tx, agora, usuarioId);
}

/** Grava uma sessão nova e devolve o Set-Cookie dela (posto na resposta só depois de a transação dar certo). */
async function criarSessao(db, agora, usuarioId) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = SESSAO_DIAS * 86400;
  await db.run('INSERT INTO sessoes (token_hash, usuario_id, criado_em, expira_em) VALUES (?, ?, ?, ?)', [
    hashToken(token),
    usuarioId,
    agora,
    agora + maxAge * 1000,
  ]);
  return cookie(token, maxAge);
}
const limparSessoesVencidas = (ctx) => ctx.db.run('DELETE FROM sessoes WHERE expira_em <= ?', [ctx.agora()]);

/** Confere os campos do cadastro. Lança erro 400 com o campo e a mensagem. */
function validarCadastro(corpo) {
  const nome = validarNome(corpo);
  const usuario = texto(corpo?.usuario).replace(/^@/, '');
  const email = texto(corpo?.email).toLowerCase();
  const senha = typeof corpo?.senha === 'string' ? corpo.senha : '';

  if (!usuario) throw erro(400, 'Escolha um @usuário.', { campo: 'usuario' });
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(usuario)) {
    throw erro(400, 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.', { campo: 'usuario' });
  }
  validarEmail(email, 'email');
  validarSenhaNova(senha, 'senha');
  if (corpo?.aceitouTermos !== true) {
    throw erro(400, 'Para criar a conta, aceite os Termos de uso e a Política de privacidade.', { campo: 'termos' });
  }

  return { nome, usuario, email, senha };
}

/** Regras da senha (no cadastro e na troca de senha). */
export function validarSenhaNova(senha, campo) {
  if (!senha) throw erro(400, 'Crie uma senha.', { campo });
  if (senha.length < 8) throw erro(400, 'A senha precisa ter pelo menos 8 caracteres.', { campo });
  if (senha.length > 128) throw erro(400, 'A senha pode ter no máximo 128 caracteres.', { campo });
}

/**
 * Rotas de conta: cadastro, entrar, sair e "quem sou eu".
 * @param {object} ctx { db, agora }
 * @param {object} limites { porEmail (por rede), porEmailTotal (somando as redes), porIp, janelaMs }
 */
export function rotasAuth(ctx, { porEmail = 5, porEmailTotal = 50, porIp = 50, janelaMs = 15 * MIN, trocasDeEmailHora = 5, confirmacoesPorIpHora = 20, conflitosDeCadastroPorIpHora = 20 } = {}) {
  const r = Router();
  /** O e-mail novo que espera confirmação (o pedido mais novo ainda válido), ou null. */
  const emailPendente = async (id) =>
    (
      await ctx.db.get(
        `SELECT email_novo FROM tokens_conta WHERE usuario_id = ? AND tipo = 'email' AND usado_em IS NULL AND expira_em > ?
         ORDER BY criado_em DESC LIMIT 1`,
        [id, ctx.agora()],
      )
    )?.email_novo ?? null;
  // O que a própria pessoa vê sobre si: os dados públicos, o e-mail, se ela administra e o e-mail novo à espera de confirmação.
  const eu = async (u) => ({
    ...usuarioPublico(u),
    ...(await fotosDaPessoa(ctx.db, u.id)),
    admin: Boolean(ctx.ehAdmin?.(u)),
    termos: aceiteDosTermos(u),
    emailPendente: await emailPendente(u.id),
  });
  // Os erros com um e-mail contam por rede: quem erra de outro lugar não impede a dona da conta de entrar. Somando todas as
  // redes há um teto, bem mais alto, para que trocar de rede não dê tentativas sem fim.
  const limiteEmail = criarLimitador({ maximo: porEmail, janelaMs, agora: ctx.agora });
  const limiteEmailTotal = criarLimitador({ maximo: porEmailTotal, janelaMs, agora: ctx.agora });
  const chaveNaRede = (rede, email) => `${rede}|${email}`; // o endereço de uma rede nunca tem "|"
  // Quem criou a senha nova pelo link do e-mail (recuperar.js) provou que a conta é dela: as tentativas erradas com aquele
  // e-mail deixam de contar, em todas as redes. O limite de cada rede continua.
  ctx.liberarEntrada = (email) => {
    const dela = email.toLowerCase();
    limiteEmail.limparOnde((chave) => chave.slice(chave.indexOf('|') + 1) === dela);
    limiteEmailTotal.limpar(dela);
  };
  const limiteIp = criarLimitador({ maximo: porIp, janelaMs, agora: ctx.agora });
  // Tentativas desta rede que ainda estão conferindo a senha: contam no limite, mas ainda não são erros.
  const entrandoPorIp = new Map();

  // Contas criadas por IP na última hora (anti-gaming: contas falsas em série).
  // A vaga é reservada antes de calcular o hash (que é demorado), para pedidos simultâneos
  // não passarem do limite; se o cadastro falhar, a vaga volta.
  const cadastrosPorIp = criarContadorJanela({ janelaMs: 60 * MIN, agora: ctx.agora });
  function reservarCadastro(ip) {
    const vaga = cadastrosPorIp.reservar(ip, ctx.regras().limites.cadastrosPorIpHora);
    if (vaga.esperaSegundos) {
      const espera = vaga.esperaSegundos;
      const minutos = Math.ceil(espera / 60);
      const e = erro(429, `Muitas contas criadas a partir desta rede. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: espera,
      });
      e.retryAfter = espera;
      throw e;
    }
    return vaga.desfazer;
  }

  // "Já existe" revela se um e-mail ou @usuário tem conta: cada rede só pode descobrir isso um número limitado de vezes por hora
  // (passou disso, vira 429, que não diz nada sobre a conta).
  const conflitosPorIp = criarContadorJanela({ janelaMs: 60 * MIN, agora: ctx.agora });
  const jaExiste = (campo, ip) => {
    const vaga = conflitosPorIp.reservar(ip, conflitosDeCadastroPorIpHora);
    if (vaga.esperaSegundos) {
      const e = erro(429, 'Muitas tentativas de criar conta a partir desta rede. Espere um pouco e tente de novo.', { esperarSegundos: vaga.esperaSegundos });
      e.retryAfter = vaga.esperaSegundos;
      return e;
    }
    return jaExisteMsg(campo);
  };
  const jaExisteMsg = (campo) =>
    campo === 'email'
      ? erro(409, 'Já existe uma conta com este e-mail. Tente entrar.', { campo: 'email' })
      : erro(409, 'Este @usuário já está em uso. Escolha outro.', { campo: 'usuario' });

  r.post('/cadastro', async (req, res) => {
    const { nome, usuario, email, senha } = validarCadastro(req.body);
    if (RESERVADOS.has(usuario.toLowerCase())) throw jaExisteMsg('usuario');
    let devolver;
    try {
      devolver = reservarCadastro(redeDoIp(req.ip));
    } catch (e) {
      res.setHeader('Retry-After', String(e.retryAfter));
      throw e;
    }
    let id;
    try {
      const existe = await ctx.db.get('SELECT usuario, email FROM usuarios WHERE lower(usuario) = lower(?) OR lower(email) = ?', [
        usuario,
        email,
      ]);
      if (existe) throw jaExiste(existe.email.toLowerCase() === email ? 'email' : 'usuario', redeDoIp(req.ip));
      const senhaHash = await gerarHash(senha);
      try {
        const agora = ctx.agora();
        ({ id } = await ctx.db.get(
          `INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em, termos_versao, termos_aceitos_em)
           VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [nome, usuario, email, senhaHash, agora, TERMOS_VERSAO, agora],
        ));
      } catch (e) {
        // Duas contas com o mesmo e-mail ou @usuário criadas ao mesmo tempo: o índice único segura a segunda.
        if (e.code === '23505') throw jaExiste(String(e.constraint ?? e.message).includes('email') ? 'email' : 'usuario', redeDoIp(req.ip));
        throw e;
      }
    } catch (e) {
      devolver();
      if (e.retryAfter) res.setHeader('Retry-After', String(e.retryAfter));
      throw e;
    }
    res.setHeader('Set-Cookie', await transacao(ctx.db, (tx) => trocarSessao(tx, ctx.agora(), id, req)));
    await limparSessoesVencidas(ctx);
    const u = await ctx.db.get('SELECT * FROM usuarios WHERE id = ?', [id]);
    res.status(201).json(await eu(u));
  });

  r.post('/entrar', async (req, res) => {
    const email = texto(req.body?.email).toLowerCase();
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!email) throw erro(400, 'Informe seu e-mail.', { campo: 'email' });
    if (!senha) throw erro(400, 'Informe sua senha.', { campo: 'senha' });

    const rede = redeDoIp(req.ip);
    const chaveEmail = chaveNaRede(rede, email);
    const chaveIp = `ip:${rede}`;
    const devolverEmail = () => {
      limiteEmail.desfazer(chaveEmail);
      limiteEmailTotal.desfazer(email);
    };
    // Conta a tentativa antes do hash da senha (pedidos juntos não passam do limite). Se um dos limites barrar, a vaga dos
    // outros volta.
    let esperaEmail = limiteEmail.tentar(chaveEmail);
    if (!esperaEmail) {
      esperaEmail = limiteEmailTotal.tentar(email);
      if (esperaEmail) limiteEmail.desfazer(chaveEmail);
    }
    const esperaIp = esperaEmail ? 0 : limiteIp.tentar(chaveIp);
    if (esperaIp) devolverEmail();
    // Muita gente da mesma rede entrando junto (uma turma, um evento): ninguém errou a senha, é só esperar a vez.
    if (esperaIp && !limiteIp.bloqueadoPor(chaveIp, entrandoPorIp.get(rede) ?? 0)) {
      res.setHeader('Retry-After', String(ESPERA_FILA_S));
      throw erro(429, 'Muita gente entrando ao mesmo tempo nesta rede. Espere alguns segundos e tente de novo.', { esperarSegundos: ESPERA_FILA_S });
    }
    const espera = Math.max(esperaEmail, esperaIp);
    if (espera > 0) {
      res.setHeader('Retry-After', String(espera));
      const minutos = Math.ceil(espera / 60);
      throw erro(429, `Muitas tentativas de entrar. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: espera,
      });
    }

    entrandoPorIp.set(rede, (entrandoPorIp.get(rede) ?? 0) + 1);
    let u;
    let sessao = null;
    try {
      u = await ctx.db.get('SELECT * FROM usuarios WHERE lower(email) = ?', [email]);
      const ok = u && senha.length <= 128 ? await conferirSenha(senha, u.senha_hash) : await conferirSenhaFalsa(senha.slice(0, 128));
      // Conferir a senha demora: com a pessoa travada, confere que ela ainda é a mesma (não foi trocada, nem a conta excluída).
      if (ok) {
        sessao = await transacao(ctx.db, async (tx) => {
          await travarPessoas(tx, u.id);
          const atual = await tx.get('SELECT senha_hash FROM usuarios WHERE id = ? AND lower(email) = ? AND excluido_em IS NULL', [u.id, email]);
          return atual?.senha_hash === u.senha_hash ? trocarSessao(tx, ctx.agora(), u.id, req) : null;
        });
      }
    } catch (e) {
      // O servidor falhou, não a pessoa: a tentativa não conta.
      devolverEmail();
      limiteIp.desfazer(chaveIp);
      throw e;
    } finally {
      const restam = entrandoPorIp.get(rede) - 1;
      if (restam) entrandoPorIp.set(rede, restam);
      else entrandoPorIp.delete(rede);
    }
    if (!sessao) throw erro(401, 'E-mail ou senha incorretos.');
    limiteEmail.limpar(chaveEmail);
    // No teto só esta vaga volta: a dona entrar não dá tentativas novas a quem está errando de outras redes.
    limiteEmailTotal.desfazer(email);
    limiteIp.desfazer(chaveIp);
    res.setHeader('Set-Cookie', sessao);
    await limparSessoesVencidas(ctx);
    res.json(await eu(u));
  });

  r.post('/sair', async (req, res) => {
    const token = tokenDoCookie(req);
    if (token) await ctx.db.run('DELETE FROM sessoes WHERE token_hash = ?', [hashToken(token)]);
    res.setHeader('Set-Cookie', cookieDeSaida());
    res.status(204).end();
  });

  r.get('/eu', exigirLogin, async (req, res) => res.json(await eu(req.usuario)));

  /**
   * Aceitar os termos em vigor (quem criou a conta antes de uma mudança no texto).
   * Pede a versão que a pessoa leu: se o texto mudou no meio do caminho, ela precisa ler de novo.
   */
  r.post('/termos', exigirLogin, async (req, res) => {
    if (req.body?.versao !== TERMOS_VERSAO) {
      throw erro(409, 'Os termos mudaram enquanto você lia. Abra de novo e confira a versão nova.', { versao: TERMOS_VERSAO });
    }
    const u = await ctx.db.get('UPDATE usuarios SET termos_versao = ?, termos_aceitos_em = ? WHERE id = ? AND excluido_em IS NULL RETURNING *', [
      TERMOS_VERSAO,
      ctx.agora(),
      req.usuario.id,
    ]);
    if (!u) throw naoConectado();
    res.json(await eu(u));
  });

  /** Editar o próprio perfil: nome e bio. O @usuário e o e-mail não mudam aqui. */
  r.put('/perfil', exigirLogin, async (req, res) => {
    const { nome, bio } = validarPerfil(req.body);
    const u = await ctx.db.get('UPDATE usuarios SET nome = ?, bio = ? WHERE id = ? AND excluido_em IS NULL RETURNING *', [nome, bio, req.usuario.id]);
    if (!u) throw naoConectado();
    res.json(await eu(u));
  });

  // ---- segurança da conta ----
  /** Encerra as sessões da pessoa em outros aparelhos (a deste aparelho continua). */
  const encerrarOutras = async (req, db = ctx.db) =>
    (await db.run('DELETE FROM sessoes WHERE usuario_id = ? AND token_hash <> ?', [req.usuario.id, tokenAtual(req)])).changes;
  // Errar a senha atual muitas vezes bloqueia a troca (quem pegou um aparelho logado não fica chutando).
  const limiteTroca = criarLimitador({ maximo: porEmail, janelaMs, agora: ctx.agora });

  /** Quantos outros aparelhos estão conectados na conta. */
  r.get('/sessoes', exigirLogin, async (req, res) => {
    const { n } = await ctx.db.get('SELECT COUNT(*) AS n FROM sessoes WHERE usuario_id = ? AND token_hash <> ? AND expira_em > ?', [
      req.usuario.id,
      tokenAtual(req),
      ctx.agora(),
    ]);
    res.json({ outras: n });
  });

  /** Marca como usados os links pendentes da pessoa (todos, ou só de um tipo). */
  const derrubarLinks = (db, usuarioId, tipo = null) =>
    db.run('UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL AND (?::text IS NULL OR tipo = ?)', [
      ctx.agora(),
      usuarioId,
      tipo,
      tipo,
    ]);

  // Sair dos outros aparelhos também cancela a troca de e-mail pendente (pode ter sido pedida por quem estava lá).
  // Tudo com a pessoa travada: um pedido de troca em andamento termina antes (e é derrubado aqui) ou depois (e vê que a
  // sessão dele acabou).
  r.post('/sair-dos-outros', exigirLogin, async (req, res) => {
    const encerradas = await transacao(ctx.db, async (tx) => {
      await travarPessoas(tx, req.usuario.id);
      await derrubarLinks(tx, req.usuario.id, 'email');
      return encerrarOutras(req, tx);
    });
    res.json({ encerradas });
  });

  /**
   * Confere de novo, já com a pessoa travada: se a senha mudou ou esta sessão acabou enquanto o pedido andava (a dona da
   * conta reagiu), o pedido não vale.
   */
  async function conferirAindaVale(tx, req) {
    const ainda = await tx.get(
      'SELECT u.senha_hash FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND u.id = ? AND s.expira_em > ?',
      [tokenAtual(req), req.usuario.id, ctx.agora()],
    );
    if (!ainda || ainda.senha_hash !== req.usuario.senha_hash) {
      throw erro(401, 'Sua sessão mudou enquanto o pedido era feito. Entre de novo e tente outra vez.');
    }
  }

  /**
   * Confere a senha atual antes de mexer na conta (trocar a senha ou o e-mail).
   * As duas trocas dividem o mesmo limite: errar numa conta para a outra.
   */
  async function conferirSenhaAtual(req, res, atual) {
    const chave = `troca:${req.usuario.id}`;
    // Conta a tentativa antes do hash da senha (pedidos juntos não passam do limite).
    const espera = limiteTroca.tentar(chave);
    if (espera > 0) {
      res.setHeader('Retry-After', String(espera));
      const minutos = Math.ceil(espera / 60);
      throw erro(429, `Muitas tentativas com a senha errada. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: espera,
      });
    }
    if (atual.length > 128 || !(await conferirSenha(atual, req.usuario.senha_hash))) {
      throw erro(400, 'A senha atual está errada.', { campo: 'senhaAtual' });
    }
    limiteTroca.limpar(chave);
  }

  /** Trocar a senha: pede a atual; ao trocar, sai dos outros aparelhos e este ganha uma sessão nova (o cookie de antes não vale mais). */
  r.put('/senha', exigirLogin, async (req, res) => {
    const atual = typeof req.body?.senhaAtual === 'string' ? req.body.senhaAtual : '';
    const nova = typeof req.body?.senhaNova === 'string' ? req.body.senhaNova : '';
    if (!atual) throw erro(400, 'Informe sua senha atual.', { campo: 'senhaAtual' });
    validarSenhaNova(nova, 'senhaNova');
    await conferirSenhaAtual(req, res, atual);
    if (nova === atual) throw erro(400, 'A nova senha precisa ser diferente da atual.', { campo: 'senhaNova' });

    const hash = await gerarHash(nova);
    const { outras, sessao } = await transacao(ctx.db, async (tx) => {
      // Pessoa travada: um pedido de troca de e-mail em andamento não grava o link no meio da troca de senha.
      await travarPessoas(tx, req.usuario.id);
      await conferirAindaVale(tx, req);
      await tx.run('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [hash, req.usuario.id]);
      // Quem troca a senha por suspeitar de invasão: os links pedidos antes (senha nova e troca de e-mail) deixam de valer.
      await derrubarLinks(tx, req.usuario.id);
      const encerradas = await encerrarOutras(req, tx);
      await tx.run('DELETE FROM sessoes WHERE usuario_id = ?', [req.usuario.id]);
      return { outras: encerradas, sessao: await criarSessao(tx, ctx.agora(), req.usuario.id) };
    });
    res.setHeader('Set-Cookie', sessao);
    res.json({ ok: true, outrasSessoesEncerradas: outras });
  });

  // ---- trocar o e-mail ----
  // Quantos links de troca de e-mail cada conta pode pedir por hora (ninguém usa o site para lotar a caixa de outra pessoa).
  const trocasDeEmail = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });
  // Tentativas de confirmar por rede (o token não se adivinha, mas cada tentativa abre uma transação no banco).
  const confirmacoesPorIp = criarContadorJanela({ janelaMs: HORA, agora: ctx.agora });

  /**
   * Pedir a troca do e-mail: pede a senha atual e manda um link para o e-mail novo.
   * O e-mail da conta só muda quando a pessoa abre o link (prova que o endereço é dela).
   */
  r.post('/mudar-email', exigirLogin, async (req, res) => {
    const atual = typeof req.body?.senhaAtual === 'string' ? req.body.senhaAtual : '';
    const emailNovo = texto(req.body?.emailNovo).toLowerCase();
    if (!atual) throw erro(400, 'Informe sua senha atual.', { campo: 'senhaAtual' });
    validarEmail(emailNovo, 'emailNovo');
    await conferirSenhaAtual(req, res, atual);
    if (emailNovo === req.usuario.email.toLowerCase()) {
      throw erro(400, 'Este já é o e-mail da sua conta. Digite o e-mail novo.', { campo: 'emailNovo' });
    }
    // A vaga do limite é reservada antes de dizer se o e-mail já tem conta: ninguém testa e-mails sem limite.
    const vaga = trocasDeEmail.reservar(`email:${req.usuario.id}`, trocasDeEmailHora);
    if (vaga.esperaSegundos) {
      res.setHeader('Retry-After', String(vaga.esperaSegundos));
      const minutos = Math.ceil(vaga.esperaSegundos / 60);
      throw erro(429, `Você já pediu muitas trocas de e-mail. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: vaga.esperaSegundos,
      });
    }
    const outra = await ctx.db.get('SELECT id FROM usuarios WHERE lower(email) = ? AND id <> ?', [emailNovo, req.usuario.id]);
    if (outra) throw erro(409, 'Já existe uma conta com este e-mail.', { campo: 'email' });
    // Depois de conferir que ninguém usa o endereço: assim os links de senha nova da dona de uma conta não são gastos aqui.
    const vagaDoEndereco = ctx.reservarLinkPara(emailNovo);
    if (vagaDoEndereco.esperaSegundos) {
      vaga.desfazer(); // o limite é do endereço, e nada foi enviado: o pedido não conta para a conta
      res.setHeader('Retry-After', String(vagaDoEndereco.esperaSegundos));
      const minutos = Math.ceil(vagaDoEndereco.esperaSegundos / 60);
      throw erro(429, `Já mandamos muitos e-mails para este endereço. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: vagaDoEndereco.esperaSegundos,
      });
    }

    const token = randomBytes(32).toString('base64url');
    const agora = ctx.agora();
    await limparTokensVelhos(ctx.db, agora);
    // Links anteriores que este pedido derrubou: voltam a valer se o e-mail não sair.
    const derrubados = await transacao(ctx.db, async (tx) => {
      // Pessoa travada: dois pedidos ao mesmo tempo não deixam dois links valendo.
      await travarPessoas(tx, req.usuario.id);
      await conferirAindaVale(tx, req);
      // Só o pedido mais novo vale.
      const antes = await tx.run(
        "UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND tipo = 'email' AND usado_em IS NULL RETURNING token_hash",
        [agora, req.usuario.id],
      );
      await tx.run(
        "INSERT INTO tokens_conta (token_hash, usuario_id, tipo, email_novo, criado_em, expira_em) VALUES (?, ?, 'email', ?, ?, ?)",
        [hashToken(token), req.usuario.id, emailNovo, agora, agora + VALIDADE_EMAIL_NOVO_MS],
      );
      return antes.rows.map((l) => l.token_hash);
    });
    try {
      await ctx.email.enviar(
        emailConfirmarEmailNovo({ para: emailNovo, nome: req.usuario.nome, usuario: req.usuario.usuario, siteUrl: ctx.siteUrl, token }),
      );
    } catch (e) {
      // Ninguém recebeu o link: desfaz o pedido e o link anterior (se havia) volta a valer, a não ser que outra coisa
      // o tenha derrubado nesse meio tempo (troca de senha, cancelar).
      await transacao(ctx.db, async (tx) => {
        await travarPessoas(tx, req.usuario.id);
        await tx.run('UPDATE tokens_conta SET usado_em = ? WHERE token_hash = ?', [agora, hashToken(token)]);
        // Só se a senha e a sessão continuam as mesmas (senão a dona da conta reagiu, e nada volta).
        const ainda = await tx.get(
          'SELECT u.senha_hash FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND u.id = ?',
          [tokenAtual(req), req.usuario.id],
        );
        if (derrubados.length && ainda?.senha_hash === req.usuario.senha_hash) {
          await tx.run('UPDATE tokens_conta SET usado_em = NULL WHERE token_hash = ANY(?) AND usado_em = ?', [derrubados, agora]);
        }
      });
      vaga.desfazer();
      vagaDoEndereco.desfazer();
      registrarFalhaDeEmail('enviar a confirmação do e-mail novo', e);
      throw erro(502, 'Não deu para enviar o e-mail agora. Tente de novo em alguns minutos.');
    }
    // Avisa já o e-mail atual, com o jeito de cancelar (se foi um invasor, a pessoa descobre antes da troca).
    setImmediate(() =>
      ctx.email
        .enviar(
          emailAvisoTrocaPedida({ para: req.usuario.email, nome: req.usuario.nome, usuario: req.usuario.usuario, emailNovo, siteUrl: ctx.siteUrl }),

        )
        .catch((e) => registrarFalhaDeEmail('avisar o e-mail atual da troca', e)),
    );
    res.json({ ok: true, emailNovo });
  });

  /** Cancelar a troca de e-mail pendente: o link mandado ao e-mail novo deixa de valer. */
  r.post('/cancelar-email', exigirLogin, async (req, res) => {
    await derrubarLinks(ctx.db, req.usuario.id, 'email');
    res.json(await eu(req.usuario));
  });

  /**
   * Confirmar o e-mail novo pelo link. Funciona sem estar conectado (o link pode abrir em outro aparelho).
   * Link já usado cujo e-mail é o da conta: a troca já aconteceu (a resposta se perdeu, ou a pessoa abriu o link de novo).
   * Diz que deu certo, dentro do prazo do link, sem mexer em nada nem avisar o endereço antigo outra vez.
   */
  r.post('/confirmar-email', async (req, res) => {
    const vaga = confirmacoesPorIp.reservar(redeDoIp(req.ip), confirmacoesPorIpHora);
    if (vaga.esperaSegundos) {
      res.setHeader('Retry-After', String(vaga.esperaSegundos));
      const minutos = Math.ceil(vaga.esperaSegundos / 60);
      throw erro(429, `Muitos pedidos a partir desta rede. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e tente de novo.`, {
        esperarSegundos: vaga.esperaSegundos,
      });
    }
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (!token || token.length > 200) throw erro(400, LINK_EMAIL_INVALIDO, { campo: 'token' });
    const agora = ctx.agora();
    let antes;
    let u;
    try {
      ({ antes, u } = await transacao(ctx.db, async (tx) => {
        await travarDonoDoLink(tx, hashToken(token));
        // Marca o link como usado na mesma instrução que confere: dois cliques juntos não trocam duas vezes.
        const t = await tx.get(
          `UPDATE tokens_conta SET usado_em = ? WHERE token_hash = ? AND tipo = 'email' AND usado_em IS NULL AND expira_em > ?
           RETURNING usuario_id, email_novo`,
          [agora, hashToken(token), agora],
        );
        if (!t) {
          const jaTrocou = await tx.get(
            `SELECT u.* FROM tokens_conta t JOIN usuarios u ON u.id = t.usuario_id
             WHERE t.token_hash = ? AND t.tipo = 'email' AND t.usado_em IS NOT NULL AND t.expira_em > ?
               AND lower(u.email) = lower(t.email_novo)`,
            [hashToken(token), agora],
          );
          if (!jaTrocou) throw erro(400, LINK_EMAIL_INVALIDO, { campo: 'token' });
          return { antes: null, u: jaTrocou };
        }
        const velho = await tx.get('SELECT email FROM usuarios WHERE id = ?', [t.usuario_id]);
        const novo = await tx.get('UPDATE usuarios SET email = ? WHERE id = ? RETURNING *', [t.email_novo, t.usuario_id]);
        // Um link de senha nova mandado ao e-mail antigo deixa de valer.
        await tx.run("UPDATE tokens_conta SET usado_em = ? WHERE usuario_id = ? AND tipo = 'senha' AND usado_em IS NULL", [agora, t.usuario_id]);
        // A conta passa a entrar com outro e-mail: sai de todos os aparelhos (entra de novo com o e-mail novo).
        await tx.run('DELETE FROM sessoes WHERE usuario_id = ?', [t.usuario_id]);
        return { antes: velho.email, u: novo };
      }));
    } catch (e) {
      // Outra conta ficou com o e-mail entre o pedido e a confirmação: o índice único segura.
      if (e.code === '23505') throw erro(409, 'Outra conta já usa este e-mail. Peça a troca para outro endereço.', { campo: 'email' });
      throw e;
    }
    // Avisa o endereço antigo (quem tomou a conta não apaga o aviso). O envio sai depois da resposta.
    if (antes) setImmediate(() =>
      ctx.email
        .enviar(
          emailAvisoEmailMudou({ para: antes, nome: u.nome, usuario: u.usuario, emailNovo: u.email, siteUrl: ctx.siteUrl, contato: ctx.contato }),

        )
        .catch((e) => registrarFalhaDeEmail('avisar o e-mail antigo', e)),
    );
    res.json({ ok: true, email: u.email });
  });

  return r;
}

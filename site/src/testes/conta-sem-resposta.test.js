// Cadastro, troca de senha e exclusão da conta com a resposta perdida (modo api): o servidor fez, a tela não soube. Um
// servidor pequeno, com contas e sessões de verdade, responde ao fetch; `perder` faz a próxima resposta de uma rota sumir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const EMAIL = 'ana@exemplo.com';
const erro = (status, texto, campo) => [status, { erro: texto, campo }];
let contas; // e-mail → { id, usuario, senha }
let sessao; // o e-mail de quem está no cookie deste navegador
let valida; // a sessão do cookie ainda vale no servidor?
// 'MÉTODO /caminho' → 'antes' (o pedido não chega), 'depois' (grava, a resposta some), 'cortada', ou 'reenvia' (a resposta some, o
// navegador manda de novo sozinho, e a que chega é a do segundo pedido)
let perder;
let semRede;
let pedidos;
let servidor;

const euDe = (email) => ({ id: contas[email].id, nome: 'Ana', usuario: contas[email].usuario, email, criadoEm: 0 });
const entrar = (email) => ((sessao = email), (valida = true));
/** A sessão nova só entra no navegador se os cabeçalhos da resposta chegarem. */
let ROTAS_EXTRA; // troca uma rota num teste só
const ROTAS = {
  'POST /api/auth/cadastro': ({ email, usuario, senha }) => {
    if (contas[email]) return erro(409, 'Já existe uma conta com este e-mail. Tente entrar.', 'email');
    contas[email] = { id: 7, usuario, senha };
    return [201, euDe(email), () => entrar(email)];
  },
  'POST /api/auth/entrar': ({ email, senha }) => (contas[email]?.senha === senha ? [200, euDe(email), () => entrar(email)] : erro(401, 'E-mail ou senha incorretos.')),
  'POST /api/auth/sair': () => ((valida = false), [204]),
  'GET /api/auth/eu': () => (valida ? [200, euDe(sessao)] : erro(401, 'Entre na sua conta para continuar.')),
  'PUT /api/auth/senha': ({ senhaAtual, senhaNova }) => {
    if (!valida) return erro(401, 'Entre na sua conta para continuar.');
    if (contas[sessao].senha !== senhaAtual) return erro(400, 'A senha atual está errada.', 'senhaAtual');
    contas[sessao].senha = senhaNova;
    valida = false;
    const dona = sessao;
    return [200, { ok: true, outrasSessoesEncerradas: 1 }, () => entrar(dona)];
  },
  'POST /api/auth/sair-dos-outros': () => [200, { encerradas: 1 }],
  'DELETE /api/conta': ({ senha }) => {
    if (!valida) return erro(401, 'Entre na sua conta para continuar.');
    if (contas[sessao].senha !== senha) return erro(400, 'A senha está errada.', 'senha');
    delete contas[sessao];
    valida = false;
    return [204];
  },
  'GET /api/usuarios/ana': () => (contas[EMAIL] ? [200, {}] : erro(404, 'Usuário não encontrado.')),
  'GET /api/carteira': () => (valida ? [200, {}] : erro(401, 'Entre na sua conta para continuar.')),
};

async function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  if (semRede) throw new TypeError('Failed to fetch');
  pedidos.push(chave);
  const como = perder[chave];
  delete perder[chave];
  if (como === 'antes') throw new TypeError('Failed to fetch');
  const atender = () => (ROTAS_EXTRA[chave] ?? ROTAS[chave])?.(init.body && JSON.parse(init.body)) ?? erro(404, `sem rota: ${chave}`);
  if (como === 'reenvia') atender();
  const [status, corpo, chegou] = atender();
  if (como === 'depois' || como === 'depois e sem rede') {
    semRede = como === 'depois e sem rede';
    throw new TypeError('Failed to fetch');
  }
  chegou?.();
  const texto = corpo ? JSON.stringify(corpo) : null;
  return new Response(como === 'cortada' ? texto.slice(0, 9) : texto, { status, headers: texto ? { 'content-type': 'application/json; charset=utf-8' } : {} });
}
const quantos = (chave) => pedidos.filter((p) => p === chave).length;
const falha = (promessa) => promessa.then(() => null, (e) => e);

beforeEach(async () => {
  contas = { [EMAIL]: { id: 1, usuario: 'ana', senha: 'senha-antiga' } };
  entrar(EMAIL);
  perder = {};
  ROTAS_EXTRA = {};
  semRede = false;
  pedidos = [];
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  vi.stubGlobal('fetch', vi.fn(responder));
  window.history.replaceState(null, '', '/conta');
  ({ servidor } = await import('../fonte.js'));
  await (await import('../fonte-api.js')).default();
  servidor.recomecar = vi.fn();
  pedidos = [];
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.localStorage?.clear();
  window.sessionStorage?.clear();
});

describe('cadastro com a resposta perdida', () => {
  const NOVA = { nome: 'Bia', usuario: 'bia', email: 'bia@exemplo.com', senha: 'senha-da-bia', aceitouTermos: true };

  it.each(['depois', 'cortada'])('a conta foi criada e a resposta se perdeu (%s): tentar de novo entra nela, e não diz que o e-mail já existe', async (como) => {
    perder['POST /api/auth/cadastro'] = como;
    expect((await falha(servidor.cadastrar(NOVA))).status).toBe(0);
    expect(await servidor.cadastrar(NOVA)).toMatchObject({ id: 7, usuario: 'bia', email: NOVA.email });
    expect(sessao).toBe(NOVA.email);
    expect(valida).toBe(true);
  });

  it('o pedido nem chegou: tentar de novo cria a conta', async () => {
    perder['POST /api/auth/cadastro'] = 'antes';
    await falha(servidor.cadastrar(NOVA));
    expect(await servidor.cadastrar(NOVA)).toMatchObject({ usuario: 'bia' });
    expect(quantos('POST /api/auth/entrar')).toBe(0);
  });

  it('o navegador reenviou sozinho, e a resposta que chega é "já existe": segue na conta criada, sem mostrar erro', async () => {
    perder['POST /api/auth/cadastro'] = 'reenvia';
    expect(await servidor.cadastrar(NOVA)).toMatchObject({ id: 7, usuario: 'bia' });
    expect([sessao, valida]).toEqual([NOVA.email, true]);
  });

  it('a pessoa já tinha conta com esse e-mail e essa senha, com outro @: continua recusado, e ela não fica conectada', async () => {
    const e = await falha(servidor.cadastrar({ ...NOVA, email: EMAIL, senha: 'senha-antiga' }));
    expect([e.status, e.campo]).toEqual([409, 'email']);
    expect(quantos('POST /api/auth/sair')).toBe(1);
  });

  it.each([
    ['a senha não é a da conta', undefined],
    ['a entrada está bloqueada por tentativas', () => erro(429, 'Muitas tentativas. Espere 15 minutos.')],
    ['a entrada falhou', () => erro(503, 'Fora do ar.')],
  ])('o e-mail já tem conta e %s: a recusa é a do cadastro, igual, e ninguém fica conectado', async (_nome, entrada) => {
    if (entrada) ROTAS_EXTRA['POST /api/auth/entrar'] = entrada;
    entrar(null);
    valida = false;
    const e = await falha(servidor.cadastrar({ ...NOVA, email: EMAIL }));
    expect([e.status, e.campo, e.message, e.dados]).toEqual([409, 'email', 'Já existe uma conta com este e-mail. Tente entrar.', { erro: 'Já existe uma conta com este e-mail. Tente entrar.', campo: 'email' }]);
    expect([sessao, valida]).toEqual([null, false]);
  });

  it('o @ é de outra pessoa: recusado sem tentar entrar', async () => {
    ROTAS_EXTRA['POST /api/auth/cadastro'] = () => erro(409, 'Este @usuário já está em uso. Escolha outro.', 'usuario');
    expect((await falha(servidor.cadastrar(NOVA))).campo).toBe('usuario');
    expect(quantos('POST /api/auth/entrar')).toBe(0);
  });

  it('o e-mail é de outra pessoa: continua recusado, com ou sem resposta perdida antes', async () => {
    const dela = { ...NOVA, email: EMAIL };
    expect((await falha(servidor.cadastrar(dela))).message).toMatch(/^Já existe uma conta/);
    perder['POST /api/auth/cadastro'] = 'antes';
    await falha(servidor.cadastrar(dela));
    const e = await falha(servidor.cadastrar(dela));
    expect([e.status, e.campo]).toEqual([409, 'email']);
  });
});

describe('troca de senha com a resposta perdida', () => {
  const TROCA = { senhaAtual: 'senha-antiga', senhaNova: 'senha-nova-1' };

  const ENTRAR = '/entrar?sessao=senha';
  const foiAoEntrar = () => vi.waitFor(() => expect(servidor.recomecar.mock.calls).toEqual([[ENTRAR]]));
  const naoEntrouSozinha = () => expect([quantos('POST /api/auth/entrar'), valida]).toEqual([0, false]);

  it('a troca valeu e só o fim da resposta se perdeu: diz que trocou e continua conectada', async () => {
    perder['PUT /api/auth/senha'] = 'cortada';
    expect(await servidor.trocarSenha(TROCA)).toEqual({ encerradas: 0 });
    expect([contas[EMAIL].senha, valida]).toEqual([TROCA.senhaNova, true]);
    expect(quantos('POST /api/auth/entrar')).toBe(0);
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });

  it.each(['depois', 'reenvia'])('a troca valeu e a resposta se perdeu (%s): leva ao Entrar explicando, e não entra sozinha', async (como) => {
    perder['PUT /api/auth/senha'] = como;
    servidor.trocarSenha(TROCA);
    await foiAoEntrar();
    naoEntrouSozinha();
    expect(contas[EMAIL].senha).toBe(TROCA.senhaNova);
  });

  it.each([
    ['tentar de novo', () => void servidor.trocarSenha(TROCA)],
    ['ir a outra tela', () => void servidor.carregarCarteira()],
  ])('sem rede nem para conferir: %s, com a rede de volta, leva ao Entrar explicando, e não entra sozinha', async (_nome, fazer) => {
    perder['PUT /api/auth/senha'] = 'depois e sem rede';
    expect((await falha(servidor.trocarSenha(TROCA))).status).toBe(0);
    expect(servidor.recomecar).not.toHaveBeenCalled();
    semRede = false;
    fazer();
    await foiAoEntrar();
    naoEntrouSozinha();
  });

  it('nada foi trocado, e a sessão cai depois por outro motivo: sessão vencida, sem falar em troca de senha', async () => {
    perder['PUT /api/auth/senha'] = 'antes';
    await falha(servidor.trocarSenha(TROCA));
    valida = false;
    servidor.carregarCarteira();
    await vi.waitFor(() => expect(servidor.recomecar.mock.calls).toEqual([['/entrar?sessao=vencida']]));
    naoEntrouSozinha();
  });

  it('o pedido nem chegou: a falha aparece, a senha é a de antes, e tentar de novo troca', async () => {
    perder['PUT /api/auth/senha'] = 'antes';
    expect((await falha(servidor.trocarSenha(TROCA))).status).toBe(0);
    expect(contas[EMAIL].senha).toBe('senha-antiga');
    expect(await servidor.trocarSenha(TROCA)).toEqual({ encerradas: 1 });
    expect(quantos('PUT /api/auth/senha')).toBe(2);
  });

  it('a senha atual estava errada, a nova é a que já vale e a resposta se perdeu: mostra a falha, e não que trocou', async () => {
    perder['PUT /api/auth/senha'] = 'depois';
    expect((await falha(servidor.trocarSenha({ senhaAtual: 'errada', senhaNova: 'senha-antiga' }))).status).toBe(0);
  });

  it('o 200 não é do nosso servidor (uma página da hospedagem): mostra a falha, e não que trocou', async () => {
    vi.stubGlobal('fetch', vi.fn((url, init) => (url === '/api/auth/senha' ? new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } }) : responder(url, init))));
    expect((await falha(servidor.trocarSenha(TROCA))).status).toBe(0);
    expect(contas[EMAIL].senha).toBe('senha-antiga');
  });

  it('senha atual errada continua sendo recusa', async () => {
    const e = await falha(servidor.trocarSenha({ ...TROCA, senhaAtual: 'outra' }));
    expect([e.status, e.campo]).toEqual([400, 'senhaAtual']);
    expect(quantos('POST /api/auth/entrar')).toBe(0);
  });
});

describe('exclusão da conta com a resposta perdida', () => {
  const EXCLUIDA = '/entrar?conta=excluida';

  it.each(['depois', 'reenvia'])('a conta foi excluída (%s): a tela leva ao Entrar dizendo isso', async (como) => {
    perder['DELETE /api/conta'] = como;
    servidor.excluirConta({ senha: 'senha-antiga' });
    await vi.waitFor(() => expect(servidor.recomecar.mock.calls).toEqual([[EXCLUIDA]]));
    expect(contas[EMAIL]).toBeUndefined();
  });

  it('a sessão já tinha caído antes, e a senha digitada está errada: sessão vencida, e não conta excluída', async () => {
    valida = false;
    servidor.excluirConta({ senha: 'errada' });
    await vi.waitFor(() => expect(servidor.recomecar.mock.calls).toEqual([['/entrar?sessao=vencida']]));
  });

  it.each([
    ['tentar de novo', () => servidor.excluirConta({ senha: 'senha-antiga' })],
    ['ir a outra tela', () => void servidor.carregarCarteira()],
  ])('sem rede nem para conferir: %s, com a rede de volta, diz que a conta foi excluída', async (_nome, fazer) => {
    perder['DELETE /api/conta'] = 'depois e sem rede';
    expect((await falha(servidor.excluirConta({ senha: 'senha-antiga' }))).status).toBe(0);
    expect(servidor.recomecar).not.toHaveBeenCalled();
    semRede = false;
    await fazer();
    await vi.waitFor(() => expect(servidor.recomecar.mock.calls).toEqual([[EXCLUIDA]]));
    expect(quantos('DELETE /api/conta')).toBe(1);
  });

  it('o pedido nem chegou: a conta continua, a falha aparece, e tentar de novo exclui', async () => {
    perder['DELETE /api/conta'] = 'antes';
    expect((await falha(servidor.excluirConta({ senha: 'senha-antiga' }))).status).toBe(0);
    expect(contas[EMAIL]).toBeTruthy();
    expect(servidor.recomecar).not.toHaveBeenCalled();
    await servidor.excluirConta({ senha: 'senha-antiga' });
    expect(servidor.recomecar.mock.calls).toEqual([[EXCLUIDA]]);
  });

  it('o perfil sumiu mas a sessão continua valendo (a pessoa trocou o @ em outro aparelho): não diz que a conta foi excluída', async () => {
    perder['DELETE /api/conta'] = 'antes';
    ROTAS_EXTRA['GET /api/usuarios/ana'] = () => erro(404, 'Pessoa não encontrada.');
    expect((await falha(servidor.excluirConta({ senha: 'senha-antiga' }))).status).toBe(0);
    expect(servidor.recomecar).not.toHaveBeenCalled();
    expect(contas[EMAIL]).toBeTruthy();
  });

  it('o 404 não é do nosso servidor (a hospedagem, com ele fora do ar): não diz que a conta foi excluída', async () => {
    perder['DELETE /api/conta'] = 'antes';
    vi.stubGlobal('fetch', vi.fn((url, init) => (url === '/api/usuarios/ana' ? new Response('Not Found', { status: 404 }) : responder(url, init))));
    valida = false; // nem com a sessão caída
    expect((await falha(servidor.excluirConta({ senha: 'senha-antiga' }))).status).toBe(0);
    expect(servidor.recomecar).not.toHaveBeenCalled();
    expect(contas[EMAIL]).toBeTruthy();
  });

  it('a senha estava errada, a resposta se perdeu e a sessão cai depois: não diz que a conta foi excluída', async () => {
    perder['DELETE /api/conta'] = 'depois';
    await falha(servidor.excluirConta({ senha: 'errada' }));
    valida = false;
    servidor.carregarCarteira();
    await vi.waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?sessao=vencida'));
  });
});

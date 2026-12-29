import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import './senha-de-verdade.js';
import { criarAmbiente, ANA, MIN } from './ajuda.js';

describe('cadastro', () => {
  let amb;
  before(async () => (amb = await criarAmbiente()));
  after(() => amb.fechar());

  test('cria a conta, já entra e não devolve a senha', async () => {
    const c = amb.cliente();
    const r = await c.post('/api/auth/cadastro', ANA);
    assert.equal(r.status, 201);
    assert.equal(r.body.nome, 'Ana Souza');
    assert.equal(r.body.usuario, 'ana_dev');
    assert.equal(r.body.email, 'ana@exemplo.com');
    assert.ok(!('senha' in r.body) && !('senha_hash' in r.body));
    assert.ok(!r.texto.includes(ANA.senha));

    const eu = await c.get('/api/auth/eu');
    assert.equal(eu.status, 200);
    assert.equal(eu.body.usuario, 'ana_dev');
  });

  test('cookie de sessão é httpOnly e SameSite=Lax', async () => {
    const r = await amb.cliente().post('/api/auth/cadastro', {
      nome: 'Bia',
      usuario: 'bia',
      email: 'bia@exemplo.com',
      senha: '12345678',
      aceitouTermos: true,
    });
    assert.equal(r.status, 201);
    assert.match(r.setCookie, /^engajadev_sessao=[^;]+;/);
    assert.match(r.setCookie, /HttpOnly/);
    assert.match(r.setCookie, /SameSite=Lax/);
    assert.match(r.setCookie, /Path=\//);
  });

  test('senha fica guardada com hash scrypt, nunca em texto', async () => {
    const { senha_hash } = await amb.db.get('SELECT senha_hash FROM usuarios WHERE email = ?', [ANA.email]);
    assert.ok(!senha_hash.includes(ANA.senha));
    assert.match(senha_hash, /^scrypt\$32768\$8\$3\$/);
  });

  test('token da sessão não fica guardado puro no banco', async () => {
    const c = amb.cliente();
    await c.post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
    const token = c.cookie.split('=')[1];
    const linha = await amb.db.get('SELECT * FROM sessoes WHERE token_hash = ?', [token]);
    assert.equal(linha, undefined);
  });

  test('aceita @ na frente do usuário e e-mail com maiúsculas', async () => {
    const r = await amb.cliente().post('/api/auth/cadastro', {
      nome: '  Caio  ',
      usuario: '@Caio_1',
      email: '  CAIO@Exemplo.com ',
      senha: 'abcdefgh',
      aceitouTermos: true,
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.nome, 'Caio');
    assert.equal(r.body.usuario, 'Caio_1');
    assert.equal(r.body.email, 'caio@exemplo.com');
  });

  test('e-mail repetido (mesmo com outra caixa) dá 409', async () => {
    const r = await amb.cliente().post('/api/auth/cadastro', { ...ANA, usuario: 'outra', email: 'ANA@exemplo.com' });
    assert.equal(r.status, 409);
    assert.equal(r.body.erro, 'Já existe uma conta com este e-mail. Tente entrar.');
    assert.equal(r.body.campo, 'email');
  });

  test('@usuário repetido (mesmo com outra caixa) dá 409', async () => {
    const r = await amb.cliente().post('/api/auth/cadastro', { ...ANA, usuario: '@ANA_DEV', email: 'nova@exemplo.com' });
    assert.equal(r.status, 409);
    assert.equal(r.body.erro, 'Este @usuário já está em uso. Escolha outro.');
    assert.equal(r.body.campo, 'usuario');
  });

  test('@usuário reservado (nome que todo objeto do JavaScript já tem) dá 409, em qualquer caixa e com @', async () => {
    const reservados = Object.getOwnPropertyNames(Object.prototype).filter((n) => /^\w{3,20}$/.test(n));
    for (const n of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf']) assert.ok(reservados.includes(n), n);
    for (const usuario of reservados.flatMap((n) => [n, n.toLowerCase(), `@${n.toUpperCase()}`])) {
      const r = await amb.cliente().post('/api/auth/cadastro', { ...ANA, usuario, email: 'reservado@exemplo.com' });
      assert.equal(r.status, 409, usuario);
      assert.equal(r.body.erro, 'Este @usuário já está em uso. Escolha outro.');
      assert.equal(r.body.campo, 'usuario');
    }
    assert.equal(await amb.db.get('SELECT id FROM usuarios WHERE email = ?', ['reservado@exemplo.com']), undefined);
    const parecido = await amb.cliente().post('/api/auth/cadastro', { ...ANA, usuario: 'constructor_', email: 'parecido@exemplo.com' });
    assert.equal(parecido.status, 201, 'só o nome exato é reservado');
  });

  test('quem já tem conta com um @ reservado continua entrando', async () => {
    await amb.db.run("UPDATE usuarios SET usuario = 'constructor' WHERE usuario = 'constructor_'");
    const c = amb.cliente();
    const r = await c.post('/api/auth/entrar', { email: 'parecido@exemplo.com', senha: ANA.senha });
    assert.equal(r.status, 200);
    assert.equal(r.body.usuario, 'constructor');
    assert.equal((await c.get('/api/auth/eu')).status, 200);
  });

  const casos = [
    [{ nome: '' }, 'nome', 'Informe seu nome.'],
    [{ nome: 'A' }, 'nome', 'O nome deve ter de 2 a 60 caracteres.'],
    [{ nome: 'x'.repeat(61) }, 'nome', 'O nome deve ter de 2 a 60 caracteres.'],
    [{ usuario: '' }, 'usuario', 'Escolha um @usuário.'],
    [{ usuario: 'ab' }, 'usuario', 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.'],
    [{ usuario: 'joão' }, 'usuario', 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.'],
    [{ usuario: 'com espaco' }, 'usuario', 'O @usuário deve ter de 3 a 20 caracteres, só letras sem acento, números ou _.'],
    [{ email: '' }, 'email', 'Informe seu e-mail.'],
    [{ email: 'sem-arroba' }, 'email', 'Este e-mail não parece válido. Confira se digitou certo.'],
    [{ senha: '' }, 'senha', 'Crie uma senha.'],
    [{ senha: '1234567' }, 'senha', 'A senha precisa ter pelo menos 8 caracteres.'],
    [{ senha: 'x'.repeat(129) }, 'senha', 'A senha pode ter no máximo 128 caracteres.'],
    [{ senha: 12345678 }, 'senha', 'Crie uma senha.'],
    [{ aceitouTermos: false }, 'termos', 'Para criar a conta, aceite os Termos de uso e a Política de privacidade.'],
    [{ aceitouTermos: 'sim' }, 'termos', 'Para criar a conta, aceite os Termos de uso e a Política de privacidade.'],
  ];
  for (const [troca, campo, mensagem] of casos) {
    test(`valida ${campo}: ${JSON.stringify(troca).slice(0, 40)}`, async () => {
      const corpo = { nome: 'Teste', usuario: 'teste_val', email: 'val@exemplo.com', senha: 'senha12345', aceitouTermos: true, ...troca };
      const r = await amb.cliente().post('/api/auth/cadastro', corpo);
      assert.equal(r.status, 400);
      assert.equal(r.body.campo, campo);
      assert.equal(r.body.erro, mensagem);
      assert.equal(r.setCookie, null);
    });
  }

  test('JSON quebrado dá erro em português', async () => {
    const r = await amb.cliente().post('/api/auth/cadastro', undefined, { cru: '{nome:' });
    assert.equal(r.status, 400);
    assert.equal(r.body.erro, 'Os dados enviados não estão em JSON válido.');
  });

  test('rota que não existe dá 404 em português', async () => {
    const r = await amb.cliente().get('/api/nada');
    assert.equal(r.status, 404);
    assert.equal(r.body.erro, 'Rota não encontrada.');
  });
});

describe('entrar, eu e sair', () => {
  let amb;
  before(async () => {
    amb = await criarAmbiente();
    await amb.cliente().post('/api/auth/cadastro', ANA);
  });
  after(() => amb.fechar());

  test('eu sem cookie dá 401', async () => {
    const r = await amb.cliente().get('/api/auth/eu');
    assert.equal(r.status, 401);
    assert.equal(r.body.erro, 'Você não está conectado. Entre para continuar.');
  });

  test('eu com cookie inventado dá 401', async () => {
    const c = amb.cliente();
    c.cookie = 'engajadev_sessao=inventado';
    const r = await c.get('/api/auth/eu');
    assert.equal(r.status, 401);
  });

  test('entra com e-mail e senha certos', async () => {
    const c = amb.cliente();
    const r = await c.post('/api/auth/entrar', { email: ' ANA@exemplo.com ', senha: ANA.senha });
    assert.equal(r.status, 200);
    assert.equal(r.body.nome, ANA.nome);
    assert.match(r.setCookie, /HttpOnly/);
    const eu = await c.get('/api/auth/eu');
    assert.equal(eu.body.email, ANA.email);
  });

  test('senha errada e e-mail que não existe dão a mesma mensagem', async () => {
    const a = await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: 'errada123' });
    const b = await amb.cliente().post('/api/auth/entrar', { email: 'ninguem@exemplo.com', senha: 'errada123' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.erro, 'E-mail ou senha incorretos.');
    assert.deepEqual(a.body, b.body);
    assert.equal(a.setCookie, null);
  });

  test('campos vazios no entrar dão 400 em português', async () => {
    const a = await amb.cliente().post('/api/auth/entrar', { senha: 'x' });
    assert.equal(a.status, 400);
    assert.equal(a.body.erro, 'Informe seu e-mail.');
    const b = await amb.cliente().post('/api/auth/entrar', { email: ANA.email });
    assert.equal(b.status, 400);
    assert.equal(b.body.erro, 'Informe sua senha.');
  });

  test('sair apaga a sessão: o cookie antigo para de valer', async () => {
    const c = amb.cliente();
    await c.post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
    const antigo = c.cookie;
    const r = await c.post('/api/auth/sair');
    assert.equal(r.status, 204);
    assert.match(r.setCookie, /Max-Age=0/);

    const outro = amb.cliente();
    outro.cookie = antigo;
    const eu = await outro.get('/api/auth/eu');
    assert.equal(eu.status, 401);
  });

  test('sair sem estar conectado não dá erro', async () => {
    const r = await amb.cliente().post('/api/auth/sair');
    assert.equal(r.status, 204);
  });

  test('sessão vence depois de 30 dias', async () => {
    const c = amb.cliente();
    await c.post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
    amb.relogio.avancar(29 * 24 * 60 * MIN);
    assert.equal((await c.get('/api/auth/eu')).status, 200);
    amb.relogio.avancar(2 * 24 * 60 * MIN);
    assert.equal((await c.get('/api/auth/eu')).status, 401);
  });
});

describe('entrar de novo no mesmo navegador', () => {
  test('a sessão que estava nele acaba, da mesma conta ou de outra; as dos outros aparelhos continuam', async () => {
    const amb = await criarAmbiente();
    try {
      const [ana, celular] = [await amb.pessoa('ana'), amb.cliente()];
      const entrar = (c, quem) => c.post('/api/auth/entrar', { email: `${quem}@exemplo.com`, senha: 'senha-forte-123' });
      const vale = async (cookie) => {
        const c = amb.cliente();
        c.cookie = cookie;
        return (await c.get('/api/auth/eu')).status === 200;
      };
      const sessoes = async () => (await amb.db.get('SELECT COUNT(*) AS n FROM sessoes')).n;
      await entrar(celular, 'ana');
      const antiga = ana.cookie;
      assert.equal((await entrar(ana, 'ana')).status, 200);
      assert.deepEqual([await vale(antiga), await vale(ana.cookie), await vale(celular.cookie), await sessoes()], [false, true, true, 2]);

      // Senha errada não derruba a sessão que está valendo.
      assert.equal((await ana.post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: 'errada-errada' })).status, 401);
      assert.equal(await vale(ana.cookie), true);

      // Outra conta no mesmo navegador, entrando ou se cadastrando.
      const daAna = ana.cookie;
      assert.equal((await ana.post('/api/auth/cadastro', { nome: 'Bia', usuario: 'bia', email: 'bia@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true })).status, 201);
      const daBia = ana.cookie;
      assert.equal(await vale(daAna), false);
      assert.equal((await entrar(ana, 'ana')).status, 200);
      assert.deepEqual([await vale(daBia), await vale(ana.cookie), await vale(celular.cookie), await sessoes()], [false, true, true, 2]);
    } finally {
      await amb.fechar();
    }
  });
});

describe('e-mail em formato estranho', () => {
  const ESTRANHOS = ['ana@exemplo..com', 'ana@.exemplo.com', 'ana@exemplo.com.', '<ana@exemplo.com>', 'ana,bia@exemplo.com', 'ana@exemplo.com,bia.com', '"ana"@exemplo.com', 'ana@-exemplo.com', 'ana@exemplo-.com', 'ana@exem_plo.com', 'ana@10.0.0.1', 'ana\u200b@exemplo.com', 'ana@exemplo.com;bia.com', 'ana@[exemplo.com]'];
  const DE_VERDADE = ["o'brien@exemplo.com", 'ana+teste@exemplo.com.br', 'josé@exemplo.com', 'ana@ação.com.br', 'ana@xn--ao-xja.com.br', 'ana_b-c.d%e@sub.exemplo.technology', 'a/b=c!#$&*~@exemplo.com', 'ana..b.@docomo.ne.jp', '田中@例え.テスト', 'a@b.co'];

  test('o cadastro e a troca de e-mail recusam; os de verdade passam', async () => {
    const amb = await criarAmbiente();
    try {
      const bia = await amb.pessoa('bia');
      const cadastrar = (email, usuario) => amb.cliente().post('/api/auth/cadastro', { ...ANA, email, usuario });
      for (const [i, email] of ESTRANHOS.entries()) {
        const r = await cadastrar(email, `estranho${i}`);
        assert.deepEqual([r.status, r.body.campo], [400, 'email'], email);
        const t = await bia.post('/api/auth/mudar-email', { senhaAtual: 'senha-forte-123', emailNovo: email });
        assert.deepEqual([t.status, t.body.campo], [400, 'emailNovo'], email);
      }
      for (const [i, email] of DE_VERDADE.entries()) assert.equal((await cadastrar(email, `verdade${i}`)).status, 201, email);
    } finally {
      await amb.fechar();
    }
  });

  test('conta antiga com um e-mail assim continua entrando, recuperando a senha e trocando de e-mail', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      await amb.db.run("UPDATE usuarios SET email = 'ana,velha@exemplo..com' WHERE id = ?", [ana.id]);
      const c = amb.cliente();
      assert.equal((await c.post('/api/auth/entrar', { email: 'ana,velha@exemplo..com', senha: 'senha-forte-123' })).status, 200);
      assert.equal((await c.post('/api/auth/esqueci-senha', { email: 'ana,velha@exemplo..com' })).status, 200);
      assert.deepEqual((await amb.emails()).map((m) => m.para), ['ana,velha@exemplo..com']);
      assert.equal((await c.post('/api/auth/mudar-email', { senhaAtual: 'senha-forte-123', emailNovo: 'ana@exemplo.com' })).status, 200);
    } finally {
      await amb.fechar();
    }
  });
});

describe('limite de tentativas de login', () => {
  test('bloqueia o e-mail depois de 5 erros, mesmo com a senha certa, e libera depois de 15 minutos', async () => {
    const amb = await criarAmbiente();
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      for (let i = 0; i < 5; i++) {
        const r = await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: 'errada' + i });
        assert.equal(r.status, 401);
      }
      const bloqueado = await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
      assert.equal(bloqueado.status, 429);
      assert.equal(bloqueado.body.erro, 'Muitas tentativas de entrar. Espere 15 minutos e tente de novo.');
      assert.equal(bloqueado.headers.get('retry-after'), '900');
      assert.equal(bloqueado.setCookie, null);

      amb.relogio.avancar(14 * MIN);
      const ainda = await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
      assert.equal(ainda.status, 429);
      assert.equal(ainda.body.erro, 'Muitas tentativas de entrar. Espere 1 minuto e tente de novo.');

      amb.relogio.avancar(1 * MIN);
      const liberado = await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha });
      assert.equal(liberado.status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('acertar a senha antes do limite zera a contagem do e-mail', async () => {
    const amb = await criarAmbiente();
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      for (let i = 0; i < 4; i++) await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: 'errada' });
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha })).status, 200);
      for (let i = 0; i < 4; i++) await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: 'errada' });
      assert.equal((await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha })).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  /** Entrar como a Ana a partir de uma rede. */
  const daRede = (amb, rede, senha) => amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha }, { cabecalhos: { 'x-forwarded-for': rede } });

  test('erros de uma rede não impedem a dona da conta de entrar por outra', async () => {
    const amb = await criarAmbiente({ trustProxy: 1 });
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      for (let i = 0; i < 5; i++) assert.equal((await daRede(amb, '203.0.113.7', `errada-${i}`)).status, 401);
      assert.equal((await daRede(amb, '203.0.113.7', ANA.senha)).status, 429);
      assert.equal((await daRede(amb, '198.51.100.9', ANA.senha)).status, 200);
      // Ela ter entrado não devolve tentativas à outra rede.
      assert.equal((await daRede(amb, '203.0.113.7', 'errada-de-novo')).status, 429);
    } finally {
      await amb.fechar();
    }
  });

  test('no IPv6 a rede é o /64: trocar o fim do endereço não dá tentativas novas', async () => {
    const amb = await criarAmbiente({ trustProxy: 1, limitesApi: { leiturasPorMin: 2 } });
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      const status = [];
      for (let i = 1; i <= 6; i++) status.push((await daRede(amb, `2001:db8:1:2:${i}::${i}`, `errada-${i}`)).status);
      assert.deepEqual(status, [401, 401, 401, 401, 401, 429]);
      assert.equal((await daRede(amb, '2001:db8:1:3::1', ANA.senha)).status, 200);
      // O limite geral por rede também.
      const ler = async (ip) => (await amb.cliente().get('/api/regras', { cabecalhos: { 'x-forwarded-for': ip } })).status;
      assert.deepEqual([await ler('2001:db8:9:9::1'), await ler('2001:db8:9:9::2'), await ler('2001:db8:9:9:a:b:c:d'), await ler('2001:db8:9:a::1')], [200, 200, 429, 200]);
    } finally {
      await amb.fechar();
    }
  });

  test('muitas redes na mesma conta: a soma delas tem um teto, que a dona entrar não zera', async () => {
    const amb = await criarAmbiente({ trustProxy: 1, limites: { porEmailTotal: 12 } });
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      const status = [];
      for (let rede = 1; rede <= 3; rede++) {
        for (let i = 0; i < 5; i++) status.push((await daRede(amb, `203.0.113.${rede}`, `errada-${i}`)).status);
        if (rede === 2) assert.equal((await daRede(amb, '198.51.100.9', ANA.senha)).status, 200);
      }
      assert.deepEqual(status, [...Array(12).fill(401), 429, 429, 429]);
      const r = await daRede(amb, '198.51.100.9', ANA.senha);
      assert.deepEqual([r.status, r.body.erro], [429, 'Muitas tentativas de entrar. Espere 15 minutos e tente de novo.']);
      amb.relogio.avancar(15 * MIN);
      assert.equal((await daRede(amb, '198.51.100.9', ANA.senha)).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('30 senhas erradas ao mesmo tempo: só 5 são conferidas, o resto dá 429', async () => {
    const amb = await criarAmbiente();
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      const juntos = await Promise.all(
        Array.from({ length: 30 }, (_, i) => amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: `errada-${i}` })),
      );
      const status = juntos.map((r) => r.status);
      assert.equal(status.filter((s) => s === 401).length, 5);
      assert.equal(status.filter((s) => s === 429).length, 25);
    } finally {
      await amb.fechar();
    }
  });

  test('troca de senha: 30 senhas atuais erradas ao mesmo tempo, só 5 são conferidas', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      const juntos = await Promise.all(
        Array.from({ length: 30 }, (_, i) => ana.put('/api/auth/senha', { senhaAtual: `errada-${i}`, senhaNova: 'senha-nova-789' })),
      );
      const status = juntos.map((r) => r.status);
      assert.equal(status.filter((s) => s === 400).length, 5);
      assert.equal(status.filter((s) => s === 429).length, 25);
    } finally {
      await amb.fechar();
    }
  });

  test('acertar não gasta a vaga do IP', async () => {
    const amb = await criarAmbiente({ limites: { porEmail: 5, porIp: 3, janelaMs: 15 * MIN } });
    try {
      await amb.cliente().post('/api/auth/cadastro', ANA);
      for (let i = 0; i < 5; i++) assert.equal((await amb.cliente().post('/api/auth/entrar', { email: ANA.email, senha: ANA.senha })).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('bloqueia o IP que tenta muitos e-mails diferentes', async () => {
    const amb = await criarAmbiente({ limites: { porEmail: 5, porIp: 3, janelaMs: 15 * MIN } });
    try {
      for (let i = 0; i < 3; i++) {
        const r = await amb.cliente().post('/api/auth/entrar', { email: `x${i}@exemplo.com`, senha: 'qualquer1' });
        assert.equal(r.status, 401);
      }
      const r = await amb.cliente().post('/api/auth/entrar', { email: 'outro@exemplo.com', senha: 'qualquer1' });
      assert.equal(r.status, 429);
    } finally {
      await amb.fechar();
    }
  });
});

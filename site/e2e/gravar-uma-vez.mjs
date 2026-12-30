// Cada botão que grava, no navegador e contra a API de verdade: clique duplo e resposta que se perde gravam uma vez só.
// O de Comentar está em comentar-uma-vez.e2e.mjs. Quem chama é gravar-uma-vez-desktop.e2e.mjs e gravar-uma-vez-celular.e2e.mjs.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, linkDoEmail, pessoaNova, visivel } from './ajuda.mjs';

const SENHA_NOVA = 'outra-senha-456';
const DE_FORA = /\/api\/(notificacoes|previa)/; // gravam sozinhos, sem ninguém apertar nada

export function gravarUmaVez(tela, opcoes) {
  const amb = ambienteDoArquivo();

  /** Uma conta nova na sessão deste contexto. `chamar` fala com a API como ela. */
  async function conta(contexto, prefixo) {
    const p = pessoaNova(prefixo);
    const chamar = async (metodo, caminho, data) => {
      const r = await contexto.request.fetch(`${amb.site}/api${caminho}`, { method: metodo, data });
      return { status: r.status(), corpo: await r.json().catch(() => null) };
    };
    assert.equal((await chamar('POST', '/auth/cadastro', { ...p, aceitouTermos: true })).status, 201);
    return { p, chamar };
  }

  /** A aba de quem aperta o botão e outra pessoa com um post. `escritas`: o que o botão mandou e o servidor respondeu. */
  async function montar(t) {
    const page = await abrirAba(amb, t, opcoes);
    const eu = await conta(page.context(), 'eu');
    const contexto = await amb.navegador.newContext();
    t.after(() => contexto.close());
    const outra = await conta(contexto, 'outra');
    const { post } = (await outra.chamar('POST', '/posts', { url: `https://dev.to/vez/${outra.p.usuario}`, titulo: `Post de ${outra.p.usuario}` })).corpo;
    const escritas = [];
    const naApi = (r) => r.method() !== 'GET' && r.url().includes('/api/') && !DE_FORA.test(r.url());
    /** Liga só depois de a tela estar pronta: o que ela gravou para chegar até ali não conta. */
    const vigiar = () => page.on('request', (r) => naApi(r) && escritas.push(`${r.method()} ${new URL(r.url()).pathname}`));
    /** O próximo envio chega ao servidor, e a resposta (com o cookie que vier nela) se perde no caminho. */
    const perder = () => {
      const caiu = { status: null };
      return page.route((u) => u.pathname.startsWith('/api/'), async (rota) => {
        const r = rota.request();
        if (caiu.status !== null || !naApi(r)) return rota.fallback();
        caiu.status = 0;
        const { host: _, 'content-length': __, ...headers } = await r.allHeaders();
        caiu.status = (await fetch(r.url(), { method: r.method(), headers, body: r.postDataBuffer() ?? undefined })).status;
        return rota.abort();
      }).then(() => caiu);
    };
    return { t, page, eu, outra, post, escritas, vigiar, perder };
  }

  /** Dois toques no mesmo lugar da tela, com o intervalo de uma pessoa (ou colados), caia o segundo onde cair. Acima de 500 ms são dois cliques separados. */
  async function doisToques(page, alvo, intervalo) {
    await alvo.scrollIntoViewIfNeeded();
    await alvo.click({ trial: true }); // espera ficar parado e livre
    const { x, y, width, height } = await alvo.boundingBox();
    const [cx, cy] = [x + width / 2, y + height / 2];
    if (opcoes.hasTouch) {
      await page.touchscreen.tap(cx, cy);
      if (intervalo) await page.waitForTimeout(intervalo);
      await page.touchscreen.tap(cx, cy);
      return;
    }
    await page.mouse.move(cx, cy);
    for (const vez of [1, 2]) {
      const clickCount = intervalo > 500 ? 1 : vez;
      await page.mouse.down({ clickCount });
      await page.mouse.up({ clickCount });
      if (vez === 1 && intervalo) await page.waitForTimeout(intervalo);
    }
  }

  const botao = (page, name) => page.getByRole('button', { name });
  // abrir: leva até o botão. alvo: o botão, com o nome que ele tem antes e depois de falhar. pronto: a tela diz que deu certo.
  // gravado: confere no servidor que ficou uma vez só. falhou: a tela diz que a resposta não chegou.
  const CASOS = {
    'curtir no post': {
      abrir: ({ page, post }) => page.goto(`${amb.site}/p/${post.id}`),
      alvo: ({ page }) => botao(page, /^Curtir, \d+ curtidas?/),
      pronto: ({ page }) => visivel(page.getByRole('button', { name: 'Curtir, 1 curtida', pressed: true })),
      falhou: ({ page }) => visivel(page.getByText('Não deu para curtir. Confira a conexão.')),
      gravado: async ({ post, outra }) => assert.equal((await outra.chamar('GET', `/posts/${post.id}?comentarios=0`)).corpo.post.curtidas, 1),
    },
    'curtir no Feed': {
      abrir: ({ page }) => page.goto(`${amb.site}/feed`),
      alvo: ({ page, post }) => page.getByRole('article', { name: post.titulo }).getByRole('button', { name: /^Curtir/ }),
      pronto: ({ page, post }) => visivel(page.getByRole('article', { name: post.titulo }).getByRole('button', { name: /^Curtir/, pressed: true })),
      falhou: ({ page }) => visivel(page.getByText('Não deu para curtir. Confira a conexão.')),
      gravado: async ({ post, outra }) => assert.equal((await outra.chamar('GET', `/posts/${post.id}?comentarios=0`)).corpo.post.curtidas, 1),
    },
    seguir: {
      abrir: ({ page, outra }) => page.goto(`${amb.site}/u/${outra.p.usuario}`),
      alvo: ({ page }) => page.locator('.btn--seguir').first(),
      pronto: ({ page }) => visivel(page.locator('.btn--seguindo').first()),
      falhou: ({ page }) => visivel(page.getByText('Não deu para seguir. Confira a conexão.')),
      gravado: async ({ outra }) => assert.equal((await outra.chamar('GET', `/usuarios/${outra.p.usuario}/seguidores`)).corpo.total, 1),
    },
    postar: {
      abrir: async ({ page, eu }) => {
        await page.goto(`${amb.site}/postar`);
        await page.getByLabel('Link do post').fill(`https://dev.to/vez/${eu.p.usuario}`);
        await botao(page, 'Conferir o post').click();
        await page.getByLabel('Título').fill('Meu post, uma vez só');
      },
      alvo: ({ page }) => botao(page, /^(Publicar|Tentar de novo)/),
      pronto: ({ page }) => visivel(page.getByRole('heading', { name: 'Seu post está no feed' })),
      falhou: ({ page }) => visivel(page.getByText(/conexão falhou/).first()),
      gravado: async ({ eu, outra }) => assert.equal((await outra.chamar('GET', `/usuarios/${eu.p.usuario}`)).corpo.posts.length, 1),
    },
    'resgatar prêmio': {
      abrir: async ({ page, eu, post }) => {
        await eu.chamar('POST', `/posts/${post.id}/curtida`); // 20 pontos
        await page.goto(`${amb.site}/premios`);
        await botao(page, 'Resgatar Adesivos EngajaDev').click();
      },
      alvo: ({ page }) => page.getByRole('dialog').getByRole('button', { name: /^(Confirmar resgate|Conferir|Tentar de novo)$/ }),
      pronto: ({ page }) => visivel(page.getByRole('dialog', { name: 'Resgate confirmado' })),
      falhou: null, // a tela confere sozinha: o resgate perdido já aparece como confirmado
      gravado: async ({ eu }) => {
        const { saldo, resgates } = (await eu.chamar('GET', '/carteira')).corpo;
        assert.deepEqual([saldo, resgates.length], [5, 1]);
      },
    },
    denunciar: {
      abrir: async ({ page, post }) => {
        await page.goto(`${amb.site}/p/${post.id}`);
        await botao(page, 'Denunciar').click();
        await page.getByRole('radio', { name: 'Spam ou propaganda' }).check();
      },
      alvo: ({ page }) => botao(page, 'Enviar denúncia'),
      pronto: ({ page }) => visivel(botao(page, 'Denunciado')),
      falhou: ({ page }) => visivel(page.getByText('Não deu para enviar: a conexão falhou. É só tentar de novo.')),
      depoisDePerder: ({ page }) => visivel(page.getByText(/Você já denunciou este post/)),
      gravado: async ({ eu, post }) => assert.equal((await eu.chamar('POST', `/posts/${post.id}/denuncias`, { motivo: 'spam' })).status, 409),
    },
    'apagar comentário': {
      abrir: async ({ page, eu, outra, post }) => {
        await outra.chamar('POST', `/posts/${post.id}/comentarios`, { texto: 'Este comentário fica no post.' });
        await eu.chamar('POST', `/posts/${post.id}/comentarios`, { texto: 'Este comentário vai sair do post.' });
        await page.goto(`${amb.site}/p/${post.id}`);
        await botao(page, 'Apagar seu comentário').click();
      },
      alvo: ({ page }) => page.getByRole('dialog').getByRole('button', { name: /^(Apagar comentário|Tentar de novo)$/ }),
      pronto: ({ page }) => page.locator('.comentario[data-id]').getByText('Este comentário vai sair do post.').waitFor({ state: 'detached' }),
      falhou: ({ page }) => visivel(page.getByText('A conexão falhou antes da resposta. Tente de novo: se já tiver sido feito, nada se repete.')),
      gravado: async ({ page, outra, post }) => {
        assert.deepEqual((await outra.chamar('GET', `/posts/${post.id}`)).corpo.comentarios.map((c) => c.texto), ['Este comentário fica no post.']);
        await visivel(page.getByRole('heading', { name: 'Comentários · 1', exact: true }));
      },
    },
    'trocar senha': {
      abrir: async ({ page, eu }) => {
        await page.goto(`${amb.site}/conta`);
        await botao(page, 'Trocar senha').click();
        await page.getByLabel('Senha atual').fill(eu.p.senha);
        await page.getByLabel('Senha nova', { exact: true }).fill(SENHA_NOVA);
        await page.getByLabel('Repita a senha nova').fill(SENHA_NOVA);
      },
      alvo: ({ page }) => botao(page, 'Trocar senha'),
      pronto: ({ page }) => visivel(page.getByText('Senha trocada.')),
      perdaEm: 'conta-sem-resposta.e2e.mjs', // com a conexão caindo de verdade: aqui o cookie da resposta perdida chegaria ao navegador
      gravado: async ({ eu }) => {
        const entrar = async (senha) => (await fetch(`${amb.api}/api/auth/entrar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: eu.p.email, senha }) })).status;
        assert.deepEqual([await entrar(SENHA_NOVA), await entrar(eu.p.senha)], [200, 401]);
      },
    },
    'mudar e-mail': {
      abrir: async ({ page, eu }) => {
        await page.goto(`${amb.site}/conta`);
        await botao(page, 'Trocar e-mail').click();
        await page.getByLabel('E-mail novo').fill(`novo.${eu.p.email}`);
        await page.getByLabel('Sua senha').fill(eu.p.senha);
      },
      alvo: ({ page }) => botao(page, 'Enviar link ao e-mail novo'),
      pronto: ({ page, eu }) => visivel(page.getByText(`Enviamos um link para novo.${eu.p.email}.`)),
      falhou: ({ page }) => visivel(page.getByText('Sem conexão com o servidor. Confira sua internet e tente de novo.')),
      gravado: async ({ eu }) => {
        assert.equal((await eu.chamar('GET', '/auth/eu')).corpo.emailPendente, `novo.${eu.p.email}`);
        const token = new URLSearchParams(new URL(await linkDoEmail(amb, `novo.${eu.p.email}`, '/confirmar-email')).hash.slice(1)).get('token');
        assert.equal((await eu.chamar('POST', '/auth/confirmar-email', { token })).status, 200);
      },
    },
    'excluir conta': {
      abrir: async ({ page, eu }) => {
        await page.goto(`${amb.site}/conta`);
        await botao(page, 'Excluir minha conta').click();
        await page.getByRole('dialog').getByLabel('Confirme com sua senha').fill(eu.p.senha);
      },
      alvo: ({ page }) => page.getByRole('dialog').getByRole('button', { name: 'Excluir minha conta' }),
      pronto: ({ page }) => page.waitForURL('**/entrar?conta=excluida'),
      // sem `falhou`: sem sessão não dá para saber se a conta foi excluída, e o Entrar diz isso
      depoisDePerder: ({ page }) => page.waitForURL('**/entrar?sessao=exclusao'),
      gravado: async ({ eu, outra }) => assert.equal((await outra.chamar('GET', `/usuarios/${eu.p.usuario}`)).status, 404),
    },
  };

  describe(`cada botão grava uma vez só: ${tela}`, () => {
    test('curtir e seguir: desfazer com um toque separado continua valendo', async (t) => {
      const c = await montar(t);
      const { page } = c;
      for (const nome of ['curtir no Feed', 'curtir no post', 'seguir']) {
        await CASOS[nome].abrir(c);
        const alvo = nome === 'curtir no post' ? botao(page, /^Curtir, \d+ curtidas?/) : CASOS[nome].alvo(c);
        await doisToques(page, alvo, 700);
        await page.waitForTimeout(400);
        assert.ok((await alvo.getAttribute('aria-pressed')) === 'false' || /^Seguir\b/.test(await alvo.innerText()), nome);
      }
      assert.equal((await c.outra.chamar('GET', `/posts/${c.post.id}?comentarios=0`)).corpo.post.curtidas, 0);
      assert.equal((await c.outra.chamar('GET', `/usuarios/${c.outra.p.usuario}/seguidores`)).corpo.total, 0);
    });

    for (const [nome, caso] of Object.entries(CASOS)) {
      for (const [como, intervalo] of [['dois toques colados', 0], ['clique duplo de uma pessoa', 130]]) {
        test(`${nome}: ${como}`, async (t) => {
          const c = await montar(t);
          await caso.abrir(c);
          c.vigiar();
          await doisToques(c.page, caso.alvo(c), intervalo);
          await caso.pronto(c);
          await c.page.waitForTimeout(400);
          assert.equal(c.escritas.length, 1, `um envio só: ${c.escritas.join(', ')}`);
          await caso.pronto(c); // e continua assim
          await caso.gravado(c);
        });
      }

      if (!caso.perdaEm) test(`${nome}: a resposta se perde e a pessoa tenta de novo`, async (t) => {
        const c = await montar(t);
        await caso.abrir(c);
        const caiu = await c.perder();
        await caso.alvo(c).click();
        if (caso.falhou) {
          await caso.falhou(c);
          await c.page.waitForTimeout(500); // o tempo de ler o aviso
          await caso.alvo(c).click();
          await (caso.depoisDePerder ?? caso.pronto)(c);
        } else await (caso.depoisDePerder ?? caso.pronto)(c);
        assert.ok(caiu.status >= 200 && caiu.status < 300, `o servidor tinha gravado (${caiu.status})`);
        await caso.gravado(c);
      });
    }

    for (const [como, intervalo] of [['dois toques colados', 0], ['clique duplo de uma pessoa', 130]]) {
      test(`trocar e remover foto: ${como}`, async (t) => {
        const c = await montar(t);
        const { page, eu } = c;
        await page.goto(`${amb.site}/conta`);
        const escolher = await arquivoDeFoto(page);
        c.vigiar();
        await Promise.all([escolher(), escolher()]);
        await visivel(botao(page, 'Trocar foto'));
        await visivel(botao(page, 'Remover foto'));
        await page.waitForTimeout(400);
        assert.deepEqual(c.escritas, ['PUT /api/conta/foto']);
        assert.ok((await eu.chamar('GET', '/auth/eu')).corpo.foto);
        await doisToques(page, botao(page, 'Remover foto'), intervalo);
        await visivel(botao(page, 'Adicionar foto'));
        await page.waitForTimeout(400);
        assert.deepEqual(c.escritas, ['PUT /api/conta/foto', 'DELETE /api/conta/foto']);
        assert.equal((await eu.chamar('GET', '/auth/eu')).corpo.foto, null);
      });
    }

    test('trocar foto: a resposta se perde e a pessoa tenta de novo', async (t) => {
      const c = await montar(t);
      await c.page.goto(`${amb.site}/conta`);
      const escolher = await arquivoDeFoto(c.page);
      const caiu = await c.perder();
      await escolher();
      await visivel(c.page.getByText('Sem conexão com o servidor. Confira sua internet e tente de novo.'));
      assert.equal(caiu.status, 200);
      await escolher();
      await visivel(botao(c.page, 'Trocar foto'));
      const { foto } = (await c.eu.chamar('GET', '/auth/eu')).corpo;
      assert.equal(await c.page.locator('img.foto-perfil').getAttribute('src'), foto, 'a da tela é a do servidor');
    });

    // O clique duplo no botão que abre a janela não pode cair no botão de dentro dela, que é o que grava.
    for (const [nome, ate, abridor] of [
      ['resgatar', ({ page }) => page.goto(`${amb.site}/premios`), ({ page }) => botao(page, 'Resgatar Adesivos EngajaDev')],
      ['apagar comentário', ({ page, post }) => page.goto(`${amb.site}/p/${post.id}`), ({ page }) => botao(page, 'Apagar seu comentário')],
      ['denunciar', ({ page, post }) => page.goto(`${amb.site}/p/${post.id}`), ({ page }) => botao(page, 'Denunciar')],
      ['excluir conta', ({ page }) => page.goto(`${amb.site}/conta`), ({ page }) => botao(page, 'Excluir minha conta')],
    ]) {
      test(`${nome}: clique duplo no botão que abre a janela não grava nada`, async (t) => {
        const c = await montar(t);
        await c.eu.chamar('POST', `/posts/${c.post.id}/curtida`);
        await c.eu.chamar('POST', `/posts/${c.post.id}/comentarios`, { texto: 'Este comentário tem de continuar aqui.' });
        await ate(c);
        c.vigiar();
        await doisToques(c.page, abridor(c), 130);
        await c.page.waitForTimeout(600);
        assert.deepEqual(c.escritas, []);
        await visivel(c.page.getByRole('dialog')); // e a janela fica aberta
        // depois, tocar no fundo continua fechando
        await c.page.locator('.veu').click({ position: { x: 4, y: 4 } });
        await c.page.getByRole('dialog').waitFor({ state: 'detached' });
      });
    }

    // No celular a janela ocupa o pé da tela inteiro: o "Resgatar" que estava ali fica debaixo do "Confirmar resgate".
    test('resgatar: clique duplo no botão que está no lugar do Confirmar não pede o prêmio', async (t) => {
      const c = await montar(t);
      const { page } = c;
      await c.eu.chamar('POST', `/posts/${c.post.id}/curtida`);
      await page.goto(`${amb.site}/premios`);
      const abridor = botao(page, 'Resgatar Adesivos EngajaDev');
      await abridor.click();
      const confirmar = botao(page, 'Confirmar resgate');
      const janela = page.getByRole('dialog');
      const alvo = await confirmar.boundingBox();
      await botao(page, 'Cancelar').click();
      await janela.waitFor({ state: 'detached' });
      const antes = await abridor.boundingBox();
      await page.evaluate(([x, y]) => Object.assign(document.querySelector('.premios').style, { position: 'relative', left: `${x}px`, top: `${y}px` }), [alvo.x + alvo.width / 2 - antes.x - antes.width / 2, alvo.y + alvo.height / 2 - antes.y - antes.height / 2]);
      // a barra de baixo ficaria por cima do botão
      await page.addStyleTag({ content: 'nav { visibility: hidden }' });
      const { x, y, width, height } = await abridor.boundingBox();
      const toque = () => (opcoes.hasTouch ? page.touchscreen.tap(x + width / 2, y + height / 2) : page.mouse.click(x + width / 2, y + height / 2));
      c.vigiar();
      await toque();
      await page.waitForTimeout(130);
      await toque();
      await page.waitForTimeout(600);
      assert.deepEqual(c.escritas, []);
      await visivel(confirmar);
      await confirmar.click(); // e depois o botão vale
      await visivel(page.getByRole('dialog', { name: 'Resgate confirmado' }));
      assert.equal(c.escritas.length, 1);
    });
  });

  /** Uma foto feita na página; devolve a função que a escolhe no campo. */
  async function arquivoDeFoto(page) {
    const campo = page.getByLabel('Escolher a foto de perfil');
    await campo.waitFor({ state: 'attached' });
    const base64 = await page.evaluate(() => {
      const c = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
      c.getContext('2d').fillRect(0, 0, 800, 800);
      return c.toDataURL('image/jpeg').split(',')[1];
    });
    return () => campo.setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
  }
}

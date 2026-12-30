// Fluxos no navegador: o histórico do coração (abrir, fechar, seguir de volta), seguir no perfil e a foto de quem posta na capa
// do Feed. No computador e no celular, contra a API de verdade. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, caixas, criarContaNoFeed, pessoaNova, titulo, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = {
  computador: { viewport: { width: 1440, height: 900 } },
  celular: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};

/** Uma pessoa nova, já no Feed. `chamar` faz o pedido à API com a sessão dela e confere a resposta. */
async function pessoaNoFeed(t, prefixo, tela) {
  const page = await abrirAba(amb, t, TELAS[tela]);
  const p = pessoaNova(prefixo);
  await criarContaNoFeed(page, amb.site, p);
  const chamar = async (metodo, caminho, data) => {
    const r = await page.request.fetch(`${amb.site}/api${caminho}`, { method: metodo, data, headers: { origin: amb.site } });
    assert.ok(r.ok(), `${metodo} ${caminho}: ${r.status()} ${await r.text()}`);
    return r.json();
  };
  return { page, p, chamar };
}
const segue = async (quem, usuario) => (await quem.chamar('GET', `/usuarios/${quem.p.usuario}/seguindo`)).pessoas.some((x) => x.usuario === usuario);
async function ateSer(ler, esperado, oque) {
  let valor;
  for (let i = 0; i < 50; i += 1) {
    valor = await ler();
    if (valor === esperado) return;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  assert.equal(valor, esperado, oque);
}
const semRolagemLateral = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

describe('histórico', () => {
  test('computador: o coração abre o painel; fecha no Esc, fora dele e no próprio coração', async (t) => {
    const { page } = await pessoaNoFeed(t, 'painel', 'computador');
    const coracao = page.getByRole('banner').getByRole('button', { name: /^Histórico/ });
    const painel = page.getByRole('dialog', { name: 'Histórico' });
    const fechou = async () => {
      await painel.waitFor({ state: 'detached' });
      assert.equal(await coracao.getAttribute('aria-expanded'), 'false');
      assert.equal(new URL(page.url()).pathname, '/feed');
    };

    await coracao.click();
    await visivel(painel.getByRole('heading', { name: 'Nada por aqui ainda' }));
    assert.equal(await coracao.getAttribute('aria-expanded'), 'true');
    assert.equal(new URL(page.url()).pathname, '/feed', 'o Feed continua atrás');
    await page.keyboard.press('Escape');
    await fechou();
    assert.match(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Histórico/, 'o foco volta ao coração');

    await coracao.click();
    await visivel(painel);
    await page.mouse.click(300, 600);
    await fechou();

    await coracao.click();
    await visivel(painel);
    await coracao.click();
    await fechou();
  });

  test('celular: o coração abre a tela do histórico e, de novo, volta para onde a pessoa estava', async (t) => {
    const { page } = await pessoaNoFeed(t, 'tela', 'celular');
    const coracao = page.getByRole('banner').getByRole('link', { name: /^Histórico/ });
    await page.goto(`${amb.site}/placar`);
    await coracao.tap();
    await page.waitForURL('**/notificacoes');
    await visivel(page.getByRole('heading', { name: 'Histórico', level: 1 }));
    await visivel(page.getByRole('heading', { name: 'Nada por aqui ainda' }));
    assert.equal(await coracao.getAttribute('aria-current'), 'page');
    await coracao.tap();
    await page.waitForURL('**/placar');
    // aberta pelo endereço, não há para onde voltar: vai ao Feed
    await page.goto('about:blank');
    const nova = await page.context().newPage();
    await nova.goto(`${amb.site}/notificacoes`);
    await nova.getByRole('banner').getByRole('link', { name: /^Histórico/ }).tap();
    await nova.waitForURL('**/feed');
  });

  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: quem começou a seguir aparece, e dá para seguir de volta ali mesmo`, async (t) => {
      const dona = await pessoaNoFeed(t, 'dona', tela);
      const fa = await pessoaNoFeed(t, 'fa', 'computador');
      // foto pequena: só existe a do avatar
      const pequena = await fa.page.evaluate(() => Object.assign(document.createElement('canvas'), { width: 128, height: 128 }).toDataURL('image/jpeg').split(',')[1]);
      assert.equal((await fa.chamar('PUT', '/conta/foto', { pequena })).fotoGrande, null);
      await fa.chamar('POST', `/usuarios/${dona.p.usuario}/seguir`, {});

      const { page } = dona;
      await page.reload();
      const papel = tela === 'celular' ? 'link' : 'button';
      await page.getByRole('banner').getByRole(papel, { name: 'Histórico: 1 novidade', exact: true }).click();
      const historico = tela === 'celular' ? page.locator('#conteudo') : page.getByRole('dialog', { name: 'Histórico' });
      await visivel(historico.getByRole('heading', { name: 'Começaram a seguir você' }));
      await visivel(historico.getByRole('link', { name: new RegExp(fa.p.nome) }));
      const [quadro, foto] = await Promise.all(['.historico__foto', '.historico__foto > img'].map((s) => historico.locator(s).boundingBox()));
      // a foto do avatar não tem tamanho para encher o quadro: fica num círculo, no meio dele
      const lado = tela === 'celular' ? 88 : 44;
      assert.deepEqual([foto.width, foto.height], [lado, lado], 'a foto pequena não estica');
      assert.equal(await historico.locator('.historico__foto > img').evaluate((i) => parseFloat(getComputedStyle(i).borderRadius) * (getComputedStyle(i).borderRadius.endsWith('%') ? i.offsetWidth / 100 : 1) >= i.offsetWidth / 2), true, 'em círculo');
      for (const [eixo, medida] of [['x', 'width'], ['y', 'height']]) assert.ok(Math.abs(foto[eixo] + foto[medida] / 2 - quadro[eixo] - quadro[medida] / 2) <= 1, 'no meio do quadro');
      const seguir = historico.getByRole('button', { name: `Seguir ${fa.p.nome}` });
      assert.equal(await seguir.getAttribute('aria-pressed'), 'false');
      assert.ok(await semRolagemLateral(page), 'sem rolagem lateral');
      const area = await seguir.boundingBox();
      assert.ok(area.width >= 44 && area.height >= 44, `o botão tem ${area.width} x ${area.height}`);

      await seguir.click();
      await ateSer(() => seguir.getAttribute('aria-pressed'), 'true');
      await ateSer(() => segue(dona, fa.p.usuario), true, 'o servidor guardou');
      await page.reload();
      await page.getByRole('banner').getByRole(papel, { name: 'Histórico', exact: true }).waitFor(); // visto: a bolinha some

      // tocar de novo deixa de seguir
      if (tela === 'computador') await page.getByRole('banner').getByRole(papel, { name: 'Histórico', exact: true }).click();
      await ateSer(() => seguir.getAttribute('aria-pressed'), 'true', 'continua depois de recarregar');
      await seguir.click();
      await ateSer(() => segue(dona, fa.p.usuario), false, 'o servidor tirou');
    });
  }
});

describe('seguir no perfil', () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: seguir muda o botão e o número, entra nas listas e se desfaz`, async (t) => {
      const eu = await pessoaNoFeed(t, 'segue', tela);
      const outra = await pessoaNoFeed(t, 'seguida', 'computador');
      const { page } = eu;
      await page.goto(`${amb.site}/u/${outra.p.usuario}`);
      const botao = page.getByRole('button', { name: new RegExp(`^(Seguir|Seguindo) ${outra.p.nome}$`) });
      const numero = page.getByRole('link', { name: /^\d+ seguidore?s?$/ });
      await visivel(botao);
      assert.match(await botao.innerText(), /^Seguir\b/);
      const largura = (await botao.boundingBox()).width;
      await botao.click();
      await visivel(page.getByRole('button', { name: `Seguindo ${outra.p.nome}` }));
      assert.equal((await botao.boundingBox()).width, largura, 'a largura não muda');
      await ateSer(async () => (await numero.innerText()).replace(/\s+/g, ' ').trim(), '1 seguidor');
      await ateSer(() => segue(eu, outra.p.usuario), true, 'o servidor guardou');

      // o número abre a lista por cima do perfil; o Esc devolve o perfil
      await numero.click();
      await page.waitForURL(`**/u/${outra.p.usuario}/seguidores`);
      const lista = page.getByRole('dialog');
      await visivel(lista.getByText(eu.p.nome));
      await page.keyboard.press('Escape');
      await page.waitForURL(`**/u/${outra.p.usuario}`);
      await ateSer(() => numero.evaluate((n) => n === document.activeElement), true, 'o foco volta ao número que abriu a lista');

      await page.waitForTimeout(400); // até 350 ms do primeiro, o segundo clique seria clique duplo e não contaria
      await botao.click();
      await visivel(page.getByRole('button', { name: `Seguir ${outra.p.nome}` }));
      await ateSer(() => segue(eu, outra.p.usuario), false, 'o servidor tirou');
      await page.reload();
      await visivel(botao);
      assert.match(await botao.innerText(), /^Seguir\b/);
      // no próprio perfil não há o que seguir
      await page.goto(`${amb.site}/u/${eu.p.usuario}`);
      await visivel(page.getByRole('heading', { level: 1, name: eu.p.nome }));
      assert.equal(await page.getByRole('button', { name: /^Segui(r|ndo)/ }).count(), 0);
    });
  }
});

describe('medidas das telas', () => {
  test('Feed, Prêmios e perfil na largura da página, post aberto na coluna dele, botão do perfil no cartão da pessoa, e o respiro no alto do Placar, dos Prêmios e da Carteira', async (t) => {
    const eu = await pessoaNoFeed(t, 'medida', 'computador');
    const outra = await pessoaNoFeed(t, 'vizinha', 'computador');
    const { post } = await outra.chamar('POST', '/posts', { url: 'https://exemplo.com/medidas', titulo: 'Medidas da capa' });
    const { page } = eu;
    for (const [width, height, coluna] of [[1100, 900, 1008], [1366, 768, 1252], [1440, 900, 1320], [1920, 903, 1760], [2560, 1300, 2040], [390, 844, 370]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${amb.site}/feed`);
      const [noFeed] = await caixas(page, '.capa:not(.esqueleto)');
      assert.equal(Math.round(noFeed.width), coluna, `Feed em ${width}`);
      await page.goto(`${amb.site}/p/${post.id}`);
      const [noPost] = await caixas(page, '.capa:not(.esqueleto)');
      assert.equal(Math.round(noPost.width), coluna, `capa do post em ${width}`);
      assert.ok(Math.abs(noPost.x * 2 + noPost.width - width) < 2, `capa do post no centro em ${width}`);
      if (width === 390) assert.ok(Math.abs(noPost.height - noFeed.height) < 1, 'no celular, a capa do post é a do Feed');
      for (const quem of [eu, outra]) {
        await page.goto(`${amb.site}/u/${quem.p.usuario}`);
        const [nome, botao, pagina] = await caixas(page, '#nome-perfil', '.perfil-topo__acoes .btn:not(.btn--texto)', '.perfil-preto');
        assert.ok(botao.height >= 44, 'o botão tem o alvo de toque');
        assert.ok(await semRolagemLateral(page), `perfil em ${width} sem rolagem lateral`);
        if (width === 390) {
          assert.equal(Math.round(botao.width), 330, 'no celular o botão ocupa a largura do cartão');
          continue;
        }
        const [cartao, painel] = await caixas(page, '.perfil-topo', '#perfil-painel');
        assert.equal(Math.round(pagina.width), coluna, `perfil em ${width}`);
        assert.ok(botao.x >= cartao.x && botao.x + botao.width <= cartao.x + cartao.width, 'o botão fica dentro do cartão da pessoa');
        assert.ok(painel.x > cartao.x + cartao.width, `os posts ficam ao lado da pessoa em ${width}`);
        // na tela larga, com um post só, a página são duas metades e o botão cabe ao lado do nome
        if (width >= 1600 && quem === outra) assert.ok(botao.x > nome.x, `o botão fica ao lado do nome em ${width}`);
        else assert.ok(botao.y > nome.y + nome.height, `o botão fica embaixo do nome em ${width}`);
      }
      if (width === 390) continue;
      // 40 no Placar novo; nos Prêmios a primeira coisa é o "Voltar à Carteira", com 28 até a área de toque dele, como no desenho; na Carteira, o saldo ao lado do título e, em três partes, o título
      for (const [rota, respiro, primeiro] of [['placar', 40, 'h1'], ['premios', 28, '.premios .modelo__voltar'], ['carteira', 52, width < 1600 ? '.carteira .pontos__saldo' : 'h1']]) {
        await page.goto(`${amb.site}/${rota}`);
        const [topo, alto] = await caixas(page, 'header', primeiro);
        assert.equal(Math.round(alto.y - topo.y - topo.height), respiro, `${rota} em ${width}`);
      }
      await page.goto(`${amb.site}/premios`);
      const [premios] = await caixas(page, '.premios');
      assert.equal(Math.round(premios.width), coluna, `Prêmios em ${width}`);
    }
  });
});

describe('foto de quem posta', () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: entra na capa do Feed para todo mundo, troca e sai quando é removida`, async (t) => {
      const autora = await pessoaNoFeed(t, 'autora', tela);
      const leitora = await pessoaNoFeed(t, 'leitora', tela);
      const nomePost = `Capa com foto no ${tela}`;
      const numero = tela === 'celular' ? '7300000000000000001' : '7300000000000000002'; // o LinkedIn repete o post pelo número
      await autora.chamar('POST', '/posts', { url: `https://www.linkedin.com/posts/${autora.p.usuario}_capa-activity-${numero}-abcd`, titulo: nomePost });

      /** O endereço da foto na capa que a leitora vê, já desenhada; null sem foto. */
      const naCapa = async () => {
        await leitora.page.goto(`${amb.site}/feed`);
        const post = titulo(leitora.page, nomePost);
        await visivel(post);
        const rosto = post.locator('.capa__rosto img');
        if (!(await rosto.count())) return null;
        await rosto.evaluate((img) => img.decode());
        assert.equal(await rosto.evaluate((img) => getComputedStyle(img).filter.includes('azul-do-retrato')), true, 'a foto da capa é azul');
        return rosto.getAttribute('src');
      };
      const enviar = async (cor) => {
        const { page } = autora;
        await page.goto(`${amb.site}/conta`);
        const imagem = await page.evaluate((c) => {
          const tela = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
          const p = tela.getContext('2d');
          p.fillStyle = c;
          p.fillRect(0, 0, 800, 800);
          return tela.toDataURL('image/jpeg').split(',')[1];
        }, cor);
        const guardada = page.waitForResponse((r) => r.url().endsWith('/api/conta/foto'));
        await page.getByLabel('Escolher a foto de perfil').setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(imagem, 'base64') });
        assert.equal((await guardada).status(), 200);
        await visivel(page.getByRole('button', { name: 'Trocar foto' }));
      };

      assert.equal(await naCapa(), null, 'sem foto, a capa é só texto');
      await enviar('#a63');
      const uma = await naCapa();
      assert.ok(uma, 'a foto entrou na capa');
      assert.ok(await semRolagemLateral(leitora.page), 'sem rolagem lateral');
      await enviar('#36a');
      const duas = await naCapa();
      assert.ok(duas && duas !== uma, 'a foto trocada entrou no lugar da outra');
      await autora.page.getByRole('button', { name: 'Remover foto' }).click();
      await visivel(autora.page.getByRole('button', { name: 'Adicionar foto' }));
      assert.equal(await naCapa(), null, 'removida, não aparece mais');
      assert.equal((await leitora.page.request.get(`${amb.site}${duas}`)).status(), 404);
    });
  }
});

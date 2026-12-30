// O voltar do aparelho e do navegador, no celular e no computador: volta ao mesmo lugar da lista, fecha primeiro a janela que
// está aberta, e o post aberto pelo perfil volta ao perfil. Contra a API de verdade. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SENHA_EXEMPLO } from './ambiente.mjs';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, entrar, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = {
  celular: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  computador: { viewport: { width: 1440, height: 700 } },
};
/** Ana, das contas de exemplo (tem posts, histórico e prêmios à vista), já no Feed. */
async function anaNoFeed(t, tela = 'celular') {
  const page = await abrirAba(amb, t, TELAS[tela]);
  page.setDefaultTimeout(8_000);
  await entrar(page, amb.site, 'anadev@exemplo.com');
  await visivel(page.locator('.post').first());
  return page;
}
const caminho = (page) => new URL(page.url()).pathname;
const altura = (page) => page.evaluate(() => Math.round(window.scrollY));
const menu = (page, nome) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: nome, exact: true });

/** Rola até `y` (ou o fim da página) e espera a rolagem parar. Devolve onde parou. */
async function rolar(page, y) {
  await page.waitForFunction(() => document.documentElement.scrollHeight > innerHeight + 200);
  await page.evaluate((alvo) => window.scrollTo({ top: alvo, behavior: 'instant' }), y);
  await page.waitForTimeout(150);
  const parou = await altura(page);
  assert.ok(parou > 100, `rolou até ${parou}`);
  return parou;
}
async function noLugar(page, y, onde) {
  await page.waitForFunction((alvo) => Math.abs(window.scrollY - alvo) <= 2, y, { timeout: 8_000 }).catch(() => {});
  await page.waitForTimeout(400); // e continua lá depois que a lista termina de chegar
  const agora = await altura(page);
  assert.ok(Math.abs(agora - y) <= 2, `${onde}: estava em ${y} e voltou em ${agora}`);
}

describe('voltar e avançar', { concurrency: 3 }, () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: Feed e Placar voltam no mesmo lugar da lista; tela nova abre no alto`, async (t) => {
      const page = await anaNoFeed(t, tela);
      const noFeed = await rolar(page, 1500);
      await menu(page, 'Placar').click();
      await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
      await noLugar(page, 0, 'Placar, aberto agora');
      const noPlacar = await rolar(page, 400);
      await menu(page, 'Carteira').click();
      await visivel(page.getByRole('heading', { level: 1, name: /Carteira/ }));
      await page.goBack();
      await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
      await noLugar(page, noPlacar, 'Placar');
      await page.goBack();
      await visivel(page.locator('.post').first());
      await noLugar(page, noFeed, 'Feed');
      await page.goForward();
      await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
      await noLugar(page, noPlacar, 'Placar, ao avançar');
    });
  }

  test('Histórico: abrir um post e voltar cai no mesmo lugar', async (t) => {
    const page = await anaNoFeed(t);
    // alguém comenta nos posts da Ana, para o histórico dela passar de uma tela
    const outra = await abrirAba(amb, t, TELAS.celular);
    await criarContaNoFeed(outra, amb.site, pessoaNova('comenta'));
    const { posts } = await (await page.request.get(`${amb.site}/api/usuarios/ana_dev`)).json();
    for (const p of posts) {
      const r = await outra.request.post(`${amb.site}/api/posts/${p.id}/comentarios`, { data: { texto: `Gostei muito do que você escreveu aqui. ${'Vou testar no meu projeto. '.repeat(12)}` }, headers: { origin: amb.site } });
      assert.ok(r.ok(), await r.text());
    }
    await page.getByRole('banner').getByRole('link', { name: /^Histórico/ }).click();
    await visivel(page.locator('.meu-post').first());
    const y = await rolar(page, 300);
    await page.locator('.meu-post__titulo').last().evaluate((a) => a.click());
    await page.waitForURL('**/p/*');
    await visivel(page.locator('.comentar-caixa'));
    await noLugar(page, 0, 'post, aberto agora');
    await page.goBack();
    await noLugar(page, y, 'Histórico');
  });

  test('fechar o post aberto no Feed não mexe no lugar da lista', async (t) => {
    const page = await anaNoFeed(t);
    const y = await rolar(page, 1500);
    await page.evaluate(() => [...document.querySelectorAll('.post__comentar')].find((a) => a.getBoundingClientRect().top > 0).click());
    await visivel(page.locator('.gaveta'));
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    await noLugar(page, y, 'Feed, depois de fechar no X');
    await page.evaluate(() => [...document.querySelectorAll('.post__comentar')].find((a) => a.getBoundingClientRect().top > 0).click());
    await visivel(page.locator('.gaveta'));
    await page.goBack();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    await noLugar(page, y, 'Feed, depois do voltar');
  });
});

describe('post aberto pelo perfil', { concurrency: 3 }, () => {
  const linha = (page) => page.locator('.card-post__link').last();
  for (const [como, fechar, saida = linha] of [
    ['no X', (page) => page.getByRole('button', { name: 'Fechar', exact: true }).click()],
    ['no Esc', (page) => page.keyboard.press('Escape')],
    ['no voltar', (page) => page.goBack()],
    ['no Esc, aberto pelo cartão do post mais recente,', (page) => page.keyboard.press('Escape'), (page) => page.locator('.post__comentar')],
  ]) {
    test(`fechar ${como} volta ao perfil, no mesmo lugar e com o foco no post`, async (t) => {
      const page = await anaNoFeed(t);
      await menu(page, 'Placar').click();
      await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
      await menu(page, 'Perfil').click();
      await page.waitForURL('**/u/ana_dev');
      const link = saida(page);
      await visivel(link);
      // no meio da janela: o clique não precisa rolar a página, e o lugar medido é o de onde a pessoa sai
      const y = await link.evaluate((el) => (el.scrollIntoView({ block: 'center', behavior: 'instant' }), Math.round(window.scrollY)));
      const href = await link.getAttribute('href');
      await link.click();
      await visivel(page.locator('.gaveta'));
      assert.equal(caminho(page), href);
      await fechar(page);
      await page.waitForURL('**/u/ana_dev');
      await visivel(link);
      await page.waitForFunction((h) => document.activeElement?.getAttribute('href') === h, href, { timeout: 4_000 });
      await noLugar(page, y, 'perfil');
      // nada sobrou no histórico: o voltar vai à tela de antes do perfil
      await page.goBack();
      await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
      assert.equal(caminho(page), '/placar');
    });
  }

  test('aberto e fechado no Feed, o voltar sai do Feed de uma vez', async (t) => {
    const page = await anaNoFeed(t);
    await menu(page, 'Placar').click();
    await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
    await menu(page, 'Feed').click();
    await page.locator('.post__comentar').first().click();
    await visivel(page.locator('.gaveta'));
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    assert.equal(caminho(page), '/feed');
    await page.goBack();
    await page.waitForURL('**/placar');
  });
});

// O voltar com uma janela ou gaveta aberta fecha só ela; o seguinte sai da tela. Fechada pelo botão, não sobra nada no caminho.
// [nome, tela do aparelho, como chegar nela (por links, como a pessoa), o botão que abre a janela]
const aoPerfil = async (page) => {
  await menu(page, 'Perfil').click();
  await page.waitForURL('**/u/ana_dev');
};
const JANELAS = [
  ['Denunciar um post', 'celular', async (page) => {
    await page.locator('.post').filter({ hasNot: page.getByRole('button', { name: 'Curtir o seu post' }) }).first().locator('.post__comentar').click();
    await page.getByRole('button', { name: 'Página inteira' }).click();
    await page.waitForURL('**/p/*');
    await visivel(page.locator('.comentar-caixa'));
  }, (page) => page.locator('.cabeca-post').getByRole('button', { name: 'Denunciar' })],
  ['Menu da conta', 'celular', aoPerfil, (page) => page.getByRole('button', { name: 'Menu da conta', exact: true })],
  ['Excluir a conta', 'celular', async (page) => {
    await aoPerfil(page);
    await page.getByRole('link', { name: 'Editar perfil' }).click();
    await page.waitForURL('**/conta');
  }, (page) => page.getByRole('button', { name: /^Excluir/ })],
  ['Resgatar um prêmio', 'celular', async (page) => {
    await menu(page, 'Carteira').click();
    await page.getByRole('link', { name: 'Ver prêmios' }).first().click();
    await page.waitForURL('**/premios');
  }, (page) => page.getByRole('button', { name: /^Resgatar / }).first()],
  ['Painel do histórico', 'computador', async (page) => {
    await menu(page, 'Carteira').click();
    await page.waitForURL('**/carteira');
  }, (page) => page.getByRole('banner').getByRole('button', { name: /^Histórico/ })],
];
describe('voltar com uma janela aberta', { concurrency: 3 }, () => {
  for (const [nome, tela, chegar, botao] of JANELAS) {
    test(`${nome}: o voltar fecha a janela, e só o seguinte sai da tela`, async (t) => {
      const page = await anaNoFeed(t, tela);
      await chegar(page);
      const rota = caminho(page);
      const janela = page.getByRole('dialog');
      await botao(page).click();
      await visivel(janela);
      await page.goBack();
      await janela.waitFor({ state: 'detached' });
      assert.equal(caminho(page), rota, 'continua na tela');
      assert.ok(await botao(page).evaluate((b) => b === document.activeElement), 'o foco volta ao botão que abriu');
      // de novo, agora fechando no Esc: não sobra um voltar que não faz nada
      await botao(page).click();
      await visivel(janela);
      await page.keyboard.press('Escape');
      await janela.waitFor({ state: 'detached' });
      await page.waitForTimeout(100);
      assert.equal(caminho(page), rota);
      await page.goBack();
      await page.waitForURL((u) => u.pathname !== rota);
    });
  }

  test('recarregar com a janela aberta: o voltar sai da tela de uma vez', async (t) => {
    const page = await anaNoFeed(t);
    await aoPerfil(page);
    await page.getByRole('button', { name: 'Menu da conta', exact: true }).click();
    await visivel(page.getByRole('dialog'));
    await page.reload();
    await visivel(page.getByRole('button', { name: 'Menu da conta', exact: true }));
    assert.equal(await page.getByRole('dialog').count(), 0);
    await page.goBack();
    await page.waitForURL('**/feed');
  });

  test('a sessão vence com a janela aberta: depois de entrar, ela volta com o texto, e o voltar a fecha', async (t) => {
    const page = await anaNoFeed(t);
    const [, , chegar, botao] = JANELAS.find(([nome]) => nome === 'Denunciar um post');
    await chegar(page);
    const rota = caminho(page);
    await botao(page).click();
    const janela = page.getByRole('dialog').filter({ has: page.getByLabel('Outro') });
    await janela.getByLabel('Outro').check();
    await janela.getByLabel(/^O que aconteceu/).fill('O link leva a um golpe.');
    await page.context().clearCookies();
    await janela.getByRole('button', { name: 'Enviar denúncia' }).click();
    await page.waitForURL('**/entrar?sessao=vencida');
    await page.getByLabel('E-mail').fill('anadev@exemplo.com');
    await page.getByLabel('Senha', { exact: true }).fill(SENHA_EXEMPLO);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL(`**${rota}`);
    await visivel(janela);
    assert.equal(await janela.getByLabel(/^O que aconteceu/).inputValue(), 'O link leva a um golpe.');
    await page.waitForTimeout(100);
    await page.goBack();
    await janela.waitFor({ state: 'detached' });
    assert.equal(caminho(page), rota, 'continua na tela');
  });

  test('Regras do Admin: o voltar com mudança pergunta, o seguinte fecha a pergunta, e sair vai à tela anterior', async (t) => {
    const page = await anaNoFeed(t);
    await page.goto(`${amb.site}/admin/denuncias`);
    await page.getByRole('navigation', { name: 'Seções do Admin' }).getByRole('link', { name: 'Regras' }).click();
    const campo = page.getByLabel('Curtir um post', { exact: true });
    await campo.fill('7');
    const pergunta = page.getByRole('dialog', { name: 'Sair sem aplicar as mudanças?' });
    await page.goBack();
    await visivel(pergunta);
    assert.equal(caminho(page), '/admin/regras');
    await page.waitForTimeout(200);
    await page.goBack();
    await pergunta.waitFor({ state: 'detached' });
    assert.equal(caminho(page), '/admin/regras');
    assert.equal(await campo.inputValue(), '7');
    await page.goBack();
    await visivel(pergunta);
    await pergunta.getByRole('button', { name: 'Sair sem aplicar' }).click();
    await page.waitForURL('**/admin/denuncias');
    await visivel(page.getByRole('heading', { level: 1, name: /denúncia/i }));
  });

  test('gaveta de prêmio com texto: o voltar pergunta, e a gaveta continua até a pessoa confirmar', async (t) => {
    const page = await anaNoFeed(t);
    await page.goto(`${amb.site}/admin/denuncias`);
    await page.getByRole('navigation', { name: 'Seções do Admin' }).getByRole('link', { name: 'Prêmios' }).click();
    await page.getByRole('button', { name: 'Criar prêmio' }).first().click();
    const gaveta = page.getByRole('dialog', { name: 'Criar prêmio' });
    await gaveta.getByLabel(/^Nome/).fill('Boné');
    const pergunta = page.getByRole('dialog', { name: 'Sair sem salvar o prêmio?' });
    await page.goBack();
    await visivel(pergunta);
    await page.waitForTimeout(200);
    await page.goBack(); // fecha só a pergunta
    await pergunta.waitFor({ state: 'detached' });
    assert.equal(await gaveta.getByLabel(/^Nome/).inputValue(), 'Boné');
    await page.waitForTimeout(200);
    await page.goBack();
    await pergunta.getByRole('button', { name: 'Sair sem salvar' }).click();
    await gaveta.waitFor({ state: 'detached' });
    await page.waitForTimeout(200);
    assert.equal(caminho(page), '/admin/premios');
    await page.goBack();
    await page.waitForURL('**/admin/denuncias');
  });

  test('janela dentro da gaveta do post: um voltar para cada uma', async (t) => {
    const page = await anaNoFeed(t);
    await page.locator('.post__comentar').nth(1).click();
    await visivel(page.locator('.gaveta'));
    await page.locator('.gaveta').getByRole('button', { name: 'Denunciar' }).first().click();
    await visivel(page.locator('.modal'));
    await page.goBack();
    await page.locator('.modal').waitFor({ state: 'detached' });
    await visivel(page.locator('.gaveta'));
    await page.goBack();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    assert.equal(caminho(page), '/feed');
  });

  test('aberta logo na primeira página, sem nada antes, a janela também fecha no voltar', async (t) => {
    const page = await anaNoFeed(t);
    const nova = await page.context().newPage();
    nova.setDefaultTimeout(8_000);
    await nova.goto(`${amb.site}/p/2`);
    await nova.locator('.cabeca-post').getByRole('button', { name: 'Denunciar' }).click();
    await visivel(nova.locator('.modal'));
    await nova.goBack();
    await nova.locator('.modal').waitFor({ state: 'detached' });
    assert.equal(caminho(nova), '/p/2');
  });

  test('ir a outra tela por um link da janela: o voltar cai na tela, sem parada no meio', async (t) => {
    const page = await anaNoFeed(t);
    await menu(page, 'Perfil').click();
    await page.getByRole('button', { name: 'Menu da conta', exact: true }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Minha conta', exact: true }).click();
    await page.waitForURL('**/conta');
    await visivel(page.getByRole('heading', { level: 1, name: 'Minha conta' }));
    await page.goBack();
    await page.waitForURL('**/u/ana_dev');
    assert.equal(await page.getByRole('dialog').count(), 0);
    await page.goBack();
    await page.waitForURL('**/feed');
  });
});

describe('voltar no Postar', { concurrency: 2 }, () => {
  test('no passo 2, o voltar vai ao passo 1 com o que foi escrito; o seguinte sai da tela', async (t) => {
    const page = await anaNoFeed(t);
    await menu(page, 'Postar').click();
    const link = page.getByLabel('Link do post');
    const titulo = page.getByRole('textbox', { name: /^Título/ });
    await link.fill('https://dev.to/ana_dev/voltar-ao-passo-1');
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await titulo.fill('Voltar ao passo 1');
    await page.goBack();
    await visivel(page.getByRole('heading', { level: 1, name: 'Cole o link do seu post' }));
    assert.equal(await link.inputValue(), 'https://dev.to/ana_dev/voltar-ao-passo-1');
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    assert.equal(await titulo.inputValue(), 'Voltar ao passo 1');
    await page.getByRole('button', { name: 'Passo anterior' }).click();
    await visivel(link);
    await page.goBack();
    await page.waitForURL('**/feed');
  });

  test('publicando, o voltar espera; publicado, ele sai da tela', async (t) => {
    const page = await anaNoFeed(t);
    await menu(page, 'Postar').click();
    await page.getByLabel('Link do post').fill(`https://dev.to/ana_dev/publicando-${Date.now()}`);
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await page.getByRole('textbox', { name: /^Título/ }).fill('Publicando devagar');
    let soltar;
    const segurar = new Promise((ok) => (soltar = ok));
    await page.route('**/api/posts', async (r) => {
      if (r.request().method() === 'POST') await segurar;
      await r.continue();
    });
    await page.getByRole('button', { name: 'Publicar' }).click();
    await visivel(page.getByRole('button', { name: 'Publicando' }));
    await page.goBack();
    await page.waitForTimeout(200);
    assert.equal(caminho(page), '/postar');
    await visivel(page.getByRole('button', { name: 'Publicando' }));
    soltar();
    await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
    await page.waitForTimeout(200);
    await page.goBack();
    await page.waitForURL('**/feed');
  });
});

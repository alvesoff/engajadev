// O voltar do aparelho e do navegador, no celular e no computador: volta ao mesmo lugar da lista. Contra a API de verdade. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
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
  await page.waitForFunction((alvo) => Math.abs(window.scrollY - alvo) <= 2, y, { timeout: 4_000 }).catch(() => {});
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

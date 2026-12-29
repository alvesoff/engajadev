// Quem usa só o teclado não perde o lugar: depois de cada ação o foco está num ponto útil da tela, nunca solto na página.
// Num navegador de verdade, porque é ele que solta o foco de um botão que some ou desliga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELA = { viewport: { width: 1280, height: 900 } };
const comoAdmin = async (t) => {
  const page = await abrirAba(amb, t, TELA);
  await entrar(page, amb.site, 'anadev@exemplo.com');
  return page;
};
const noFoco = (page) => page.evaluate(() => (document.activeElement === document.body ? 'página' : (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || document.activeElement.id).trim()));
const estaEm = (page, seletor) => page.evaluate((s) => !!document.activeElement.closest(s), seletor);
/** Espera o foco parar e confere. */
async function focoEm(page, confere, oQue) {
  for (let i = 0; i < 20; i += 1) {
    if (await confere()) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`${oQue}; o foco está em: ${await noFoco(page)}`);
}
const responder = (rota, corpo, status = 200) => rota.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });

test('Feed: o segundo Tab pula os posts e leva ao menu, e o link só aparece com o foco', async (t) => {
  const page = await comoAdmin(t);
  await page.locator('article').first().waitFor();
  const link = page.getByRole('link', { name: 'Pular para o menu' });
  assert.ok((await link.boundingBox()).y < 0, 'sem foco, fica fora da tela');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await noFoco(page), 'Pular para o menu');
  assert.ok((await link.boundingBox()).y >= 0, 'com foco, aparece');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.ok(await estaEm(page, 'nav[aria-label="Menu principal"]'), await noFoco(page));
});

test('Minha conta: salvar o perfil deixa o foco no botão', async (t) => {
  const page = await abrirAba(amb, t, TELA);
  await criarContaNoFeed(page, amb.site, pessoaNova('foco'));
  await page.goto(`${amb.site}/conta`);
  await page.route('**/api/auth/perfil', async (rota) => {
    await new Promise((r) => setTimeout(r, 500));
    await rota.continue();
  });
  await page.getByLabel('Bio').fill('Escrevo sobre teclado.');
  await page.getByRole('button', { name: 'Salvar perfil' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Salvando' }).waitFor();
  assert.equal(await noFoco(page), 'Salvando');
  await page.getByText('Perfil salvo.').waitFor();
  assert.equal(await noFoco(page), 'Salvar perfil');
});

// Troca de senha que ficou sem resposta: a tela não guarda a senha digitada. Se a pessoa sai em outra aba, ou se outro aparelho
// derruba este, a aba da troca não entra de novo sozinha. Contra a API de verdade. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';
import { intermediarioDoArquivo } from './intermediario.mjs';

const amb = ambienteDoArquivo();
const inter = intermediarioDoArquivo(amb);
const NOVA = 'outra-senha-456';
const pedir = (cookie, metodo, rota, corpo) =>
  fetch(`${amb.api}/api${rota}`, { method: metodo, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: corpo && JSON.stringify(corpo) });
const conectada = (page) => page.evaluate(async () => (await fetch('/api/auth/eu')).status);

/** Uma aba em Minha conta com a troca de senha sem resposta. chegou: o servidor trocou; se não, o pedido nem saiu. */
async function trocarSemResposta(t, { chegou }) {
  const page = await abrirAba(amb, t, { viewport: { width: 1440, height: 900 } });
  const p = pessoaNova('prova');
  await criarContaNoFeed(page, inter.site, p);
  await page.goto(`${inter.site}/conta`);
  const trocar = page.getByRole('button', { name: 'Trocar senha', exact: true });
  await trocar.click();
  await page.getByLabel('Senha atual').fill(p.senha);
  await page.getByLabel('Senha nova', { exact: true }).fill(NOVA);
  await page.getByLabel('Repita a senha nova').fill(NOVA);
  if (chegou) inter.estragar.set('PUT /api/auth/senha', 'cai');
  else await page.route('**/api/auth/senha', (r) => r.abort(), { times: 1 });
  await trocar.click();
  await visivel(page.getByText('Sem conexão com o servidor. Confira sua internet e tente de novo.'));
  inter.semRede = false;
  return { page, p };
}
async function usarAAba(page) {
  await page.bringToFront();
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Carteira' }).click();
  await page.waitForURL('**/entrar**');
  await page.waitForTimeout(1500);
}

describe('A troca de senha sem resposta não deixa a aba entrar sozinha depois', () => {
  test('a pessoa sai da conta em outra aba: esta também fica fora', async (t) => {
    const { page, p } = await trocarSemResposta(t, { chegou: true });
    const outra = await page.context().newPage();
    await outra.goto(`${inter.site}/entrar`);
    await outra.getByLabel('E-mail').fill(p.email);
    await outra.getByLabel('Senha', { exact: true }).fill(NOVA);
    await outra.getByRole('button', { name: 'Entrar', exact: true }).click();
    await outra.waitForURL((u) => !/entrar/.test(u.pathname));
    await outra.goto(`${inter.site}/conta`);
    await outra.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
    await outra.waitForURL('**/entrar');
    assert.equal(await conectada(outra), 401, 'saiu');
    await usarAAba(page);
    assert.equal(await conectada(outra), 401);
  });

  test('o pedido nem chegou, e a pessoa trocou pela mesma senha no celular: este computador sai', async (t) => {
    const { page, p } = await trocarSemResposta(t, { chegou: false });
    const r = await pedir(null, 'POST', '/auth/entrar', { email: p.email, senha: p.senha });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    assert.equal((await pedir(cookie, 'PUT', '/auth/senha', { senhaAtual: p.senha, senhaNova: NOVA })).status, 200);
    assert.equal(await conectada(page), 401, 'a troca no celular derrubou este computador');
    await usarAAba(page);
    assert.equal(await conectada(page), 401);
  });
});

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

const QUEM = { id: 2, nome: 'Bruno Lima', usuario: 'brunolima', email: 'bruno@exemplo.com' };
const resgate = (id, nome) => ({ id, premio: { id: 1, nome, tipo: 'brinde' }, custo: 10, status: 'pendente', post: null, destaqueAte: null, criadoEm: 1_790_000_000_000, atualizadoEm: null, usuario: QUEM });
test('Atender resgates: atendido um pedido, o foco vai para o próximo; no último, para o filtro', async (t) => {
  const page = await comoAdmin(t);
  await page.route('**/api/admin/resgates**', (rota) => (rota.request().method() === 'GET' ? responder(rota, { resgates: [resgate(1, 'Adesivos'), resgate(2, 'Caneca')], proximo: null, pendentes: 2 }) : responder(rota, {})));
  await page.goto(`${amb.site}/admin/resgates`);
  const atender = async (nome) => {
    await page.getByRole('button', { name: `Marcar como entregue: ${nome}, de Bruno Lima` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar como entregue' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  await atender('Adesivos');
  await focoEm(page, async () => (await estaEm(page, 'li')) && /^Caneca/.test(await noFoco(page)), 'no próximo pedido');
  await atender('Caneca');
  await focoEm(page, async () => (await noFoco(page)) === 'Por atender' || estaEm(page, '[aria-label="Situação dos resgates"]'), 'no filtro');
});
test('Denúncias: decidido um item, o foco vai para o próximo; no último, para a aba', async (t) => {
  const page = await comoAdmin(t);
  const item = (id, titulo) => ({ post: { id, titulo, url: 'https://dev.to/x/1', rede: 'devto', criadoEm: 1_790_000_000_000, autor: QUEM }, total: 1, motivos: { spam: 1 }, ultima: 1_790_000_000_000 - id, denuncias: [{ id, motivo: 'spam', detalhe: '', criadoEm: 1_790_000_000_000, quem: { nome: 'Carla', usuario: 'carla' } }] });
  await page.route('**/api/admin/denuncias**', (rota) => responder(rota, rota.request().method() === 'GET' ? { fila: [item(1, 'Primeiro post'), item(2, 'Segundo post')], motivos: { spam: 'Spam' } } : {}));
  await page.goto(`${amb.site}/admin/denuncias`);
  const manter = async (nome) => {
    await page.getByRole('button', { name: `Manter post: ${nome}` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: 'Manter post' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  await manter('Primeiro post');
  await focoEm(page, async () => (await estaEm(page, 'section.card')) && /Segundo post/.test(await noFoco(page)), 'no próximo item');
  await manter('Segundo post');
  await focoEm(page, () => estaEm(page, '[aria-label="O que mostrar"]'), 'na aba');
});

test('Regras: Desfazer e Aplicar deixam o foco no botão que a pessoa usou', async (t) => {
  const page = await comoAdmin(t);
  await page.goto(`${amb.site}/admin/regras`);
  const curtir = page.getByLabel('Curtir um post', { exact: true });
  await curtir.fill('2');
  await page.getByRole('button', { name: 'Desfazer' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  assert.equal(await noFoco(page), 'Desfazer');
  await curtir.fill('2');
  await page.getByRole('button', { name: 'Revisar e aplicar' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Aplicar regras' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await focoEm(page, async () => (await noFoco(page)) === 'Revisar e aplicar', 'em Revisar e aplicar');
});

test('Tentar de novo e Limpar filtros: o foco segue na parte que mudou', async (t) => {
  const page = await comoAdmin(t);
  for (const [rota, api] of [['/feed', '**/api/posts?limite=50'], ['/premios', '**/api/premios']]) {
    await page.route(api, (r) => responder(r, { erro: 'Fora do ar.' }, 500));
    await page.goto(amb.site + rota);
    const botao = page.getByRole('button', { name: 'Tentar de novo' });
    await botao.waitFor();
    await page.unroute(api);
    await botao.focus();
    await page.keyboard.press('Enter');
    await botao.waitFor({ state: 'detached' });
    await focoEm(page, () => estaEm(page, 'main'), `dentro do conteúdo de ${rota}`);
  }
  const busca = page.getByLabel('Buscar prêmio');
  await busca.fill('nada com este nome');
  await page.getByRole('button', { name: 'Limpar filtros' }).focus();
  await page.keyboard.press('Enter');
  await focoEm(page, () => busca.evaluate((el) => el === document.activeElement), 'no campo de busca');
});

test('aviso com Tentar de novo: fica enquanto o foco está nele e some depois', async (t) => {
  const page = await comoAdmin(t);
  await page.locator('article').first().waitFor();
  await page.route('**/api/posts/*/curtida', (r) => r.abort());
  await page.clock.install();
  await page.getByRole('button', { name: /^Curtir o post de/ }).first().click();
  const acao = page.getByRole('button', { name: /^Tentar de novo/ });
  await acao.waitFor();
  await acao.focus();
  await page.clock.runFor(20_000);
  assert.ok(await acao.isVisible(), 'com o foco nele, o aviso espera');
  await page.locator('#conteudo').focus();
  await page.clock.runFor(9_000);
  assert.equal(await acao.count(), 0, 'sem o foco, some como antes');
});

// O link de um post ou de um perfil aberto por quem não entrou, com a API de verdade: passa pelo Entrar e volta para ele, também
// depois de recarregar e de criar a conta. E as telas sem conta, que não pedem nada de ninguém. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SENHA_EXEMPLO } from './ambiente.mjs';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, linkDoEmail, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const DE_ALGUEM = /\/api\/(posts|rankings|usuarios|fotos|previa|premios|denuncias)/;
const onde = (page) => page.evaluate(() => window.location.pathname + window.location.search);
async function semConta(page, rota) {
  await page.goto(amb.site + rota);
  await page.waitForURL('**/entrar');
  await visivel(page.getByRole('heading', { level: 1, name: 'Entrar' }));
}
async function preencherEntrar(page, email, senha = SENHA_EXEMPLO) {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
const chegou = (page, rota) => page.waitForURL((u) => u.pathname + u.search === rota);

describe('Link direto sem ter entrado', { concurrency: 2 }, () => {
  for (const [nome, tela] of Object.entries(TELAS)) {
    test(`${nome}: entrar volta para o post, o perfil e os seguidores, também depois de recarregar`, async (t) => {
      for (const [rota, prova] of [
        ['/p/1?de=mensagem', (page) => page.getByText('Hooks do React sem mistério').first()],
        ['/u/brunolima', (page) => page.getByRole('heading', { name: 'Bruno Lima' })],
        ['/u/brunolima/seguidores', (page) => page.getByRole('heading', { name: /Seguidores|Bruno Lima/ }).first()],
      ]) {
        const page = await abrirAba(amb, t, tela);
        const pedidos = [];
        page.on('request', (r) => DE_ALGUEM.test(r.url()) && pedidos.push(r.url()));
        await semConta(page, rota);
        await page.reload();
        await visivel(page.getByRole('heading', { level: 1, name: 'Entrar' }));
        assert.deepEqual(pedidos, [], 'nada de ninguém é pedido antes de entrar');
        await preencherEntrar(page, 'anadev@exemplo.com');
        await chegou(page, rota);
        await visivel(prova(page));
        // já foi usado: entrar de novo nesta aba leva ao Feed
        await page.goto(`${amb.site}/entrar`);
        await chegou(page, '/feed');
      }
    });

    test(`${nome}: criar a conta também volta para o link`, async (t) => {
      const page = await abrirAba(amb, t, tela);
      const p = pessoaNova('link');
      await semConta(page, '/p/2');
      await page.getByRole('link', { name: 'Criar conta' }).first().click();
      await page.waitForURL('**/cadastro');
      await page.reload();
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByLabel('Seu @usuário', { exact: true }).fill(p.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
      await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
      await chegou(page, '/p/2');
      await visivel(page.getByText('SQLite nativo no Node 22: vale a pena?').first());
    });
  }

  test('senha nova pelo link do e-mail, em outra aba: entrar leva ao Feed; na aba do link, ao link', async (t) => {
    const page = await abrirAba(amb, t, TELAS['computador, 1440']);
    const p = pessoaNova('volta');
    await criarContaNoFeed(page, amb.site, p);
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await semConta(page, '/p/1');
    await page.getByRole('link', { name: 'Esqueci a senha' }).click();
    await page.getByLabel('E-mail da conta').fill(p.email);
    await page.getByRole('button', { name: 'Mandar o link' }).click();
    const outra = await page.context().newPage();
    await outra.goto(await linkDoEmail(amb, p.email, '/redefinir-senha'));
    await outra.getByLabel('Senha nova', { exact: true }).fill('senha-do-link-456');
    await outra.getByLabel('Repita a senha nova').fill('senha-do-link-456');
    await outra.getByRole('button', { name: 'Criar senha nova' }).click();
    await visivel(outra.getByRole('heading', { name: 'Senha nova criada' }));
    await outra.goto(`${amb.site}/entrar`);
    await preencherEntrar(outra, p.email, 'senha-do-link-456');
    await chegou(outra, '/feed');
    await page.goto(`${amb.site}/entrar`);
    await chegou(page, '/p/1');
  });

  test('as telas sem conta não pedem posts, pessoas nem placar, e o pódio é só o de exemplo', async (t) => {
    const page = await abrirAba(amb, t, TELAS['computador, 1440']);
    const pedidos = [];
    page.on('request', (r) => DE_ALGUEM.test(r.url()) && pedidos.push(r.url()));
    for (const rota of ['/', '/entrar', '/cadastro', '/esqueci-senha', '/redefinir-senha', '/confirmar-email', '/termos', '/privacidade', '/nao-existe']) {
      await page.goto(amb.site + rota, { waitUntil: 'networkidle' });
      assert.equal(await onde(page), rota);
      assert.doesNotMatch(await page.locator('body').innerText(), /Ana Souza|Bruno Lima|Carla Mendes|Diego Rocha|Elisa Prado|Fábio Nunes/, rota);
      if (['/', '/entrar', '/esqueci-senha', '/redefinir-senha', '/confirmar-email'].includes(rota)) await visivel(page.getByRole('region', { name: 'Placar da semana (exemplo)' }).getByText('Lívia Rocha'));
    }
    assert.deepEqual(pedidos, []);
  });
});

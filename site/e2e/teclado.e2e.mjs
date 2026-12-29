// Navegação só pelo teclado (Tab, Enter, Espaço, Esc) nos fluxos principais, conferindo o foco.
// No modo api, contra a API real local e um banco descartável só deste arquivo. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CELULAR, DESKTOP, abrirTela, percorrerTab } from './acessibilidade.mjs';
import { ambienteDoArquivo, criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';

const amb = ambienteDoArquivo();

describe('navegação só pelo teclado, nos fluxos principais', () => {
  test('entrar: Tab percorre campos na ordem, Enter envia e o foco aparece em cada parada', async (t) => {
    const page = await abrirTela(amb, t, DESKTOP);
    await page.goto(`${amb.site}/entrar`);
    await page.getByLabel('E-mail').waitFor(); // o Tab não espera a tela aparecer, como fazem o clique e o preencher
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    const { ordem, problemas } = await percorrerTab(page);
    assert.deepEqual(problemas, []);
    const i = (re) => ordem.findIndex((o) => re.test(o));
    assert.ok(i(/E-mail|email/i) >= 0 && i(/E-mail|email/i) < i(/Entrar/), 'e-mail antes do botão Entrar');
    await page.getByLabel('E-mail').focus();
    await page.keyboard.type('anadev@exemplo.com');
    await page.keyboard.press('Tab');
    await page.keyboard.type('senha-forte-123');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/feed');
    // o foco cai num lugar válido na tela nova (não fica perdido num elemento que sumiu)
    const foco = await page.evaluate(() => document.activeElement?.tagName);
    assert.ok(foco, 'há elemento com foco após entrar');
  });

  test('cadastro: preencher, aceitar os termos com Espaço e avançar só com o teclado', async (t) => {
    const page = await abrirTela(amb, t, DESKTOP);
    const p = pessoaNova('tec');
    await page.goto(`${amb.site}/cadastro`);
    for (const [rotulo, v] of [['Nome', p.nome], ['E-mail', p.email], ['Senha', p.senha], ['Confirmar senha', p.senha]]) {
      await page.getByLabel(rotulo, { exact: rotulo !== 'E-mail' }).focus();
      await page.keyboard.type(v);
    }
    // depois do último campo (e dos botões de mostrar senha) o Tab chega à caixa dos termos
    for (let k = 0; k < 6 && !(await page.evaluate(() => document.activeElement?.type === 'checkbox')); k++) await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.activeElement?.type === 'checkbox'), 'Tab chega à caixa dos termos');
    await page.keyboard.press('Space');
    assert.ok(await page.getByRole('checkbox').isChecked());
    // os links dos termos e da privacidade (no rótulo) vêm antes do botão Continuar
    for (let k = 0; k < 4 && (await page.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Continuar'; k++) await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Continuar', 'Tab chega ao botão Continuar logo depois da caixa dos termos');
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Escolha seu @usuário' }).waitFor();
  });

  for (const [nome, tela] of [['computador', DESKTOP], ['celular', CELULAR]]) {
    test(`cadastro no ${nome}: nos três passos, o Tab segue a ordem que se vê, de cima para baixo`, async (t) => {
      const page = await abrirTela(amb, t, tela);
      const p = pessoaNova('ordem');
      const conferir = async (passo, ultimos) => {
        await page.getByText(`Passo ${passo} de 3`).waitFor();
        const paradas = [];
        await page.locator('.form-entrada input').first().focus();
        for (;;) {
          const parada = await page.evaluate(() => {
            const e = document.activeElement;
            if (!e.closest('.form-entrada')) return null;
            const r = e.getBoundingClientRect();
            return { nome: (e.textContent || e.id).trim(), topo: r.top + window.scrollY, pe: r.bottom + window.scrollY };
          });
          if (!parada) break;
          paradas.push(parada);
          await page.keyboard.press('Tab');
        }
        // lado a lado (campo e Mostrar, caixa e texto dos Termos) vale; inteiro acima do anterior, não
        paradas.forEach((x, i) => assert.ok(!i || x.pe > paradas[i - 1].topo + 1, `passo ${passo}: "${x.nome}" vem depois de "${paradas[i - 1]?.nome}" no Tab, mas está acima`));
        assert.deepEqual(paradas.slice(-ultimos.length).map((x) => x.nome), ultimos);
      };
      await page.goto(`${amb.site}/cadastro`);
      await conferir(1, ['Continuar']);
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await conferir(2, ['Criar conta', 'Voltar']);
      await page.getByLabel('Seu @usuário', { exact: true }).fill(p.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      await conferir(3, ['Publicar', 'Pular e ir para o feed']);
    });
  }

  test('menu: Tab chega a todos os itens, Enter navega e o item atual é anunciado', async (t) => {
    const page = await abrirTela(amb, t, DESKTOP);
    await criarContaNoFeed(page, amb.site, pessoaNova('menu'));
    const menu = page.getByRole('navigation', { name: 'Menu principal' });
    const atual = async () => (await menu.locator('[aria-current="page"]').allTextContents()).map((x) => x.trim());
    await menu.locator('[aria-current="page"]').waitFor();
    assert.deepEqual(await atual(), ['Feed']);
    await menu.getByRole('link', { name: 'Feed', exact: true }).focus();
    const nomes = ['Feed'];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      nomes.push(await page.evaluate(() => (document.activeElement.closest('nav[aria-label="Menu principal"]') ? document.activeElement.textContent.trim() : 'fora do menu')));
    }
    assert.deepEqual(nomes, ['Feed', 'Placar', 'Postar', 'Carteira', 'Perfil']);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/carteira');
    // Prêmios abre pela Carteira, que continua marcada no menu
    await page.getByRole('link', { name: 'Ver prêmios' }).first().focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/premios');
    await page.getByRole('heading', { level: 1, name: 'Prêmios' }).waitFor();
    assert.deepEqual(await atual(), ['Carteira']);
  });

  for (const [nome, tela, ordem] of [['computador', DESKTOP, ['Passo anterior', 'Publicar']], ['celular', CELULAR, ['Publicar', 'Passo anterior']]]) {
    test(`postar no ${nome}: no passo 2, o Tab passa pelos botões na ordem em que aparecem`, async (t) => {
      const page = await abrirTela(amb, t, tela);
      const p = pessoaNova('ordemp');
      await criarContaNoFeed(page, amb.site, p);
      await page.goto(`${amb.site}/postar`);
      await page.getByLabel('Link do post').fill(`https://dev.to/${p.usuario}/ordem-do-tab`);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).fill('Ordem do Tab');
      await page.getByRole('textbox', { name: /^Descrição/ }).focus();
      const paradas = [];
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press('Tab');
        paradas.push(await page.evaluate(() => {
          const r = document.activeElement.getBoundingClientRect();
          return { nome: document.activeElement.textContent.trim().replace(/ e ganhar.*/, ''), topo: r.top + window.scrollY, esquerda: r.left };
        }));
      }
      assert.deepEqual(paradas.map((x) => x.nome), ordem);
      const [a, b] = paradas;
      assert.ok(Math.abs(a.topo - b.topo) < 8 ? a.esquerda < b.esquerda : a.topo < b.topo, 'quem recebe o foco primeiro aparece antes');
    });
  }

  test('postar link e curtir só com o teclado', async (t) => {
    const page = await abrirTela(amb, t, DESKTOP);
    const p = pessoaNova('tecpost');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/postar`);
    await page.getByLabel('Link do post').focus();
    await page.keyboard.type(`https://dev.to/${p.usuario}/post-pelo-teclado`);
    const continuar = page.getByRole('button', { name: 'Conferir o post' });
    await continuar.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('textbox', { name: /^Título/ }).focus();
    await page.keyboard.type('Post feito só com o teclado');
    await page.getByRole('button', { name: 'Publicar' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Seu post está no feed' }).waitFor();
    await page.goto(`${amb.site}/p/1`);
    const curtir = page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ });
    await curtir.focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: /^Curtir, /, pressed: true }).waitFor();
  });

  test('gaveta do post no celular: Esc fecha e o foco volta ao link que abriu', async (t) => {
    const page = await abrirTela(amb, t, CELULAR);
    await criarContaNoFeed(page, amb.site, pessoaNova('esc'));
    await page.goto(`${amb.site}/feed`, { waitUntil: 'networkidle' });
    const link = page.locator('.post__comentar').first();
    await link.focus();
    await page.keyboard.press('Enter');
    await page.locator('.gaveta').first().waitFor();
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.gaveta')), 'foco entra na gaveta');
    await page.keyboard.press('Escape');
    await page.locator('.gaveta').first().waitFor({ state: 'hidden' });
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.post')), 'foco volta ao post do Feed');
  });

  test('painel do histórico: o Tab e o Shift+Tab não saem dele, nem enquanto ele carrega', async (t) => {
    const page = await abrirTela(amb, t, DESKTOP);
    await entrar(page, amb.site, 'anadev@exemplo.com');
    let soltar;
    const segurar = new Promise((ok) => (soltar = ok));
    await page.route('**/api/historico*', async (rota) => {
      await segurar;
      await rota.continue();
    });
    const onde = () => page.evaluate(() => (document.activeElement?.closest('.painel-historico') ? 'painel' : document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName));
    await page.getByRole('banner').getByRole('button', { name: /^Histórico/ }).click();
    await page.getByText('Carregando o histórico').waitFor({ state: 'attached' });
    const carregando = [await onde()];
    for (const tecla of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(tecla);
      carregando.push(await onde());
    }
    soltar();
    await page.locator('.painel-historico a').first().waitFor();
    assert.deepEqual(carregando, Array(5).fill('painel'), 'enquanto carrega');
    const pronto = [];
    await page.keyboard.press('Shift+Tab'); // do próprio painel, onde o foco começa, para trás
    pronto.push(await onde());
    await page.keyboard.press('Tab');
    pronto.push(await onde());
    await page.keyboard.press('Shift+Tab');
    pronto.push(await onde());
    assert.deepEqual(pronto, Array(3).fill('painel'), 'com o histórico na tela');
  });
});

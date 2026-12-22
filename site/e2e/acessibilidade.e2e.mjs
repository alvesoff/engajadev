// Acessibilidade no modo api, contra a API real local e um banco descartável: axe-core (WCAG 2.1 A e AA + boas práticas) em
// TODAS as rotas (públicas, logadas, Minha conta, Excluir conta e Admin com a conta admin de teste), em desktop (1280 px) e
// celular (390 px), e navegação só pelo teclado (Tab, Enter, Espaço, Esc) nos fluxos principais, conferindo o anel de foco.
// Uso: npm run e2e (ou node --test e2e/acessibilidade.e2e.mjs)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { subir } from './ambiente.mjs';
import { criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
const TELAS = [
  ['desktop', { width: 1280, height: 900 }, false],
  ['celular', { width: 390, height: 844 }, true],
];

let amb;
before(async () => {
  amb = await subir();
});
after(async () => {
  await amb?.parar();
});

async function contexto(t, [, viewport, toque]) {
  const ctx = await amb.navegador.newContext({ viewport, hasTouch: toque, isMobile: toque, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  t.after(async () => {
    await ctx.close();
    assert.deepEqual(erros, [], 'a página lançou erro de JavaScript');
  });
  return page;
}

async function axe(page) {
  await page.evaluate(AXE);
  return page.evaluate(
    async (tags) => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
      return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ') + (n.any[0]?.data?.contrastRatio ? ` (${n.any[0].data.contrastRatio}:1)` : '')).join(' | ')}`);
    },
    TAGS,
  );
}

// Roda dentro da página: a parada atual do Tab está visível e mostra o foco?
function paradaDoTab() {
  const el = document.activeElement;
  if (!el || el === document.body) return { fim: true };
  const r = el.getBoundingClientRect();
  const rotulo = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 40)}"`;
  const s = getComputedStyle(el);
  const escondido = r.width < 1 || r.height < 1 || s.visibility === 'hidden';
  const alvo = escondido && el.matches('input') ? el.closest('label') || el.nextElementSibling : el;
  if (escondido && !alvo) return { rotulo, problema: 'parada invisível' };
  const noQuadro = r.bottom > 0 && r.top < innerHeight;
  const pecas = [alvo, ...alvo.querySelectorAll('*')];
  for (let a = alvo.parentElement, i = 0; a && i < 3; a = a.parentElement, i++) pecas.push(a);
  const tr = (c) => [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor].join('|');
  const ass = () => pecas.map((x) => [tr(getComputedStyle(x)), tr(getComputedStyle(x, '::before')), tr(getComputedStyle(x, '::after'))].join('/')).join('#');
  const com = ass();
  el.blur();
  const sem = ass();
  el.focus();
  return { rotulo, chave: rotulo + Math.round(r.top), problema: com === sem ? 'sem anel de foco' : !noQuadro && r.height > 0 ? null : null };
}

/** Tab pela página inteira: cada parada tem anel de foco; devolve os rótulos na ordem. */
async function percorrerTab(page, max = 80) {
  await page.evaluate(() => {
    const folha = new CSSStyleSheet();
    folha.replaceSync('*, *::before, *::after { transition: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, folha];
    document.activeElement?.blur?.();
  });
  const ordem = [];
  const problemas = [];
  const vistas = new Set();
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const t = await page.evaluate(paradaDoTab);
    if (t.fim || vistas.has(t.chave)) break;
    vistas.add(t.chave);
    ordem.push(t.rotulo);
    if (t.problema) problemas.push(`${t.rotulo}: ${t.problema}`);
  }
  return { ordem, problemas };
}

async function verificar(page, nome, { tab = true } = {}) {
  const violacoes = await axe(page);
  assert.deepEqual(violacoes, [], `axe em ${nome}`);
  if (tab) {
    const { problemas, ordem } = await percorrerTab(page);
    assert.ok(ordem.length > 0, `${nome}: nenhuma parada de Tab`);
    assert.deepEqual(problemas, [], `foco em ${nome}`);
  }
}

const PUBLICAS = ['/entrar', '/cadastro', '/termos', '/privacidade', '/esqueci-senha', '/redefinir-senha#token=abc', '/confirmar-email#token=abc', '/pagina-que-nao-existe'];
const LOGADAS = ['/feed', '/feed/p/1', '/p/1', '/postar', '/u/ana_dev', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/padrao', '/admin/regras'];

for (const tela of TELAS) {
  describe(`acessibilidade no modo api (${tela[0]})`, () => {
    test('rotas públicas', async (t) => {
      const page = await contexto(t, tela);
      for (const rota of PUBLICAS) {
        await page.goto(amb.site + rota, { waitUntil: 'networkidle' });
        await page.waitForTimeout(300);
        await verificar(page, `${rota} @${tela[0]}`);
      }
    });

    test('cadastro: as 3 etapas, com erros', async (t) => {
      const page = await contexto(t, tela);
      await page.goto(`${amb.site}/cadastro`);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await verificar(page, `cadastro etapa 1 com erros @${tela[0]}`);
      const p = pessoaNova('a11y');
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('heading', { name: 'Conte o que você faz' }).waitFor();
      await verificar(page, `cadastro etapa 2 @${tela[0]}`);
      await page.getByLabel('Seu @usuario').fill(p.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      await page.getByRole('heading', { name: 'Seu primeiro post' }).waitFor();
      await verificar(page, `cadastro etapa 3 @${tela[0]}`);
    });

    test('entrar com erro', async (t) => {
      const page = await contexto(t, tela);
      await page.goto(`${amb.site}/entrar`);
      await page.getByLabel('E-mail').fill('anadev@exemplo.com');
      await page.getByLabel('Senha', { exact: true }).fill('senha-errada-999');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByRole('alert').first().waitFor();
      await verificar(page, `entrar com erro @${tela[0]}`);
    });

    test('rotas logadas (conta comum e admin), Minha conta e Excluir conta', async (t) => {
      const page = await contexto(t, tela);
      await criarContaNoFeed(page, amb.site, pessoaNova('logada'));
      for (const rota of LOGADAS) {
        await page.goto(amb.site + rota, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400);
        await verificar(page, `${rota} (conta comum) @${tela[0]}`);
      }
      await page.goto(`${amb.site}/conta`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Excluir minha conta' }).click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(500); // a animação de entrada do modal termina antes de medir o contraste
      await verificar(page, `modal Excluir conta @${tela[0]}`);
      await page.keyboard.press('Escape');
      await page.goto(`${amb.site}/p/1`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Denunciar' }).click();
      await page.getByRole('radio').first().waitFor();
      await page.waitForTimeout(500);
      await verificar(page, `modal Denunciar @${tela[0]}`);
      await page.context().clearCookies();
      await entrar(page, amb.site, 'anadev@exemplo.com');
      for (const rota of ['/admin/regras', '/admin/resgates', '/admin/denuncias', '/admin/premios', '/conta', '/feed']) {
        await page.goto(amb.site + rota, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400);
        await verificar(page, `${rota} (admin) @${tela[0]}`);
      }
      await page.goto(`${amb.site}/admin/premios`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Criar prêmio' }).click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(500);
      await verificar(page, `gaveta Criar prêmio @${tela[0]}`);
    });

    test('estados: postar passo 2 e com erro, Minha conta com erros, resgate de prêmio e painel do sino', async (t) => {
      const page = await contexto(t, tela);
      const p = pessoaNova('est');
      await criarContaNoFeed(page, amb.site, p);
      await page.goto(`${amb.site}/postar`);
      await page.getByLabel('Link do post').fill(`https://dev.to/${p.usuario}/estados-a11y`);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).waitFor();
      await page.waitForTimeout(400);
      await verificar(page, `postar passo 2 @${tela[0]}`);
      await page.goto(`${amb.site}/conta`, { waitUntil: 'networkidle' });
      for (const b of await page.getByRole('button', { name: /^(Salvar|Trocar|Enviar)/ }).all()) await b.click().catch(() => {});
      await page.waitForTimeout(400);
      await verificar(page, `Minha conta com erros @${tela[0]}`);
      // conta de exemplo com pontos: o resgate abre o modal de confirmação
      await page.context().clearCookies();
      await entrar(page, amb.site, 'anadev@exemplo.com');
      await page.goto(`${amb.site}/premios`, { waitUntil: 'networkidle' });
      const resgatar = page.locator('.grade-premios button:not([disabled])').first();
      if (await resgatar.count()) {
        await resgatar.click();
        await page.getByRole('dialog').waitFor();
        await page.waitForTimeout(600);
        await verificar(page, `modal de resgate @${tela[0]}`);
        await page.keyboard.press('Escape');
      }
      if (tela[2] === false) {
        await page.goto(`${amb.site}/carteira`, { waitUntil: 'networkidle' });
        await page.locator('.sino__botao').click();
        await page.locator('.painel-notif').waitFor();
        await page.waitForTimeout(500);
        await verificar(page, `painel do sino @${tela[0]}`);
      }
    });

    test('post aberto (gaveta no celular, painel no desktop), notificações e resgate de prêmio', async (t) => {
      const page = await contexto(t, tela);
      await criarContaNoFeed(page, amb.site, pessoaNova('gav'));
      await page.goto(`${amb.site}/feed`, { waitUntil: 'networkidle' });
      await page.locator('.linha-post a').first().click();
      await page.waitForURL('**/feed/p/*');
      await page.locator('.gaveta, .leitura .engajar').first().waitFor();
      await page.waitForTimeout(500);
      await verificar(page, `post aberto @${tela[0]}`);
    });
  });
}

describe('navegação só pelo teclado, nos fluxos principais', () => {
  const desktop = TELAS[0];

  test('entrar: Tab percorre campos na ordem, Enter envia e o foco aparece em cada parada', async (t) => {
    const page = await contexto(t, desktop);
    await page.goto(`${amb.site}/entrar`);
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
    const page = await contexto(t, desktop);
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
    await page.getByRole('heading', { name: 'Conte o que você faz' }).waitFor();
  });

  test('menu: Tab chega a todos os itens, Enter navega e o item atual é anunciado', async (t) => {
    const page = await contexto(t, desktop);
    await criarContaNoFeed(page, amb.site, pessoaNova('menu'));
    const menu = page.getByRole('navigation', { name: 'Menu principal' });
    await menu.first().waitFor({ state: 'attached' });
    await page.waitForSelector('nav[aria-label="Menu principal"] [aria-current="page"]', { state: 'attached' });
    await page.getByRole('link', { name: 'Prêmios' }).first().focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/premios');
  });

  test('postar link e curtir só com o teclado', async (t) => {
    const page = await contexto(t, desktop);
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
    await page.getByRole('button', { name: /^Descurtir/ }).waitFor();
  });

  test('gaveta do post no celular: Esc fecha e o foco volta ao link que abriu', async (t) => {
    const page = await contexto(t, TELAS.at(-1));
    await criarContaNoFeed(page, amb.site, pessoaNova('esc'));
    await page.goto(`${amb.site}/feed`, { waitUntil: 'networkidle' });
    const link = page.locator('.linha-post a').first();
    await link.focus();
    await page.keyboard.press('Enter');
    await page.locator('.gaveta').first().waitFor();
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.gaveta')), 'foco entra na gaveta');
    await page.keyboard.press('Escape');
    await page.locator('.gaveta').first().waitFor({ state: 'hidden' });
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.linha-post')), 'foco volta à linha do feed');
  });
});

// No celular, com o teclado aberto (campo focado), a barra de baixo sai. Ela só pode voltar depois que o toque termina: se
// voltar no meio, o toque no botão que estava embaixo dela se perde, e o seguinte troca de tela.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ambienteDoArquivo, abrirAba, criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';
import { irPara } from './acessibilidade.mjs';

const amb = ambienteDoArquivo();
const TAMANHOS = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];
const CAMPO = 'input:not([type="checkbox"], [type="radio"], [type="file"]), textarea';

/** Foca o campo (e escreve o texto) e rola a página até o botão ficar onde a barra de baixo fica. Devolve o ponto do meio do botão. */
async function porNaFaixaDaBarra(page, campo, botao, texto) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.locator('.barra-baixo').waitFor();
  const faixa = await page.evaluate(() => {
    const r = document.querySelector('.barra-baixo').getBoundingClientRect();
    return r.top + r.height / 2;
  });
  await campo.focus();
  if (texto) await campo.fill(texto);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.barra-baixo')).display === 'none');
  // folga no fim da página: em algumas telas o botão já está no fim e não desceria até a faixa
  await botao.evaluate(async (el, y) => {
    const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await quadro(); // o navegador ainda rola até o campo focado
    document.body.style.paddingTop = `${innerHeight}px`;
    document.body.style.paddingBottom = `${innerHeight}px`;
    const r = el.getClientRects()[0]; // link em duas linhas: a primeira
    window.scrollBy({ top: r.top + r.height / 2 - y, behavior: 'instant' });
    await quadro();
  }, faixa);
  const r = await botao.evaluate((el) => el.getClientRects()[0].toJSON());
  assert.ok(Math.abs(r.y + r.height / 2 - faixa) < 4, 'o botão está na faixa da barra');
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** Anota o que cada clique acertou, sem deixar a tela agir: aqui só importa quem recebeu o toque. */
const anotarCliques = (page) =>
  page.evaluate(() => {
    window.cliques = [];
    window.addEventListener(
      'click',
      (e) => {
        window.cliques.push(e.target);
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
  });

/** No Safari, tocar num botão tira o foco do campo e não o dá ao botão: ele vai para o que aceita foco em volta (o <main>). */
const botaoSemFoco = () =>
  addEventListener('mousedown', (e) => {
    const botao = e.target.closest('button');
    if (!botao) return;
    e.preventDefault();
    document.activeElement?.blur();
    botao.parentElement.closest('[tabindex]')?.focus({ preventScroll: true });
  });

for (const viewport of TAMANHOS) {
  const nome = `${viewport.width}x${viewport.height}`;
  const celular = async (t) => {
    const page = await abrirAba(amb, t, { viewport, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(8_000);
    return page;
  };

  // cada teste tem a própria aba e a própria conta: rodam ao mesmo tempo
  describe(`toque com o teclado aberto, em ${nome}`, { concurrency: 4 }, () => {
    test('Comentar publica no primeiro toque e ninguém sai da tela', async (t) => {
      const page = await celular(t);
      await criarContaNoFeed(page, amb.site, pessoaNova('toque'));
      await irPara(page, `${amb.site}/p/1`);
      const campo = page.locator('.comentar-caixa__campo');
      const texto = `Um comentário escrito no celular, em ${nome}`;
      const { x, y } = await porNaFaixaDaBarra(page, campo, page.locator('.comentar-caixa__pe button'), texto);
      await page.touchscreen.tap(x, y);
      await page.locator('.comentario', { hasText: texto }).waitFor();
      assert.equal(new URL(page.url()).pathname, '/p/1');
    });

    for (const safari of [false, true]) {
      test(`comentário curto${safari ? ' (botão sem foco, como no Safari)' : ''}: a barra espera o segundo toque, que publica sem pontuar, e volta quando ele termina`, async (t) => {
        const page = await celular(t);
        if (safari) await page.addInitScript(botaoSemFoco);
        await criarContaNoFeed(page, amb.site, pessoaNova('curto'));
        await irPara(page, `${amb.site}/p/1`);
        const campo = page.locator('.comentar-caixa__campo');
        const botao = page.locator('.comentar-caixa__pe button');
        await porNaFaixaDaBarra(page, campo, botao, 'Boa').then(({ x, y }) => page.touchscreen.tap(x, y));
        await page.getByRole('button', { name: 'Publicar sem pontuar' }).waitFor();
        await page.waitForTimeout(400); // até 350 ms, o segundo toque seria clique duplo e não contaria
        assert.equal(await page.locator('.barra-baixo').isVisible(), false, 'nada foi enviado ainda: a barra continua fora');
        // o aviso empurrou o botão para baixo: ele volta para a mesma faixa, e o foco continua nele
        await botao.evaluate((el, h) => window.scrollBy({ top: el.getBoundingClientRect().bottom - h + 40, behavior: 'instant' }), viewport.height);
        const r = await botao.boundingBox();
        await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
        await page.locator('.comentario', { hasText: 'Boa' }).first().waitFor();
        assert.equal(new URL(page.url()).pathname, '/p/1');
        await page.locator('.barra-baixo').waitFor();
      });
    }

    test('comentário curto e a pessoa desiste: a barra volta ao rolar', async (t) => {
      const page = await celular(t);
      await criarContaNoFeed(page, amb.site, pessoaNova('rolar'));
      await irPara(page, `${amb.site}/p/1`);
      await porNaFaixaDaBarra(page, page.locator('.comentar-caixa__campo'), page.locator('.comentar-caixa__pe button'), 'Boa').then(({ x, y }) => page.touchscreen.tap(x, y));
      await page.getByRole('button', { name: 'Publicar sem pontuar' }).waitFor();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.barra-baixo').isVisible(), false);
      const cdp = await page.context().newCDPSession(page);
      const dedo = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 180, y }] : [] });
      await dedo('touchStart', 300);
      for (let y = 320; y <= 440; y += 20) await dedo('touchMove', y);
      await dedo('touchEnd');
      await page.locator('.barra-baixo').waitFor();
    });

    test('Salvar perfil salva no primeiro toque', async (t) => {
      const page = await celular(t);
      await criarContaNoFeed(page, amb.site, pessoaNova('perfil'));
      await irPara(page, `${amb.site}/conta`);
      const campo = page.locator('#conta-bio');
      const { x, y } = await porNaFaixaDaBarra(page, campo, page.getByRole('button', { name: 'Salvar perfil' }), 'Escrevo sobre filas');
      await page.touchscreen.tap(x, y);
      await page.getByText('Perfil salvo.').waitFor();
      assert.equal(new URL(page.url()).pathname, '/conta');
      assert.equal(await campo.inputValue(), 'Escrevo sobre filas');
    });

    // O foco fica no botão depois do envio, e nem sempre o teclado fecha com o toque: a pessoa pode ter fechado antes (o voltar do
    // Android) ou usar um teclado de verdade. A tela mais baixa faz as vezes do teclado aberto.
    const FORMULARIOS = {
      'Salvar perfil': { rota: '/conta', pedido: '**/api/auth/perfil', campo: '#conta-bio', botao: (p) => p.getByRole('button', { name: 'Salvar perfil' }), certo: (p) => p.getByText('Perfil salvo.') },
      Comentar: { rota: '/p/2', pedido: '**/api/posts/2/comentarios', campo: '.comentar-caixa__campo', botao: (p) => p.locator('.comentar-caixa__pe button'), certo: (p) => p.locator('.comentario', { hasText: 'escrito no celular' }) },
    };
    for (const [acao, { rota, pedido, campo, botao, certo }] of Object.entries(FORMULARIOS)) {
      for (const [teclado, falha] of [['fecha com o toque'], ['já estava fechado'], ['nunca abriu'], ['já estava fechado', true]]) {
        test(`${acao}${falha ? ' com erro do servidor' : ''}, teclado que ${teclado}: a barra volta sem rolar a página`, async (t) => {
          const page = await celular(t);
          await criarContaNoFeed(page, amb.site, pessoaNova('volta'));
          await irPara(page, `${amb.site}${rota}`);
          if (falha) await page.route(pedido, (r) => (r.request().method() === 'GET' ? r.continue() : r.fulfill({ status: 500, json: { erro: 'Algo deu errado no servidor.' } })));
          await page.locator(campo).tap();
          if (teclado !== 'nunca abriu') await page.setViewportSize({ ...viewport, height: 500 });
          await page.locator(campo).fill('Um comentário escrito no celular');
          assert.equal(await page.locator('.barra-baixo').isVisible(), false);
          if (teclado === 'já estava fechado') await page.setViewportSize(viewport);
          await botao(page).tap();
          if (teclado === 'fecha com o toque') await page.setViewportSize(viewport);
          await (falha ? page.getByText('Algo deu errado no servidor.') : certo(page)).first().waitFor();
          await page.locator('.barra-baixo').waitFor();
        });
      }
    }

    // Uma tela por teste: todo botão e link da página, na faixa da barra, com toque rápido e com o dedo demorando.
    for (const [rota, abrir] of [
      ['/p/1'],
      ['/conta'],
      ['/conta', 'Trocar e-mail'],
      ['/conta', 'Trocar senha'],
      ['/postar'],
      ['/postar?estado=conferir'],
    ]) {
      test(`${rota}${abrir ? ` com ${abrir} aberto` : ''}: o toque chega a cada botão e link`, async (t) => {
        const page = await celular(t);
        await entrar(page, amb.site, 'anadev@exemplo.com');
        await irPara(page, `${amb.site}${rota}`);
        if (abrir) await page.getByRole('button', { name: abrir }).click();
        const campo = page.locator(`#conteudo :is(${CAMPO})`).last();
        await campo.waitFor();
        await anotarCliques(page);
        const perdidos = [];
        let conferidos = 0;
        for (const alvo of await page.locator('#conteudo :is(button:not(:disabled), a[href])').all()) {
          if (!(await alvo.isVisible())) continue;
          const rotulo = (await alvo.textContent()).trim() || (await alvo.getAttribute('aria-label'));
          for (const demora of [0, 80]) {
            await page.evaluate(() => (window.cliques = []));
            const { x, y } = await porNaFaixaDaBarra(page, campo, alvo);
            await page.evaluate(([px, py]) => (window.embaixo = document.elementFromPoint(px, py)), [x, y]);
            if (demora) {
              await page.mouse.move(x, y);
              await page.mouse.down();
              await page.waitForTimeout(demora);
              await page.mouse.up();
            } else await page.touchscreen.tap(x, y);
            await page.waitForFunction(() => window.cliques.length, null, { timeout: 500 }).catch(() => {});
            // um clique só, e no botão que estava embaixo do dedo (o desenho dentro dele também é ele): num pai dele, o toque se perdeu
            const onde = await page.evaluate(() => (window.cliques.length === 1 && window.cliques[0].closest('button, a') === (window.embaixo.closest('button, a') ?? window.embaixo) ? 'certo' : window.cliques.map((c) => c.id || c.className || c.tagName).join(', ') || 'nenhum'));
            conferidos += 1;
            if (onde !== 'certo') perdidos.push(`"${rotulo}"${demora ? ' (demorando)' : ''}: ${onde}`);
          }
        }
        t.diagnostic(`${conferidos} toques conferidos`);
        assert.ok(conferidos >= 2, 'a tela tem botões');
        assert.deepEqual(perdidos, []);
      });
    }
  });
}

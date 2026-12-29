// No celular, o aviso que aparece embaixo do comentário empurra o botão: ele precisa continuar acima da barra de baixo, à mão.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ambienteDoArquivo, abrirAba, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TEXTO = 'Gostei da explicação, vou usar no meu projeto.';

/** Uma pessoa publica e outra, no celular, abre o post. */
async function abrirPostDeOutraPessoa(t, viewport) {
  const autora = await abrirAba(amb, t, { viewport });
  await criarContaNoFeed(autora, amb.site, pessoaNova('autora'));
  const id = await autora.evaluate(async () => {
    const corpo = JSON.stringify({ url: `https://dev.to/teste/${crypto.randomUUID()}`, titulo: 'Post para comentar no celular', descricao: '' });
    const r = await fetch('/api/posts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: corpo });
    return (await r.json()).post.id;
  });
  const page = await abrirAba(amb, t, { viewport, hasTouch: true, isMobile: true });
  await criarContaNoFeed(page, amb.site, pessoaNova('leitora'));
  await page.goto(`${amb.site}/p/${id}`);
  await visivel(page.getByRole('textbox', { name: /^Comentar no post de/ }));
  return page;
}

/** Escreve e toca em Comentar com o botão no pé da tela, onde ele fica com o teclado aberto e a barra de baixo recolhida. */
async function comentarNoPeDaTela(page, texto) {
  await page.getByRole('textbox', { name: /^Comentar no post de/ }).fill(texto);
  const ponto = await page.locator('.comentar-caixa button[type=submit]').evaluate(async (el) => {
    const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await quadro(); // o navegador ainda rola até o campo focado
    document.body.style.paddingTop = `${innerHeight}px`;
    document.body.style.paddingBottom = `${innerHeight}px`;
    window.scrollBy({ top: el.getBoundingClientRect().bottom - innerHeight + 8, behavior: 'instant' });
    await quadro();
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.touchscreen.tap(ponto.x, ponto.y);
}

/** O botão inteiro na tela e acima da barra de baixo (enquanto ela está recolhida, vale o pé da tela), sem nada por cima dele. */
async function botaoAMao(page, nome) {
  const botao = page.locator('.comentar-caixa').getByRole('button', { name: nome, exact: true });
  await visivel(botao);
  await page
    .waitForFunction(
      (el) => {
        const r = el.getBoundingClientRect();
        const barra = document.querySelector('.barra-baixo').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= (barra.height ? barra.top : innerHeight) && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      },
      await botao.elementHandle(),
      { timeout: 4_000 },
    )
    .catch(async () => {
      const onde = await botao.evaluate((el) => `botão até ${Math.round(el.getBoundingClientRect().bottom)}, barra a partir de ${Math.round(document.querySelector('.barra-baixo').getBoundingClientRect().top)}, tela até ${innerHeight}`);
      assert.fail(`"${nome}" não está à mão: ${onde}`);
    });
  return botao;
}

for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  describe(`comentar no celular, ${viewport.width}x${viewport.height}`, () => {
    test('sem conexão: "Tentar de novo" fica acima da barra de baixo e o toque publica uma vez', async (t) => {
      const page = await abrirPostDeOutraPessoa(t, viewport);
      await page.route('**/api/posts/*/comentarios', (r) => (r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.continue()));
      await comentarNoPeDaTela(page, TEXTO);
      await visivel(page.locator('.comentar-caixa').getByRole('button', { name: 'Tentar de novo', exact: true }));
      await visivel(page.locator('.barra-baixo')); // o envio acabou: ela volta
      const botao = await botaoAMao(page, 'Tentar de novo');
      await page.unroute('**/api/posts/*/comentarios');
      await page.waitForTimeout(400); // ninguém lê o aviso e toca de novo antes disso: até 350 ms, o site entende clique duplo
      await botao.tap();
      await visivel(page.locator('.comentario[data-id]').getByText(TEXTO));
      assert.equal(await page.locator('.comentario[data-id]').count(), 1);
    });

    test('comentário curto: "Publicar sem pontuar" fica acima da barra de baixo', async (t) => {
      const page = await abrirPostDeOutraPessoa(t, viewport);
      await comentarNoPeDaTela(page, 'Boa!');
      await botaoAMao(page, 'Publicar sem pontuar');
    });
  });
}

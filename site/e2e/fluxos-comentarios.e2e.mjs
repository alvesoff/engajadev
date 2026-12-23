// Comentários do post em páginas, no navegador, contra a API de verdade: página do post, painel do Feed e gaveta do celular.
// Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abaDosFluxos, abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const abrir = abaDosFluxos(amb);
const verMais = (page) => page.getByRole('button', { name: 'Ver mais comentários' });
const baloes = (page) => page.locator('.comentario[data-id]');
const contador = (page, n) => page.getByRole('heading', { name: `Comentários · ${n}`, exact: true });

/** Publica um post e comenta n vezes nele pela API, com a sessão da página. Devolve o id do post. */
const postComentado = (page, n) =>
  page.evaluate(async (quantos) => {
    const enviar = async (caminho, corpo) => {
      const r = await fetch(`/api${caminho}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      if (!r.ok) throw new Error(`${caminho}: ${r.status} ${await r.text()}`);
      return r.json();
    };
    const { post } = await enviar('/posts', { url: `https://dev.to/teste/${crypto.randomUUID()}`, titulo: 'Post com muitos comentários', descricao: '' });
    for (let i = 1; i <= quantos; i++) await enviar(`/posts/${post.id}/comentarios`, { texto: `Comentário número ${i}` });
    return post.id;
  }, n);

const esperarBaloes = (page, n) => page.waitForFunction((q) => document.querySelectorAll('.comentario[data-id]').length === q, n);

describe('comentários em páginas', () => {
  test('página do post: 20 por vez, na ordem, com o total certo e o comentário novo sem recarregar', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('pag'));
    const id = await postComentado(page, 45);
    const pedidos = [];
    // só os pedidos da página do post: o Feed, ainda aberto, pode abrir o post novo no painel e pedir os comentários dele
    const daPagina = (r) => r.headers().referer?.endsWith(`/p/${id}`);
    page.on('request', (r) => r.method() === 'GET' && r.url().includes(`/api/posts/${id}`) && daPagina(r) && pedidos.push(new URL(r.url())));
    await page.goto(`${amb.site}/p/${id}`);
    await visivel(contador(page, 45));
    await esperarBaloes(page, 20);
    assert.ok(pedidos.some((u) => u.search === '?comentarios=0'), 'o post vem sem os comentários');
    assert.equal(pedidos.filter((u) => u.pathname.endsWith('/comentarios')).length, 1, 'a primeira página é pedida uma vez');

    await page.getByRole('textbox', { name: /^Comentar no post/ }).fill('Um comentário novo, escrito agora.');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await visivel(baloes(page).first().getByText('Um comentário novo, escrito agora.'));
    await visivel(contador(page, 46));

    await verMais(page).click();
    await esperarBaloes(page, 41);
    await verMais(page).click();
    await esperarBaloes(page, 46);
    assert.equal(await verMais(page).count(), 0);
    const textos = await baloes(page).locator('p').allTextContents();
    assert.deepEqual(textos, ['Um comentário novo, escrito agora.', ...Array.from({ length: 45 }, (_, i) => `Comentário número ${45 - i}`)]);
    await visivel(contador(page, 46));
  });

  test('a página seguinte falha: a lista fica, o aviso aparece, o botão não muda de tamanho e pedir de novo traz', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('falha'));
    const id = await postComentado(page, 25);
    // o painel do Feed
    await page.goto(`${amb.site}/feed/p/${id}`);
    await visivel(page.getByRole('region', { name: 'Post aberto' }));
    await esperarBaloes(page, 20);
    const parado = await verMais(page).boundingBox();
    let soltar;
    const segurar = new Promise((r) => (soltar = r));
    await page.route('**/comentarios?*antes=*', async (rota) => {
      await segurar;
      await rota.abort();
    });
    await verMais(page).click();
    await page.locator('button[aria-busy="true"]', { hasText: 'Ver mais comentários' }).waitFor();
    const ocupado = await verMais(page).boundingBox();
    assert.ok(Math.abs(ocupado.width - parado.width) < 1 && Math.abs(ocupado.height - parado.height) < 1, `botão ocupado mudou de tamanho: ${JSON.stringify([parado, ocupado])}`);
    soltar();
    await visivel(page.getByText('Não deu para carregar mais comentários: a conexão falhou. Tente de novo.'));
    assert.equal(await baloes(page).count(), 20);
    await page.unroute('**/comentarios?*antes=*');
    await verMais(page).click();
    await esperarBaloes(page, 25);
    assert.equal(await verMais(page).count(), 0);
  });

  test('celular: a gaveta carrega a página seguinte; o esqueleto não deixa a tela pular nem rolar de lado', async (t) => {
    const page = await abrirAba(amb, t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await criarContaNoFeed(page, amb.site, pessoaNova('gav'));
    const id = await postComentado(page, 23);
    await page.addInitScript(() => {
      window.salto = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.salto += e.value))).observe({ type: 'layout-shift', buffered: true });
    });
    await page.route('**/comentarios?limite=20', async (rota) => {
      await new Promise((r) => setTimeout(r, 800));
      await rota.continue();
    });
    await page.goto(`${amb.site}/p/${id}`);
    await page.getByText('Carregando os comentários…').waitFor({ state: 'attached' });
    await page.evaluate(() => (window.salto = 0));
    await esperarBaloes(page, 20);
    await page.waitForTimeout(200);
    const salto = await page.evaluate(() => window.salto);
    assert.ok(salto <= 0.1, `a tela pulou quando os comentários chegaram (CLS ${salto})`);

    await page.goto(`${amb.site}/feed/p/${id}`);
    const gaveta = page.getByRole('dialog');
    await gaveta.getByRole('button', { name: 'Ver mais comentários' }).click();
    await esperarBaloes(page, 23);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rolagem de lado');
  });
});

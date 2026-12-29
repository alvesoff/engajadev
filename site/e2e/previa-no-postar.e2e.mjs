// Postar com a prévia do link, em computador e celular, com a API de verdade. Os testes não saem para a internet: a resposta de
// /api/previa é a que cada teste escolhe, no formato do servidor, e a última parte usa a do próprio servidor. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, titulo as postNoFeed, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const previa = (titulo, descricao) => ({ site: 'dev.to', titulo, descricao, imagem: null, imagemLargura: null, imagemAltura: null, duracao: null, repositorio: null });
const campo = (page) => page.getByLabel('Link do post');
const titulo = (page) => page.getByRole('textbox', { name: /^Título/ });
const descricao = (page) => page.getByRole('textbox', { name: /^Descrição/ });
const textos = async (page) => [await titulo(page).inputValue(), await descricao(page).inputValue()];
const conferir = (page) => page.getByRole('button', { name: 'Conferir o post' }).click();
const voltar = async (page) => {
  await page.getByRole('button', { name: 'Passo anterior' }).click();
  await visivel(campo(page));
};
const semRolarDeLado = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'a página rola de lado');

/** Uma pessoa nova no Postar. responder(url) devolve a prévia, null, ou uma promessa; sem ele, quem responde é o servidor. */
async function noPostar(t, tela, responder) {
  const page = await abrirAba(amb, t, tela);
  const p = pessoaNova('previa');
  const pedidos = [];
  page.on('request', (r) => r.url().endsWith('/api/previa') && pedidos.push(r.postDataJSON().url));
  if (responder) {
    await page.route('**/api/previa', async (rota) => {
      const resposta = await responder(rota.request().postDataJSON().url);
      await (resposta === 'cair' ? rota.abort() : rota.fulfill({ json: { previa: resposta } })).catch(() => {}); // a página pode já ter saído
    });
  }
  await criarContaNoFeed(page, amb.site, p);
  await page.goto(`${amb.site}/postar`);
  await visivel(campo(page));
  return { page, p, pedidos };
}

describe('Postar com a prévia do link', { concurrency: 3 }, () => {
  for (const [nome, tela] of Object.entries(TELAS)) {
    test(`${nome}: colar preenche, editar fica, trocar o link troca só o resto, e o post sai com o que está na tela`, async (t) => {
      let soltar;
      const espera = new Promise((ok) => (soltar = ok));
      const { page, p, pedidos } = await noPostar(t, tela, async (url) => {
        if (url.endsWith('/filas')) await espera;
        return url.endsWith('/filas') ? previa('Filas no Node', 'Tentativas com espera.') : previa('Cache sem susto', 'Quando apagar.');
      });
      const [filas, cache] = ['filas', 'cache'].map((x) => `https://dev.to/${p.usuario}/${x}`);
      await campo(page).fill(filas);
      await visivel(page.getByRole('button', { name: 'Buscando a prévia' }));
      assert.equal(await page.getByText('Prévia pronta').count(), 0);
      await semRolarDeLado(page);
      soltar();
      await visivel(page.getByText('Dev.to reconhecido · link público. Prévia pronta.'));
      await conferir(page);
      assert.deepEqual(await textos(page), ['Filas no Node', 'Tentativas com espera.']);
      await visivel(page.getByText('Se o link tiver imagem, ela entra depois de publicar.'));
      await semRolarDeLado(page);

      const meu = `Filas do jeito de ${p.usuario}`;
      await titulo(page).fill(meu);
      await page.reload();
      await visivel(titulo(page));
      assert.deepEqual(await textos(page), [meu, 'Tentativas com espera.'], 'ao recarregar');
      await voltar(page);
      await campo(page).fill(cache);
      await conferir(page);
      assert.deepEqual(await textos(page), [meu, 'Quando apagar.'], 'com o link trocado');
      assert.deepEqual(pedidos, [filas, filas, cache], 'uma busca por link em cada abertura da tela');

      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
      await page.getByRole('link', { name: 'Ver no feed' }).click();
      await visivel(postNoFeed(page, meu));
    });

    test(`${nome}: LinkedIn não é perguntado, e a busca que cai não impede de publicar`, async (t) => {
      const { page, p, pedidos } = await noPostar(t, tela, () => 'cair');
      await campo(page).fill('https://www.linkedin.com/posts/ana_filas-1');
      await visivel(page.getByText('LinkedIn reconhecido · link público. Escreva o título no próximo passo.'));
      await conferir(page);
      await visivel(page.getByText('Este link não traz o título. Escreva o do seu post.'));
      assert.deepEqual([await textos(page), pedidos], [['', ''], []]);
      await semRolarDeLado(page);
      await voltar(page);
      await campo(page).fill(`https://dev.to/${p.usuario}/caiu`);
      await visivel(page.getByText('Dev.to reconhecido · link público. A prévia não veio. Escreva o título no próximo passo.'));
      await conferir(page);
      await visivel(page.getByText('Não deu para buscar o título. Escreva o do seu post.'));
      await semRolarDeLado(page);
      await titulo(page).fill('Escrevi eu mesma');
      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
    });
  }

  test('quem digita o endereço e aperta Enter: uma busca só, e o passo 2 abre quando ela termina', async (t) => {
    const { page, p, pedidos } = await noPostar(t, TELAS['computador, 1440'], () => previa('Digitado', null));
    const link = `https://dev.to/${p.usuario}/digitado`;
    await campo(page).pressSequentially(link, { delay: 15 });
    await campo(page).press('Enter');
    await visivel(titulo(page));
    assert.deepEqual([await textos(page), pedidos], [['Digitado', ''], [link]]);
  });

  test('demora mais de 4 segundos: a tela segue sem a prévia, e a resposta atrasada não mexe nos campos', async (t) => {
    let soltar;
    const espera = new Promise((ok) => (soltar = ok));
    const { page, p } = await noPostar(t, TELAS['celular, 390'], () => espera);
    await campo(page).fill(`https://dev.to/${p.usuario}/lento`);
    await conferir(page);
    await visivel(titulo(page));
    const chegou = page.waitForResponse('**/api/previa');
    soltar(previa('Chegou tarde', 'Tarde.'));
    await chegou;
    await page.waitForTimeout(200);
    assert.deepEqual(await textos(page), ['', '']);
  });

  test('com a resposta do próprio servidor, sem busca na internet: a frase pede o título', async (t) => {
    const { page, p, pedidos } = await noPostar(t, TELAS['computador, 1440']);
    await campo(page).fill(`https://dev.to/${p.usuario}/servidor`);
    await visivel(page.getByText('Dev.to reconhecido · link público. A prévia não veio. Escreva o título no próximo passo.'));
    assert.equal(pedidos.length, 1);
  });
});

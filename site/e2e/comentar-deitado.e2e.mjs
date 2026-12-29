// Com o celular deitado, o começo dos comentários fica abaixo da tela. A barra de comentar tem de estar presa embaixo desde a
// abertura do post, e no fim da rolagem o último comentário fica inteiro acima dela. Em pé e no computador nada muda.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ambienteDoArquivo, abrirAba, entrar } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = [
  { nome: 'deitado 844x390', viewport: { width: 844, height: 390 }, toque: true, deitado: true },
  { nome: 'deitado 740x360', viewport: { width: 740, height: 360 }, toque: true, deitado: true },
  { nome: 'em pé 390x844', viewport: { width: 390, height: 844 }, toque: true },
  { nome: 'computador 1440x900', viewport: { width: 1440, height: 900 } },
  { nome: 'computador com zoom de 200% 720x450', viewport: { width: 720, height: 450 } },
];

/** Publica um post com quatro comentários pela API, com a sessão da página. Devolve o id do post. */
const postComentado = (page) =>
  page.evaluate(async () => {
    const enviar = async (caminho, corpo) => {
      const r = await fetch(`/api${caminho}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      if (!r.ok) throw new Error(`${caminho}: ${r.status} ${await r.text()}`);
      return r.json();
    };
    const { post } = await enviar('/posts', { url: `https://dev.to/teste/${crypto.randomUUID()}`, titulo: 'Post aberto com o celular deitado', descricao: '' });
    for (let i = 1; i <= 4; i++) await enviar(`/posts/${post.id}/comentarios`, { texto: `Comentário número ${i}` });
    return post.id;
  });

const medir = (page) =>
  page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const corpo = r('.gaveta__corpo');
    const barra = r('.comentar-barra');
    return { pe: corpo.bottom, topo: barra.top, base: barra.bottom, ultimo: r('.comentarios > li:last-child').bottom, bloco: getComputedStyle(document.querySelector('.comentarios-bloco')).display };
  });

describe('barra de comentar na gaveta do post', { concurrency: 3 }, () => {
  let conta; // uma entrada só, com o post já comentado, para todas as telas
  let id;
  before(async () => {
    const contexto = await amb.navegador.newContext({ locale: 'pt-BR' });
    const page = await contexto.newPage();
    await entrar(page, amb.site, 'anadev@exemplo.com');
    id = await postComentado(page);
    conta = await contexto.storageState();
    await contexto.close();
  });

  for (const { nome, viewport, toque, deitado } of TELAS) {
    test(`${nome}: ${deitado ? 'presa embaixo desde a abertura' : 'continua como era'}, sem cobrir o último comentário`, async (t) => {
      const page = await abrirAba(amb, t, { viewport, storageState: conta, reducedMotion: 'reduce', ...(toque && { hasTouch: true, isMobile: true }) });
      await page.goto(`${amb.site}/feed/p/${id}`);
      await page.locator('.comentarios > li[data-id]').first().waitFor();
      const abriu = await medir(page);
      if (deitado) assert.ok(Math.abs(abriu.base - abriu.pe) <= 1, `ao abrir, a barra termina em ${abriu.base} e a gaveta em ${abriu.pe}`);
      else assert.equal(abriu.bloco, 'flex');
      await page.locator('.gaveta__corpo').evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' }));
      const fim = await medir(page);
      if (deitado) assert.ok(Math.abs(fim.base - fim.pe) <= 1, `no fim, a barra termina em ${fim.base} e a gaveta em ${fim.pe}`);
      assert.ok(fim.ultimo <= fim.topo, `o último comentário termina em ${fim.ultimo} e a barra começa em ${fim.topo}`);
    });
  }
});

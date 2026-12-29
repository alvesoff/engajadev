// Comentar grava uma vez só, no navegador, contra a API de verdade e com a espera de 10 segundos do jogo ligada: clique duplo
// antes e depois dela, e resposta que se perde. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo({ limites: { cooldownSegundos: 10 } });
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const ESPERA = 10_300;
// Cada caso com o próprio post dos exemplos: a contagem de um não entra na do outro.
let proximo = 0;

/** Pessoa nova num post dos outros, com o texto escrito. Conta os envios e lê do servidor o que ficou gravado. */
async function preparar(t, tela, { curtir = false } = {}) {
  const page = await abrirAba(amb, t, TELAS[tela]);
  await criarContaNoFeed(page, amb.site, pessoaNova('vez'));
  const id = (proximo += 1);
  const texto = `Comentário de teste número ${id}, com o tamanho que vale pontos.`;
  const envios = [];
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith(`/api/posts/${id}/comentarios`) && envios.push(r.postDataJSON()));
  await page.goto(`${amb.site}/p/${id}`);
  const campo = page.getByRole('textbox', { name: /^Comentar no post/ });
  await campo.fill(texto);
  if (curtir) {
    await page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ }).click();
    await visivel(page.locator('[aria-pressed="true"]').first());
  }
  const gravados = async () => (await (await page.request.get(`${amb.api}/api/posts/${id}/comentarios?limite=50`)).json()).comentarios.filter((c) => c.texto === texto).length;
  const naTela = () => page.locator('.comentario[data-id]').getByText(texto, { exact: true }).count();
  const botao = page.getByRole('button', { name: /^(Comentar|Tentar de novo)$/ }); // depois de uma falha ele muda de nome
  return { page, id, texto, envios, campo, botao, gravados, naTela };
}

describe('Comentar grava uma vez só', () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: mais de 10 segundos depois de curtir, o clique duplo grava exatamente um`, async (t) => {
      const { page, envios, campo, botao, gravados, naTela } = await preparar(t, tela, { curtir: true });
      await page.waitForTimeout(ESPERA);
      await botao.dblclick();
      await visivel(page.getByText('Comentário publicado').first());
      await page.waitForTimeout(500);
      assert.equal(envios.length, 1, 'um envio só');
      assert.equal(await gravados(), 1);
      assert.equal(await naTela(), 1);
      assert.equal(await campo.inputValue(), '');
      await page.reload();
      await page.locator('.comentario[data-id]').first().waitFor();
      assert.equal(await naTela(), 1, 'depois de recarregar também');
    });

    test(`${tela}: menos de 10 segundos depois de curtir não grava, avisa e guarda o texto; depois da espera, grava um`, async (t) => {
      const { page, texto, campo, botao, gravados, naTela } = await preparar(t, tela, { curtir: true });
      await botao.dblclick();
      await visivel(page.getByRole('alert').getByText(/^Calma! Espere \d+ segundos? antes da próxima curtida ou comentário\. Seu comentário continua aqui\./));
      assert.equal(await gravados(), 0);
      assert.equal(await naTela(), 0);
      assert.equal(await campo.inputValue(), texto);
      await page.waitForTimeout(ESPERA);
      await botao.dblclick();
      await visivel(page.getByText('Comentário publicado').first());
      await page.waitForTimeout(500);
      assert.equal(await gravados(), 1);
      assert.equal(await naTela(), 1);
    });

    test(`${tela}: comentário curto: o clique duplo mostra o aviso e não publica por cima dele`, async (t) => {
      const { page, envios, campo, gravados } = await preparar(t, tela);
      await campo.fill('Curtinho');
      await page.getByRole('button', { name: 'Comentar', exact: true }).dblclick();
      await visivel(page.getByText(/^Esse comentário tem 8 caracteres e não pontua/));
      await page.waitForTimeout(500);
      assert.equal(envios.length, 0);
      assert.equal(await gravados(), 0);
      await page.getByRole('button', { name: 'Publicar sem pontuar' }).click();
      await visivel(page.locator('.comentario[data-id]').getByText('Curtinho', { exact: true }));
      assert.equal(envios.length, 1);
    });

    test(`${tela}: a resposta se perde, o texto fica, e o clique duplo em Comentar de novo não duplica`, async (t) => {
      const { page, id, texto, envios, campo, botao, gravados, naTela } = await preparar(t, tela);
      await page.route(`**/api/posts/${id}/comentarios`, async (rota) => {
        await rota.fetch(); // o servidor grava, e a internet cai antes da resposta
        await rota.abort();
      }, { times: 1 });
      await botao.click();
      await visivel(page.getByRole('alert').getByText(/Seu comentário continua aqui/));
      assert.equal(await gravados(), 1, 'o servidor gravou');
      assert.equal(await campo.inputValue(), texto);
      await page.waitForTimeout(500); // o aviso foi lido: até 350 ms, o toque ainda seria o segundo do primeiro clique
      await botao.dblclick();
      await visivel(page.getByText('Comentário publicado').first());
      await page.waitForTimeout(500);
      assert.equal(envios.length, 2, 'o que se perdeu e mais um');
      assert.equal(await gravados(), 1);
      assert.equal(await naTela(), 1);
    });
  }
});

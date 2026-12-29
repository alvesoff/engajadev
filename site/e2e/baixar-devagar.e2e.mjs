// Baixar a cópia dos dados em conexão lenta, no navegador e contra a API de verdade: arquivo que demora minutos termina; o que
// para no meio solta a tela; e quem sai da página no meio interrompe o pedido. O relógio da página é adiantado. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';
import { intermediarioDoArquivo } from './intermediario.mjs';

const amb = ambienteDoArquivo();
const inter = intermediarioDoArquivo(amb);
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const COPIA = 'POST /api/conta/copia';
const DORMINDO = 'O servidor estava dormindo e está acordando';

/** Pessoa nova em Minha conta, com o pedido da cópia já feito. `mandar()` entrega o próximo quinto do arquivo. */
async function pedirCopia(t, tela) {
  const page = await abrirAba(amb, t, TELAS[tela]);
  const pessoa = pessoaNova('copia');
  await criarContaNoFeed(page, inter.site, pessoa);
  await page.clock.install();
  await page.goto(`${inter.site}/conta`);
  let mandar;
  let fechou = false;
  const comecou = new Promise((ok) => {
    inter.estragar.set(COPIA, (corpo, resposta) => {
      const passo = Math.ceil(corpo.length / 5);
      let ate = 0;
      resposta.flushHeaders();
      resposta.on('close', () => (fechou = !resposta.writableFinished));
      mandar = () => {
        const parte = corpo.subarray(ate, (ate += passo));
        if (ate >= corpo.length) resposta.end(parte);
        else resposta.write(parte);
      };
      ok();
    });
  });
  const pedir = async () => {
    await page.getByLabel('Sua senha', { exact: true }).fill(pessoa.senha);
    await page.getByRole('button', { name: 'Baixar arquivo' }).click();
  };
  await page.getByRole('button', { name: /^Baixar cópia/ }).click();
  await pedir();
  await comecou;
  const chegar = async () => {
    mandar();
    await page.waitForTimeout(300); // o pedaço atravessa a rede no relógio de verdade
  };
  return { page, pessoa, pedir, chegar, fechou: () => fechou };
}
const lerArquivo = async (baixado) => JSON.parse(await fs.readFile(await baixado.path(), 'utf8'));

describe('Baixar a cópia dos dados em conexão lenta', () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: arquivo lento termina, mesmo passando de 5 minutos`, async (t) => {
      const { page, pessoa, chegar } = await pedirCopia(t, tela);
      const baixado = page.waitForEvent('download', { timeout: 60_000 });
      for (let i = 0; i < 5; i += 1) {
        await page.waitForTimeout(200);
        await page.clock.fastForward(65_000);
        await visivel(page.getByRole('button', { name: 'Preparando' }));
        await chegar();
      }
      assert.equal(JSON.stringify(await lerArquivo(await baixado)).includes(pessoa.email), true);
      await visivel(page.getByText('Cópia baixada.'));
    });

    test(`${tela}: para no meio: a tela é solta 70 segundos depois do último pedaço, e tentar de novo baixa`, async (t) => {
      const { page, pessoa, pedir, chegar, fechou } = await pedirCopia(t, tela);
      await page.waitForTimeout(200);
      await page.clock.fastForward(60_000);
      await chegar();
      await page.clock.fastForward(60_000);
      await visivel(page.getByText(DORMINDO));
      await visivel(page.getByRole('button', { name: 'Preparando' }));
      await page.clock.fastForward(11_000);
      await visivel(page.getByRole('alert').getByText('O servidor demorou demais para responder. Tente de novo.'));
      assert.equal(fechou(), true, 'o navegador largou o pedido');
      const baixado = page.waitForEvent('download', { timeout: 60_000 });
      await pedir();
      assert.equal(JSON.stringify(await lerArquivo(await baixado)).includes(pessoa.email), true);
    });

    test(`${tela}: sair da página no meio interrompe o pedido, e nada é salvo`, async (t) => {
      const { page, chegar, fechou } = await pedirCopia(t, tela);
      const salvos = [];
      page.on('download', (d) => salvos.push(d));
      await chegar();
      await page.goto(`${inter.site}/feed`);
      await visivel(page.locator('#conteudo:not([aria-busy])'));
      assert.equal(fechou(), true, 'o navegador largou o pedido');
      assert.deepEqual(salvos, []);
      assert.equal(await page.getByText(DORMINDO).count(), 0);
    });
  }
});

// A resposta que chega pela metade (a conexão cai no meio do corpo) e a que começa e para, no navegador e contra a API de
// verdade: o servidor já gravou, a tela não pode achar que deu certo nem ficar presa, e tentar de novo não grava outro.
// Uso: npm run e2e
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { abrirAba, ambienteDoArquivo, criarContaNoFeed, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo({ limites: { cooldownSegundos: 10 } });
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const ESPERA = 10_300;
let proximo = 0;

// Entre o navegador e o site: repassa tudo e, no pedido marcado (caminho → 'corta' ou 'para'), estraga a resposta uma vez.
const estragar = new Map();
let meio;
let endereco;
before(async () => {
  meio = http.createServer((pedido, resposta) => {
    const alvo = new URL(pedido.url, amb.site);
    const headers = { ...pedido.headers, host: alvo.host, ...(pedido.headers.origin && { origin: alvo.origin }), 'accept-encoding': 'identity' };
    const ida = http.request(alvo, { method: pedido.method, headers }, (volta) => {
      const como = pedido.method === 'POST' && estragar.get(alvo.pathname);
      if (!como) {
        resposta.writeHead(volta.statusCode, volta.headers);
        volta.pipe(resposta);
        return;
      }
      estragar.delete(alvo.pathname);
      const partes = [];
      volta.on('data', (p) => partes.push(p));
      volta.on('end', () => {
        const corpo = Buffer.concat(partes);
        const { 'transfer-encoding': _fora, ...cabecalhos } = volta.headers;
        resposta.writeHead(volta.statusCode, { ...cabecalhos, 'content-length': corpo.length });
        resposta.write(corpo.subarray(0, Math.floor(corpo.length / 2)), () => como === 'corta' && setTimeout(() => resposta.destroy(), 100));
      });
    });
    ida.on('error', () => resposta.destroy());
    pedido.pipe(ida);
  });
  await new Promise((ok) => meio.listen(0, '127.0.0.1', ok));
  endereco = `http://127.0.0.1:${meio.address().port}`;
});
after(() => {
  meio.closeAllConnections();
  meio.close();
});

/** Pessoa nova num post dos outros, com o texto escrito e a próxima resposta do Comentar já marcada para estragar. */
async function preparar(t, tela, como) {
  const page = await abrirAba(amb, t, TELAS[tela]);
  await criarContaNoFeed(page, endereco, pessoaNova('corta'));
  const id = (proximo += 1);
  const texto = `Comentário de teste número ${id}, com o tamanho que vale pontos.`;
  if (como === 'para') await page.clock.install();
  await page.goto(`${endereco}/p/${id}`);
  const campo = page.getByRole('textbox', { name: /^Comentar no post/ });
  await campo.fill(texto);
  estragar.set(`/api/posts/${id}/comentarios`, como);
  const gravados = async () => (await (await page.request.get(`${amb.api}/api/posts/${id}/comentarios?limite=50`)).json()).comentarios.filter((c) => c.texto === texto).length;
  const naTela = () => page.locator('.comentario[data-id]').getByText(texto, { exact: true }).count();
  const gravou = async () => {
    for (let i = 0; i < 50 && !(await gravados()); i += 1) await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(await gravados(), 1, 'o servidor gravou');
  };
  const botao = page.getByRole('button', { name: /^(Comentar|Tentar de novo)$/ });
  const continuaAqui = page.getByRole('alert').getByText(/Seu comentário continua aqui/);
  return { page, texto, campo, botao, gravados, gravou, naTela, continuaAqui };
}

describe('Resposta que não chega inteira', () => {
  for (const tela of Object.keys(TELAS)) {
    test(`${tela}: cortada no meio: o texto fica, e tentar de novo depois de 10 segundos não grava outro`, async (t) => {
      const { page, texto, campo, botao, gravados, gravou, naTela, continuaAqui } = await preparar(t, tela, 'corta');
      await botao.click();
      await visivel(continuaAqui);
      await gravou();
      assert.equal(await campo.inputValue(), texto);
      await page.waitForTimeout(ESPERA);
      await botao.click();
      await visivel(page.getByText('Comentário publicado').first());
      assert.equal(await gravados(), 1);
      assert.equal(await naTela(), 1);
    });

    test(`${tela}: começa e para: o aviso aparece, a tela é solta no limite, e tentar de novo não grava outro`, async (t) => {
      const { page, texto, campo, botao, gravados, gravou, naTela, continuaAqui } = await preparar(t, tela, 'para');
      await botao.click();
      await gravou();
      await page.waitForTimeout(300); // os cabeçalhos e a metade do corpo já chegaram
      await page.clock.fastForward(5_000);
      await visivel(page.getByText('O servidor estava dormindo e está acordando'));
      await page.clock.fastForward(66_000);
      await visivel(continuaAqui);
      assert.equal(await campo.inputValue(), texto);
      await botao.click();
      await visivel(page.getByText('Comentário publicado').first());
      assert.equal(await gravados(), 1);
      assert.equal(await naTela(), 1);
    });
  }
});

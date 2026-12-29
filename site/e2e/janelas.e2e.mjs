// As janelas (modal e gaveta) por cima de tudo: abertas, o topo e a barra de baixo ficam atrás do fundo escuro, e nenhum campo
// ou botão da janela fica coberto. Em 1366x768 e no mesmo computador com zoom de 200% (683x384 pontos de tela).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, entrar } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = [
  { nome: '100%', viewport: { width: 1366, height: 768 } },
  { nome: 'zoom de 200%', viewport: { width: 683, height: 384 }, deviceScaleFactor: 2 },
];

// O que está por cima no meio de cada peça do topo e da barra, e em cada controle da janela (rolado para dentro dela).
function olharJanela() {
  const janela = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const nome = (el) => (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 40);
  const noMeio = (el) => {
    const r = el.getBoundingClientRect();
    return r.width && r.height ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
  };
  const naFrente = [...document.querySelectorAll('.topo a, .topo button, .barra-baixo a')].filter((el) => {
    const topo = noMeio(el);
    return topo && el.contains(topo);
  });
  const cobertos = [...janela.querySelectorAll('button, input, textarea, a[href]')].filter((el) => {
    if (!el.getClientRects().length) return false;
    el.scrollIntoView({ block: 'nearest' });
    const topo = noMeio(el);
    return !topo || !janela.contains(topo);
  });
  return { naFrente: naFrente.map(nome), cobertos: cobertos.map(nome) };
}

const JANELAS = [
  ['Excluir sua conta', '/conta', (p) => p.getByRole('button', { name: 'Excluir minha conta' }).click()],
  ['Menu da conta', '/u/ana_dev', (p) => p.getByRole('button', { name: 'Menu da conta', exact: true }).click()],
  ['Seguidores', '/u/ana_dev/seguidores', null],
  ['Denunciar perfil', '/u/brunolima', (p) => p.getByRole('button', { name: 'Denunciar' }).click()],
  ['Resgatar prêmio', '/premios', (p) => p.getByRole('button', { name: /^Resgatar/ }).first().click()],
  ['Post sobre o Feed', '/feed/p/8', null],
  ['Criar prêmio', '/admin/premios', (p) => p.getByRole('button', { name: 'Criar prêmio' }).first().click()],
  [
    'Aplicar as regras',
    '/admin/regras',
    async (p) => {
      await p.locator('#form-regras input').first().fill('2'); // curtir: menos que comentar, que aqui vale 3
      await p.getByRole('button', { name: 'Revisar e aplicar' }).click();
    },
  ],
];

test('com a janela aberta, o topo e a barra ficam atrás dela e nada dela fica coberto', async (t) => {
  for (const tela of TELAS) {
    const page = await abrirAba(amb, t, { viewport: tela.viewport, deviceScaleFactor: tela.deviceScaleFactor });
    await entrar(page, amb.site, 'anadev@exemplo.com');
    for (const [nome, rota, abrir] of JANELAS) {
      await t.test(`${nome}, ${tela.nome}`, async () => {
        await page.goto(amb.site + rota);
        await abrir?.(page);
        const janela = page.getByRole('dialog').last();
        await janela.waitFor();
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity));
        if (process.env.PRINTS) await page.screenshot({ path: `${process.env.PRINTS}/${nome}-${tela.viewport.width}.png` });
        assert.deepEqual(await page.evaluate(olharJanela), { naFrente: [], cobertos: [] });
      });
    }
  }
});

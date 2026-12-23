// Regras do Admin em janela baixa: a frase do erro nunca fica embaixo da barra "Revisar e aplicar" nem fora da tela, no topo
// da página e com o foco no campo, com e sem o aviso de termos novos (que empurra a página para baixo).
// No modo api, contra a API real local e um banco descartável só deste arquivo. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, entrar } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const JANELAS = [
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
  { width: 390, height: 700 },
  { width: 390, height: 700, toque: true },
];
// um por formato: erro que depende de outro campo, frase curta, a frase mais comprida e o último campo da página
const CAMPOS = ['pontos.comentar', 'limites.postsPorDia', 'ranking.limiarTopGeral', 'periodo.fusoHorarioMinutos'];
const FOTOS = process.env.E2E_FOTOS; // pasta para guardar um print de cada caso (opcional)

const campo = (page, chave) => page.locator(`[id="regra-${chave}"]`);
/** Espera a rolagem (que pode ser suave) parar. */
const parada = (page) =>
  page.evaluate(async () => {
    for (let antes = -1, iguais = 0; iguais < 6; ) {
      iguais = window.scrollY === antes ? iguais + 1 : 0;
      antes = window.scrollY;
      await new Promise(requestAnimationFrame);
    }
  });

/** O que impede de ler o elemento: fora da tela ou coberto por outro. Vazio = dá para ler inteiro. */
const impedimento = (locator) =>
  locator.evaluate((el) => {
    // o texto em si (não a caixa, que vai até a borda da coluna)
    const faixa = document.createRange();
    faixa.selectNodeContents(el);
    for (const r of faixa.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      if (r.top < 0 || r.bottom > window.innerHeight) return `fora da tela (de ${Math.round(r.top)} a ${Math.round(r.bottom)})`;
      for (const x of [r.left + 1, (r.left + r.right) / 2, r.right - 1]) {
        for (const y of [r.top + 1, r.bottom - 1]) {
          const dono = document.elementFromPoint(x, y);
          if (!dono || !(el.contains(dono) || dono.contains(el))) return `coberto por ${dono?.className || dono?.tagName} em ${Math.round(y)}`;
        }
      }
    }
    return '';
  });

for (const aviso of [true, false]) {
  describe(`regras do Admin em janela baixa, ${aviso ? 'com' : 'sem'} o aviso de termos`, { concurrency: JANELAS.length }, () => {
    for (const { toque, ...viewport } of JANELAS) {
      const tamanho = `${viewport.width}x${viewport.height}${toque ? '-toque' : ''}`;
      const foto = async (page, nome) => FOTOS && page.screenshot({ path: `${FOTOS}/erro-janela-baixa-${tamanho}-${aviso ? 'com' : 'sem'}-aviso-${nome}.png` });

      test(`${tamanho}: a frase do erro aparece inteira no topo e com o foco no campo`, async (t) => {
        const page = await abrirAba(amb, t, { viewport, hasTouch: !!toque, isMobile: !!toque, reducedMotion: 'reduce' });
        await entrar(page, amb.site, 'anadev@exemplo.com');
        await page.goto(`${amb.site}/admin/regras`, { waitUntil: 'networkidle' });
        await campo(page, 'pontos.comentar').waitFor();
        // a conta de exemplo chega com o aceite antigo; os casos sem o aviso (os últimos) aceitam os termos, como uma pessoa faria
        await page.locator('.aviso-termos').waitFor({ timeout: aviso ? 15_000 : 1500 }).catch(() => {});
        if (!aviso && (await page.locator('.aviso-termos').count())) {
          await page.getByRole('button', { name: 'Li e aceito' }).click();
          await page.getByText('Você aceitou os termos em vigor').waitFor();
          await page.reload({ waitUntil: 'networkidle' });
          await campo(page, 'pontos.comentar').waitFor();
        }
        assert.equal(await page.locator('.aviso-termos').count(), aviso ? 1 : 0, 'o aviso de termos está como o caso pede');

        const problemas = [];
        // 1. no topo da página, com um erro e uma mudança: a frase geral do erro
        await campo(page, 'pontos.comentar').fill('0');
        await campo(page, 'limites.postsPorDia').fill('6');
        await page.evaluate(() => {
          document.activeElement.blur();
          window.scrollTo(0, 0);
        });
        await parada(page);
        await foto(page, 'topo');
        const gerais = await page.locator('.admin-regras .modelo__lateral p:visible', { hasText: /valor(es)? t[eê]m erro/ }).all();
        assert.ok(gerais.length, 'a lateral diz que há erro');
        const lidas = await Promise.all(gerais.map(impedimento));
        const naTela = await Promise.all(gerais.map((g) => g.evaluate((el) => el.getBoundingClientRect().top < window.innerHeight && getComputedStyle(el).clipPath === 'none')));
        lidas.forEach((motivo, i) => naTela[i] && motivo && problemas.push(`topo: ${motivo}`));
        if (!naTela.some((v, i) => v && !lidas[i])) problemas.push('topo: nenhuma frase do erro à vista');

        // 2. o erro surge enquanto se digita; 3. o foco vai do topo para um campo que já tem erro; 4. a pessoa toca num campo
        // com erro que está encostado na barra (à vista, então o navegador não rola sozinho)
        for (const chave of CAMPOS) {
          const c = campo(page, chave);
          const valor = await c.inputValue();
          const frase = page.locator(`[id="regra-${chave}-ajuda"][role="alert"]`);
          await page.evaluate(() => {
            document.activeElement.blur();
            window.scrollTo(0, 0);
          });
          await c.focus();
          await parada(page);
          await page.keyboard.press('Control+A');
          await page.keyboard.type('99999999');
          await frase.waitFor();
          await parada(page);
          const digitando = await impedimento(frase);
          if (digitando) problemas.push(`${chave}, digitando: ${digitando}`);
          await page.evaluate(() => {
            document.activeElement.blur();
            window.scrollTo(0, 0);
          });
          await parada(page);
          await c.focus();
          await parada(page);
          if (chave === 'limites.postsPorDia') await foto(page, 'foco');
          const comFoco = await impedimento(frase);
          if (comFoco) problemas.push(`${chave}, com foco: ${comFoco}`);
          await page.evaluate(() => document.activeElement.blur());
          await page.waitForTimeout(250); // sem foco, o menu de baixo e a barra voltam ao lugar (com transição)
          await page.evaluate((id) => {
            const caixa = document.getElementById(id).closest('.campo__caixa').getBoundingClientRect();
            const barra = document.querySelector('.barra-aplicar').getBoundingClientRect();
            const sobreposta = barra.left < caixa.right && barra.right > caixa.left;
            window.scrollBy(0, caixa.bottom - (sobreposta ? barra.top : window.innerHeight) + 2);
          }, `regra-${chave}`);
          await parada(page);
          const alvo = await c.boundingBox();
          await page.mouse.click(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2);
          await page.waitForTimeout(250);
          assert.equal(await page.evaluate(() => document.activeElement.id), `regra-${chave}`, 'o toque caiu no campo');
          await parada(page);
          const encostado = await impedimento(frase);
          if (encostado) problemas.push(`${chave}, encostado na barra: ${encostado}`);
          if (chave === 'limites.postsPorDia') await foto(page, 'foco-encostado');
          // 5. o teclado do celular abre e encolhe a página (Android) com o campo em foco
          if (toque) {
            await page.setViewportSize({ width: viewport.width, height: 510 });
            await page.waitForTimeout(250);
            await parada(page);
            const comTeclado = await impedimento(frase);
            if (comTeclado) problemas.push(`${chave}, com o teclado aberto: ${comTeclado}`);
            if (chave === 'limites.postsPorDia') await foto(page, 'teclado');
            await page.setViewportSize(viewport);
          }
          await c.fill(chave === 'pontos.comentar' ? '0' : valor);
        }
        assert.deepEqual(problemas, []);
      });
    }
  });
}

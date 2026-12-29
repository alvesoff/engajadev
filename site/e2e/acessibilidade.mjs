// O que os testes de acessibilidade repetem: axe-core (WCAG 2.1 A e AA + boas práticas) e a volta de Tab pela página,
// conferindo o anel de foco em cada parada.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { abrirAba } from './ajuda.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
export const DESKTOP = { nome: 'desktop', viewport: { width: 1280, height: 900 }, toque: false };
export const CELULAR = { nome: 'celular', viewport: { width: 390, height: 844 }, toque: true };

export const abrirTela = (amb, t, { viewport, toque }) => abrirAba(amb, t, { viewport, hasTouch: toque, isMobile: toque });

/**
 * Espera a tela parar: fontes prontas e nenhuma animação ou transição com fim ainda rodando (as que se repetem para sempre
 * não contam). O axe mede o contraste do estado final, sem uma pausa fixa em cada tela.
 */
export async function assentar(page) {
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity),
  );
}

/** Abre a rota e espera a rede calar e a tela parar. */
export async function irPara(page, endereco) {
  await page.goto(endereco, { waitUntil: 'networkidle' });
  await assentar(page);
}

async function axe(page) {
  await page.evaluate(AXE);
  return page.evaluate(
    async (tags) => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
      return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ') + (n.any[0]?.data?.contrastRatio ? ` (${n.any[0].data.contrastRatio}:1)` : '')).join(' | ')}`);
    },
    TAGS,
  );
}

// Roda dentro da página: a parada atual do Tab está visível e mostra o foco?
function paradaDoTab() {
  const el = document.activeElement;
  if (!el || el === document.body) return { fim: true };
  const r = el.getBoundingClientRect();
  const rotulo = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 40)}"`;
  const s = getComputedStyle(el);
  const escondido = r.width < 1 || r.height < 1 || s.visibility === 'hidden';
  const alvo = escondido && el.matches('input') ? el.closest('label') || el.nextElementSibling : el;
  if (escondido && !alvo) return { rotulo, problema: 'parada invisível' };
  const noQuadro = r.bottom > 0 && r.top < innerHeight;
  const pecas = [alvo, ...alvo.querySelectorAll('*')];
  for (let a = alvo.parentElement, i = 0; a && i < 3; a = a.parentElement, i++) pecas.push(a);
  const tr = (c) => [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor].join('|');
  const ass = () => pecas.map((x) => [tr(getComputedStyle(x)), tr(getComputedStyle(x, '::before')), tr(getComputedStyle(x, '::after'))].join('/')).join('#');
  const com = ass();
  el.blur();
  const sem = ass();
  el.focus();
  return { rotulo, chave: rotulo + Math.round(r.top), problema: com === sem ? 'sem anel de foco' : !noQuadro && r.height > 0 ? null : null };
}

/** Tab pela página inteira: cada parada tem anel de foco; devolve os rótulos na ordem. */
export async function percorrerTab(page, max = 80) {
  await page.evaluate(() => {
    const folha = new CSSStyleSheet();
    folha.replaceSync('*, *::before, *::after { transition: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, folha];
    document.activeElement?.blur?.();
  });
  const ordem = [];
  const problemas = [];
  const vistas = new Set();
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const t = await page.evaluate(paradaDoTab);
    if (t.fim || vistas.has(t.chave)) break;
    vistas.add(t.chave);
    ordem.push(t.rotulo);
    if (t.problema) problemas.push(`${t.rotulo}: ${t.problema}`);
  }
  return { ordem, problemas };
}

export async function verificar(page, nome, { tab = true } = {}) {
  const violacoes = await axe(page);
  assert.deepEqual(violacoes, [], `axe em ${nome}`);
  if (tab) {
    const { problemas, ordem } = await percorrerTab(page);
    assert.ok(ordem.length > 0, `${nome}: nenhuma parada de Tab`);
    assert.deepEqual(problemas, [], `foco em ${nome}`);
  }
}

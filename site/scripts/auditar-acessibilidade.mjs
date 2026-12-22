// Auditoria de acessibilidade: abre TODAS as telas e estados (os mesmos da auditoria de estouro) em 390 e 1280 px e acusa:
// - o que o axe-core acha nas regras WCAG 2.1 A e AA e nas boas práticas (contraste de texto, rótulos, nomes de botões,
//   títulos em ordem, regiões, ARIA);
// - contraste de ícone abaixo de 3:1 (WCAG 1.4.11) e de texto de botão desativado abaixo de 4.5:1 (regra do Design System);
// - navegação pelo teclado: cada parada do Tab precisa estar visível e com anel de foco (outline ou sombra);
// - Esc fecha a gaveta do post, o modal de resgate e o painel do sino, e o foco volta ao que abriu;
// - com prefers-reduced-motion, nada se mexe sem parar (pulso, giros) nem com transição longa.
// Falha (código 1) se achar qualquer problema.
// Uso: npm run acessibilidade      (gera o build antes: npm run build)
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CENARIOS, clicar } from './cenarios.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const args = process.argv.slice(2);
const iRel = args.indexOf('--relatorio');
const RELATORIO = iRel >= 0 ? args[iRel + 1] : path.join(os.tmpdir(), 'engajadev-auditoria-acessibilidade.md');
const LARGURAS = [390, 1280];
const PORTA = Number(process.env.PORTA_AUDITORIA) || 5421; // PORTA_AUDITORIA: outra porta, se a padrão estiver ocupada
const PARADAS_TAB = 60;

// Roda dentro da página: contraste de ícone e de botão desativado.
function contrastes() {
  const achados = [];
  const rgb = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const razao = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const mistura = (cima, baixo) => ({ r: cima.r * cima.a + baixo.r * (1 - cima.a), g: cima.g * cima.a + baixo.g * (1 - cima.a), b: cima.b * cima.a + baixo.b * (1 - cima.a), a: 1 });
  // fundo sólido por trás do elemento; null quando há gradiente ou imagem (não dá para medir com certeza)
  const fundo = (el) => {
    const camadas = [];
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage !== 'none') return null;
      const c = rgb(s.backgroundColor);
      if (c && c.a > 0) {
        camadas.push(c);
        if (c.a >= 1) break;
      }
    }
    let cor = { r: 255, g: 255, b: 255, a: 1 };
    for (const c of camadas.reverse()) cor = mistura(c, cor);
    return cor;
  };
  const opacidade = (el) => {
    let o = 1;
    for (let a = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity);
    return o;
  };
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && opacidade(el) > 0.05;
  };
  const nome = (el) => {
    const alvo = el.closest('button, a, [role], li, label, p, h1, h2, h3, span') || el;
    return `${alvo.tagName.toLowerCase()}${alvo.className && typeof alvo.className === 'string' ? '.' + alvo.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${(alvo.textContent || alvo.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
  };
  // ícones que passam informação (dentro de botão, link ou sozinhos); decorativos dentro de texto contam pelo texto
  for (const svg of document.querySelectorAll('svg.ic')) {
    if (!visivel(svg)) continue;
    if (svg.closest('[aria-hidden="true"]:not(svg), .sr-only, [inert]')) continue;
    if (svg.closest('.marca, .assinatura, .pulso, .estado__pulso, .capa-perfil')) continue; // assinatura da marca, decorativa
    const s = getComputedStyle(svg);
    const tinta = rgb(s.stroke !== 'none' ? s.stroke : s.color) || rgb(s.color);
    const bg = fundo(svg);
    if (!tinta || !bg) continue;
    const cor = mistura({ ...tinta, a: tinta.a * opacidade(svg) }, bg);
    const r = razao(cor, bg);
    if (r < 3) achados.push({ tipo: 'ícone com contraste abaixo de 3:1', el: nome(svg), texto: r.toFixed(2) });
  }
  // texto de botão desativado: o axe ignora, o Design System pede 4.5:1
  for (const b of document.querySelectorAll('button:disabled, [aria-disabled="true"], input:disabled')) {
    if (!visivel(b)) continue;
    const s = getComputedStyle(b);
    const texto = rgb(s.color);
    const bg = fundo(b);
    if (!texto || !bg || !(b.textContent.trim() || b.value || b.placeholder)) continue;
    const r = razao(mistura({ ...texto, a: texto.a * opacidade(b) }, bg), bg);
    if (r < 4.5) achados.push({ tipo: 'texto desativado com contraste abaixo de 4.5:1', el: nome(b), texto: r.toFixed(2) });
  }
  return achados;
}

// Roda dentro da página: a parada atual do Tab está visível e tem anel de foco?
function paradaDoTab() {
  const el = document.activeElement;
  if (!el || el === document.body) return { fim: true };
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  const rotulo = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${(el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 40)}"`;
  const escondido = r.width < 1 || r.height < 1 || s.visibility === 'hidden';
  // controle visual escondido (caixa de marcar e rádio sob o rótulo): o anel fica no rótulo ou no irmão visual
  const alvoDoAnel = escondido && el.matches('input') ? el.closest('label') || el.nextElementSibling : el;
  const camada = [...document.querySelectorAll('[aria-modal="true"]')].pop();
  if (camada && !camada.contains(el)) return { rotulo, problema: 'foco saiu da camada aberta (gaveta, modal ou painel)', chave: rotulo + Math.round(r.top) };
  if (el.closest('.campo--demo-foco')) return { rotulo, problema: null, chave: rotulo + Math.round(r.top) }; // amostra do estado de foco no /padrao: parece focada sempre
  if (escondido && !alvoDoAnel) return { rotulo, problema: 'parada do Tab invisível' };
  // o foco aparece se algo muda ao tirar o foco: contorno, sombra, borda ou fundo no elemento, nos filhos ou em até
  // 3 ancestrais (campo com :focus-within, rótulo de caixa de marcar). Conta também o ::before e o ::after de cada peça:
  // o link da linha do feed desenha o anel na camada ::after que cobre a linha (o título corta com line-clamp)
  const pecas = [alvoDoAnel, ...alvoDoAnel.querySelectorAll('*')];
  for (let a = alvoDoAnel.parentElement, i = 0; a && i < 3; a = a.parentElement, i++) pecas.push(a);
  const tracos = (c) => [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor].join('|');
  const assinatura = () => pecas.map((x) => [tracos(getComputedStyle(x)), tracos(getComputedStyle(x, '::before')), tracos(getComputedStyle(x, '::after'))].join('/')).join('#');
  const comFoco = assinatura();
  el.blur();
  const semFoco = assinatura();
  el.focus();
  const anel = comFoco !== semFoco;
  return { rotulo, problema: anel ? null : 'parada do Tab sem anel de foco visível', chave: rotulo + Math.round(r.top) };
}

// Roda dentro da página (com prefers-reduced-motion): o que ainda se mexe?
function movimento() {
  const achados = [];
  for (const el of document.querySelectorAll('*')) {
    const s = getComputedStyle(el);
    const dur = (v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 0.001 : 1)));
    if (s.animationName !== 'none' && (s.animationIterationCount.includes('infinite') || dur(s.animationDuration) > 0.3)) {
      achados.push({ tipo: 'animação com movimento reduzido', el: `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).slice(0, 2).join('.')}`, texto: `${s.animationName} ${s.animationDuration} ${s.animationIterationCount}` });
    }
    if (dur(s.transitionDuration) > 0.3) {
      achados.push({ tipo: 'transição longa com movimento reduzido', el: `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).slice(0, 2).join('.')}`, texto: s.transitionDuration });
    }
  }
  return achados;
}

// As telas são abertas com os mesmos cabeçalhos de segurança que a Vercel manda (site/vercel.json, incluindo a CSP):
// se uma tela precisar de algo que a política proíbe (script ou estilo inline, imagem ou fonte de fora), o console acusa e a auditoria falha.
const vercel = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'vercel.json'), 'utf8'));
const cabecalhosDoSite = Object.fromEntries(vercel.headers.find((h) => h.source.startsWith('/((?!api/)')).headers.map((h) => [h.key, h.value]));
const servidor = await preview({ preview: { port: PORTA, strictPort: true, headers: cabecalhosDoSite }, logLevel: 'silent' });
const BASE = `http://localhost:${PORTA}`;
const navegador = await chromium.launch({ channel: 'msedge', headless: true });
const linhas = [];
const erros = [];
const anota = (base, a) => linhas.push({ ...base, ...a });

async function abrir(p, rota, acao) {
  await p.goto(BASE + rota, { waitUntil: 'networkidle' });
  await p.waitForTimeout(rota.includes('estado=carregando') ? 100 : 450);
  if (acao) await acao(p);
}

async function rodarLargura(largura) {
  const toque = largura < 1080;
  const ctx = await navegador.newContext({ viewport: { width: largura, height: 900 }, hasTouch: toque, isMobile: toque, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(`${largura}px: ${e.message}`));
  p.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) erros.push(`${largura}px CSP: ${m.text().slice(0, 160)}`);
  });
  for (const [nome, rota, acao, minimo] of CENARIOS) {
    if (minimo && largura < minimo) continue;
    const base = { cenario: nome, rota, largura };
    try {
      await abrir(p, rota, acao);
      await p.evaluate(AXE); // evaluate (e não script na página): a CSP não aceita script inline
      const r = await p.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }, resultTypes: ['violations'] });
        return res.violations.map((v) => ({ id: v.id, ajuda: v.help, alvos: v.nodes.map((n) => `${n.target.join(' ')}${n.any[0]?.data?.contrastRatio ? ` (${n.any[0].data.contrastRatio}:1)` : ''}`) }));
      });
      for (const v of r) for (const alvo of v.alvos) anota(base, { tipo: `axe: ${v.id}`, el: alvo, texto: v.ajuda });
      for (const a of await p.evaluate(contrastes)) anota(base, a);
      for (const a of await p.evaluate(movimento)) anota(base, a);
      // Tab: todas as paradas visíveis e com anel (também com erro, modal e painel abertos: o foco fica preso na camada)
      {
        await abrir(p, rota, acao);
        // sem transição: mede o estado final do foco, não o meio da troca de sombra
        await p.evaluate(() => {
          const folha = new CSSStyleSheet(); // folha construída: a CSP não aceita <style> inline
          folha.replaceSync('*, *::before, *::after { transition: none !important; }');
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, folha];
        });
        if (!acao) await p.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => {});
        const vistas = new Set();
        for (let i = 0; i < PARADAS_TAB; i++) {
          await p.keyboard.press('Tab');
          const t = await p.evaluate(paradaDoTab);
          if (t.fim || vistas.has(t.chave)) break;
          vistas.add(t.chave);
          if (t.problema) anota(base, { tipo: t.problema, el: t.rotulo, texto: '' });
        }
      }
    } catch (e) {
      erros.push(`${largura}px ${rota}: ${e.message.split('\n')[0]}`);
    }
  }

  // Esc fecha a camada e o foco volta ao que abriu
  const camadas = [
    ...(largura < 768 ? [['gaveta do post', '/feed', '.lista-feed__posts .card-post__link', '.gaveta']] : []), // a partir de 768 o post abre ao lado
    ['modal de resgate', '/premios', '.grade-premios button:not([disabled])', '.modal'],
    ...(largura >= 1080 ? [['painel do sino', '/carteira', '.sino__botao', '.painel-notif']] : []),
  ];
  for (const [nome, rota, abre, camada] of camadas) {
    const base = { cenario: `esc-${nome}`, rota, largura };
    try {
      await abrir(p, rota);
      const gatilho = p.locator(abre).first();
      await gatilho.focus();
      await p.keyboard.press('Enter');
      await p.waitForTimeout(500);
      if (!(await p.locator(camada).first().isVisible())) {
        anota(base, { tipo: 'Enter no gatilho não abriu a camada', el: abre, texto: camada });
        continue;
      }
      const focoDentro = await p.evaluate((sel) => !!document.activeElement?.closest(sel), camada);
      if (!focoDentro) anota(base, { tipo: 'foco não entrou na camada aberta', el: camada, texto: '' });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      if (await p.locator(camada).first().isVisible().catch(() => false)) anota(base, { tipo: 'Esc não fechou a camada', el: camada, texto: '' });
      const voltou = await p.evaluate((sel) => {
        const a = document.activeElement;
        return !!a && a !== document.body && (a.matches(sel) || [...document.querySelectorAll(sel)].some((x) => x.contains(a)));
      }, abre);
      if (!voltou) anota(base, { tipo: 'foco não voltou ao que abriu', el: abre, texto: await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) || 'body') });
    } catch (e) {
      erros.push(`${largura}px ${nome}: ${e.message.split('\n')[0]}`);
    }
  }
  await ctx.close();
}

await Promise.all(LARGURAS.map(rodarLargura));
await navegador.close();
await new Promise((r) => servidor.httpServer.close(r));

// agrupa o mesmo problema em várias telas/larguras
const grupos = new Map();
for (const l of linhas) {
  const chave = `${l.tipo}|${l.el}`;
  if (!grupos.has(chave)) grupos.set(chave, { ...l, onde: new Set() });
  grupos.get(chave).onde.add(`${l.cenario}@${l.largura}`);
}
const md = [
  '# Auditoria de acessibilidade',
  '',
  `${linhas.length} problema(s) em ${grupos.size} grupo(s); ${erros.length} cenário(s) com erro.`,
  '',
  ...[...grupos.values()].map((g) => `- **${g.tipo}** · \`${g.el}\` ${g.texto ? `· ${g.texto}` : ''} · ${[...g.onde].slice(0, 8).join(', ')}${g.onde.size > 8 ? ` (+${g.onde.size - 8})` : ''}`),
  ...(erros.length ? ['', '## Erros', ...erros.map((e) => `- ${e}`)] : []),
];
fs.writeFileSync(RELATORIO, md.join('\n'));
console.log(`Auditoria de acessibilidade: ${linhas.length} problema(s) em ${grupos.size} grupo(s), ${erros.length} cenário(s) com erro. Relatório: ${RELATORIO}`);
process.exit(linhas.length || erros.length ? 1 : 0);

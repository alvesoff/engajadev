// Contraste dos tokens: contornos de campo (objeto gráfico) precisam de no mínimo 3:1 sobre os fundos em que aparecem.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const tokens = fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8');

function valor(nome) {
  const m = tokens.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${nome} sem cor hexadecimal`);
  return m[1];
}

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('Contraste dos tokens', () => {
  it('a conta de contraste bate com a referência (preto sobre branco = 21:1)', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it.each([
    ['branco', 'superfícies (cards e campos)'],
    ['azul-50', 'fundo da página'],
    ['superficie-2', 'segmentado, abas e selo neutro'],
  ])('--borda-campo tem no mínimo 3:1 sobre --%s (%s)', (fundo) => {
    expect(contraste(valor('borda-campo'), valor(fundo))).toBeGreaterThanOrEqual(3);
  });

  // auditoria G5: chip, botão de ícone e ação tinham contorno em --borda (1,38:1) e o trilho da barra em --superficie-2 (1,12:1)
  it('contorno de controle (chip, botão de ícone, curtir/comentar) usa um token de 3:1 ou mais', () => {
    expect(tokens).toMatch(/--borda-controle: var\(--borda-campo\);/);
    const comp = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    for (const sel of ['.chip {', '.btn--icone { min-width', '.acao-pts {']) {
      const regra = comp.slice(comp.indexOf(sel), comp.indexOf('}', comp.indexOf(sel)));
      expect(regra).toMatch(/border: var\(--linha\) solid var\(--borda-controle\)/);
    }
  });

  it('trilho da barra de progresso: 1,5:1 no branco e o preenchido a 3:1 ou mais do trilho', () => {
    expect(tokens).toMatch(/--trilho: var\(--azul-150\);/);
    const trilho = valor('azul-150');
    expect(contraste(trilho, valor('branco'))).toBeGreaterThanOrEqual(1.5);
    for (const cor of ['ciano-700', 'azul-700']) expect(contraste(valor(cor), trilho)).toBeGreaterThanOrEqual(3);
  });
});

describe('Escala de tokens', () => {
  const pasta = path.resolve(__dirname, '../estilos');
  const css = fs.readdirSync(pasta).filter((f) => f.endsWith('.css') && f !== 'tokens.css').map((f) => fs.readFileSync(path.join(pasta, f), 'utf8')).join('\n');

  it('todo tamanho de letra vem da escala (var(--t-*)), sem calc, em ou px soltos', () => {
    const tamanhos = [...css.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim());
    expect(tamanhos.length).toBeGreaterThan(0);
    for (const t of tamanhos) expect(t).toMatch(/^(var\(--t-[a-z0-9-]+\)|inherit)$/);
  });

  it('azul-suave foi fundido no azul-300 (um tom só)', () => {
    expect(tokens).not.toMatch(/--azul-suave/);
    expect(css).not.toMatch(/--azul-suave/);
    expect(css).toMatch(/\.marca-a \.marca-a__dev \{ color: var\(--azul-300\);/);
  });

  it('sem --t-mini: a letra do logo da rede usa a sigla (12 px), não o rótulo de 14', () => {
    expect(tokens).not.toMatch(/--t-mini/);
    expect(tokens).toMatch(/--t-sigla: 12px;/);
    expect(tokens).toMatch(/--t-rotulo: 14px;/);
  });

  it('em só para espaçamento de letras e medidas presas à letra, nunca em tamanho de letra', () => {
    const comEm = [...tokens.matchAll(/(--[a-z0-9-]+):\s*[-.0-9]+em\b/g)].map((m) => m[1]);
    for (const nome of comEm) expect(nome).toMatch(/^--(ls-|marca-vao|marca-icone-gigante)/);
  });
});

describe('Palavra nunca quebra no meio', () => {
  const pasta = path.resolve(__dirname, '../estilos');
  const ler = (f) => fs.readFileSync(path.join(pasta, f), 'utf8');
  const regra = (css, seletor) => {
    const i = css.indexOf(`${seletor} {`);
    expect(i, `regra ${seletor}`).toBeGreaterThanOrEqual(0);
    return css.slice(i, css.indexOf('}', i));
  };
  it('a Marca não quebra e o tamanho acompanha a coluna azul', () => {
    const r = regra(ler('componentes.css'), '.marca-gigante, .marca-a');
    expect(r).toMatch(/white-space:\s*nowrap/);
    expect(r).toMatch(/overflow-wrap:\s*normal/);
    expect(tokens).toMatch(/--t-marca:\s*clamp\([^)]*cqi[^)]*\)/);
    expect(ler('telas.css')).toMatch(/\.entrada__painel \{ container-type: inline-size;/);
  });
  it('o número de lista tem coluna fixa e não parte', () => {
    const r = regra(ler('componentes.css'), '.indice-lista');
    expect(r).toMatch(/white-space:\s*nowrap/);
    expect(r).toMatch(/min-width:\s*var\(--largura-indice\)/);
    expect(tokens).toMatch(/--largura-indice:/);
  });
});

describe('Título de destaque equilibrado', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
  it('frase de entrada, título e h1 com text-wrap balance; texto corrido com pretty', () => {
    expect(css).toMatch(/\.frase-entrada, \.titulo, h1 \{ text-wrap: balance; \}/);
    expect(css).toMatch(/\.subtitulo, \.apoio, \.legenda, p \{ text-wrap: pretty; \}/);
  });
  it('a frase de entrada acompanha a largura da coluna e nunca passa de 52 px', () => {
    expect(tokens).toMatch(/--t-entrada-coluna:\s*clamp\(40px, 19cqi, var\(--t-entrada\)\)/);
    expect(css).toMatch(/\.frase-entrada \{ font-size: var\(--t-entrada-coluna\);/);
  });
});

describe('Rótulos em Barlow, caixa normal (decisão 3)', () => {
  const todo = ['componentes.css', 'telas.css', 'base.css']
    .map((f) => path.resolve(__dirname, '../estilos', f)).filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const regra = (sel) => (todo.match(new RegExp(`^${sel.replace(/[.]/g, '\.')} \{[^}]*\}`, 'm')) || [''])[0];

  it('nada em maiúsculas forçadas', () => {
    expect(todo).not.toMatch(/text-transform:\s*uppercase/);
  });

  it.each(['.rotulo', '.btn--escuro', '.selo', '.plataforma', '.pessoa__meta', '.requisitos', '.rodape', '.saldo-chip'])('%s usa Barlow, não mono', (sel) => {
    const r = regra(sel);
    expect(r).toMatch(/font-family: var\(--fonte\);/);
  });

  it('o rótulo é 14 semibold', () => {
    expect(regra('.rotulo')).toMatch(/font-size: var\(--t-rotulo\); font-weight: var\(--p-rotulo\);/);
    expect(tokens).toMatch(/--p-rotulo: 600;/);
  });

  it('mono fica nos números', () => {
    expect(regra('.mono')).toMatch(/font-family: var\(--fonte-mono\)/);
    expect(todo).toMatch(/\.selo--pts \{[^}]*--fonte-mono/);
  });
});

describe('Estado vazio e de erro como card normal (decisão da Gabriela)', () => {
  const pasta = path.resolve(__dirname, '../estilos');
  const todo = fs.readdirSync(pasta).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(pasta, f), 'utf8')).join('\n');
  const regra = (seletor) => {
    const i = todo.indexOf(`\n${seletor} {`);
    expect(i, `regra ${seletor}`).toBeGreaterThanOrEqual(0);
    return todo.slice(i, todo.indexOf('}', i));
  };
  it('borda contínua, fundo e sombra iguais aos do .card', () => {
    const card = regra('.card');
    const estado = regra('.estado');
    for (const prop of ['background', 'border', 'border-radius', 'box-shadow']) {
      const valor = (r) => r.match(new RegExp(`[{;]\s*${prop}:\s*([^;]+);`))?.[1].trim();
      expect(valor(estado), prop).toBe(valor(card));
    }
  });
  it('nenhum vazio com borda tracejada; dentro de outro card, sem sombra; card que é só o vazio, sem moldura', () => {
    expect(todo).not.toMatch(/\.estado[^{]*\{[^}]*dashed/);
    expect(regra(".card .estado")).toMatch(/box-shadow: none;/);
    expect(regra(".lista-feed--estado .estado, .notificacoes-pagina > .estado")).toMatch(/border: 0;/);
  });
});

// Contraste dos tokens: contornos de campo (objeto gráfico) precisam de no mínimo 3:1 sobre os fundos em que aparecem.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const tokens = fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8');

function valor(nome) {
  const m = tokens.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6}|var\\(--[a-z0-9-]+\\))`));
  if (!m) throw new Error(`token --${nome} sem cor hexadecimal`);
  // apelido (--borda-controle: var(--borda-campo)) segue até a cor
  return m[1].startsWith('var(') ? valor(m[1].slice(6, -1)) : m[1];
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
});

describe('Controles e barras visíveis (auditoria G5)', () => {
  const componentes = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
  const regra = (seletor) => {
    const i = componentes.indexOf(`${seletor} {`);
    expect(i, `regra ${seletor}`).toBeGreaterThanOrEqual(0);
    return componentes.slice(i, componentes.indexOf('}', i));
  };

  it.each(['branco', 'azul-50'])('--borda-controle tem no mínimo 3:1 sobre --%s', (fundo) => {
    expect(contraste(valor('borda-controle'), valor(fundo))).toBeGreaterThanOrEqual(3);
  });

  it.each(['.chip', '.btn--icone', '.acao-pts'])('%s usa --borda-controle no contorno', (seletor) => {
    expect(regra(seletor)).toMatch(/border: var\(--linha\) solid var\(--borda-controle\)/);
  });

  it('o trilho da barra aparece no card branco (1,5:1 ou mais) e o preenchimento se destaca dele (3:1 ou mais)', () => {
    expect(regra('.progresso')).toMatch(/background: var\(--trilho\)/);
    expect(contraste(valor('trilho'), valor('branco'))).toBeGreaterThanOrEqual(1.5);
    for (const cor of ['ciano-700', 'azul-700']) expect(contraste(valor(cor), valor('trilho'))).toBeGreaterThanOrEqual(3);
    expect(regra('.anel__valor')).toMatch(/var\(--ciano-700\)/); // v3: o anel (limites, pontos do post) usa o mesmo par ciano-700 sobre o trilho
  });
});

describe('Marca Batimento: cores com contraste nos dois fundos', () => {
  it('"Dev" e a seta em ciano-700 têm 4,5:1 no branco e no fundo da página', () => {
    expect(contraste(valor('ciano-700'), valor('branco'))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(valor('ciano-700'), valor('azul-50'))).toBeGreaterThanOrEqual(4.5);
  });
  it('sobre o azul, "Dev" e a seta (ciano-300) têm 4,5:1 no azul-700 e 3:1 no ponto mais claro do degradê', () => {
    expect(contraste(valor('ciano-300'), valor('azul-700'))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(valor('ciano-300'), valor('azul-600'))).toBeGreaterThanOrEqual(3);
  });
  it('uma marca só: não sobrou a Marca A nem o Pulso V1', () => {
    const pasta = path.resolve(__dirname, '../estilos');
    const css = fs.readdirSync(pasta).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(pasta, f), 'utf8')).join('\n');
    expect(css).not.toMatch(/marca-a|marca__quadro|marca__pulso|Pulso V1/);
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
    expect(css).toMatch(/\.trilha__passo--atual \.trilha__numero \{ background: var\(--azul-300\);/);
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
    const r = regra(ler('componentes.css'), '.marca-gigante');
    expect(r).toMatch(/white-space:\s*nowrap/);
    expect(r).toMatch(/overflow-wrap:\s*normal/);
    expect(tokens).toMatch(/--t-marca:\s*clamp\([^)]*cqi[^)]*\)/);
    expect(ler('telas.css')).toMatch(/\.entrada__painel \{ display: contents; \}/); // v3: a chamada e o pódio ficam embaixo do formulário, tudo no meio da tela
  });
  it('o número de lista tem coluna fixa e não parte', () => {
    const r = regra(ler('componentes.css'), '.indice-lista');
    expect(r).toMatch(/white-space:\s*nowrap/);
    expect(r).toMatch(/min-width:\s*var\(--largura-indice\)/);
    expect(tokens).toMatch(/--largura-indice:/);
  });
});

describe('Post Destaque: cartão marinho no alto da fila', () => {
  const telas = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
  it.each([
    ['branco', 'azul-950', 'título, autor e ação sem pílula'],
    ['chao-texto', 'azul-950', 'rede, hora e contagem'],
    ['ciano-300', 'azul-950', 'nome do bloco, faixa de aberto e, invertido, o texto da pílula'],
  ])('--%s sobre --%s tem no mínimo 4,5:1 (%s)', (texto, fundo) => {
    expect(contraste(valor(texto), valor(fundo))).toBeGreaterThanOrEqual(4.5);
  });
  it('título maior que o das linhas, cortado em 3 linhas, e o fundo marinho vale também com o mouse em cima e com o post aberto', () => {
    expect(telas).toMatch(/\.post-destaque__titulo \{[^}]*line-clamp: var\(--linhas-titulo-destaque\)[^}]*font-size: var\(--t-titulo\)/);
    expect(tokens).toMatch(/--linhas-titulo-destaque: 3;/);
    expect(telas).toMatch(/\.fila__destaque \.post-destaque\.capa-post \{[^}]*var\(--capa\)/);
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
  const todo = ['componentes.css', 'telas.css', 'admin-regras.css', 'como-pontuar.css', 'documento.css', 'admin.css', 'base.css', 'padrao.css']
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

  it('número de pontos, saldo e valor é Barlow com algarismos de largura fixa; mono só em índice de lista', () => {
    expect(regra('.pts')).toMatch(/font-variant-numeric: tabular-nums/);
    expect(regra('.pts')).not.toMatch(/fonte-mono/);
    expect(regra('.mono')).toMatch(/font-family: var\(--fonte-mono\)/);
    for (const sel of ['.selo--pts']) {
      expect(regra(sel)).not.toMatch(/fonte-mono/);
      expect(regra(sel)).toMatch(/tabular-nums/);
    }
  });
});

describe('Estado vazio e de erro como card normal', () => {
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
    // o picote do vazio com conteúdo (.estado__lado) divide o cartão por dentro: não é a moldura dele
    expect(todo.replace(/\.estado__lado \{[^}]*\}/g, '')).not.toMatch(/\.estado[^{]*\{[^}]*dashed/);
    expect(regra(".card .estado")).toMatch(/box-shadow: none;/);
    expect(regra(".fila__lista .estado, .card > .estado")).toMatch(/border: 0;/);
  });
});

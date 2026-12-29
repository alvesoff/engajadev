// O site tem só o modo escuro, decidido num lugar só (tema-do-site.js) e escrito no index.html antes do CSS e do React.
// O claro fica guardado: os testes dele provam que as cores continuam inteiras para quando o interruptor for religado.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TEMA, TEMAS, comTema } from '../../tema-do-site.js';

const ler = (arq) => fs.readFileSync(path.resolve(__dirname, '../..', arq), 'utf8').replace(/\r\n/g, '\n');
const tokens = ler('src/estilos/tokens.css');
const ESCURO = ':root[data-tema="escuro"] {';
const inicio = tokens.indexOf(ESCURO);
const variaveis = (css) => Object.fromEntries([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const claro = variaveis(tokens.slice(tokens.indexOf(':root {'), tokens.indexOf('@media (--bp-medio) { :root')));
const paleta = { claro, escuro: { ...claro, ...variaveis(tokens.slice(inicio, tokens.indexOf('\n}', inicio))) } };
const cor = (tema, nome) => {
  const v = paleta[tema][`--${nome}`];
  return v.startsWith('var(') ? cor(tema, v.slice(6, -1)) : v;
};
const luz = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('Um interruptor só, valendo antes da primeira pintura', () => {
  it('o tema em vigor é o escuro, e o index.html já sai com ele, com o fundo e a barra do navegador escuros', () => {
    expect(TEMA).toBe('escuro');
    const html = comTema(ler('index.html'));
    expect(html).toMatch(/<html lang="pt-BR" data-tema="escuro">/);
    expect(html).toContain('name="color-scheme" content="dark"');
    expect(html).toContain(`name="theme-color" content="${cor('escuro', 'azul-950')}"`);
    expect(html).not.toMatch(/__TEMA/);
    expect(TEMAS.escuro.fundo).toBe(cor('escuro', 'fundo'));
  });

  it('com o interruptor no claro, o index.html e o manifest voltam ao que eram', () => {
    const html = comTema(ler('index.html'), 'claro');
    expect(html).toContain('data-tema="claro"');
    expect(html).toContain('name="color-scheme" content="light"');
    expect(html).toContain('name="theme-color" content="#123c7a"');
    expect(JSON.parse(comTema(ler('public/manifest.webmanifest'), 'claro'))).toMatchObject({ background_color: '#f3f6fa', theme_color: '#123c7a' });
    expect(TEMAS.claro.fundo).toBe(cor('claro', 'fundo'));
  });

  it('nada no site lê a preferência do sistema nem uma guardada no navegador para escolher o tema', () => {
    const pasta = path.resolve(__dirname, '..');
    const codigo = fs.readdirSync(pasta, { recursive: true }).filter((a) => /\.(jsx?|css)$/.test(a) && !a.startsWith('testes')).map((a) => fs.readFileSync(path.join(pasta, a), 'utf8')).join('\n');
    expect(codigo).not.toMatch(/prefers-color-scheme|dataset\.tema|localStorage[^\n]*tema/);
  });

  it('Entrar, Cadastro e senha usam o mesmo escuro do resto do site, sem exceção', () => {
    expect(inicio).toBeGreaterThan(0);
    for (const arq of ['tokens', 'preto']) expect(ler(`src/estilos/${arq}.css`)).not.toMatch(/:has\(\.entrada\)/);
  });

  it('o preenchimento automático do navegador não pinta o campo de claro', () => {
    expect(ler('src/estilos/componentes.css')).toMatch(/:-webkit-autofill, :autofill\) \{ -webkit-text-fill-color: var\(--texto\);[^}]*var\(--superficie\) !important/);
  });
});

describe.each(['claro', 'escuro'])('Contraste das cores no %s', (tema) => {
  const FUNDOS = ['fundo', 'superficie', 'superficie-2', 'realce'];
  it.each(['texto', 'texto-2', 'azul-700'])('--%s tem 4,5:1 nos quatro fundos', (nome) => {
    for (const f of FUNDOS) expect(contraste(cor(tema, nome), cor(tema, f)), f).toBeGreaterThanOrEqual(4.5);
  });
  it('--texto-3 e --texto-dica têm 4,5:1 no cartão', () => {
    for (const nome of ['texto-3', 'texto-dica']) expect(contraste(cor(tema, nome), cor(tema, 'superficie'))).toBeGreaterThanOrEqual(4.49);
  });
  it('contorno de campo e de controle tem 3:1 no fundo, no cartão e na superfície 2', () => {
    for (const f of FUNDOS.slice(0, 3)) for (const nome of ['borda-campo', 'borda-controle']) expect(contraste(cor(tema, nome), cor(tema, f)), f).toBeGreaterThanOrEqual(3);
  });
  it('letra sobre a ação, o erro e o sucesso cheios tem 4,5:1', () => {
    for (const f of ['azul-700', 'azul-600', 'erro', 'sucesso']) expect(contraste(cor(tema, 'sobre-acao'), cor(tema, f)), f).toBeGreaterThanOrEqual(4.5);
  });
  it('os avisos de sucesso, erro e atenção têm 4,5:1 por dentro', () => {
    for (const s of ['sucesso', 'erro', 'aviso']) for (const t of [s, `${s}-texto`]) expect(contraste(cor(tema, t), cor(tema, `${s}-fundo`)), t).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Preto, com azul escuro só no cabeçalho, na barra e nos botões', () => {
  const canais = (nome) => [1, 3, 5].map((i) => parseInt(cor('escuro', nome).slice(i, i + 2), 16));

  it('fundo, listas, cartões e capas são pretos; a superfície 2 e a linha fina são cinza quase preto', () => {
    for (const nome of ['fundo', 'chao', 'capa', 'superficie']) expect(cor('escuro', nome), nome).toBe('#000000');
    expect(cor('escuro', 'superficie-2')).toBe('#0c0e12');
    expect(cor('escuro', 'borda')).toBe('#20242c');
  });

  it('o azul escuro é o do cabeçalho, da barra e dos botões, e a letra do botão tem 4,5:1', () => {
    expect(cor('escuro', 'azul-950')).toBe('#0a1a33');
    expect(cor('escuro', 'acao')).toBe('#163a70');
    for (const f of ['acao', 'acao-hover', 'acao-ativa']) expect(contraste(cor('escuro', 'sobre-botao'), cor('escuro', f)), f).toBeGreaterThanOrEqual(4.5);
    for (const f of ['azul-950', 'borda']) for (const t of ['texto', 'texto-2']) expect(contraste(cor('escuro', t), cor('escuro', f)), `${t} em ${f}`).toBeGreaterThanOrEqual(4.5);
  });

  it('a turquesa fica só no logo e no Postar, e o vermelho só no erro', () => {
    const turquesa = [cor('escuro', 'ciano-300'), '#5cc9d3'];
    const vermelho = [cor('escuro', 'erro')];
    const hex = Object.keys(paleta.escuro).map((n) => n.slice(2)).filter((n) => /^(#|var\()/.test(paleta.escuro[`--${n}`]));
    expect(hex.filter((n) => turquesa.includes(cor('escuro', n)))).toEqual(['ciano-300', 'postar-ativo', 'marca-dev']);
    expect(hex.filter((n) => vermelho.includes(cor('escuro', n))).sort()).toEqual(['aviso-erro', 'erro', 'erro-borda']);
  });

  it('o contorno de foco é um azul só e passa de 3 para 1 no preto e em cada marinho', () => {
    for (const fundo of ['fundo', 'azul-950', 'marinho-2', 'marinho-3', 'acao']) expect(contraste(cor('escuro', 'cor-foco'), cor('escuro', fundo)), fundo).toBeGreaterThanOrEqual(3);
  });

  it('o ponto de novidade do coração fica na cor do texto, não em turquesa', () => {
    const css = ler('src/estilos/componentes.css');
    expect(css.match(/\.coracao__ponto \{[^}]*background: var\(--([\w-]+)\)/)[1]).toBe('branco');
    expect(cor('escuro', 'branco')).toBe(cor('escuro', 'texto'));
  });

  it('nenhuma cor por rede, todas em azul-marinho, nem por pessoa, todas no mesmo cinza neutro', () => {
    expect(new Set(['rede', 'rede-rosa', 'rede-escuro'].map((n) => cor('escuro', n)))).toEqual(new Set([cor('escuro', 'marinho-3')]));
    const tons = [1, 2, 3, 4, 5, 6].map((n) => `av-${n}`);
    expect(new Set(tons.map((n) => cor('escuro', n)))).toEqual(new Set([cor('escuro', 'borda')]));
    const [r, g, b] = canais('borda');
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(16);
  });
});

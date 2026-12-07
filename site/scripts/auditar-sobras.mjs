// Procura sobras no CSS: token de tokens.css que ninguém usa e classe que nenhuma tela usa.
// Uso: npm run sobras. Sai com erro se achar alguma.
//
// Token usado: aparece como var(--nome) no CSS fora da própria definição, como (--nome) num
// @media, ou como '--nome' no código das telas e componentes. Um token que só outro token sem
// uso referencia também é sobra (a conta segue a corrente até o fim). Token que só a /padrao
// lê (a tabela de tokens) não conta: a /padrao mostra o que as telas usam.
//
// Classe usada: aparece no código das telas e componentes como palavra inteira, ou é
// montada por um modelo `prefixo${x}` cujo final aparece como texto entre aspas no código
// (ou é um número: `avatar--c${cor}`, `podio__lugar--${i + 1}`).
// Classe que só a /padrao usa também é sobra, menos as da própria /padrao: ds-* e os
// ajudantes que mostram um estado parado (--mostra-*, *-demo), a mesma regra do teste
// padrao-cobertura. Essas contam o uso no Padrao.jsx.
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..', 'src');
const estilos = path.join(raiz, 'estilos');

function arquivos(pasta, filtro, fora = []) {
  const lista = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) { if (!fora.includes(item.name)) lista.push(...arquivos(caminho, filtro, fora)); }
    else if (filtro.test(item.name)) lista.push(caminho);
  }
  return lista;
}

const semComentario = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const ler = (f) => fs.readFileSync(f, 'utf8');
const rel = (f) => path.relative(raiz, f).replaceAll('\\', '/');

const cssArquivos = arquivos(estilos, /\.css$/);
const css = Object.fromEntries(cssArquivos.map((f) => [rel(f), semComentario(ler(f))]));
const codigo = arquivos(raiz, /\.(jsx?|mjs)$/, ['testes']);
const padraoArq = codigo.find((f) => f.endsWith(path.join('paginas', 'Padrao.jsx')));
const telas = codigo.filter((f) => f !== padraoArq).map(ler).join('\n')
  + '\n' + ler(path.resolve(raiz, '..', 'index.html'));
const padrao = ler(padraoArq);

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const palavra = (nome, texto) => new RegExp(`(^|[^\\w-])${escapar(nome)}(?![\\w-])`).test(texto);

// ---------- Tokens ----------
const tokensCss = css['estilos/tokens.css'];
const definidos = new Map(); // nome -> valor (texto da definição)
for (const m of tokensCss.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:([^;]*);/g)) definidos.set(m[1], m[2]);
for (const m of tokensCss.matchAll(/@custom-media\s+(--[\w-]+)\s+([^;]*);/g)) definidos.set(m[1], m[2]);

const usosDe = (texto) => new Set([...texto.matchAll(/var\(\s*(--[\w-]+)|\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1] || m[2]));
// Raízes: usos no CSS fora de tokens.css, mais o que o código das telas cita.
const usados = new Set();
for (const [arq, texto] of Object.entries(css)) if (arq !== 'estilos/tokens.css') usosDe(texto).forEach((t) => usados.add(t));
for (const nome of definidos.keys()) if (palavra(nome, telas)) usados.add(nome);
// tokens.css também usa tokens fora das definições (regras como :root{} não contam; @media e seletores sim).
const tokensForaDeDefinicao = tokensCss
  .replace(/(?:^|[;{\s])--[\w-]+\s*:[^;]*;/g, ' ')
  .replace(/@custom-media[^;]*;/g, ' ');
usosDe(tokensForaDeDefinicao).forEach((t) => usados.add(t));
// Segue a corrente: o que um token usado referencia também está em uso.
const fila = [...usados];
while (fila.length) {
  const t = fila.pop();
  for (const d of usosDe(definidos.get(t) || '')) if (!usados.has(d)) { usados.add(d); fila.push(d); }
}
const tokensSobra = [...definidos.keys()].filter((t) => !usados.has(t));
const tokensSoPadrao = tokensSobra.filter((t) => padrao.includes(t));

// ---------- Classes ----------
const classes = new Map(); // nome -> arquivos
for (const [arq, texto] of Object.entries(css)) {
  for (const m of texto.matchAll(/([^{}]+)\{/g)) {
    const seletor = m[1].trim();
    if (seletor.startsWith('@') || /^(from|to|\d+%)/.test(seletor)) continue;
    for (const c of seletor.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      if (!classes.has(c[1])) classes.set(c[1], new Set());
      classes.get(c[1]).add(arq);
    }
  }
}
// Modelos `prefixo${x}` no código: a classe vale se o final dela aparece entre aspas.
const modelos = (texto) => [...new Set([...texto.matchAll(/([\w-]+)\$\{/g)].map((m) => m[1]).filter((p) => /[-_]/.test(p)))];
const literais = (texto) => new Set([...texto.matchAll(/['"`]([\w-]+)['"`]/g)].map((m) => m[1]));
const montada = (nome, texto, mods, lits) => mods.some((p) => nome.startsWith(p) && (lits.has(nome.slice(p.length)) || /^\d+$/.test(nome.slice(p.length))));

// Só o que está entre aspas conta (className, classe=, modelos): palavra no texto corrido
// ou num comentário não salva uma classe. Os modelos (`avatar--${tamanho}`) e os finais
// entre aspas vêm do código inteiro, porque um modelo dentro de outro quebra a leitura das aspas.
const entreAspas = (texto) => [...texto.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0]).join('\n');
const aspasTelas = entreAspas(telas), aspasPadrao = entreAspas(padrao);
const modTelas = modelos(telas), litTelas = literais(telas);
const modPadrao = modelos(padrao), litPadrao = literais(padrao);
const usadaEm = (nome, texto, mods, lits) => palavra(nome, texto) || montada(nome, texto, mods, lits);

const classesSobra = [];
const classesSoPadrao = [];
for (const [nome, arqs] of classes) {
  const daPadrao = nome.startsWith('ds-') || /--mostra-|-demo\b|^campo--demo/.test(nome);
  if (daPadrao ? usadaEm(nome, aspasPadrao, modPadrao, litPadrao) : usadaEm(nome, aspasTelas, modTelas, litTelas)) continue;
  const item = `.${nome} (${[...arqs].join(', ')})`;
  if (!daPadrao && usadaEm(nome, aspasPadrao, modPadrao, litPadrao)) classesSoPadrao.push(item);
  else classesSobra.push(item);
}

const linhas = [];
if (tokensSobra.length) linhas.push(`Tokens sem uso em tokens.css (${tokensSobra.length}):`, ...tokensSobra.map((t) => `  ${t}${tokensSoPadrao.includes(t) ? ' (só a /padrao cita)' : ''}`));
if (classesSobra.length) linhas.push(`Classes que nenhuma tela usa (${classesSobra.length}):`, ...classesSobra.map((c) => `  ${c}`));
if (classesSoPadrao.length) linhas.push(`Classes que só a /padrao usa (${classesSoPadrao.length}):`, ...classesSoPadrao.map((c) => `  ${c}`));

if (linhas.length) {
  console.log(linhas.join('\n'));
  process.exit(1);
}
console.log(`Nenhuma sobra: ${definidos.size} tokens e ${classes.size} classes, todos em uso.`);

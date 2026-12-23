// Orçamento de tamanho do build (gzip): falha (código 1) se algum limite estourar.
// Uso: npm run orcamento      (gera o build antes: npm run build)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(raiz, 'dist');
const KB = 1024;
// Limites com folga pequena sobre o tamanho de hoje (04/12/2026): crescer além disso pede uma conversa, não um ajuste do número.
const LIMITES = {
  entrada: 120 * KB, // JS que toda tela baixa (React, rotas, moldura, Login e telas logadas; separar estas pesava mais no celular)
  tela: 19 * KB, // maior arquivo de uma tela (hoje o /padrao, com 18,2 KB desde que mostra o anel e os adesivos da v3)
  css: 20 * KB, // CSS de entrada, que toda tela baixa. 23/12/2026, tema em preto (preto.css, a forma das telas de dentro): de 18 para 20 KB; 23/12/2026, estados vazios com conteúdo (ingresso por preencher, pódio livre): de 17 para 18 KB; 18/12/2026, visual v3: de 14 para 17 KB
  cssTela: 2 * KB, // CSS que só uma tela baixa (23/12/2026: o da /padrao, 1,4 KB, saiu da entrada)
  primeiraCarga: 136 * KB, // JS de entrada + CSS (18/12/2026, visual v3: de 135 para 136 KB)
  fontes: 175 * KB, // woff2 já vem comprimido: conta o tamanho do arquivo
};

if (!fs.existsSync(dist)) {
  console.error('Sem a pasta dist: rode npm run build antes.');
  process.exit(1);
}
const gz = (arq) => zlib.gzipSync(fs.readFileSync(arq), { level: 9 }).length;
const assets = path.join(dist, 'assets');
const arquivos = fs.readdirSync(assets);
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const entradaNome = html.match(/src="\/assets\/([^"]+\.js)"/)?.[1];
const js = arquivos.filter((a) => a.endsWith('.js'));
const cssEntrada = [...html.matchAll(/href="\/assets\/([^"]+\.css)"/g)].map((m) => m[1]);
if (!cssEntrada.length) {
  console.error('Não achei o CSS de entrada no dist/index.html: sem ele, o orçamento mediria 0 KB.');
  process.exit(1);
}
const css = cssEntrada.reduce((s, a) => s + gz(path.join(assets, a)), 0);
const cssTelas = arquivos.filter((a) => a.endsWith('.css') && !cssEntrada.includes(a)).map((a) => [a, gz(path.join(assets, a))]).sort((x, y) => y[1] - x[1]);
const entrada = gz(path.join(assets, entradaNome));
const telas = js.filter((a) => a !== entradaNome).map((a) => [a, gz(path.join(assets, a))]).sort((x, y) => y[1] - x[1]);
const pastaFontes = path.join(dist, 'fonts');
const fontes = fs.existsSync(pastaFontes) ? fs.readdirSync(pastaFontes).reduce((s, a) => s + fs.statSync(path.join(pastaFontes, a)).size, 0) : 0;

const medidas = [
  ['JS de entrada', entrada, LIMITES.entrada, entradaNome],
  ['maior tela', telas[0]?.[1] || 0, LIMITES.tela, telas[0]?.[0]],
  ['CSS', css, LIMITES.css],
  ['maior CSS de uma tela só', cssTelas[0]?.[1] || 0, LIMITES.cssTela, cssTelas[0]?.[0]],
  ['primeira carga (JS de entrada + CSS)', entrada + css, LIMITES.primeiraCarga],
  ['fontes', fontes, LIMITES.fontes],
];
const kb = (n) => `${(n / KB).toFixed(1)} KB`;
let estouros = 0;
for (const [nome, valor, limite, arq] of medidas) {
  const ok = valor <= limite;
  if (!ok) estouros++;
  console.log(`${ok ? 'ok ' : 'ESTOUROU'} ${nome}: ${kb(valor)} de ${kb(limite)}${arq ? ` (${arq})` : ''}`);
}
console.log(`Orçamento de tamanho: ${estouros} estouro(s); ${telas.length} arquivos de tela.`);
process.exit(estouros ? 1 : 0);

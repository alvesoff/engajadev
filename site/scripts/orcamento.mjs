// Orçamento de tamanho (gzip) do site que vai ao ar: falha (código 1) se algum limite estourar.
// Uso: npm run orcamento
// Ele mesmo gera o build do modo api (o build:api, que a Vercel publica) numa pasta à parte: o build de exemplo tem outros
// arquivos, e o dist de quem está trabalhando fica como está. A primeira carga é tudo o que o index.html pede: o JS de entrada,
// o fonte-api.js (sessão e dados, sem ele nenhuma tela aparece) com o que ele importa, o script que pede a tela, e o CSS.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(raiz, 'node_modules', '.orcamento');
const KB = 1024;
// Cada teto é a medida real de quando foi definido, arredondada para cima até o próximo 0,5 KB. A folga que resta aparece em cada linha.
// Crescer além disso pede uma conversa, não um ajuste do número. Se a medida cair, baixe o teto junto.
const LIMITES = {
  entrada: 102.5 * KB, // medida (101,95) mais 0,5 KB
  primeiraCarga: 132 * KB, // medida (131,50) mais 0,5 KB
  tela: 8 * KB,
  css: 18.6 * KB,
  cssTela: 2.3 * KB, // era 2,2: o Placar mede 2,25 com as medidas do pódio, da lista e da linha de quem olha e com o arranjo de duas e três partes do computador; as que divide com os Prêmios já estão num arquivo à parte (tela-grande.css)
  fontes: 171 * KB, // woff2 já vem comprimido: conta o tamanho do arquivo
};
// Pedaços dos dados de exemplo (src/exemplo-retrato.js) que não podem ir ao ar.
const SO_NO_EXEMPLO = ['rafanunes/fila-postgres', 'radialGradient'];

process.env.VITE_FONTE = 'api';
process.env.NODE_ENV = 'production';
await build({ root: raiz, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });

const assets = path.join(dist, 'assets');
const arquivos = fs.readdirSync(assets);
const gz = (nome) => zlib.gzipSync(fs.readFileSync(path.join(assets, nome)), { level: 9 }).length;
const somar = (nomes) => nomes.reduce((s, a) => s + gz(a), 0);
const maior = (nomes) => nomes.map((a) => [gz(a), a]).sort((x, y) => y[0] - x[0])[0] ?? [0];

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const pedidos = [...new Set([...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]))];
const entrada = html.match(/<script type="module"[^>]*src="\/assets\/([^"]+\.js)"/)?.[1];
const cssEntrada = pedidos.filter((a) => a.endsWith('.css'));
const faltam = [[entrada, 'o JS de entrada'], [cssEntrada.length, 'o CSS de entrada'], [pedidos.some((a) => a.startsWith('fonte-api-')), 'o fonte-api.js']].filter(([achou]) => !achou);
if (faltam.length) {
  console.error(`Não achei no index.html ${faltam.map(([, nome]) => nome).join(' nem ')}: o orçamento mediria a menos.`);
  process.exit(1);
}
const deTela = (fim) => arquivos.filter((a) => a.endsWith(fim) && !pedidos.includes(a));
const [tela, telaNome] = maior(deTela('.js'));
const [cssTela, cssTelaNome] = maior(deTela('.css'));
const pastaFontes = path.join(dist, 'fonts');
const fontes = fs.readdirSync(pastaFontes).reduce((s, a) => s + fs.statSync(path.join(pastaFontes, a)).size, 0);

const medidas = [
  ['primeira carga (tudo o que o index.html pede)', somar(pedidos), LIMITES.primeiraCarga, `${pedidos.length} arquivos`],
  ['JS de entrada', gz(entrada), LIMITES.entrada, entrada],
  ['CSS de entrada', somar(cssEntrada), LIMITES.css, cssEntrada.join(', ')],
  ['maior arquivo de tela', tela, LIMITES.tela, telaNome],
  ['maior CSS de uma tela só', cssTela, LIMITES.cssTela, cssTelaNome],
  ['fontes', fontes, LIMITES.fontes],
];
const kb = (n) => `${(n / KB).toFixed(2)} KB`;
let estouros = 0;
for (const [nome, valor, limite, arq] of medidas) {
  const ok = valor <= limite;
  if (!ok) estouros++;
  console.log(`${ok ? 'ok ' : 'ESTOUROU'} ${nome}: ${kb(valor)} de ${kb(limite)}, ${ok ? 'sobram' : 'passou'} ${kb(Math.abs(limite - valor))}${arq ? ` (${arq})` : ''}`);
}
const exemplo = fs.readFileSync(path.join(raiz, 'src', 'exemplo-retrato.js'), 'utf8');
const sumidos = SO_NO_EXEMPLO.filter((s) => !exemplo.includes(s));
if (sumidos.length) {
  estouros++;
  console.log(`ESTOUROU a conferência dos dados de exemplo procura por algo que eles não têm mais: ${sumidos.join(', ')}`);
}
const comExemplo = arquivos.filter((a) => a.endsWith('.js') && SO_NO_EXEMPLO.some((s) => fs.readFileSync(path.join(assets, a), 'utf8').includes(s)));
if (comExemplo.length) {
  estouros++;
  console.log(`ESTOUROU dados de exemplo no build que vai ao ar: ${comExemplo.join(', ')}`);
}
console.log(`Orçamento de tamanho do build:api: ${estouros} problema(s).`);
process.exit(estouros ? 1 : 0);

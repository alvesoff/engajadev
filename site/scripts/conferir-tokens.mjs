// Procura valores soltos (cor hex, rgb/rgba, px, rem, em) fora de src/estilos/tokens.css.
// Uso: npm run tokens. Sai com erro se achar algum.
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..', 'src');
const padrao = /#[0-9a-fA-F]{3,8}\b|rgba?\(|\b\d+(\.\d+)?(px|rem)\b|\d(\.\d+)?em\b/;
const achados = [];

function varrer(pasta) {
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) {
      if (item.name !== 'testes') varrer(caminho);
    } else if (/\.(css|jsx?|mjs)$/.test(item.name) && item.name !== 'tokens.css') {
      fs.readFileSync(caminho, 'utf8').split('\n').forEach((linha, i) => {
        if (padrao.test(linha)) achados.push(`${path.relative(raiz, caminho)}:${i + 1}: ${linha.trim()}`);
      });
    }
  }
}

varrer(raiz);
if (achados.length) {
  console.log(`${achados.length} valor(es) solto(s) fora de tokens.css:\n${achados.join('\n')}`);
  process.exit(1);
}
console.log('Nenhum valor solto: cores e tamanhos só em src/estilos/tokens.css.');

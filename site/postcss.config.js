import fs from 'node:fs';
import path from 'node:path';
import customMedia from 'postcss-custom-media';

// Os breakpoints vivem só em src/estilos/tokens.css (@custom-media); este plugin os aplica nas @media.
// Um CSS que uma tela importa por conta própria (fora do index.css, como o publica.css da página pública) não passa
// pelo tokens.css: antes do customMedia, ele recebe as mesmas @custom-media lidas do tokens.css (fonte única).
const TOKENS = path.resolve(import.meta.dirname, 'src/estilos/tokens.css');
const breakpoints = () => fs.readFileSync(TOKENS, 'utf8').match(/@custom-media[^;]*;/g).join('\n');

const comBreakpoints = {
  postcssPlugin: 'breakpoints-do-tokens',
  Once(raiz, { postcss }) {
    const arquivo = raiz.source?.input.file;
    if (!arquivo || path.resolve(arquivo) === TOKENS) return;
    let usa = false;
    raiz.walkAtRules(/^(media|custom-media)$/, (r) => {
      if (/\(--[\w-]+\)/.test(r.params)) usa = true;
    });
    if (usa && !raiz.some((n) => n.type === 'atrule' && n.name === 'custom-media')) raiz.prepend(postcss.parse(breakpoints()).nodes);
  },
};

export default { plugins: [comBreakpoints, customMedia()] };

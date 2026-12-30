import fs from 'node:fs';
import path from 'node:path';
import customMedia from 'postcss-custom-media';

// :hover só vale para quem tem mouse: no toque o hover ficava preso no botão depois do toque (a resposta ao toque é o :active).
// Cada regra com :hover sai dentro de @media (hover: hover), no mesmo lugar da folha; os outros seletores dela ficam onde estavam.
const hoverSoComMouse = () => ({
  postcssPlugin: 'hover-so-com-mouse',
  OnceExit(raiz, { AtRule }) {
    raiz.walkRules(/:hover/, (regra) => {
      for (let p = regra.parent; p; p = p.parent) if (p.type === 'atrule' && /hover:/.test(p.params)) return;
      const comHover = regra.selectors.filter((s) => s.includes(':hover'));
      const outros = regra.selectors.filter((s) => !s.includes(':hover'));
      const copia = regra.clone({ selectors: comHover });
      const anterior = regra.prev();
      // regras vizinhas entram no mesmo bloco, para não repetir a @media
      if (!outros.length && anterior?.hoverSoComMouse) anterior.append(copia);
      else {
        const bloco = new AtRule({ name: 'media', params: '(hover: hover)', nodes: [copia] });
        bloco.hoverSoComMouse = true;
        regra.after(bloco);
      }
      if (outros.length) regra.selectors = outros;
      else regra.remove();
    });
  },
});

// Token usado só uma ou duas vezes: no CSS pronto o valor entra direto no lugar do var(), e a declaração sai (menos 0,7 KB no gzip).
// O código continua só com tokens. Ficam como estão os que têm mais de um valor (media query, reserva de dvh) e os que o JavaScript lê ou escreve.
const src = path.join(import.meta.dirname, 'src');
const codigo = fs.readdirSync(src, { recursive: true }).filter((a) => /\.jsx?$/.test(a) && !a.startsWith('testes')).map((a) => fs.readFileSync(path.join(src, a), 'utf8')).join('\n');
// arquivos à parte, que só uma tela baixa (os que o index.css não importa): os tokens que eles usam ficam no :root
const estilos = path.join(src, 'estilos');
const naPrimeiraCarga = fs.readFileSync(path.join(estilos, 'index.css'), 'utf8');
const cssDeTela = fs.readdirSync(estilos).filter((a) => a !== 'index.css' && !naPrimeiraCarga.includes(`'./${a}'`)).map((a) => fs.readFileSync(path.join(estilos, a), 'utf8')).join('\n');
const lidoNoCodigo = (nome) => /^--[tpa]-/.test(nome) || new RegExp(`${nome}(?![\\w-])`).test(codigo + cssDeTela); // --t-, --p- e --a-: a /padrao monta o nome
const tokensPoucoUsados = () => ({
  postcssPlugin: 'tokens-pouco-usados',
  OnceExit(raiz) {
    const declaracoes = {};
    raiz.walkDecls(/^--/, (d) => void (declaracoes[d.prop] ||= []).push(d));
    for (const [nome, [decl, outra]] of Object.entries(declaracoes)) {
      if (outra || decl.parent.selector !== ':root' || decl.parent.parent.type !== 'root' || lidoNoCodigo(nome)) continue;
      const uso = `var(${nome})`;
      const usos = [];
      raiz.walkDecls((d) => void (d.value.includes(uso) && usos.push(d)));
      if (usos.length > 2) continue;
      for (const d of usos) d.value = d.value.replaceAll(uso, decl.value);
      decl.remove();
    }
  },
});

// Os breakpoints vivem só em src/estilos/tokens.css (@custom-media); o customMedia os aplica nas @media. O CSS que não passa pelo
// index.css (o de uma tela só) recebe as mesmas definições antes.
const breakpoints = () => ({
  postcssPlugin: 'breakpoints-dos-tokens',
  Once(raiz, { parse }) {
    let tem = false;
    let usa = false;
    raiz.walkAtRules((r) => void (r.name === 'custom-media' ? (tem = true) : r.params.includes('(--') && (usa = true)));
    if (tem || !usa) return;
    const definicoes = [];
    parse(fs.readFileSync(path.join(src, 'estilos/tokens.css'), 'utf8')).walkAtRules('custom-media', (r) => void definicoes.push(r.clone()));
    raiz.prepend(definicoes);
  },
});

export default { plugins: [breakpoints(), customMedia(), hoverSoComMouse(), tokensPoucoUsados()] };

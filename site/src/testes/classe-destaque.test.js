// .destaque é só a cor (e o peso) do trecho em azul ou ciano dos títulos (Entrar, Cadastro, Prêmios). Uma regra de bloco com o mesmo
// nome (borda, espaço) aparece como um traço embaixo do título: o bloco do Feed é .post-destaque.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Classe .destaque dos títulos', () => {
  it('só muda a cor e o peso do texto, em todas as folhas de estilo', () => {
    const pasta = path.resolve(process.cwd(), 'src/estilos');
    const css = fs.readdirSync(pasta).map((a) => fs.readFileSync(path.join(pasta, a), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const regras = [...css.matchAll(/([^{}]*\.destaque(?![\w-])[^{}]*)\{([^{}]*)\}/g)];
    expect(regras.length).toBeGreaterThan(0);
    for (const [, seletor, corpo] of regras) {
      const propriedades = corpo.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
      expect(propriedades, seletor.trim()).toSatisfy((ps) => ps.every((p) => ['color', 'font-weight'].includes(p)));
    }
  });
});

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Bolinha, caixa de marcar, botões das janelas e recados: um desenho só no site todo, e não o cinza do navegador.
const ler = (arquivo) => fs.readFileSync(path.resolve(__dirname, `../estilos/${arquivo}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r/g, '');
const regra = (css, seletor) => {
  const inicio = css.indexOf(`${seletor} {`);
  expect(inicio, `falta a regra ${seletor}`).toBeGreaterThan(-1);
  return css.slice(inicio, css.indexOf('}', inicio));
};

describe('Controles das janelas', () => {
  const componentes = ler('componentes');
  const preto = ler('preto');

  it('caixa e bolinha: preta com borda, e turquesa quando escolhida', () => {
    const base = regra(componentes, '.caixa-marcar input');
    expect(base).toMatch(/appearance: none/);
    expect(base).toMatch(/border: var\(--linha\) solid var\(--borda-campo\)/);
    expect(base).toMatch(/background: var\(--superficie\)/);
    expect(regra(componentes, '.caixa-marcar input:checked')).toMatch(/background: var\(--ciano-300\)/);
    expect(regra(componentes, '.caixa-marcar input[type="radio"]:checked::before')).toMatch(/background: var\(--ciano-300\)/);
  });

  it('nenhuma tela redesenha a caixa por conta própria, e o alto contraste usa a do sistema', () => {
    expect(ler('telas')).not.toMatch(/\.caixa-marcar input/);
    expect(componentes).toMatch(/forced-colors: active\) \{ \.caixa-marcar input \{ appearance: auto; \} \}/);
  });

  it('o botão que conclui a tarefa fica em turquesa, e o Comentar da gaveta do post também; o de apagar, não', () => {
    const seletor = ':is(.modal, .gaveta__pe, .aviso-termos, .comentar-barra) .btn--primario:not([disabled], [aria-disabled="true"])';
    expect(regra(preto, seletor)).toMatch(/background: var\(--ciano-300\)/);
    expect(preto).not.toMatch(/\.gaveta \.btn--primario/);
    expect(regra(preto, '.btn--perigo:not([disabled], [aria-disabled="true"])')).toMatch(/background: var\(--marinho-2\).*color: var\(--erro\)/);
  });

  it('recados em azul-marinho', () => {
    expect(regra(preto, '.alerta:not(.alerta--info)')).toMatch(/var\(--marinho-2\)/);
    expect(regra(preto, ':is(.modal, .gaveta, .aviso-termos) .alerta:not(.alerta--info)')).toMatch(/var\(--azul-950\)/);
  });
});

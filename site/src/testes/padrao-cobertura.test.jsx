// Lote 21: a /padrao cobre o que as telas usam, e só o que elas usam.
// 1) Todo componente de src/componentes que uma tela usa (direto ou dentro de outro componente) aparece na /padrao:
//    num exemplo, dentro de um exemplo, na tabela da moldura (NA_MOLDURA, só o que a Moldura de fato desenha) ou,
//    para os modelos de página, no esquema da seção de modelos.
// 2) Todo componente que a /padrao mostra é usado por alguma tela (nada documentado sem uso).
// 3) As variantes também: tipo de botão, selo e alerta, tamanho de avatar e de botão de ícone, e os estados de
//    curtir, comentar, campo e gaveta que as telas usam estão na /padrao, e a /padrao não mostra variante que nenhuma tela usa.
// 4) Componente que mais de uma tela usa mora em src/componentes, não dentro de uma página.
// Se este teste falhar porque uma tela passou a usar um componente ou uma variante nova: mostre-o na /padrao.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import Padrao from '../paginas/Padrao.jsx';

const SRC = path.resolve(__dirname, '..');
const ler = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const pasta = (rel) => fs.readdirSync(path.join(SRC, rel)).filter((f) => f.endsWith('.jsx')).map((f) => `${rel}/${f}`);

const ARQ_COMPONENTES = pasta('componentes');
const ARQ_TELAS = [...pasta('paginas').filter((f) => !f.endsWith('Padrao.jsx')), 'App.jsx'];
const PADRAO = ler('paginas/Padrao.jsx');

// Funções de nível de topo (componentes e ajudantes) de cada arquivo de componentes, com o trecho do corpo.
const corpos = {};
const exportados = new Set();
const apelidos = {};
for (const arq of ARQ_COMPONENTES) {
  const txt = ler(arq);
  const achados = [...txt.matchAll(/^(export )?(?:default )?function ([A-Z]\w*)\s*\(/gm)];
  achados.forEach((m, i) => {
    const fim = i + 1 < achados.length ? achados[i + 1].index : txt.length;
    if (corpos[m[2]]) throw new Error(`Dois componentes com o nome ${m[2]}`);
    corpos[m[2]] = txt.slice(m.index, fim);
    if (m[1]) exportados.add(m[2]);
  });
  for (const m of txt.matchAll(/^export const ([A-Z]\w*) = ([A-Z]\w*);/gm)) {
    exportados.add(m[1]);
    apelidos[m[1]] = m[2];
  }
}
const real = (n) => apelidos[n] || n;
const desenha = (txt) => new Set([...txt.matchAll(/<([A-Z]\w*)[\s/>]/g)].map((m) => real(m[1])).filter((n) => corpos[n]));
// fecho: o que um conjunto de componentes desenha, por dentro, até o fim
function fecho(iniciais) {
  const vistos = new Set();
  const fila = [...iniciais];
  while (fila.length) {
    const n = fila.pop();
    if (vistos.has(n)) continue;
    vistos.add(n);
    for (const f of desenha(corpos[n] || '')) fila.push(f);
  }
  return vistos;
}
const doDS = (conj) => new Set([...conj].filter((n) => exportados.has(n) || Object.values(apelidos).includes(n)));

const naTela = {};
for (const arq of ARQ_TELAS) for (const n of fecho(desenha(ler(arq)))) (naTela[n] ||= []).push(path.basename(arq, '.jsx'));
const USADOS = doDS(new Set(Object.keys(naTela)));

const bloco = (nome) => PADRAO.slice(PADRAO.indexOf(`const ${nome} = [`), PADRAO.indexOf('];', PADRAO.indexOf(`const ${nome} = [`)));
const NA_MOLDURA = [...bloco('NA_MOLDURA').matchAll(/\['(\w+)', /g)].map((m) => m[1]);
const MODELOS = [...bloco('MODELOS').matchAll(/comp: '<(\w+)>'/g)].map((m) => real(m[1]));
const NA_PADRAO_DIRETO = desenha(PADRAO);
const DOCUMENTADOS = new Set([...fecho(NA_PADRAO_DIRETO), ...fecho(NA_MOLDURA), ...MODELOS]);

describe('A /padrao cobre os componentes das telas', () => {
  it('todo componente usado por uma tela aparece na /padrao', () => {
    expect(USADOS.size).toBeGreaterThan(40); // a varredura achou os componentes (não passa por estar vazia)
    const faltam = [...USADOS].filter((n) => !DOCUMENTADOS.has(n)).map((n) => `${n} (usado em ${[...new Set(naTela[n])].join(', ')})`);
    expect(faltam, `Componentes usados nas telas e ausentes da /padrao: ${faltam.join('; ')}`).toEqual([]);
  });

  it('nada documentado fica sem uso: cada componente mostrado na /padrao é usado por alguma tela', () => {
    const semUso = [...doDS(NA_PADRAO_DIRETO), ...NA_MOLDURA, ...MODELOS].filter((n) => !USADOS.has(real(n)));
    expect(semUso, `Componentes na /padrao que nenhuma tela usa: ${semUso.join(', ')}`).toEqual([]);
  });

  it('a tabela da moldura só lista o que a Moldura desenha nesta própria página', () => {
    const daMoldura = fecho(['Moldura']);
    expect(NA_MOLDURA.length).toBeGreaterThan(0);
    expect(NA_MOLDURA.filter((n) => !daMoldura.has(n))).toEqual([]);
  });

  it('componente de uma página não é usado por outra (o que é dividido mora em src/componentes)', () => {
    const cruzados = [];
    for (const arq of pasta('paginas')) {
      const txt = ler(arq);
      for (const m of txt.matchAll(/^export (?:function|const) ([A-Z]\w*)/gm)) cruzados.push(`${m[1]} em ${arq}`);
      for (const m of txt.matchAll(/from '\.\/(\w+)\.jsx'/g)) cruzados.push(`${arq} importa ./${m[1]}.jsx`);
    }
    expect(cruzados).toEqual([]);
  });
});

// Etiquetas JSX de um componente: atributo -> valores (texto entre aspas, ou textos entre aspas dentro de {…}; true para atributo sem valor).
function etiquetas(txt, comp) {
  const lista = [];
  const re = new RegExp(`<${comp}[\\s/>]`, 'g');
  let m;
  while ((m = re.exec(txt))) {
    let i = m.index + comp.length + 1;
    let fundo = 0;
    let aspas = null;
    const ini = i;
    for (; i < txt.length; i++) {
      const c = txt[i];
      if (aspas) {
        if (c === aspas && txt[i - 1] !== '\\') aspas = null;
      } else if (c === '"' || c === "'" || c === '`') aspas = c;
      else if (c === '{') fundo++;
      else if (c === '}') fundo--;
      else if (c === '>' && fundo === 0) break;
    }
    const miolo = txt.slice(ini, i);
    const attrs = {};
    // atributos só no nível de fora (fora de {…})
    let nivel = 0;
    let raso = '';
    for (const c of miolo) {
      if (c === '{') nivel++;
      if (nivel === 0) raso += c;
      else raso += c === '\n' ? ' ' : '·';
      if (c === '}') nivel--;
    }
    for (const a of raso.matchAll(/(?:^|\s)([a-zA-Z][\w-]*)(=("[^"]*"|·+\}?|\{[^}]*\}))?/g)) {
      const nome = a[1];
      if (!a[2]) attrs[nome] = [true];
      else if (a[3].startsWith('"')) attrs[nome] = [a[3].slice(1, -1)];
      else {
        const pos = raso.indexOf(a[0]) + a[0].indexOf('=') + 1;
        const expr = miolo.slice(pos, pos + a[3].length);
        attrs[nome] = [...expr.matchAll(/'([\w -]+)'|"([\w -]+)"/g)].map((x) => x[1] || x[2]);
        if (!attrs[nome].length) attrs[nome] = [true];
      }
    }
    lista.push(attrs);
  }
  return lista;
}
const TEXTO_TELAS = [...ARQ_TELAS, ...ARQ_COMPONENTES].map(ler).join('\n');
const valores = (txt, comp, attr) => new Set(etiquetas(txt, comp).flatMap((a) => (a[attr] || []).filter((v) => typeof v === 'string')));
const usaAttr = (txt, comp, attr) => etiquetas(txt, comp).some((a) => attr in a);

describe('A /padrao mostra as variantes que as telas usam, e só elas', () => {
  it('todo botão da tabela de estados tem estilo próprio', () => {
    const { container } = render(<MemoryRouter><ProvedorEstado><Padrao /></ProvedorEstado></MemoryRouter>);
    const tipos = new Set([...container.querySelectorAll('.ds-estados-botao .btn')].flatMap((b) => [...b.classList].filter((c) => /^btn--/.test(c) && !/^btn--mostra-/.test(c))));
    expect(tipos.size).toBeGreaterThanOrEqual(4);
    const css = ler('estilos/componentes.css');
    for (const t of tipos) expect(css, `.${t} sem regra`).toMatch(new RegExp(`\\n\\.${t} \\{`));
  });

  it.each([
    ['Botao', 'tipo'],
    ['Alerta', 'tipo'],
    ['Avatar', 'tamanho'],
    ['BotaoIcone', 'tamanho'],
  ])('%s %s', (comp, attr) => {
    expect([...valores(PADRAO, comp, attr)].sort()).toEqual([...valores(TEXTO_TELAS, comp, attr)].sort());
  });

  it('Selo: todo tipo das telas está na /padrao, e todo tipo da /padrao aparece numa tela (componente ou classe selo--)', () => {
    const naPadrao = valores(PADRAO, 'Selo', 'tipo');
    for (const t of valores(TEXTO_TELAS, 'Selo', 'tipo')) expect(naPadrao.has(t), `Selo tipo="${t}"`).toBe(true);
    for (const t of naPadrao) expect(valores(TEXTO_TELAS, 'Selo', 'tipo').has(t) || TEXTO_TELAS.includes(`selo--${t}`), `Selo tipo="${t}" sem uso`).toBe(true);
  });

  it.each([
    ['AcaoCurtir', ['enviando', 'curtido']],
    ['LinhaPost', ['aberto']],
    ['Campo', ['erro', 'ok', 'ajuda', 'acao', 'contador', 'sufixo', 'emLinha', 'multilinha', 'icone', 'disabled', 'readOnly']],
    ['Botao', ['carregando', 'bloco', 'disabled', 'icone']],
    ['Comentarios', ['vazio', 'modo']],
    ['BarraPassos', ['compacta']],
    ['Previa', ['rede']],
    ['PostPrevia', ['buscando', 'textoVazio']],
  ])('%s: os estados das telas estão na /padrao e vice-versa', (comp, attrs) => {
    for (const a of attrs) expect(usaAttr(PADRAO, comp, a), `<${comp} ${a}> falta na /padrao`).toBe(usaAttr(TEXTO_TELAS, comp, a));
  });

  it('Gaveta: a folha do celular (gaveta--leve gaveta--folha) está na /padrao', () => {
    const classes = (txt) => new Set(etiquetas(txt, 'Gaveta').flatMap((a) => (a.classe || []).flatMap((v) => String(v).split(' '))));
    for (const c of classes(TEXTO_TELAS)) expect(classes(PADRAO).has(c), `Gaveta classe ${c}`).toBe(true);
  });

  it('classe de exemplo da /padrao existe numa tela (só ds-* e os ajudantes de demonstração ficam de fora)', () => {
    const doExemplo = new Set([...PADRAO.matchAll(/className="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)));
    const ajudante = (c) => c.startsWith('ds-') || /--mostra-|-demo\b|^campo--demo/.test(c);
    const soNaPadrao = [...doExemplo].filter((c) => c && !ajudante(c) && !new RegExp(`[\\s"'\`{]${c.replace(/[-_]/g, '\\$&')}[\\s"'\`}]`).test(TEXTO_TELAS));
    expect(soNaPadrao).toEqual([]);
  });
});

// O CSS da /padrao (padrao.css) só baixa na /padrao: classe que só existe nele deixa qualquer outra tela sem estilo.
describe('CSS só da /padrao', () => {
  const classes = (css) => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  const deTodas = classes([...ler('estilos/index.css').matchAll(/@import '\.\/([\w-]+\.css)'/g)].map((m) => ler(`estilos/${m[1]}`)).join('\n'));
  const soDaPadrao = [...classes(ler('estilos/padrao.css'))].filter((c) => !deTodas.has(c));
  const arquivos = fs.readdirSync(SRC, { recursive: true }).map((a) => a.replaceAll('\\', '/'))
    .filter((a) => /\.jsx?$/.test(a) && !a.startsWith('testes/') && a !== 'paginas/Padrao.jsx');

  it('nenhuma outra tela usa classe que só existe em padrao.css', () => {
    expect(soDaPadrao).toContain('ds-indice__link');
    expect(arquivos).toContain('paginas/Conta.jsx');
    const usos = arquivos.flatMap((arq) => {
      const palavras = ler(arq).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '').split(/[^\w-]+/);
      const achadas = new Set(palavras.filter((t) => soDaPadrao.includes(t) || t.startsWith('ds-')));
      return [...achadas].map((c) => `${arq}: ${c}`);
    });
    expect(usos).toEqual([]);
  });
});

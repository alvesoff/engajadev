// Que partes da bateria uma mudança pede. Na dúvida, pede mais: arquivo do site que não está em nenhuma regra chama o site inteiro.
import fs from 'node:fs';
import path from 'node:path';
import { DA_ROTA } from '../../src/rotas-telas.js';

const semBarraDoWindows = (p) => p.replace(/\\/g, '/');
const listar = (raiz, pasta) =>
  fs.existsSync(path.join(raiz, pasta))
    ? fs.readdirSync(path.join(raiz, pasta), { recursive: true }).map((f) => `${pasta}/${semBarraDoWindows(String(f))}`).filter((f) => /\.(m?jsx?|css)$/.test(f))
    : [];

/** Quem importa quem, dentro das pastas dadas (caminhos a partir da raiz do repositório). */
export function importadores(raiz, pastas) {
  const arquivos = new Map(pastas.flatMap((p) => listar(raiz, p)).map((f) => [f, fs.readFileSync(path.join(raiz, f), 'utf8')]));
  const quem = new Map();
  for (const [f, texto] of arquivos) {
    for (const [, alvo] of texto.matchAll(/(?:from\s*|import\s*\(?\s*|@import\s+|new URL\(\s*)['"](\.[^'"]+)['"]/g)) {
      const para = path.posix.join(path.posix.dirname(f), alvo);
      if (!quem.has(para)) quem.set(para, new Set());
      quem.get(para).add(f);
    }
  }
  /** O arquivo e todos os que chegam a ele, direto ou por outro. */
  const alcance = (f, visto = new Set([f])) => {
    for (const g of quem.get(f) ?? []) if (!visto.has(g)) alcance(g, visto.add(g));
    return visto;
  };
  return { arquivos, alcance };
}

const TUDO_DO_SITE = ['tokens', 'sobras', 'build', 'orcamento', 'vitest', 'estouro', 'acessibilidade', 'e2e'];

/**
 * Devolve { partes, vitest, backend, e2e, rotas, motivos }. `partes` são as etapas; em cada uma, 'tudo' ou a lista do que rodar.
 */
export function oQueRodar(raiz, mudados) {
  const pede = { partes: new Set(), vitest: new Set(), backend: new Set(), e2e: new Set(), rotas: new Set(), motivos: [] };
  const tudo = (campo) => (pede[campo] = 'tudo');
  const soma = (campo, f) => pede[campo] !== 'tudo' && pede[campo].add(f);
  const site = importadores(raiz, ['site/src', 'site/e2e', 'site/scripts']);
  const servidor = importadores(raiz, ['backend/test', 'backend/src', 'backend/scripts']);
  const todos = new Map([...site.arquivos, ...servidor.arquivos]);
  const comoTeste = (f) => {
    if (/^site\/src\/.*\.test\.jsx?$/.test(f)) soma('vitest', f);
    else if (/^backend\/test\/.*\.test\.js$/.test(f)) soma('backend', f);
    else if (/^site\/e2e\/.*\.e2e\.mjs$/.test(f)) soma('e2e', f);
    else return false;
    return true;
  };
  const siteInteiro = () => {
    TUDO_DO_SITE.forEach((p) => pede.partes.add(p));
    ['vitest', 'e2e', 'rotas'].forEach(tudo);
  };

  for (const f of mudados.map(semBarraDoWindows)) {
    // Testes que leem o arquivo como texto (ou o rodam, no caso dos .sh) falam o nome dele.
    // Os .sh do banco se chamam entre si: mudou um, contam os testes de todos.
    const nomes = /^scripts\/.*\.sh$/.test(f) ? fs.readdirSync(path.join(raiz, 'scripts')).filter((n) => n.endsWith('.sh')) : [path.posix.basename(f)];
    for (const [g, texto] of todos) if (g !== f && nomes.some((n) => texto.includes(n))) for (const h of [...site.alcance(g), ...servidor.alcance(g)]) if (/\.(test|e2e)\./.test(h) && (g === h || !/^(site|backend)\/src\/(?!testes)/.test(g))) comoTeste(h);

    if (f.startsWith('backend/src/') || /^backend\/(package|config\/)/.test(f)) {
      tudo('backend');
      tudo('e2e');
      pede.motivos.push(`${f}: servidor inteiro e navegador`);
    } else if (f.startsWith('backend/')) {
      servidor.alcance(f).forEach(comoTeste);
      pede.motivos.push(`${f}: os testes do servidor que o usam`);
    } else if (/^site\/src\/.*\.test\.jsx?$/.test(f) || f.startsWith('site/e2e/')) {
      site.alcance(f).forEach(comoTeste);
      pede.motivos.push(`${f}: ele e quem o importa`);
    } else if (f.startsWith('site/src/testes/')) {
      tudo('vitest');
      pede.motivos.push(`${f}: todos os testes do site`);
    } else if (f.startsWith('site/src/')) {
      ['tokens', 'sobras', 'build', 'orcamento'].forEach((p) => pede.partes.add(p));
      // preparar.jsx entra em todos os testes do site.
      if (site.alcance(f).has('site/src/testes/preparar.jsx')) tudo('vitest');
      site.alcance(f).forEach(comoTeste);
      const paginas = new Set([...site.alcance(f)].map((g) => g.match(/^site\/src\/paginas\/(\w+)\.jsx$/)?.[1]).filter(Boolean));
      const rotas = DA_ROTA.filter(([, p]) => paginas.has(p)).map(([r]) => r);
      // O que chega ao App ou à entrada aparece em toda tela, não só nas que o importam.
      if (!rotas.length || [...site.alcance(f)].some((g) => g === 'site/src/main.jsx' && !/^site\/src\/paginas\//.test(f) && !soDaTela(site, f))) {
        ['rotas', 'e2e'].forEach(tudo);
        pede.motivos.push(`${f}: aparece em toda tela`);
      } else {
        rotas.forEach((r) => soma('rotas', r));
        for (const [g, texto] of site.arquivos) if (g.startsWith('site/e2e/') && rotas.some((r) => (r === '/' ? /site\}\/['"`]|['"`]\/['"`]/ : new RegExp(`${r}(?![\\w-])|${r}$`)).test(texto))) site.alcance(g).forEach(comoTeste);
        pede.motivos.push(`${f}: ${rotas.join(', ')}`);
      }
      pede.partes.add('estouro').add('acessibilidade');
    } else if (f.startsWith('site/scripts/')) {
      const alcance = [...site.alcance(f)];
      for (const [arquivo, parte] of [['auditar-estouro', 'estouro'], ['auditar-acessibilidade', 'acessibilidade'], ['conferir-tokens', 'tokens'], ['auditar-sobras', 'sobras'], ['orcamento', 'orcamento']]) {
        if (!alcance.some((g) => g.startsWith(`site/scripts/${arquivo}`))) continue;
        pede.partes.add(parte);
        if (/estouro|acess/.test(parte)) tudo('rotas');
      }
      alcance.forEach(comoTeste);
      pede.motivos.push(`${f}: o que o usa`);
    } else if (f.startsWith('site/') && !/\.md$/.test(f)) {
      siteInteiro();
      pede.motivos.push(`${f}: site inteiro`);
    } else pede.motivos.push(`${f}: só os testes que falam dele`);
  }
  if (pede.partes.has('estouro') || pede.partes.has('acessibilidade') || pede.partes.has('orcamento')) pede.partes.add('build');
  if (pede.vitest === 'tudo' || pede.vitest.size) pede.partes.add('vitest');
  if (pede.backend === 'tudo' || pede.backend.size) pede.partes.add('servidor');
  if (pede.e2e === 'tudo' || pede.e2e.size) pede.partes.add('e2e');
  return pede;
}

/** As telas em arquivo próprio são importadas pelo App, então tudo chega à entrada por elas. É só da tela o que não chega por outro caminho. */
function soDaTela(site, f, visto = new Set()) {
  if (visto.has(f)) return true;
  visto.add(f);
  if (/^site\/src\/paginas\/\w+\.jsx$/.test(f)) return true;
  if (['site/src/main.jsx', 'site/src/App.jsx'].includes(f)) return false;
  const [, ...diretos] = site.alcance(f, new Set([f]));
  return diretos.filter((g) => g.startsWith('site/src/') && !g.includes('/testes/') && importaDireto(site, g, f)).every((g) => soDaTela(site, g, visto));
}
const importaDireto = (site, quem, f) => [...(site.arquivos.get(quem) ?? '').matchAll(/['"](\.[^'"]+)['"]/g)].some(([, alvo]) => path.posix.join(path.posix.dirname(quem), alvo) === f);

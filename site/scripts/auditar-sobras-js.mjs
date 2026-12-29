// Procura sobras no código: export que ninguém importa, ícone que nenhuma tela desenha, chave de dados.js que
// ninguém lê e cenário das auditorias que aponta para tela ou estado que não existe.
// Uso: npm run sobras (roda depois da auditoria de CSS). Sai com erro se achar alguma.
//
// Export: vale se outro arquivo de src (fora os testes) importa o nome; a /padrao conta, porque mostra os
// exemplos. Se só os testes importam, vale quando o próprio arquivo também usa o nome (o teste confere uma
// peça do arquivo); senão é código morto. Export que só o próprio arquivo usa perde o "export", menos os
// componentes de src/componentes (função com inicial maiúscula): lá o export é o que põe o componente no
// catálogo que o teste padrao-cobertura confere contra a /padrao (Topo, Rodape, LinkOriginal...).
// Ícone: o nome aparece entre aspas no código das telas e componentes (fora a /padrao).
// Chave de dados.js: o nome aparece fora de uma definição "chave:" em algum código de src (dados.js incluso:
// um dado pode ser lido por outro dado), ou na /padrao. Opções de API do navegador (Intl) não contam.
// Cenário: a rota cai numa Route do App (só "nao-encontrada" pode cair no "*"), o :id e o :usuario existem
// em dados.js, todo parâmetro (?estado, ?etapa, ?rede) é lido pelo código e o valor dele é tratado pela tela.
import fs from 'node:fs';
import path from 'node:path';
import { CENARIOS, COERENCIA_VAZIO } from './cenarios.mjs';

const raiz = path.resolve(import.meta.dirname, '..', 'src');
const ler = (f) => fs.readFileSync(f, 'utf8');
const rel = (f) => path.relative(raiz, f).replaceAll('\\', '/');
function arquivos(pasta) {
  const lista = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) lista.push(...arquivos(caminho));
    else if (/\.(jsx?|mjs)$/.test(item.name)) lista.push(caminho);
  }
  return lista;
}
const todos = arquivos(raiz);
const texto = Object.fromEntries(todos.map((f) => [rel(f), ler(f)]));
const ehTeste = (a) => a.startsWith('testes/');
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const achados = [];

// ---------- Exports ----------
const exportados = []; // [arquivo, nome]
for (const [arq, t] of Object.entries(texto)) {
  if (ehTeste(arq)) continue;
  for (const m of t.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/gm)) exportados.push([arq, m[1]]);
  for (const m of t.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const n of m[1].split(',')) exportados.push([arq, n.trim().split(/\s+as\s+/).pop()]);
}
const importacoes = []; // [quem importa, de qual arquivo, nome]
for (const [arq, t] of Object.entries(texto)) {
  for (const m of t.matchAll(/import\s+([^'"]*?)\s+from\s+['"](\.[^'"]+)['"]/g)) {
    const alvo = rel(path.resolve(path.dirname(path.join(raiz, arq)), m[2]));
    const chaves = m[1].match(/\{([^}]*)\}/);
    if (/^\w/.test(m[1])) importacoes.push([arq, alvo, 'default']); // import Historico from ...
    if (chaves) for (const n of chaves[1].split(',')) if (n.trim()) importacoes.push([arq, alvo, n.trim().split(/\s+as\s+/)[0]]);
  }
}
const doCatalogo = (arq, nome) => arq.startsWith('componentes/') && /^[A-Z][a-z]/.test(nome); // Topo, sim; ITENS_MENU, não
for (const [arq, nome] of exportados) {
  if (doCatalogo(arq, nome)) continue;
  const quem = importacoes.filter(([q, alvo, n]) => alvo === arq && n === nome && q !== arq).map(([q]) => q);
  const usoProprio = (semComentario(texto[arq]).match(new RegExp(`\\b${escapar(nome)}\\b`, 'g')) || []).length > 1;
  if (quem.some((q) => !ehTeste(q))) continue;
  if (quem.length && usoProprio) continue;
  if (quem.length) achados.push(`export ${nome} (${arq}): só os testes importam e o arquivo não usa`);
  else if (usoProprio) achados.push(`export ${nome} (${arq}): ninguém importa; só o próprio arquivo usa (tire o export)`);
  else achados.push(`export ${nome} (${arq}): ninguém importa nem usa`);
}

// ---------- Ícones ----------
// Os da primeira tela ficam em Icone.jsx; os das telas de dentro, em icones-das-telas.js.
const DESENHOS = ['componentes/Icone.jsx', 'componentes/icones-das-telas.js'];
const nomesIcone = DESENHOS.flatMap((arq) => [...texto[arq].matchAll(/^ {2}(?:'([\w-]+)'|(\w+)): \[?'M/gm)].map((m) => [m[1] ?? m[2], arq]));
const telasSemPadrao = Object.entries(texto).filter(([a]) => !ehTeste(a) && a !== 'paginas/Padrao.jsx' && !DESENHOS.includes(a)).map(([, t]) => semComentario(t)).join('\n');
for (const [n, arq] of nomesIcone) {
  if (n === 'info') continue; // o ícone de reserva do Icone (CAMINHOS[nome] || CAMINHOS.info) também conta como uso
  if (!new RegExp(`['"\`]${n}['"\`]`).test(telasSemPadrao)) achados.push(`ícone ${n} (${arq}): nenhuma tela desenha`);
}

// ---------- Chaves de dados.js ----------
const dados = semComentario(texto['dados.js']).replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, (s) => (/^['"][\w-]+['"]$/.test(s) ? s : "''"));
const chaves = new Set([...dados.matchAll(/[{,]\s*(\w+)\s*:/g)].map((m) => m[1]));
const leitura = Object.entries(texto).filter(([a]) => !ehTeste(a)).map(([a, t]) => (a === 'dados.js' ? dados : semComentario(t))).join('\n')
  .replace(/([{,]\s*)\w+\s*:/g, '$1'); // tira as definições "chave:"
const API = new Set(['maximumFractionDigits', 'minimumFractionDigits', 'style', 'currency', 'weekday', 'day', 'month', 'year', 'hour', 'minute', 'granularity']);
for (const c of chaves) {
  if (/^\d/.test(c) || API.has(c)) continue;
  if (!new RegExp(`\\b${c}\\b`).test(leitura)) achados.push(`chave ${c} (dados.js): ninguém lê`);
}

// ---------- Cenários ----------
const app = texto['App.jsx'];
const rotas = [...app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{(?:<SemSessao>)?<(\w+)/g)].map((m) => ({ padrao: m[1], tela: m[2] }));
const arquivoDaTela = (tela) => {
  const m = app.match(new RegExp(`(?:import\\s+${tela}\\s+from|const\\s+${tela}\\s*=\\s*lazy\\([^)]*import\\()\\s*['"]([^'"]+)['"]`));
  // telas lazy declaradas no mapa TELAS do App (Nome: () => import('./paginas/Nome.jsx'))
  const mapa = m || app.match(new RegExp(`\\b${tela}:\\s*\\(\\)\\s*=>\\s*import\\(\\s*['"]([^'"]+)['"]`));
  return mapa ? rel(path.resolve(raiz, mapa[1])) : null;
};
const casa = (padrao, caminho) => {
  if (padrao === '*') return {};
  const a = padrao.split('/'), b = caminho.split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];
    else if (a[i] !== b[i]) return null;
  }
  return params;
};
const lidos = new Set([...Object.values(texto).join('\n').matchAll(/\.(?:get|has)\('(\w+)'\)/g)].map((m) => m[1]));
const nomesCenario = new Set();
for (const [nome, rota] of CENARIOS) {
  if (nomesCenario.has(nome)) achados.push(`cenário ${nome}: nome repetido`);
  nomesCenario.add(nome);
  // O #fragmento (ex.: #token=... do link do e-mail) não escolhe a tela.
  const [caminho, busca = ''] = rota.split('#')[0].split('?');
  const rotaAchada = rotas.map((r) => ({ ...r, params: casa(r.padrao, caminho) })).find((r) => r.params);
  if (!rotaAchada) { achados.push(`cenário ${nome} (${rota}): nenhuma Route do App`); continue; }
  if (rotaAchada.padrao === '*' && nome !== 'nao-encontrada') achados.push(`cenário ${nome} (${rota}): cai na página não encontrada`);
  for (const [p, v] of Object.entries(rotaAchada.params)) {
    if (!new RegExp(`['"]${escapar(v)}['"]`).test(texto['dados.js'])) achados.push(`cenário ${nome} (${rota}): ${p} "${v}" não existe em dados.js`);
  }
  const arqTela = arquivoDaTela(rotaAchada.tela);
  for (const [p, v] of new URLSearchParams(busca)) {
    if (!lidos.has(p)) { achados.push(`cenário ${nome} (${rota}): ninguém lê ?${p}`); continue; }
    // onde o valor precisa aparecer entre aspas: ?rede no estado.jsx; ?estado na tela ou num componente que ela
    // importa (a lista de notificações trata o vazio e o erro da tela); ?etapa é um número; ?token (links do e-mail de
    // senha nova e de confirmar o e-mail novo) é um código qualquer.
    const ondeVale = p === 'rede' ? texto['estado.jsx']
      : [arqTela, ...importacoes.filter(([q]) => q === arqTela).map(([, alvo]) => alvo)].map((a) => texto[a] || '').join('\n');
    const tratado = p === 'etapa' ? /^\d+$/.test(v) : p === 'token' ? v.length > 0 : new RegExp(`['"]${escapar(v)}['"]`).test(ondeVale);
    if (!tratado) achados.push(`cenário ${nome} (${rota}): ?${p}=${v} não é tratado por ${p === 'rede' ? 'estado.jsx' : arqTela}`);
  }
}
for (const nome of Object.keys(COERENCIA_VAZIO)) if (!nomesCenario.has(nome)) achados.push(`COERENCIA_VAZIO ${nome}: não há cenário com esse nome`);

if (achados.length) {
  console.log(`${achados.length} sobra(s) no código:\n${achados.map((a) => `  ${a}`).join('\n')}`);
  process.exit(1);
}
console.log(`Nenhuma sobra no código: ${exportados.length} exports, ${nomesIcone.length} ícones, ${chaves.size} chaves de dados.js e ${CENARIOS.length} cenários conferidos.`);

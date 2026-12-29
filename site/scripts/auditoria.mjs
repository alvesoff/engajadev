// O que as duas auditorias (estouro e acessibilidade) fazem igual: servir o build, abrir as telas em várias páginas ao mesmo
// tempo, esperar cada tela parar e guardar o resultado.
import fs from 'node:fs';
import { createServer } from 'node:net';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { abreEm } from '../src/rotas-telas.js';
import { CENARIOS } from './cenarios.mjs';

const args = process.argv.slice(2);
export const opcao = (nome) => (args.includes(nome) ? args[args.indexOf(nome) + 1] : undefined);

/** --rotas /feed,/p/ : só os cenários dessas telas (é o que o comando dos tocados pede). Sem ela, todos. */
const rotas = opcao('--rotas')?.split(',');
export const cenarios = rotas ? CENARIOS.filter(([, rota]) => rotas.some((r) => abreEm(r, rota.split(/[?#]/)[0]))) : CENARIOS;
// Filtro que não pega tela nenhuma é engano no nome (o Git Bash, por exemplo, troca "/placar" por um caminho do Windows): sem este
// aviso a auditoria passaria sem ter olhado nada.
if (!cenarios.length) {
  console.error(`Nenhuma tela com estas rotas: ${opcao('--rotas')}. No Git Bash, rode com MSYS_NO_PATHCONV=1.`);
  process.exit(2);
}

/** Quantas páginas abertas ao mesmo tempo. Cada uma passa quase o tempo todo esperando a tela parar, então 16 ocupam uns 4 processadores. */
const PAGINAS = Number(process.env.AUDITORIA_PAGINAS) || 8;
// Um navegador abre páginas novas num processo só, que com mais de 8 ao mesmo tempo vira fila.
const PAGINAS_POR_NAVEGADOR = 8;

const portaLivre = () =>
  new Promise((ok, falha) => {
    const s = createServer();
    s.once('error', falha);
    s.listen(0, () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/** Serve o dist/ numa porta livre (ou na PORTA_AUDITORIA) e abre os navegadores; cada contexto novo vai para o próximo deles. */
export async function abrirAuditoria({ headers } = {}) {
  const porta = Number(process.env.PORTA_AUDITORIA) || (await portaLivre());
  const servidor = await preview({ preview: { port: porta, strictPort: true, headers }, logLevel: 'silent' });
  const navegadores = await Promise.all(Array.from({ length: Math.ceil(PAGINAS / PAGINAS_POR_NAVEGADOR) }, () => chromium.launch({ channel: 'msedge', headless: true })));
  let vez = 0;
  return {
    base: `http://localhost:${porta}`,
    novoContexto: (opcoes) => navegadores[vez++ % navegadores.length].newContext(opcoes),
    async fechar() {
      await Promise.all(navegadores.map((n) => n.close()));
      await new Promise((r) => servidor.httpServer.close(r));
    },
  };
}

// Cada cenário começa como uma visita nova: sem o rascunho, o aviso já visto ou o nome que o anterior guardou. Assim o resultado
// não depende da ordem. O nome da janela, que dura de uma página para a outra, diz se a limpeza deste cenário já foi feita.
const COMECAR_LIMPA = () => {
  if (window.name === 'limpa') return;
  localStorage.clear();
  sessionStorage.clear();
  window.name = 'limpa';
};

// O modo exemplo finge a demora da rede. Com ela, o que a auditoria mede dependeria de quem chega antes, e num PC ocupado mudaria:
// - 450 ms (telas, comentários e seguidores) e 300 ms (histórico): os dados chegam logo. O carregando tem cenário próprio
//   (?estado=carregando), que não depende deste tempo, e são umas 2 mil aberturas;
// - 700 ms (a prévia do link no Postar): não chega. O cenário postar-link é o da busca; a prévia pronta é o postar-conferir.
const DEMORA_DO_EXEMPLO = { 300: 0, 450: 0, 700: null };
const SEM_DEMORA_DO_EXEMPLO = (demora) => {
  const original = window.setTimeout;
  window.setTimeout = (fazer, ms, ...resto) => (demora[ms] === null ? 0 : original(fazer, demora[ms] ?? ms, ...resto));
};

/**
 * Faz os trabalhos de uma lista em PAGINAS páginas ao mesmo tempo. `grupo(trabalho)` diz de que contexto ele precisa (a largura);
 * `abrir(grupo)` cria a página. Cada página pega o próximo trabalho do seu grupo e, quando ele acaba, passa ao grupo com mais
 * trabalho sobrando: nenhuma fica parada esperando a largura mais lenta.
 */
export async function emParalelo(trabalhos, grupo, abrir, fazer) {
  const filas = new Map();
  for (const t of trabalhos) filas.set(grupo(t), [...(filas.get(grupo(t)) ?? []), t]);
  const atendendo = new Map([...filas.keys()].map((g) => [g, 0]));
  await Promise.all(
    Array.from({ length: PAGINAS }, async () => {
      for (;;) {
        const [g] = [...filas.entries()].filter(([, f]) => f.length).sort((a, b) => b[1].length / (atendendo.get(b[0]) + 1) - a[1].length / (atendendo.get(a[0]) + 1))[0] ?? [];
        if (g === undefined) return;
        atendendo.set(g, atendendo.get(g) + 1);
        const pagina = await abrir(g);
        await pagina.addInitScript(COMECAR_LIMPA);
        await pagina.addInitScript(SEM_DEMORA_DO_EXEMPLO, DEMORA_DO_EXEMPLO);
        try {
          for (let t = filas.get(g).shift(); t; t = filas.get(g).shift()) await fazer(pagina, t);
        } finally {
          await pagina.context().close();
          atendendo.set(g, atendendo.get(g) - 1);
        }
      }
    }),
  );
}

/**
 * Abre a rota e espera a tela parar: fontes prontas, a tela no lugar da casca e do esqueleto, nenhuma animação com fim rodando
 * e nada mudando na página por um instante. Tela que mostra o carregando de propósito fica com o esqueleto e não espera por ele.
 */
export async function abrirTela(p, endereco) {
  await p.evaluate(() => (window.name = '')).catch(() => {});
  await p.goto(endereco, { waitUntil: 'load' });
  await telaParada(p, deProposito(endereco));
}
const deProposito = (endereco) => /carregando|rede=lenta/.test(endereco);

/** Faz a ação do cenário e espera a animação dela terminar. O que ela deixou carregando ou enviando continua assim. */
export async function agir(p, acao) {
  await acao(p);
  await telaParada(p, true);
}

export const telaParada = (p, comEsqueleto = false) =>
  p.evaluate(async (comEsqueleto) => {
    const QUIETA = 150;
    let mudou = performance.now();
    const olho = new MutationObserver(() => (mudou = performance.now()));
    olho.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const aindaChega = `#conteudo[aria-busy], .tela-carregando${comEsqueleto ? '' : ', .esqueleto'}`;
    const chegando = () => [...document.querySelectorAll(aindaChega)].some((e) => e.checkVisibility() && !e.closest('.ds-secao, [id^="ds-"]'));
    const animando = () => document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
    for (const fim = performance.now() + 5000; performance.now() < fim; await new Promise((r) => setTimeout(r, 25))) {
      if (document.fonts.status !== 'loaded' || !document.querySelector('#raiz > *') || chegando() || animando()) mudou = performance.now();
      else if (performance.now() - mudou >= QUIETA) break;
    }
    olho.disconnect();
  }, comEsqueleto);

/** --json caminho: a lista crua do que foi achado, para a bateria comparar com o que já é conhecido. */
export function guardarJson(linhas, erros) {
  const arquivo = opcao('--json');
  if (arquivo) fs.writeFileSync(arquivo, JSON.stringify({ telas: cenarios.length, linhas, erros }));
}

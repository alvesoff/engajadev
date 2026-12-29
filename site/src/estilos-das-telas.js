// O arquivo de estilo de cada tela é pedido uma vez só (o Vite não repete). Se a rede cai nessa hora, por exemplo enquanto as
// outras telas são baixadas em segundo plano, a tela abriria sem o visual dela até a página ser recarregada. Aqui, o estilo que
// falhou é anotado e pedido de novo antes de a próxima tela aparecer e quando a internet volta.
const ESPERA_MAX = 5000; // ms: conexão que não responde não segura a tela
const faltam = new Set();
let repondo = null;

function pedir(href) {
  return new Promise((pronto) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, crossOrigin: '' });
    link.addEventListener('load', () => {
      faltam.delete(href);
      pronto();
    });
    link.addEventListener('error', pronto); // continua anotado: o ouvinte de baixo cuida dele
    document.head.append(link);
  });
}

function reporEstilos() {
  if (!repondo) {
    repondo = Promise.all([...faltam].map(pedir)).finally(() => {
      repondo = null;
    });
  }
  return repondo;
}

/** Baixa a tela e, se algum estilo ficou para trás, espera por ele antes de mostrar. */
export async function comEstilos(importar) {
  const tela = await importar();
  if (faltam.size) await Promise.race([reporEstilos(), new Promise((r) => setTimeout(r, ESPERA_MAX))]);
  return tela;
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'error',
    ({ target }) => {
      if (target?.tagName !== 'LINK' || target.rel !== 'stylesheet') return;
      faltam.add(target.href);
      target.remove();
    },
    true,
  );
  window.addEventListener('online', () => faltam.size && reporEstilos());
}

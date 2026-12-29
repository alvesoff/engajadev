// O lugar em que cada página do histórico estava rolada: tela nova abre no alto; ao voltar ou avançar, a lista reaparece onde a
// pessoa a deixou. Vale enquanto o site está aberto na aba.
import { useEffect, useLayoutEffect, useRef } from 'react';

const ESPERA_CRESCER = 10_000; // ms sem a página crescer: desiste de chegar ao lugar (a lista ficou menor ou não carregou)
const lugares = new Map(); // chave da página no histórico -> altura da rolagem
let atual = null; // a chave da página na tela
let parar = null; // enquanto procura o lugar: a função que desiste

// As listas chegam do servidor depois da tela: a cada vez que a página cresce, tenta de novo, até a pessoa mexer nela.
function irAte(topo) {
  const ir = () => window.scrollTo({ top: topo, behavior: 'instant' });
  let prazo;
  const contar = () => {
    clearTimeout(prazo);
    prazo = setTimeout(() => parar?.(), ESPERA_CRESCER);
  };
  const olho = window.ResizeObserver && new ResizeObserver(() => {
    contar();
    ir();
  });
  const mexeu = ['wheel', 'touchstart', 'mousedown', 'keydown'];
  const desistir = () => parar?.();
  parar = () => {
    parar = null;
    clearTimeout(prazo);
    olho?.disconnect();
    mexeu.forEach((nome) => window.removeEventListener(nome, desistir, true));
  };
  mexeu.forEach((nome) => window.addEventListener(nome, desistir, { capture: true, passive: true }));
  contar();
  ir();
  olho?.observe(document.body);
}

/** chave: a página no histórico (location.key). voltou: veio do voltar ou do avançar. mesmaTela(de, para): o endereço mudou, a tela não. */
export function useLugarNaLista({ chave, pathname, voltou, mesmaTela }) {
  const anterior = useRef(null);
  useEffect(() => {
    const antes = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual'; // o navegador rolaria antes de a lista chegar
    const guardar = () => {
      if (!parar) lugares.set(atual, window.scrollY);
    };
    window.addEventListener('scroll', guardar, { passive: true });
    return () => {
      window.history.scrollRestoration = antes;
      window.removeEventListener('scroll', guardar);
      parar?.();
    };
  }, []);
  // antes de pintar: a tela nova não aparece rolada para depois pular
  useLayoutEffect(() => {
    const de = anterior.current;
    anterior.current = pathname;
    atual = chave;
    if (de !== null && mesmaTela(de, pathname)) {
      if (!parar) lugares.set(chave, window.scrollY);
      return;
    }
    parar?.();
    if (voltou && lugares.has(chave)) irAte(lugares.get(chave));
    else window.scrollTo(0, 0);
  }, [chave]);
}

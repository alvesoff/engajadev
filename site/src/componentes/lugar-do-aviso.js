// O lugar do aviso (toast): embaixo, acima da barra. Se ali ele cobriria um botão, um link ou um campo, sobe só o que falta para
// deixar todos à vista. Volta a conferir quando a rolagem para, o teclado abre ou fecha e a tela muda de tamanho.
import { useLayoutEffect } from 'react';

const FOLGA = 8;
const ALTO_DEMAIS = 96; // a capa inteira de um post também é link: cobrir um pedaço dela não esconde nada
const ESPERA = 150;

// O que a pessoa pode tocar e está mesmo à vista (não cortado pela rolagem da gaveta nem atrás de uma janela).
function aVista(avisos) {
  return [...document.querySelectorAll('a[href], button, input, textarea, select')].flatMap((el) => {
    if (avisos.contains(el)) return [];
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || (r.height > ALTO_DEMAIS && el.matches('a, button'))) return [];
    const noMeio = document.elementsFromPoint?.(r.left + r.width / 2, r.top + r.height / 2).find((e) => !avisos.contains(e));
    return noMeio && (el.contains(noMeio) || noMeio.closest('label')?.control === el) ? [r] : [];
  });
}

// aviso e controles: { left, right, top, bottom }. Devolve quanto subir: o lugar livre mais baixo, ou 0 se não há nenhum até o limite.
export function quantoSubir(aviso, controles, limite = 0) {
  const altura = aviso.bottom - aviso.top;
  const noCaminho = controles.filter((c) => c.right > aviso.left && c.left < aviso.right);
  const livre = (topo) => noCaminho.every((c) => c.bottom <= topo || c.top >= topo + altura);
  const lugares = [aviso.top, ...noCaminho.map((c) => c.top - altura - FOLGA)].filter((t) => t <= aviso.top && t >= limite && livre(t));
  return lugares.length ? aviso.top - Math.max(...lugares) : 0;
}

export function useLugarDoAviso(ref, id) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !id) return undefined;
    const arrumar = () => {
      // o lugar de sempre é o de agora menos o que ele já subiu; o valor calculado, porque o navegador pode estar a meio da mudança
      const { left, right, top, bottom } = el.getBoundingClientRect();
      const subiu = parseFloat(getComputedStyle(el).translate?.split(' ')[1]) || 0;
      const subir = quantoSubir({ left, right, top: top - subiu, bottom: bottom - subiu }, aVista(el), window.innerHeight / 4);
      el.style.translate = subir ? `0 ${-subir}px` : '';
    };
    let espera;
    const depois = () => {
      clearTimeout(espera);
      espera = setTimeout(() => el.contains(document.activeElement) || arrumar(), ESPERA); // com o foco no "Tentar de novo", ele não foge
    };
    arrumar();
    depois(); // o que a ação mudou na tela (o comentário novo na lista) já está no lugar
    const eventos = ['scroll', 'resize', 'focusin', 'focusout'];
    eventos.forEach((e) => window.addEventListener(e, depois, true));
    window.visualViewport?.addEventListener('resize', depois);
    return () => {
      clearTimeout(espera);
      eventos.forEach((e) => window.removeEventListener(e, depois, true));
      window.visualViewport?.removeEventListener('resize', depois);
      el.style.translate = '';
    };
  }, [ref, id]);
}

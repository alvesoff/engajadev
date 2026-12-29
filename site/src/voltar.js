// O voltar e o avançar do navegador, antes do roteador. O navegador chama os ouvintes de popstate na ordem em que nasceram:
// este nasce com o site (App.jsx importa o arquivo antes de o roteador montar) e pode segurar o evento, para uma tela
// perguntar antes de sair (componentes/SairSemSalvar.jsx) e para o voltar fechar primeiro o que está aberto por cima da tela.
//
// O que abre por cima (janela, gaveta, passo 2 do Postar) põe uma entrada a mais no histórico, com o mesmo endereço e
// camada: true. O voltar tira essa entrada, e a tela continua. Fechado de outro jeito, a entrada sai junto; ir a outra tela por um
// link de dentro da janela usa o lugar dela. Assim nunca sobra um voltar que não faz nada.
import { useEffect, useRef } from 'react';

const SEM_RESPOSTA = 1000; // ms: um go() para onde não há página não avisa ninguém
const camadas = []; // o que está aberto, de baixo para cima
let guarda = null;
let segurado = false; // a guarda desfez um voltar e espera o navegador trazer a página de volta
let atual; // a página que o roteador mostra
let viagem = null; // um go() a caminho: { para } = a página em que ele deve chegar, quando fomos nós que pedimos
let espera = []; // o que pediram ao histórico durante a viagem
let temNaFrente = false; // a entrada da camada continua no histórico, logo adiante

const pagina = (estado) => `${estado?.idx ?? ''}/${estado?.key ?? ''}`;
const naCamada = () => !!window.history.state?.camada;
const historico = (nome, ...args) => window.History.prototype[nome].apply(window.history, args);

function chegou() {
  clearTimeout(viagem?.prazo);
  viagem = null;
  const pedidos = espera;
  espera = [];
  for (const [nome, args] of pedidos) window.history[nome](...args);
}
function viajar(passos, para) {
  viagem = {
    para,
    prazo: setTimeout(() => {
      temNaFrente = false;
      chegou();
      acertar();
    }, SEM_RESPOSTA),
  };
  historico('go', passos);
}

/** Deixa o histórico igual ao que está na tela: com a entrada a mais se há algo aberto, sem ela se não há. */
function acertar() {
  if (viagem || segurado) return;
  if (camadas.length && !naCamada()) {
    if (temNaFrente) viajar(1, atual);
    else historico('pushState', { ...window.history.state, camada: true }, '');
  } else if (!camadas.length && naCamada()) viajar(-1, atual);
}

function aoVoltar(e) {
  const aqui = pagina(e.state);
  const { para } = viagem || {};
  const depois = () => {
    chegou();
    setTimeout(acertar);
  };
  if (segurado) {
    segurado = false;
    guarda?.(e);
    depois();
  } else if (para !== undefined && para === aqui) {
    e.stopImmediatePropagation();
    depois();
  } else if (aqui === atual) {
    // entre a tela e a entrada da camada: para o roteador, nada mudou
    e.stopImmediatePropagation();
    temNaFrente = !e.state?.camada;
    if (temNaFrente && camadas.length) camadas.at(-1).fechar();
    else if (temNaFrente) historico('back'); // a página recarregou com algo aberto, que já não está: segue para a anterior
    depois(); // continua aberto (rascunho a confirmar, outra janela embaixo)? A entrada volta
  } else {
    guarda?.(e);
    segurado = e.cancelBubble; // a guarda parou o evento
    if (segurado) return;
    atual = aqui;
    temNaFrente = false;
    depois();
  }
}

if (typeof window !== 'undefined') {
  atual = pagina(window.history.state);
  window.addEventListener('popstate', aoVoltar);
  // O roteador muda o histórico por aqui.
  window.history.pushState = (...args) => {
    if (viagem) return void espera.push(['pushState', args]);
    historico(naCamada() ? 'replaceState' : 'pushState', ...args);
    atual = pagina(args[0]);
    temNaFrente = false;
  };
  window.history.replaceState = (...args) => {
    if (viagem) return void espera.push(['replaceState', args]);
    if (naCamada() && camadas.length) {
      // quem dá lugar à página nova é a tela, e não só a entrada da camada
      viajar(-1, atual);
      espera.push(['replaceState', args]);
      return;
    }
    historico('replaceState', ...args);
    atual = pagina(args[0]);
  };
  window.history.go = (passos) => {
    if (viagem) return void espera.push(['go', [passos]]);
    if (!passos) return historico('go', passos);
    viajar(passos < 0 && naCamada() ? passos - 1 : passos);
  };
}

/** Enquanto `ativa`, o voltar do aparelho e do navegador chama `fechar` em vez de sair da tela. Se ela recusar, continua aberta. */
export function useVoltarFecha(ativa, fechar) {
  const chamar = useRef(fechar);
  chamar.current = fechar;
  useEffect(() => {
    if (!ativa) return undefined;
    const camada = { fechar: () => chamar.current() };
    camadas.push(camada);
    queueMicrotask(acertar);
    return () => {
      camadas.splice(camadas.indexOf(camada), 1);
      queueMicrotask(acertar);
    };
  }, [ativa]);
}

/** fn recebe cada popstate antes do roteador. Uma tela por vez; devolve a função que para de guardar. */
export function guardarVoltar(fn) {
  guarda = fn;
  return () => {
    if (guarda === fn) guarda = null;
  };
}

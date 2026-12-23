// O que este navegador lembra da sessão, para ela poder acabar sem susto (só no modo api):
// - qual conta está conectada (localStorage: só o número dela). O cookie da sessão não é visível para a página; sem isto não
//   daria para dizer "sua sessão terminou" a quem volta dias depois, nem para saber, ao Voltar, que a pessoa já saiu;
// - onde a pessoa estava e o que escrevia quando a sessão venceu (sessionStorage: some com a aba). Só volta para a mesma conta.
import { useEffect, useRef, useState } from 'react';
import { matchPath } from 'react-router-dom';
import { API } from './fonte.js';
import { COM_CONTA } from './rotas-telas.js';

const CONTA = 'engajadev:conta';
const VOLTA = 'engajadev:volta';

// Navegador que bloqueia o armazenamento: segue sem lembrar de nada.
const tentar = (fazer) => {
  try {
    return fazer() ?? null;
  } catch {
    return null;
  }
};

export const contaConectada = () => tentar(() => localStorage.getItem(CONTA));
let lembrada = null; // a conta desta página, se o navegador guardou mesmo
export const lembrarConta = (id) => {
  tentar(() => localStorage.setItem(CONTA, String(id)));
  lembrada = contaConectada() === String(id) ? String(id) : null;
};
export const esquecerConta = () => {
  tentar(() => localStorage.removeItem(CONTA));
  tentar(() => sessionStorage.removeItem(VOLTA));
};

/** A conta desta página saiu (ou foi trocada) em outra aba: não é sessão vencida, e nada do que ela escrevia fica guardado. */
export const saiuEmOutraAba = () => lembrada !== null && contaConectada() !== lembrada;

/**
 * Apaga o que esta aba guardou de uma conta que já saiu do navegador: agora e sempre que outra aba sair.
 * aoTrocarConta: outra aba entrou com outra conta, e a tela desta ainda é da anterior.
 */
export function vigiarOutrasAbas(aoTrocarConta) {
  const conferir = () => {
    const conta = contaConectada();
    if (!conta || !lerVolta(conta)) tentar(() => sessionStorage.removeItem(VOLTA));
  };
  conferir();
  // key null: o navegador limpou tudo
  window.addEventListener('storage', (e) => {
    if (e.key !== CONTA && e.key !== null) return;
    conferir();
    if (contaConectada() && saiuEmOutraAba()) aoTrocarConta();
  });
}

// ---------- O que a pessoa escrevia ----------

const abertos = new Map(); // um por campo na tela: { chave, valor }
let recuperados = {};

/** useState de um texto que a pessoa escreve: se a sessão vence, ele volta depois de entrar de novo. chave null = não guarda. */
export function useRascunho(chave, inicial = '') {
  const [valor, setValor] = useState(() => recuperados[chave] ?? inicial);
  const campo = useRef({});
  const doInicio = useRef(inicial);
  useEffect(() => {
    delete recuperados[chave]; // já está na tela: não volta de novo numa próxima visita
  }, [chave]);
  useEffect(() => {
    const eu = campo.current;
    if (API && chave && valor !== doInicio.current) abertos.set(eu, { chave, valor });
    return () => abertos.delete(eu);
  }, [chave, valor]);
  return [valor, setValor];
}

// ---------- Para onde voltar ----------

const lerVolta = (id) => {
  const v = tentar(() => JSON.parse(sessionStorage.getItem(VOLTA)));
  return v && v.id === String(id) ? v : null;
};

/** Guarda a tela e os textos da conta que perdeu a sessão. Sem texto novo, o que já estava guardado para ela continua. */
export function guardarVolta(id, rota) {
  const textos = Object.fromEntries([...abertos.values()].map(({ chave, valor }) => [chave, valor]));
  if (!Object.keys(textos).length && Object.keys(lerVolta(id)?.textos || {}).length) return;
  tentar(() => sessionStorage.setItem(VOLTA, JSON.stringify({ id: String(id), rota, textos })));
}

/** A tela em que esta conta estava, ou null. Só telas do próprio site que pedem conta. */
export function rotaDeVolta(id) {
  const rota = lerVolta(id)?.rota;
  return typeof rota === 'string' && COM_CONTA.some((r) => matchPath(r, rota.split(/[?#]/)[0])) ? rota : null;
}

/** A conta entrou: os textos dela ficam prontos para os campos, e o que era de outra conta é apagado. */
export function recuperarTextos(id) {
  recuperados = lerVolta(id)?.textos || {};
  tentar(() => sessionStorage.removeItem(VOLTA));
}

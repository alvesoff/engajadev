// O que este navegador lembra da sessão, para ela poder acabar sem susto (só no modo api):
// - qual conta está conectada (localStorage: só o número dela). O cookie da sessão não é visível para a página; sem isto não
//   daria para dizer "sua sessão terminou" a quem volta dias depois, nem para saber, ao Voltar, que a pessoa já saiu;
// - onde a pessoa estava e o que escrevia quando a sessão venceu (sessionStorage: some com a aba). Só volta para a mesma conta;
// - a tela do link que alguém sem conta abriu (sessionStorage também), para ir a ela depois de entrar ou criar a conta;
// - os rascunhos: o que a pessoa escreveu e ainda não enviou (sessionStorage também). Somem no envio e quando ela sai da conta.
import { useEffect, useRef, useState } from 'react';
import { matchPath } from 'react-router-dom';
import { API } from './fonte.js';
import { COM_CONTA } from './rotas-telas.js';

const CONTA = 'engajadev:conta';
const VOLTA = 'engajadev:volta';
const PEDIDA = 'engajadev:pedida';
const RASCUNHOS = 'engajadev:rascunhos';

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
  if (!lerRascunhos(id)) apagarRascunhos(); // os de outra conta não ficam no navegador
};
export const esquecerConta = () => {
  apagarRascunhos();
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
    if (!conta || !lerRascunhos(conta)) apagarRascunhos();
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

// Rascunhos: { chave: texto } da conta desta página. A cópia no navegador é o que sobrevive a recarregar.
let rascunhos = {};
const lerRascunhos = (id) => {
  const r = tentar(() => JSON.parse(sessionStorage.getItem(RASCUNHOS)));
  return r && r.id === String(id) ? r.textos : null;
};
export function apagarRascunhos() {
  rascunhos = {};
  tentar(() => sessionStorage.removeItem(RASCUNHOS));
}
function gravarRascunhos() {
  if (!Object.keys(rascunhos).length) tentar(() => sessionStorage.removeItem(RASCUNHOS));
  // sem saber de quem é (ou se a conta já saiu em outra aba), fica só na memória desta página
  else if (lembrada && !saiuEmOutraAba()) tentar(() => sessionStorage.setItem(RASCUNHOS, JSON.stringify({ id: lembrada, textos: rascunhos })));
}
/** O texto foi enviado: deixa de ser rascunho, mesmo que a pessoa já esteja em outra tela. */
export function esquecerRascunho(...chaves) {
  if (!chaves.some((c) => c in rascunhos)) return;
  for (const c of chaves) delete rascunhos[c];
  gravarRascunhos();
}

/**
 * useState de um texto que a pessoa escreve: se a sessão vence, ele volta depois de entrar de novo. chave null = não guarda.
 * fica: guarda também enquanto ela escreve, até o envio ou até sair da conta (voltar, trocar de tela, recarregar). Nunca em senha.
 */
export function useRascunho(chave, inicial = '', { fica = false } = {}) {
  const [valor, setValor] = useState(() => recuperados[chave] ?? (fica ? rascunhos[chave] : undefined) ?? inicial);
  const campo = useRef({});
  const doInicio = useRef(inicial);
  const guardada = useRef(null);
  useEffect(() => {
    delete recuperados[chave]; // já está na tela: não volta de novo numa próxima visita
  }, [chave]);
  useEffect(() => {
    const eu = campo.current;
    if (API && chave && valor !== doInicio.current) abertos.set(eu, { chave, valor });
    return () => abertos.delete(eu);
  }, [chave, valor]);
  useEffect(() => {
    if (!API || !fica) return;
    if (chave && valor !== inicial) {
      guardada.current = chave;
      if (rascunhos[chave] === valor) return;
      rascunhos[chave] = valor;
      gravarRascunhos();
    } else esquecerRascunho(chave || guardada.current); // apagado, igual ao que já está salvo ou enviado
  }, [chave, valor, inicial, fica]);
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
  if (rota.split(/[?#]/)[0] === '/cadastro') rota = '/postar'; // o primeiro post do Cadastro: a conta já existe, e o texto está no Postar
  if (!Object.keys(textos).length && Object.keys(lerVolta(id)?.textos || {}).length) return;
  tentar(() => sessionStorage.setItem(VOLTA, JSON.stringify({ id: String(id), rota, textos })));
}

// Só telas do próprio site que pedem conta: qualquer outro endereço guardado é ignorado.
const soDaqui = (rota) => (typeof rota === 'string' && COM_CONTA.some((r) => matchPath(r, rota.split(/[?#]/)[0])) ? rota : null);

/** A tela em que esta conta estava, ou null. */
export const rotaDeVolta = (id) => soDaqui(lerVolta(id)?.rota);

let pedida = null; // para o navegador que bloqueia o armazenamento: vale até recarregar
/** O link que alguém sem sessão abriu (o post que mandaram): depois de entrar ou criar a conta, a pessoa vai para ele. */
export function guardarPedida(rota) {
  pedida = rota;
  tentar(() => sessionStorage.setItem(PEDIDA, rota));
}
export const telaPedida = () => soDaqui(tentar(() => sessionStorage.getItem(PEDIDA)) ?? pedida);
export function esquecerPedida() {
  pedida = null;
  tentar(() => sessionStorage.removeItem(PEDIDA));
}

/** A conta entrou: os textos dela ficam prontos para os campos, e o que era de outra conta é apagado. */
export function recuperarTextos(id) {
  recuperados = lerVolta(id)?.textos || {};
  rascunhos = lerRascunhos(id) || {};
  tentar(() => sessionStorage.removeItem(VOLTA));
}

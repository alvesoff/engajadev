// A prévia do link enquanto a pessoa escreve o post (Postar): uma busca por link, com uma pequena espera em quem digita. A resposta de um link
// que já não está no campo é ignorada, e a tela nunca espera mais que PRAZO: sem prévia, a pessoa escreve o título.
import { useEffect, useRef, useState } from 'react';
import { API, servidor } from './fonte.js';

const DIGITANDO = 800; // ms sem mexer no campo; link colado busca na hora
const PRAZO = 4000;
const EXEMPLO = { titulo: 'Filas no Node sem dor de cabeça', descricao: 'BullMQ, tentativas com espera crescente e o que monitorar em produção.' };

const buscar = (link) => (API ? servidor.previaDoLink(link) : new Promise((ok) => setTimeout(() => ok(EXEMPLO), 700)));

/**
 * link: o que está no campo, ou null quando não há o que buscar. rede: o id da rede dele. digitando: ref, true se a pessoa escreve letra a letra.
 * aoChegar(link, dados, fase): uma vez por link, com a fase final; depois de recomecar(), o mesmo link conta como novo. Devolve { fase, dados, recomecar }:
 * 'buscando', 'pronta' (veio o título), 'sem' (a rede não informa) ou 'falhou' (não deu, ou demorou).
 */
export function usePreviaDoLink(link, rede, { digitando, aoChegar }) {
  const [busca, setBusca] = useState({ link: API ? null : link, fase: 'pronta', dados: null });
  const achadas = useRef(new Map()); // link -> o que veio: voltar a um link não pergunta de novo
  const receber = useRef(aoChegar);
  useEffect(() => {
    receber.current = aoChegar;
  });
  const temBusca = !API || servidor.temPrevia(rede);
  const resolvida = busca.link === link;
  useEffect(() => {
    if (!link || resolvida) return undefined;
    const chegou = (fase, dados = null) => {
      if (fase !== 'falhou') achadas.current.set(link, { fase, dados });
      setBusca({ link, fase, dados });
      receber.current(link, dados, fase);
    };
    const achada = temBusca ? achadas.current.get(link) : { fase: 'sem' };
    if (achada) return void chegou(achada.fase, achada.dados);
    let prazo;
    let vale = true;
    const acabar = (fase, dados) => {
      if (!vale) return;
      vale = false;
      clearTimeout(prazo);
      chegou(fase, dados);
    };
    const espera = setTimeout(() => {
      prazo = setTimeout(acabar, PRAZO, 'falhou');
      buscar(link).then((dados) => acabar(dados ? (dados.titulo ? 'pronta' : 'sem') : 'falhou', dados), () => acabar('falhou'));
    }, digitando.current ? DIGITANDO : 0);
    return () => {
      vale = false;
      clearTimeout(espera);
      clearTimeout(prazo);
    };
  }, [link, resolvida, temBusca, digitando]);
  const recomecar = () => setBusca({ link: null, fase: 'pronta', dados: null });
  if (!link || resolvida) return { ...busca, recomecar };
  return { fase: temBusca ? 'buscando' : 'sem', dados: null, recomecar };
}

// O que a rede mandou, no tamanho que o campo aceita, sem partir um emoji.
const caber = (texto, max) => (!texto || texto.length <= max ? texto || '' : `${texto.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…`);

/**
 * Os textos do post com a prévia de um link novo. Só troca o campo vazio ou que ainda está como a prévia do link anterior deixou.
 * veio: o que a última prévia trouxe, { link, titulo, resumo }. Devolve { titulo, resumo, veio }.
 */
export function juntarPrevia({ titulo, resumo, veio }, link, dados, limites) {
  // este link já preencheu uma vez: o que a pessoa apagou continua apagado
  if (veio.link === link && (veio.titulo || veio.resumo)) return { titulo, resumo, veio };
  const novo = { link, titulo: caber(dados?.titulo, limites.tituloMax), resumo: caber(dados?.descricao, limites.descricaoMax) };
  const trocar = (campo, atual) => (!atual || atual === veio[campo] ? novo[campo] : atual);
  return { titulo: trocar('titulo', titulo), resumo: trocar('resumo', resumo), veio: novo };
}

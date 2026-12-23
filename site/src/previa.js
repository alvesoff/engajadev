// Busca da prévia do link enquanto a pessoa posta (POST /api/previa no modo api; no modo exemplo, uma resposta simulada).
// É só uma ajuda: se falhar ou demorar, ninguém vê erro, e a pessoa escreve o título como sempre.
import { useEffect, useRef, useState } from 'react';
import { API, servidor } from './fonte.js';
import { POSTS } from './dados.js';
import { esperaRede } from './estado.jsx';

// LinkedIn e Instagram não entregam nada pelo link: nem vale a espera. O X entrega o texto do post, que só serve para o cartão.
const SEM_BUSCA = ['linkedin', 'instagram'];
export const entregaTitulo = (rede) => !!rede && ![...SEM_BUSCA, 'x'].includes(rede.id);

const ESPERA_DIGITAR = 400; // digitando o endereço letra a letra, só busca quando a pessoa para
const ESPERA_MAX = 6000; // o servidor responde em até 5 s
const PARADA = { buscando: false, previa: null };
const daquiA = (ms, valor) => new Promise((ok) => setTimeout(ok, ms, valor));

const simular = API ? null : async (link) => {
  await (esperaRede('previa') || daquiA(700));
  const post = POSTS.find((p) => link.includes(p.url));
  return post ? post.previa : { titulo: 'Filas no Node sem dor de cabeça', descricao: 'BullMQ, tentativas com espera crescente e o que monitorar em produção.', imagem: null, site: 'DEV Community' };
};

// aoChegar(previa, rede) só é chamado com a resposta do último link: trocar o link, parar ou sair da tela descarta a que estava a caminho.
export function useBuscaPrevia(aoChegar) {
  const [busca, setBusca] = useState(PARADA);
  const atual = useRef(null);
  const descartar = () => {
    clearTimeout(atual.current?.relogio);
    atual.current?.controle.abort();
    atual.current = null;
  };
  useEffect(() => descartar, []);
  const buscar = (link, rede) => {
    descartar();
    if (!rede || SEM_BUSCA.includes(rede.id)) return setBusca(PARADA);
    const esta = { controle: new AbortController() };
    atual.current = esta;
    setBusca({ buscando: true, previa: null });
    esta.relogio = setTimeout(async () => {
      const pedido = API ? servidor.buscarPrevia(link, esta.controle.signal) : simular(link);
      const previa = await Promise.race([pedido, daquiA(ESPERA_MAX, null)]).catch(() => null);
      if (atual.current !== esta) return;
      descartar();
      setBusca({ buscando: false, previa });
      if (previa) aoChegar(previa, rede);
    }, ESPERA_DIGITAR);
  };
  const parar = () => {
    descartar();
    setBusca((b) => ({ ...b, buscando: false }));
  };
  return { ...busca, buscar, parar };
}

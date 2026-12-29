// Comentários de um post em páginas, do mais novo para o mais antigo. Modo api: servidor.carregarComentarios (GET
// /api/posts/:id/comentarios). Modo exemplo: as páginas saem de COMENTARIOS, com o mesmo formato e uma espera curta.
// proximo é o cursor que a página trouxe: volta em "antes" para pedir a seguinte. undefined = a primeira ainda não chegou; null = acabou.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { COMENTARIOS, EU, pessoa, REGRAS } from './dados.js';
import { esperaRede, useEstado } from './estado.jsx';
import { API, servidor } from './fonte.js';

const ESPERA_EXEMPLO = 450;
const POR_PAGINA = API ? 20 : 5; // na API, o mesmo limite que fonte-api.js pede; no exemplo, menos, para as páginas aparecerem

function paginaDeExemplo(id, antes) {
  const todos = COMENTARIOS[id] || [];
  // como no servidor, o cursor vale mesmo se aquele comentário já foi apagado
  const ordem = (c) => Number(c.split('-').at(-1));
  const depois = antes ? todos.findIndex((c) => ordem(c.id) > ordem(antes)) : 0;
  const inicio = depois < 0 ? todos.length : depois;
  const comentarios = todos.slice(inicio, inicio + POR_PAGINA);
  return { comentarios, proximo: inicio + POR_PAGINA < todos.length ? comentarios.at(-1).id : null };
}
const pedirPagina = (id, antes) =>
  API
    ? servidor.carregarComentarios(id, antes)
    : (esperaRede(`comentarios:${id}`) || new Promise((ok) => setTimeout(ok, ESPERA_EXEMPLO))).then(() => paginaDeExemplo(id, antes));

// pontuou: no modo exemplo, os comentários que já vêm com o post seguem a regra do tamanho mínimo.
const rendeu = (c) => c.pontuou ?? (!API && c.autor === 'eu' && c.texto.length >= REGRAS.limites.comentarioMinCaracteres);
const comPessoa = (c) => ({ ...c, pontuou: rendeu(c), p: c.autor === 'eu' ? { ...EU, eu: true } : pessoa(c.autor) });

// A tela monta de novo (key) a cada post. fase: 'pronto' | 'carregando' | 'erro', da primeira página ou da seguinte.
// No modo exemplo a primeira página já vem com o post; ?comentarios=carregando|erro mostra os estados dela.
export function useComentarios(post, vazio) {
  const { totais, acertarComentarios, comentarioSaiu, apagouPontuado } = useEstado();
  const [params] = useSearchParams();
  const [inicio] = useState(() => {
    if (vazio) return { comentarios: [], proximo: null, fase: 'pronto' };
    const forcada = !API && params.get('comentarios');
    if (API || forcada) return { comentarios: [], fase: forcada || 'carregando' };
    return { ...paginaDeExemplo(post.id), fase: 'pronto' };
  });
  const [lista, setLista] = useState(() => inicio.comentarios.map(comPessoa));
  const [proximo, setProximo] = useState(inicio.proximo);
  const [fase, setFase] = useState(inicio.fase);
  const [falha, setFalha] = useState(null);
  const vivo = useRef(true);
  const pedindo = useRef(false);
  const publicados = useRef(0);
  const mudancas = useRef(0); // publicou ou apagou: conta para saber se o total de uma página ainda vale
  const apagados = useRef(new Set());

  // Pede a página depois do cursor. aoChegar(primeiro) recebe o id do primeiro comentário que entrou na lista.
  const pedir = useCallback(
    (antes, aoChegar) => {
      if (pedindo.current) return;
      pedindo.current = true;
      setFase('carregando');
      const mudancasAntes = mudancas.current;
      pedirPagina(post.id, antes)
        .then(
          (r) => {
            if (!vivo.current) return;
            // o comentário publicado durante o pedido pode já vir na página: entra uma vez só; o apagado não volta
            setLista((l) => [...l, ...r.comentarios.filter((c) => !apagados.current.has(c.id) && !l.some((x) => x.id === c.id)).map(comPessoa)]);
            setProximo(r.proximo);
            setFase('pronto');
            // publicou ou apagou no meio do pedido: não dá para saber se o total já conta isso; vale o da tela
            if (r.total !== undefined && mudancas.current === mudancasAntes) acertarComentarios(post.id, r.total);
            aoChegar?.(r.comentarios[0]?.id);
          },
          (e) => {
            if (!vivo.current) return;
            setFalha(e);
            setFase('erro');
          },
        )
        .finally(() => {
          pedindo.current = false;
        });
    },
    [post.id, acertarComentarios],
  );
  useEffect(() => {
    vivo.current = true;
    if (API && !vazio) pedir();
    return () => {
      vivo.current = false;
    };
  }, [pedir, vazio]);

  // resposta = o comentário gravado, no modo api
  const publicar = (texto, pts, resposta) => {
    publicados.current += 1;
    mudancas.current += 1;
    const novo = comPessoa({ id: resposta ? String(resposta.id) : `novo-${publicados.current}`, autor: 'eu', quando: 'agora', texto, pts, pontuou: resposta ? resposta.pontuou : pts > 0 });
    setLista((l) => [novo, ...l.filter((c) => c.id !== novo.id)]);
  };
  // Modo api: a contagem nova já veio com o post, menos quando o comentário tinha sido apagado antes em outro lugar.
  const retirar = (id, jaTinhaSaido) => {
    mudancas.current += 1;
    apagados.current.add(id);
    if (lista.some((c) => c.id === id && c.p.eu && (c.pontuou || c.pts > 0))) apagouPontuado(post.id);
    setLista((l) => l.filter((c) => c.id !== id));
    if (!API || jaTinhaSaido) comentarioSaiu(post.id, lista.some((c) => c.p.eu && c.id !== id));
  };
  const total = vazio ? lista.length : totais[post.id]?.comentarios ?? lista.length;
  return {
    lista,
    total,
    fase,
    falha,
    primeira: proximo === undefined, // a primeira página ainda não chegou
    temMais: !!proximo,
    esperados: Math.min(total, POR_PAGINA), // quantos balões o esqueleto desenha
    carregarMais: (aoChegar) => pedir(proximo, aoChegar),
    publicar,
    retirar,
  };
}

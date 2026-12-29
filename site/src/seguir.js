// Seguir pessoas: o botão muda na hora e volta atrás se o envio falhar. Seguir não dá ponto nenhum.
// Quem você segue (sigo) e os números (seguidores, seguindo) moram na própria pessoa (PESSOAS e EU, em dados.js): o botão do
// perfil, o da lista e os números leem do mesmo lugar. Modo api: servidor.seguir e servidor.carregarSeguir (fonte-api.js).
// Modo exemplo: quem segue quem sai de SEGUE, com as mesmas páginas da API e uma espera curta.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EU, PESSOAS, TEXTOS_LONGOS, mapa, pessoa } from './dados.js';
import { esperaRede, useEstado } from './estado.jsx';
import { API, servidor } from './fonte.js';

const ESPERA_EXEMPLO = 450;
const POR_PAGINA = 5; // no exemplo, menos que os 20 da API, para as páginas aparecerem

// Quem cada um segue, do mais novo para o mais antigo. Pedro ainda não segue ninguém nem tem seguidor.
const SEGUE = mapa(API ? {} : {
  anasouza: ['caiomendes', 'rafanunes', 'theolima', 'julianaprado'],
  biaramos: ['dudaalves', 'anasouza', 'caiomendes'],
  caiomendes: ['biaramos', 'anasouza', 'rafanunes'],
  dudaalves: ['biaramos', 'anasouza', 'liatorres', 'caiomendes'],
  theolima: ['biaramos', 'dudaalves', 'anasouza'],
  rafanunes: ['anasouza', 'biaramos'],
  liatorres: ['biaramos', 'rafanunes'],
  marcosvieira: ['biaramos', 'liatorres', 'dudaalves'],
  julianaprado: ['anasouza', 'biaramos', 'theolima'],
  pedrocosta: [],
});
const quemSegue = (usuario) => Object.keys(SEGUE).filter((u) => SEGUE[u].includes(usuario));
if (!API) {
  for (const p of [EU, ...Object.values(PESSOAS)]) {
    p.seguindo = SEGUE[p.usuario].length;
    p.seguidores = quemSegue(p.usuario).length;
    p.sigo = p === EU ? null : SEGUE[EU.usuario].includes(p.usuario);
  }
  if (TEXTOS_LONGOS) Object.assign(PESSOAS.biaramos, { seguidores: 1234567, seguindo: 123456 });
}

// ---------- O botão ----------

let versao = 0;
const ouvintes = new Set();
const mudou = () => {
  versao += 1;
  ouvintes.forEach((f) => f());
};
const ouvir = (f) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

const enviando = new Set(); // enquanto envia, a mesma pessoa não aceita outro toque

function marcar(p, sigo) {
  const n = sigo ? 1 : -1;
  p.sigo = sigo;
  p.seguidores = Math.max(0, (p.seguidores ?? 0) + n);
  if (EU.seguindo !== undefined) EU.seguindo = Math.max(0, EU.seguindo + n);
  if (!API) SEGUE[EU.usuario] = sigo ? [p.usuario, ...SEGUE[EU.usuario]] : SEGUE[EU.usuario].filter((u) => u !== p.usuario);
  mudou();
}

export function useSeguir() {
  const { avisar, fecharAviso } = useEstado();
  useSyncExternalStore(ouvir, () => versao);
  const seguir = useCallback(
    (usuario) => {
      const p = PESSOAS[usuario];
      if (!p || enviando.has(usuario)) return;
      const ja = p.sigo;
      const espera = API ? servidor.seguir(usuario, !ja) : esperaRede(`seguir:${usuario}`);
      if (espera) enviando.add(usuario);
      marcar(p, !ja);
      espera
        ?.then(
          (r) => {
            fecharAviso(`seguir:${usuario}`);
            if (!r) return;
            // o que vale é o que o servidor contou: outras pessoas podem ter seguido no meio
            Object.assign(p, { sigo: r.seguindo, ...r.numeros });
          },
          (e) => {
            marcar(p, ja);
            avisar(e?.status ? e.message : ja ? 'Não deu para deixar de seguir. Confira a conexão.' : 'Não deu para seguir. Confira a conexão.', null, {
              erro: true,
              sobre: `seguir:${usuario}`,
              // quem já tentou de novo pelo próprio botão não desfaz sem querer ao tocar aqui
              acao: { rotulo: 'Tentar de novo', descricao: `${ja ? 'Deixar de seguir' : 'Seguir'} ${p.nome}`, onClick: () => p.sigo === ja && seguir(usuario) },
            });
          },
        )
        .finally(() => {
          enviando.delete(usuario);
          mudou();
        });
    },
    [avisar, fecharAviso],
  );
  return { seguir, enviando };
}

// ---------- As listas ----------

function paginaDeExemplo(usuario, lista, antes) {
  const todas = lista === 'seguidores' ? quemSegue(usuario) : SEGUE[usuario];
  const inicio = antes ? todas.indexOf(antes) + 1 : 0;
  const pessoas = todas.slice(inicio, inicio + POR_PAGINA);
  return { pessoas, proximo: inicio + POR_PAGINA < todas.length ? pessoas.at(-1) : null };
}
const pedirPagina = (usuario, lista, antes) =>
  API
    ? servidor.carregarSeguir(usuario, lista, antes)
    : ((antes && esperaRede(`${lista}:${usuario}`)) || new Promise((ok) => setTimeout(ok, ESPERA_EXEMPLO))).then(() => paginaDeExemplo(usuario, lista, antes));

// lista: 'seguidores' (quem segue o dono do perfil) ou 'seguindo' (quem ele segue). A tela monta de novo (key) a cada lista.
// fase: 'carregando' | 'erro' | 'pronto', da primeira página ou da seguinte. No exemplo, ?lista=carregando|vazio|erro mostra os estados.
export function useListaSeguir(dono, lista) {
  useSyncExternalStore(ouvir, () => versao);
  const [params] = useSearchParams();
  const forcada = API ? null : params.get('lista');
  const [usuarios, setUsuarios] = useState([]);
  const [proximo, setProximo] = useState(forcada === 'vazio' ? null : undefined); // undefined = a primeira ainda não chegou; null = acabou
  const [fase, setFase] = useState(forcada === 'vazio' ? 'pronto' : forcada || 'carregando');
  const [falha, setFalha] = useState(null);
  const vivo = useRef(true);
  const pedindo = useRef(false);
  const pedir = useCallback(
    (antes) => {
      if (pedindo.current) return;
      pedindo.current = true;
      setFase('carregando');
      pedirPagina(dono.usuario, lista, antes)
        .then(
          (r) => {
            if (!vivo.current) return;
            // quem deixou de seguir e seguiu de novo volta ao topo no servidor: na página seguinte, ninguém repete
            setUsuarios((l) => [...l, ...r.pessoas.filter((u) => !l.includes(u))]);
            setProximo(r.proximo);
            setFase('pronto');
            mudou(); // a página traz o total e quem você segue: o perfil atrás mostra o mesmo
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
    [dono.usuario, lista],
  );
  useEffect(() => {
    vivo.current = true;
    if (!forcada) pedir();
    return () => {
      vivo.current = false;
    };
  }, [pedir, forcada]);

  // Nos seguidores de outra pessoa, você entra (em primeiro) ou sai na hora em que segue ou deixa de seguir.
  const comVoce = lista === 'seguidores' && !dono.eu && !forcada ? [...(dono.sigo ? [EU.usuario] : []), ...usuarios.filter((u) => u !== EU.usuario)] : usuarios;
  return {
    pessoas: comVoce.map(pessoa).filter(Boolean),
    fase,
    falha,
    primeira: proximo === undefined,
    temMais: !!proximo,
    carregarMais: () => pedir(proximo),
  };
}

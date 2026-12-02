// Estado local do site de demonstração: saldo, curtidas, limites e avisos (toast).
import { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EU, POSTS } from './dados.js';

const Contexto = createContext(null);

export function ProvedorEstado({ children }) {
  const [saldo, setSaldo] = useState(EU.saldo);
  // Saldo = total para gastar. Semana e hoje = pontos ganhos no período (o placar usa a semana).
  const [semana, setSemana] = useState(EU.semana);
  const [hoje, setHoje] = useState(EU.hoje);
  const ganhou = useCallback((pts) => {
    setSaldo((s) => s + pts);
    setSemana((s) => s + pts);
    setHoje((s) => s + pts);
  }, []);
  const [curtidos, setCurtidos] = useState(() => new Set(['atalhos-vscode']));
  const [totais, setTotais] = useState(() => Object.fromEntries(POSTS.map((p) => [p.id, { curtidas: p.curtidas, comentarios: p.comentarios }])));
  const [limites, setLimites] = useState(EU.limites);
  const [avisos, setAvisos] = useState([]);
  const seq = useRef(0);

  const avisar = useCallback((texto, pts) => {
    seq.current += 1;
    const id = seq.current;
    setAvisos((a) => [...a, { id, texto, pts }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3200);
  }, []);

  const curtir = useCallback(
    (id) => {
      const ja = curtidos.has(id);
      if (!ja && limites.curtidas >= limites.curtidasMax) {
        avisar('Você chegou ao limite de curtidas de hoje. Volta à meia-noite.');
        return;
      }
      setCurtidos((s) => {
        const n = new Set(s);
        if (ja) n.delete(id);
        else n.add(id);
        return n;
      });
      setTotais((t) => ({ ...t, [id]: { ...t[id], curtidas: t[id].curtidas + (ja ? -1 : 1) } }));
      ganhou(ja ? -1 : 1);
      setLimites((l) => ({ ...l, curtidas: l.curtidas + (ja ? -1 : 1) }));
      if (!ja) avisar('Curtida registrada', 1);
    },
    [curtidos, limites, avisar, ganhou],
  );

  const comentar = useCallback(
    (id) => {
      if (limites.comentarios >= limites.comentariosMax) {
        avisar('Você chegou ao limite de comentários de hoje.');
        return false;
      }
      setTotais((t) => ({ ...t, [id]: { curtidas: t[id]?.curtidas || 0, comentarios: (t[id]?.comentarios || 0) + 1 } }));
      ganhou(3);
      setLimites((l) => ({ ...l, comentarios: l.comentarios + 1 }));
      avisar('Comentário publicado', 3);
      return true;
    },
    [limites, avisar, ganhou],
  );

  const gastar = useCallback((pts) => setSaldo((s) => s - pts), []);
  const ganhar = ganhou;
  const postar = useCallback(() => {
    setLimites((l) => ({ ...l, posts: l.posts + 1 }));
    ganhou(10);
  }, [ganhou]);

  const valor = useMemo(
    () => ({ saldo, semana, hoje, curtidos, totais, limites, avisos, avisar, curtir, comentar, gastar, ganhar, postar }),
    [saldo, semana, hoje, curtidos, totais, limites, avisos, avisar, curtir, comentar, gastar, ganhar, postar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useEstado = () => useContext(Contexto);

// Estado de cada tela: carrega por um instante e aceita ?estado=carregando|vazio|erro para mostrar os estados.
export function useEstadoTela(espera = 450) {
  const [params] = useSearchParams();
  const forcado = params.get('estado');
  const [fase, setFase] = useState(forcado || 'carregando');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (forcado) {
      setFase(forcado);
      return undefined;
    }
    setFase('carregando');
    const t = setTimeout(() => setFase('pronto'), espera);
    return () => clearTimeout(t);
  }, [forcado, espera, tentativa]);
  const tentar = useCallback(() => {
    setTentativa((n) => n + 1);
    setFase('carregando');
    setTimeout(() => setFase('pronto'), espera);
  }, [espera]);
  return { fase, tentar };
}

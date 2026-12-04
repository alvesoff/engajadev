// Estado local do site de demonstração: saldo, curtidas, limites e avisos (toast).
import { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { EU, POSTS, NOTIFICACOES, REGRAS } from './dados.js';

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
  // as curtidas do extrato (hoje e ontem): o coração já vem marcado nesses posts
  const [curtidos, setCurtidos] = useState(() => new Set(['atalhos-vscode', 'sql-dashboards', 'open-source-sem-medo']));
  const [totais, setTotais] = useState(() => Object.fromEntries(POSTS.map((p) => [p.id, { curtidas: p.curtidas, comentarios: p.comentarios }])));
  const [limites, setLimites] = useState(EU.limites);
  // Posts da conta (todos os dias): decide se o bônus do 1º post ainda vale.
  const [postsConta, setPostsConta] = useState(EU.posts);
  const [avisos, setAvisos] = useState([]);
  const seq = useRef(0);

  // Aviso (toast): NO MÁXIMO 1 por vez. Um aviso novo troca o anterior; nunca empilha.
  const timer = useRef(null);
  const avisar = useCallback((texto, pts) => {
    seq.current += 1;
    const id = seq.current;
    setAvisos([{ id, texto, pts }]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAvisos([]), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Notificações do sino.
  const [notificacoes, setNotificacoes] = useState(NOTIFICACOES);
  const naoLidas = notificacoes.filter((n) => !n.lida).length;
  const marcarLida = useCallback((id) => setNotificacoes((l) => l.map((n) => (n.id === id ? { ...n, lida: true } : n))), []);
  const marcarTodas = useCallback(() => setNotificacoes((l) => l.map((n) => ({ ...n, lida: true }))), []);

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
      ganhou((ja ? -1 : 1) * REGRAS.pontos.curtir);
      setLimites((l) => ({ ...l, curtidas: l.curtidas + (ja ? -1 : 1) }));
      if (!ja) avisar('Curtida registrada', REGRAS.pontos.curtir);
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
      ganhou(REGRAS.pontos.comentar);
      setLimites((l) => ({ ...l, comentarios: l.comentarios + 1 }));
      avisar('Comentário publicado', REGRAS.pontos.comentar);
      return true;
    },
    [limites, avisar, ganhou],
  );

  const gastar = useCallback((pts) => setSaldo((s) => s - pts), []);
  const ganhar = ganhou;
  // primeiroDaConta: o bônus do 1º post entra uma vez só (Cadastro, etapa 3).
  const postar = useCallback((primeiroDaConta = false) => {
    setLimites((l) => ({ ...l, posts: l.posts + 1 }));
    setPostsConta((n) => n + 1);
    // post entra no saldo e no hoje, mas não no placar Engajador (que conta só curtidas e comentários)
    const pts = REGRAS.pontos.postar + (primeiroDaConta ? REGRAS.pontos.primeiroPost : 0);
    setSaldo((s) => s + pts);
    setHoje((s) => s + pts);
  }, []);

  const valor = useMemo(
    () => ({ notificacoes, naoLidas, marcarLida, marcarTodas, saldo, semana, hoje, curtidos, totais, limites, postsConta, avisos, avisar, curtir, comentar, gastar, ganhar, postar }),
    [notificacoes, naoLidas, marcarLida, marcarTodas, saldo, semana, hoje, curtidos, totais, limites, postsConta, avisos, avisar, curtir, comentar, gastar, ganhar, postar],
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

// Números da conta como a tela deve mostrar. A Carteira vazia (?estado=vazio, extrato sem nada) é a conta
// que nunca ganhou ponto: saldo 0, +0 hoje e limites em 0, também no saldo do topo.
export function useNumerosConta() {
  const { saldo, hoje, limites } = useEstado();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  if (pathname.startsWith('/carteira') && params.get('estado') === 'vazio') {
    return { saldo: 0, hoje: 0, limites: { ...limites, curtidas: 0, comentarios: 0, posts: 0 } };
  }
  return { saldo, hoje, limites };
}

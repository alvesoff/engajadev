// Estado local do site de demonstração: saldo, curtidas, limites e avisos (toast).
import { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { EU, POSTS, NOTIFICACOES, REGRAS } from './dados.js';

const Contexto = createContext(null);

// Rede simulada, para ver os estados de envio no site de demonstração:
// ?rede=lenta = cada envio demora REDE_LENTA ms (e diz que está demorando depois de DEMORA ms);
// ?rede=falha = o 1º envio de cada ação falha e o 2º ("Tentar de novo") passa. Sem o parâmetro, tudo é na hora.
export const REDE_LENTA = 4000;
export const REDE_NORMAL = 900;
export const DEMORA = 1500;
const jaFalhou = new Set();
export const modoRede = () => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('rede'));
// null = sem espera (aplica na hora); senão uma promessa que resolve (enviou) ou rejeita (falhou)
export function esperaRede(chave) {
  const modo = modoRede();
  if (modo !== 'lenta' && modo !== 'falha') return null;
  return new Promise((ok, falha) =>
    setTimeout(() => {
      if (modo === 'falha' && !jaFalhou.has(chave)) {
        jaFalhou.add(chave);
        falha(new Error('sem conexão'));
      } else ok();
    }, modo === 'lenta' ? REDE_LENTA : REDE_NORMAL),
  );
}

// Envio de um formulário (comentar, publicar, resgatar): 'parado' | 'enviando' | 'falhou'; demorou = passou de DEMORA ms.
// O que a pessoa digitou fica no formulário até o envio dar certo.
export function useEnvio() {
  const [fase, setFase] = useState('parado');
  const [demorou, setDemorou] = useState(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const enviar = useCallback((chave, aplicar, espera = esperaRede(chave)) => {
    if (!espera) {
      setFase('parado');
      aplicar();
      return;
    }
    setFase('enviando');
    setDemorou(false);
    const t = setTimeout(() => vivo.current && setDemorou(true), DEMORA);
    espera.then(
      () => {
        clearTimeout(t);
        if (!vivo.current) return;
        setFase('parado');
        setDemorou(false);
        aplicar();
      },
      () => {
        clearTimeout(t);
        if (!vivo.current) return;
        setFase('falhou');
        setDemorou(false);
      },
    );
  }, []);
  const limpar = useCallback(() => {
    setFase('parado');
    setDemorou(false);
  }, []);
  return { enviando: fase === 'enviando', falhou: fase === 'falhou', demorou, enviar, limpar };
}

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
  // extra.erro = aviso de falha; extra.acao = { rotulo, onClick } ("Tentar de novo"): fica mais tempo na tela para dar tempo de tocar.
  const avisar = useCallback((texto, pts, extra = {}) => {
    seq.current += 1;
    const id = seq.current;
    setAvisos([{ id, texto, pts, ...extra }]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAvisos([]), extra.acao ? 8000 : 3200);
  }, []);
  const fecharAviso = useCallback(() => {
    clearTimeout(timer.current);
    setAvisos([]);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Notificações do sino.
  const [notificacoes, setNotificacoes] = useState(NOTIFICACOES);
  const naoLidas = notificacoes.filter((n) => !n.lida).length;
  const marcarLida = useCallback((id) => setNotificacoes((l) => l.map((n) => (n.id === id ? { ...n, lida: true } : n))), []);
  const marcarTodas = useCallback(() => setNotificacoes((l) => l.map((n) => ({ ...n, lida: true }))), []);

  // marcar = true curte, false descurte (também desfaz uma curtida que não chegou ao servidor)
  const aplicarCurtida = useCallback(
    (id, marcar) => {
      const d = marcar ? 1 : -1;
      setCurtidos((s) => {
        const n = new Set(s);
        if (marcar) n.add(id);
        else n.delete(id);
        return n;
      });
      setTotais((t) => ({ ...t, [id]: { ...t[id], curtidas: t[id].curtidas + d } }));
      ganhou(d * REGRAS.pontos.curtir);
      setLimites((l) => ({ ...l, curtidas: l.curtidas + d }));
    },
    [ganhou],
  );
  // Curtida otimista: o coração muda na hora; se o envio falha, volta como estava e o aviso oferece "Tentar de novo".
  // Enquanto envia, o mesmo coração não aceita outro toque (pendentes).
  const [pendentes, setPendentes] = useState(() => new Set());
  const curtirAtual = useRef(null);
  const curtir = useCallback(
    (id) => {
      if (pendentes.has(id)) return;
      const ja = curtidos.has(id);
      if (!ja && limites.curtidas >= limites.curtidasMax) {
        avisar('Você chegou ao limite de curtidas de hoje. Volta à meia-noite.');
        return;
      }
      aplicarCurtida(id, !ja);
      const espera = esperaRede(`curtir:${id}`);
      if (!espera) {
        if (!ja) avisar('Curtida registrada', REGRAS.pontos.curtir);
        return;
      }
      setPendentes((s) => new Set(s).add(id));
      espera
        .then(
          () => {
            if (!ja) avisar('Curtida registrada', REGRAS.pontos.curtir);
          },
          () => {
            aplicarCurtida(id, ja);
            const titulo = POSTS.find((p) => p.id === id)?.titulo;
            avisar(ja ? 'Não deu para tirar a curtida. Confira a conexão.' : 'Não deu para curtir. Confira a conexão.', null, {
              erro: true,
              acao: { rotulo: 'Tentar de novo', descricao: titulo ? `${ja ? 'Descurtir' : 'Curtir'} ${titulo}` : undefined, onClick: () => curtirAtual.current(id) },
            });
          },
        )
        .finally(() =>
          setPendentes((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          }),
        );
    },
    [pendentes, curtidos, limites, avisar, aplicarCurtida],
  );
  curtirAtual.current = curtir;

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
    () => ({ notificacoes, naoLidas, marcarLida, marcarTodas, saldo, semana, hoje, curtidos, pendentes, totais, limites, postsConta, avisos, avisar, fecharAviso, curtir, comentar, gastar, ganhar, postar }),
    [notificacoes, naoLidas, marcarLida, marcarTodas, saldo, semana, hoje, curtidos, pendentes, totais, limites, postsConta, avisos, avisar, fecharAviso, curtir, comentar, gastar, ganhar, postar],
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

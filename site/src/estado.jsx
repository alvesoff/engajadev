// Estado do site: saldo, curtidas, limites e avisos (toast).
// Modo exemplo: as regras do backend (REGRAS) são simuladas aqui, sem servidor. Modo api: cada ação vai ao backend
// (servidor, de fonte-api.js) e os números da conta voltam dele depois de cada ação.
import { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { EU, POSTS, NOTIFICACOES, REGRAS, EXTRATO, COMENTARIOS, plural } from './dados.js';
import { API, servidor } from './fonte.js';
import { MOTIVOS, avisoDeFalha } from './api.js';

const Contexto = createContext(null);

// Modo api: de quanto em quanto tempo, no mínimo, o sino confere as não lidas. Só ao trocar de tela ou voltar para a
// aba: nada roda em relógio, para uma aba esquecida não manter o servidor acordado.
const CONFERIR_SINO_MS = 5 * 60_000;

// Rede simulada, para ver os estados de envio no site de demonstração:
// ?rede=lenta = cada envio demora REDE_LENTA ms (e diz que está demorando depois de DEMORA ms);
// ?rede=falha = o 1º envio de cada ação falha e o 2º ("Tentar de novo") passa. Sem o parâmetro, tudo é na hora.
const REDE_LENTA = 4000;
export const REDE_NORMAL = 900;
const DEMORA = 1500;
const ESPERA_CONTA = 5000;
const MINUTO = 60000;
const diaDasRegras = (ms) => Math.floor((ms + REGRAS.periodo.fusoHorarioMinutos * MINUTO) / 864e5); // o dia vira na meia-noite do servidor
const jaFalhou = new Set();
const modoRede = () => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('rede'));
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
// O que a pessoa digitou fica no formulário até o envio dar certo. espera = promessa do envio (modo api: a chamada ao
// servidor); aplicar recebe o que ela devolveu. recusado = a mensagem do servidor quando ele recusou (ex.: link repetido);
// sem ela, a falha é de conexão. incerto = a conexão falhou e não deu para saber se o servidor fez (enviarConferindo, em api.js);
// causa = o erro que levou a conferir.
export function useEnvio() {
  const [fase, setFase] = useState('parado');
  const [erro, setErro] = useState(null);
  const [demorou, setDemorou] = useState(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const enviar = useCallback((chave, aplicar, espera = esperaRede(chave)) => {
    setErro(null);
    if (!espera) {
      setFase('parado');
      aplicar();
      return;
    }
    setFase('enviando');
    setDemorou(false);
    const t = setTimeout(() => vivo.current && setDemorou(true), DEMORA);
    espera.then(
      (valor) => {
        clearTimeout(t);
        if (!vivo.current) return;
        setFase('parado');
        setDemorou(false);
        aplicar(valor);
      },
      (e) => {
        clearTimeout(t);
        if (!vivo.current) return;
        setFase('falhou');
        setDemorou(false);
        setErro(e);
      },
    );
  }, []);
  const limpar = useCallback(() => {
    setFase('parado');
    setDemorou(false);
    setErro(null);
  }, []);
  return { enviando: fase === 'enviando', falhou: fase === 'falhou', recusado: erro?.status ? erro : null, incerto: !!erro?.incerto, causa: erro?.causa, demorou, enviar, limpar };
}

// Curtidas e comentários que já pontuaram antes (modo exemplo), tirados do extrato. O backend guarda isso por curtida;
// aqui basta saber em quais posts a curtida e o comentário já renderam ponto.
const itensExtrato = () => EXTRATO.flatMap((d, n) => d.itens.map((i) => ({ ...i, hoje: n === 0 })));

// pontosGerados (modo api) = quanto o post rendeu de verdade a quem engajou; undefined = o servidor ainda não disse.
// As listas não trazem os pontos: ficam os que a página do post já disse (antes), mesmo com a lista chegando depois dela.
const totaisDoPost = (p, antes) => ({ curtidas: p.curtidas, comentarios: p.comentarios, pontosGerados: p.pontosGerados ?? antes?.pontosGerados });

export function ProvedorEstado({ children }) {
  const [saldo, setSaldo] = useState(EU.saldo); // null (modo api) = o servidor ainda não disse: a tela mostra "—", nunca 0
  // Saldo = total para gastar. Semana e hoje = pontos ganhos no período (o placar usa a semana).
  const [semana, setSemana] = useState(EU.semana);
  const [hoje, setHoje] = useState(EU.hoje);
  // limites = { engajador, engajadorMax, criador, criadorMax, posts, postsMax }: pontos de hoje por papel (com o teto
  // diário de cada um) e posts publicados hoje.
  const [limites, setLimites] = useState(EU.limites);
  // pts > 0 = pontos que a pessoa ganhou curtindo ou comentando (papel engajador); pts < 0 = pontos devolvidos
  // (descurtir); hojeTambem = false quando a curtida devolvida era de outro dia.
  const ganhou = useCallback((pts, hojeTambem = true) => {
    if (!pts) return;
    setSaldo((s) => s + pts);
    setSemana((s) => s + pts);
    if (hojeTambem) {
      setHoje((s) => s + pts);
      setLimites((l) => ({ ...l, engajador: l.engajador + pts }));
    }
  }, []);
  // Modo api: os números da conta são sempre os da última resposta do servidor, venha ela da abertura, de uma tela
  // (Carteira, Prêmios) ou de uma ação. versaoConta muda junto: os resgates e o extrato (dados.js) também são novos.
  const [versaoConta, setVersaoConta] = useState(0);
  // Devolve true quando os números chegaram (os resgates e o extrato vêm junto) e false se a conexão falhou.
  const sincronizar = useCallback(() => {
    if (!API) return Promise.resolve(true);
    return servidor.conta().then(
      () => true,
      () => false,
    );
  }, []);
  // Quem volta para a aba (ou para a internet) vê o saldo de agora: pontos chegam e resgates são cancelados com o site
  // aberto. Só nesses momentos, e nunca duas vezes em ESPERA_CONTA ms: não fica perguntando ao servidor.
  useEffect(() => {
    if (!API) return undefined;
    servidor.aoCarregarConta = (c) => {
      setSaldo(c.saldo);
      if (c.semana !== undefined) setSemana(c.semana);
      if (c.hoje !== undefined) setHoje(c.hoje);
      if (c.limites) setLimites((l) => ({ ...l, ...c.limites }));
      setVersaoConta((n) => n + 1);
    };
    const voltou = () => {
      if (document.visibilityState === 'hidden' || !EU.usuario || Date.now() - (servidor.contaPedidaEm || 0) < ESPERA_CONTA) return;
      sincronizar();
    };
    document.addEventListener('visibilitychange', voltou);
    window.addEventListener('focus', voltou);
    window.addEventListener('online', voltou);
    // Site aberto na virada do dia: os limites de hoje zeram. O relógio só olha a hora; o pedido sai uma vez, na virada
    // (e de novo de 5 em 5 minutos enquanto falhar).
    let pedido = 0;
    const relogio = setInterval(() => {
      const agora = Date.now();
      if (!EU.usuario || !servidor.contaDe || diaDasRegras(agora) === diaDasRegras(servidor.contaDe) || agora - pedido < 5 * MINUTO) return;
      pedido = agora;
      sincronizar();
    }, MINUTO);
    return () => {
      clearInterval(relogio);
      servidor.aoCarregarConta = null;
      document.removeEventListener('visibilitychange', voltou);
      window.removeEventListener('focus', voltou);
      window.removeEventListener('online', voltou);
    };
  }, [sincronizar]);
  // posts com o coração marcado (modo exemplo: as curtidas do extrato; modo api: o que o servidor diz)
  const [curtidos, setCurtidos] = useState(
    () => new Set(EU.curtidos || itensExtrato().filter((i) => i.tipo === 'curtida').map((i) => i.post)),
  );
  // Modo exemplo: curtida que já pontuou (curtir de novo depois de descurtir não pontua) e quanto ela deu.
  const pontosCurtida = useRef(null);
  if (!pontosCurtida.current) {
    pontosCurtida.current = new Map(itensExtrato().filter((i) => i.tipo === 'curtida').map((i) => [i.post, { pts: i.pts, hoje: i.hoje }]));
  }
  // Posts onde comentar não rende mais: no modo exemplo, os que já têm um comentário da pessoa que pontuou (só 1 pontua por post);
  // no modo api, os em que ela apagou um que pontuou (o resto vem do servidor, em pontosAoComentar).
  const comentouPontuando = useRef(null);
  if (!comentouPontuando.current) {
    comentouPontuando.current = new Set(API ? [] : [
      ...itensExtrato().filter((i) => i.tipo === 'comentario').map((i) => i.post),
      ...Object.keys(COMENTARIOS).filter((id) => COMENTARIOS[id].some((c) => c.autor === 'eu')),
    ]);
  }
  // Posts em que a pessoa já comentou, com ou sem ponto (a bolinha de cada post na fila do feed).
  const [comentados, setComentados] = useState(() => new Set(EU.comentados || comentouPontuando.current));
  const [totais, setTotais] = useState(() => Object.fromEntries(POSTS.map((p) => [p.id, totaisDoPost(p)])));
  const totaisDe = (t, id) => t[id] || { curtidas: 0, comentarios: 0 };
  // Modo api: quando uma tela recarrega posts do servidor (feed, detalhe, perfil), os números e o coração de cada um
  // passam a ser os dele.
  useEffect(() => {
    if (!API) return undefined;
    servidor.aoCarregarPosts = (lista) => {
      setTotais((t) => ({ ...t, ...Object.fromEntries(lista.map((p) => [p.id, totaisDoPost(p, t[p.id])])) }));
      setCurtidos((s) => {
        const n = new Set(s);
        for (const p of lista) if (p.curtiu) n.add(p.id);
        else n.delete(p.id);
        return n;
      });
      setComentados((s) => {
        const n = new Set(s);
        for (const p of lista) if (p.comentou) n.add(p.id);
        else n.delete(p.id);
        return n;
      });
    };
    return () => {
      servidor.aoCarregarPosts = null;
    };
  }, []);
  // Modo api: cada página de comentários traz o total do post.
  const acertarComentarios = useCallback((id, comentarios) => setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), comentarios } })), []);
  // Um comentário da pessoa saiu do post. outro = ela ainda tem outro comentário nele.
  const comentarioSaiu = useCallback((id, outro) => {
    setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), comentarios: Math.max(0, totaisDe(t, id).comentarios - 1) } }));
    if (!outro) {
      setComentados((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }, []);
  // Posts da conta (todos os dias).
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
    // com o foco no botão do aviso, ele espera: quem usa o teclado ainda está decidindo
    const sumir = () => {
      if (document.activeElement?.closest('.avisos')) timer.current = setTimeout(sumir, 1000);
      else setAvisos([]);
    };
    timer.current = setTimeout(sumir, extra.acao ? 8000 : 3200);
  }, []);
  // extra.sobre = de que envio é o aviso de falha. fecharAviso(sobre) tira só esse: o envio que falhou deu certo depois.
  const fecharAviso = useCallback((sobre) => {
    setAvisos((l) => (sobre && l[0]?.sobre !== sobre ? l : []));
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Modo api: avisos que nascem fora das telas (o Sair que não deu certo, em fonte-api.js).
  useEffect(() => {
    servidor.avisar = avisar;
    return () => {
      servidor.avisar = null;
    };
  }, [avisar]);

  // Novidades do coração (histórico). No modo api a contagem é do servidor; no exemplo, a dos avisos de exemplo não lidos.
  const [naoLidas, setNaoLidas] = useState(() => NOTIFICACOES.filter((n) => !n.lida).length);
  const conferidoEm = useRef(-Infinity);
  // Os pedidos são numerados na saída: a resposta que chega depois de uma mais nova é descartada. `marcado` = o último
  // pedido que já tinha saído quando uma marcação terminou: o que ele leu pode ser de antes dela.
  const pedidos = useRef({ saiu: 0, valeu: 0, marcado: 0 });
  const usarContagem = useCallback((pedido, total) => {
    if (pedido < pedidos.current.valeu || pedido <= pedidos.current.marcado) return;
    pedidos.current.valeu = pedido;
    setNaoLidas(total);
  }, []);
  // Abrir o histórico é ver as novidades: a bolinha apaga até a mais nova que veio; o que chegar depois acende de novo.
  const carregarHistorico = useCallback(async () => {
    if (!API) {
      setNaoLidas(0);
      return null;
    }
    const pedido = ++pedidos.current.saiu;
    const historico = await servidor.carregarHistorico();
    conferidoEm.current = Date.now();
    usarContagem(pedido, historico.naoLidas);
    if (historico.ate && historico.naoLidas) {
      const marcando = ++pedidos.current.saiu;
      servidor.marcarNotificacoesLidas(historico.ate).then(
        (sobraram) => {
          usarContagem(marcando, sobraram);
          pedidos.current.marcado = pedidos.current.saiu;
        },
        () => {}, // a bolinha continua acesa e a próxima abertura tenta de novo
      );
    }
    return historico;
  }, [usarContagem]);
  // Falhou: a bolinha fica como estava e a pessoa não é avisada, porque não foi ela que pediu.
  const conferirNaoLidas = useCallback(() => {
    if (!API || !EU.usuario || document.hidden || Date.now() - conferidoEm.current < CONFERIR_SINO_MS) return;
    conferidoEm.current = Date.now();
    const pedido = ++pedidos.current.saiu;
    servidor.contarNaoLidas().then((total) => usarContagem(pedido, total), () => {});
  }, [usarContagem]);

  // Quantos pontos uma ação de engajador rende agora (regras do backend: teto diário, 0 = sem teto; próprio post).
  const pontosEngajando = useCallback(
    (id, valor) => {
      const autor = POSTS.find((p) => p.id === id)?.autor;
      if (autor === 'eu' || autor === EU.usuario) return { pts: 0, motivo: 'proprio_post' };
      const pts = Math.max(0, Math.min(valor, limites.engajadorMax > 0 ? limites.engajadorMax - limites.engajador : Infinity));
      return { pts, motivo: pts < valor ? 'limite_diario_engajador' : undefined };
    },
    [limites],
  );
  // Quantos pontos a pessoa ainda ganha comentando neste post (pontuarComentario, em backend/src/pontos.js). 0 também quando não dá
  // para saber: a tela só promete pontos com certeza. lista = os comentários que estão na tela.
  const pontosAoComentar = useCallback(
    (post, lista) => {
      const { pts } = pontosEngajando(post.id, REGRAS.pontos.comentar);
      if (!pts || comentouPontuando.current.has(post.id)) return 0;
      if (!API) return pts;
      // o que o servidor disse do post; os limites de hoje podem ter andado depois disso, em outro post
      const doServidor = POSTS.find((p) => p.id === post.id)?.pontosAoComentar;
      if (doServidor !== undefined) return Math.min(pts, doServidor);
      // API anterior: o que dá para tirar do extrato
      const pontuaram = saldo === null ? null : servidor.comentariosPontuados(post);
      const naTela = lista.filter((c) => c.p.eu && (c.pontuou || c.pts > 0)).length;
      if (pontuaram === null || pontuaram > naTela) return 0; // pontuou e não está na tela: foi apagado, e apagar não abre vaga
      const max = REGRAS.limites.comentariosPontuadosPorPost;
      return max > 0 && naTela >= max ? 0 : pts;
    },
    [pontosEngajando, saldo],
  );
  const apagouPontuado = useCallback((id) => comentouPontuando.current.add(id), []);
  // Aviso do resultado de uma curtida ou comentário (os mesmos textos nos dois modos).
  const avisarPontos = useCallback(
    (feito, { pts, motivo }) => {
      if (pts > 0) avisar(feito, pts);
      else avisar(MOTIVOS[motivo] || feito);
    },
    [avisar],
  );

  // marcar = true curte, false descurte (também desfaz uma curtida que não chegou ao servidor)
  const marcarCoracao = useCallback((id, marcar) => {
    setCurtidos((s) => {
      const n = new Set(s);
      if (marcar) n.add(id);
      else n.delete(id);
      return n;
    });
    setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), curtidas: totaisDe(t, id).curtidas + (marcar ? 1 : -1) } }));
  }, []);
  // Curtida otimista: o coração muda na hora; se o envio falha, volta como estava e o aviso oferece "Tentar de novo".
  // Enquanto envia, o mesmo coração não aceita outro toque (pendentes).
  // Pontos (regras do backend): curtir pontua uma vez por post, até o teto diário; descurtir devolve o que a curtida deu;
  // curtir de novo depois não pontua.
  const [pendentes, setPendentes] = useState(() => new Set());
  const curtirAtual = useRef(null);
  const curtir = useCallback(
    (id) => {
      if (pendentes.has(id)) return;
      const ja = curtidos.has(id);
      marcarCoracao(id, !ja);
      const anterior = pontosCurtida.current.get(id);
      // modo exemplo: o resultado já é conhecido aqui
      const resultado = ja ? null : anterior ? { pts: 0, motivo: 'ja_pontuou' } : pontosEngajando(id, REGRAS.pontos.curtir);
      const aplicar = () => {
        if (API) return;
        if (ja) {
          if (anterior?.pts) ganhou(-anterior.pts, anterior.hoje);
          pontosCurtida.current.set(id, { pts: 0, hoje: true });
        } else {
          if (!anterior) pontosCurtida.current.set(id, { pts: resultado.pts, hoje: true });
          ganhou(resultado.pts);
          avisarPontos('Curtida registrada', resultado);
        }
      };
      const espera = API ? servidor.curtir(id, !ja) : esperaRede(`curtir:${id}`);
      if (!espera) {
        aplicar();
        return;
      }
      setPendentes((s) => new Set(s).add(id));
      espera
        .then(
          (r) => {
            fecharAviso(`curtir:${id}`);
            if (!API) return aplicar();
            setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), curtidas: r.curtidas, pontosGerados: r.pontosGerados } }));
            if (!ja) avisarPontos('Curtida registrada', r.pontos);
            sincronizar();
          },
          (e) => {
            marcarCoracao(id, ja);
            const titulo = POSTS.find((p) => p.id === id)?.titulo;
            const texto = avisoDeFalha(ja ? 'Não deu para tirar a curtida' : 'Não deu para curtir', e);
            avisar(texto, null, {
              erro: true,
              sobre: `curtir:${id}`,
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
    [pendentes, curtidos, marcarCoracao, pontosEngajando, ganhou, avisar, fecharAviso, avisarPontos, sincronizar],
  );
  curtirAtual.current = curtir;

  // Comentário publicado (o envio já deu certo). resposta = o que o servidor devolveu (modo api); sem ela, o modo
  // exemplo aplica as regras: pontua com REGRAS.limites.comentarioMinCaracteres+ caracteres, 1 comentário por post,
  // até o teto diário. ganho = os pontos que a pessoa ainda ganhava ali ao enviar (pontosAoComentar). Devolve os que o comentário rendeu.
  const comentar = useCallback(
    (id, texto, resposta, ganho) => {
      setComentados((s) => new Set(s).add(id));
      setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), comentarios: totaisDe(t, id).comentarios + (resposta?.jaContado ? 0 : 1) } }));
      let r;
      if (resposta) {
        r = { pts: resposta.pontos?.engajador || 0, motivo: resposta.pontos?.motivo };
        setTotais((t) => ({ ...t, [id]: { ...totaisDe(t, id), pontosGerados: resposta.pontosGerados } }));
        sincronizar();
      } else {
        r = pontosEngajando(id, REGRAS.pontos.comentar);
        if (r.motivo !== 'proprio_post') {
          if ((texto || '').trim().length < REGRAS.limites.comentarioMinCaracteres) r = { pts: 0, motivo: 'comentario_curto' };
          else if (comentouPontuando.current.has(id)) r = { pts: 0, motivo: 'limite_comentarios_post' };
        }
        if (r.pts > 0) comentouPontuando.current.add(id);
        ganhou(r.pts);
      }
      // "capriche mais no próximo" só para quem ainda pode ganhar ali; para os outros, o aviso só confirma o comentário
      if (r.motivo === 'comentario_curto' && !((resposta?.pontosAoComentar ?? ganho) > 0)) r = { pts: 0 };
      avisarPontos('Comentário publicado', r);
      return r.pts;
    },
    [pontosEngajando, ganhou, avisarPontos, sincronizar],
  );

  // Modo exemplo: o resgate sai do saldo aqui. No modo api, servidor.resgatar já trouxe o saldo novo.
  const gastar = useCallback((pts) => {
    if (!API) setSaldo((s) => s - pts);
  }, []);
  // Post publicado: conta no limite de posts do dia. Publicar rende REGRAS.pontos.publicarPost (0 no padrão do backend).
  const postar = useCallback(() => {
    setLimites((l) => ({ ...l, posts: l.posts + 1 }));
    setPostsConta((n) => n + 1);
    const pts = REGRAS.pontos.publicarPost;
    if (pts) {
      setSaldo((s) => s + pts);
      setHoje((s) => s + pts);
    }
    sincronizar();
  }, [sincronizar]);

  const valor = useMemo(
    () => ({ naoLidas, carregarHistorico, conferirNaoLidas, saldo, versaoConta, semana, hoje, curtidos, comentados, pendentes, totais, limites, postsConta, avisos, avisar, fecharAviso, curtir, comentar, pontosAoComentar, apagouPontuado, acertarComentarios, comentarioSaiu, gastar, postar, sincronizar }),
    [naoLidas, carregarHistorico, conferirNaoLidas, saldo, versaoConta, semana, hoje, curtidos, comentados, pendentes, totais, limites, postsConta, avisos, avisar, fecharAviso, curtir, comentar, pontosAoComentar, apagouPontuado, acertarComentarios, comentarioSaiu, gastar, postar, sincronizar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useEstado = () => useContext(Contexto);

// Estado de cada tela: carrega por um instante e aceita ?estado=carregando|vazio|erro para mostrar os estados.
// carregar (modo api) = função que busca no servidor o que a tela precisa; a tela fica em 'carregando' até ela
// terminar e vai para 'erro' se ela falhar; chave = o que muda o que carregar busca (o id do post, o @ do perfil).
// No modo exemplo, carregar é ignorado.
// jaTem = o dado já chegou antes da tela (placar da Login): começa em 'pronto', sem passar pelo carregando. Em lista, são as
// partes da abertura (servidor.abertura, em fonte-api.js) que a tela mostra: se vieram todas, ela não pede de novo. Vale só
// para a tela em que o site abriu, e uma vez: quem volta a ela depois busca de novo.
// No modo api, depois de uma falha a tela tenta de novo sozinha (ATRASOS_NOVA_TENTATIVA, no máximo 3 vezes, sem piscar o
// carregando) e tenta na hora quando o navegador avisa que a rede voltou. Acabadas as tentativas, só "Tentar de novo".
// reconectando = true enquanto ainda há tentativa sozinha por vir (a tela avisa). falha = o erro que veio, para a tela dizer o que
// houve. Só insiste sozinha quando insistir adianta: sem conexão, ou com o servidor fora do ar ou iniciando (502, 503, 504). Quando
// ele responde que são pedidos demais (429) ou que teve um problema (500), quem decide a hora de tentar é a pessoa.
// VITE_ESCALA_NOVA_TENTATIVA encurta as esperas nos testes (0.01 = 1/100); sem ela, valem os 2, 5 e 10 s.
const ESCALA_NOVA_TENTATIVA = Number(import.meta.env.VITE_ESCALA_NOVA_TENTATIVA) || 1;
const adiantaInsistir = (falha) => !falha?.status || [502, 503, 504].includes(falha.status);
const ATRASOS_NOVA_TENTATIVA = [2000, 5000, 10000].map((ms) => ms * ESCALA_NOVA_TENTATIVA);
export function useEstadoTela(espera = 450, carregar, chave, jaTem = false) {
  const [params] = useSearchParams();
  const forcado = params.get('estado');
  const { pathname } = useLocation();
  const [veio] = useState(() => (Array.isArray(jaTem) ? servidor.abertura?.caminho === pathname && jaTem.every((parte) => servidor.abertura.prontas.has(parte)) : jaTem));
  const [fase, setFase] = useState(forcado || (veio ? 'pronto' : 'carregando'));
  const pulaCarga = useRef(veio && { chave }); // só a primeira carga, e só a desta chave (no Perfil, a pessoa)
  const [falha, setFalha] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [sozinhas, setSozinhas] = useState(0); // novas tentativas sozinhas já feitas desde a última falha pedida pela pessoa
  const carregarAtual = useRef(carregar);
  carregarAtual.current = carregar;
  const geracao = useRef(0); // muda quando a tela recarrega ou sai: resposta de uma tentativa antiga é ignorada
  const tentarQuieta = useCallback(() => {
    const g = geracao.current;
    carregarAtual.current().then(
      () => g === geracao.current && setFase('pronto'),
      (e) => g === geracao.current && setFalha(e),
    );
  }, []);
  const automatica = API && !!carregar && !forcado && adiantaInsistir(falha);
  useEffect(() => {
    if (!automatica || fase !== 'erro') return undefined;
    window.addEventListener('online', tentarQuieta);
    let t;
    if (sozinhas < ATRASOS_NOVA_TENTATIVA.length) {
      t = setTimeout(() => {
        setSozinhas((n) => n + 1);
        tentarQuieta();
      }, ATRASOS_NOVA_TENTATIVA[sozinhas]);
    }
    return () => {
      window.removeEventListener('online', tentarQuieta);
      clearTimeout(t);
    };
  }, [automatica, fase, sozinhas, tentarQuieta]);
  useEffect(() => {
    if (forcado && tentativa === 0) {
      setFase(forcado);
      return undefined;
    }
    servidor.abertura = null; // o que veio na abertura serve só à primeira tela
    if (pulaCarga.current && pulaCarga.current.chave === chave && tentativa === 0) {
      setFase('pronto');
      return undefined;
    }
    pulaCarga.current = null;
    setFase('carregando');
    setSozinhas(0);
    if (API && carregarAtual.current) {
      let vivo = true;
      geracao.current += 1;
      carregarAtual.current().then(
        () => vivo && setFase('pronto'),
        (e) => {
          if (!vivo) return;
          setFalha(e);
          setFase('erro');
        },
      );
      return () => {
        vivo = false;
        geracao.current += 1;
      };
    }
    const t = setTimeout(() => setFase('pronto'), espera);
    return () => clearTimeout(t);
  }, [forcado, espera, tentativa, chave]);
  const tentar = useCallback(() => setTentativa((n) => n + 1), []);
  return { fase, falha, tentar, reconectando: automatica && fase === 'erro' && sozinhas < ATRASOS_NOVA_TENTATIVA.length };
}

// Números da conta como a tela deve mostrar. A Carteira vazia (?estado=vazio, extrato sem nada) é a conta
// que nunca ganhou ponto: saldo 0, +0 hoje e limites em 0, também no saldo do topo.
export function useNumerosConta() {
  const { saldo, hoje, limites } = useEstado();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  if (pathname.startsWith('/carteira') && params.get('estado') === 'vazio') {
    return { saldo: 0, hoje: 0, limites: { ...limites, engajador: 0, criador: 0, posts: 0 } };
  }
  return { saldo, hoje, limites };
}

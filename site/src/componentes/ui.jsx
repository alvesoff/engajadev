// Componentes do Design System que a primeira tela já usa (Entrar, o erro geral, a abertura). Baixam em toda visita: o que só as
// telas de dentro usam fica em ui-telas.jsx. Todas as telas montam a interface só com estes blocos.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { TEXTOS_LONGOS, ERRO_LONGO, formatar, plural } from '../dados.js';

/* ---------- Marca: Batimento duas cores ----------
   A logo aprovada (engajadev-logo/final): a linha de batimento sobe numa seta.
   Uma marca só no produto inteiro: no cabeçalho (Marca), no painel azul do Login e do Cadastro
   (MarcaGigante) e, em traço único, como assinatura discreta (Assinatura).
   Geometria igual à dos arquivos finais (espaço de 1024, traço 72, pontas redondas), recortada na caixa do desenho. */
const BATIMENTO_CAIXA = '114 328 734 390';

const BATIMENTO_LINHA = 'M150 592H300L366 504L446 682L552 364L628 552';

const BATIMENTO_SETA = 'M628 552L812 368M686 368H812V494';

export function IconeMarca() {
  return (
    <svg className="marca__icone" viewBox={BATIMENTO_CAIXA} aria-hidden="true" focusable="false">
      <path className="marca__linha" d={BATIMENTO_LINHA} />
      <path className="marca__seta" d={BATIMENTO_SETA} />
    </svg>
  );
}

// icone={false}: só o nome (cabeçalho das telas de dentro).
export function Marca({ clara = false, para = '/', icone = true, rotulo = 'EngajaDev, ir para o feed' }) {
  return (
    <Link to={para} className={`marca ${clara ? 'marca--clara' : ''}`} aria-label={rotulo}>
      {icone && <IconeMarca />}
      <span className="marca__texto" aria-hidden="true">
        <span className="marca__engaja">Engaja</span>
        <span className="marca__dev">Dev</span>
      </span>
    </Link>
  );
}

// Decisão 8: o batimento da marca como assinatura discreta, SÓ no pódio, na capa do perfil
// e no aviso de carregando (ao lado do texto). Uma cor só (a do texto em volta).
export function Assinatura({ classe = '' }) {
  return (
    <svg className={`assinatura ${classe}`.trim()} viewBox={BATIMENTO_CAIXA} aria-hidden="true" focusable="false">
      <path d={BATIMENTO_LINHA} />
      <path d={BATIMENTO_SETA} />
    </svg>
  );
}

/* ---------- Botão ---------- */
// tipo: 'primario' (a UMA ação principal da tela), 'secundario' (contorno, ação de apoio),
// 'texto' (Cancelar, Voltar, links leves),
// 'turquesa' (a ação de quem está sem conta, como Criar conta: a cor e o canto do Postar da barra de baixo)
// carregando: a largura de antes fica presa, para o botão não encolher nem empurrar o que está ao lado ("Publicar" e "Publicando");
// o respiro sai junto com ela (e só com ela), para o texto novo caber. Todo botão com aria-busy usa isto: o Botao ou, com miolo próprio, o hook.
export function useLarguraPresa(carregando) {
  const ref = useRef(null);
  const largura = useRef(0);
  if (!carregando) largura.current = 0;
  else if (!largura.current) largura.current = ref.current?.offsetWidth || 0;
  return [ref, largura.current ? { width: largura.current, paddingInline: 0 } : undefined];
}

export function Botao({ tipo = 'primario', icone, carregando = false, bloco = false, para, children, classe = '', style, ...resto }) {
  const [ref, presa] = useLarguraPresa(carregando && !bloco);
  const cls = `btn btn--${tipo} ${bloco ? 'btn--bloco' : ''} ${classe}`.trim();
  const miolo = (
    <>
      {carregando ? <span className="giro" aria-hidden="true" /> : icone && <Icone nome={icone} />}
      <span>{children}</span>
    </>
  );
  if (para) {
    return (
      <Link to={para} className={cls} style={style} {...resto}>
        {miolo}
      </Link>
    );
  }
  return (
    <button ref={ref} type="button" className={cls} aria-busy={carregando || undefined} style={{ ...style, ...presa }} {...resto}>
      {miolo}
    </button>
  );
}

/* ---------- Campo ---------- */
// sufixo: unidade dentro do campo ("pts", "segundos"). inicio: botão antes do valor (o − do Admin). emLinha: rótulo à esquerda e campo curto à direita (tabela de valores, como no Admin).
export function Campo({ rotulo, icone, erro, ajuda, ok, inicio, acao, contador, sufixo, emLinha = false, multilinha = false, id, ...resto }) {
  const gerado = useId();
  const idCampo = id || gerado;
  const idAjuda = `${idCampo}-ajuda`;
  // o contador fica dentro do rótulo na tela, mas não no nome do campo: ele muda a cada letra, e o leitor o lê na descrição
  const [idRotulo, idContador] = contador ? [`${idCampo}-rotulo`, `${idCampo}-contador`] : [];
  // erro = texto (mostra a frase) ou true (campo marcado com erro sem frase, quando o que falta já está na tela, como os requisitos da senha)
  const textoErro = typeof erro === 'string' ? erro : '';
  const mensagem = textoErro || ajuda;
  const Elemento = multilinha ? 'textarea' : 'input';
  return (
    <div className={`campo ${emLinha ? 'campo--linha' : ''} ${erro ? 'campo--erro' : ''} ${ok && !erro ? 'campo--ok' : ''}`}>
      <label className="campo__rotulo" htmlFor={idCampo}>
        <span id={idRotulo}>{rotulo}</span>
        {contador && <span className="campo__contador" id={idContador}>{contador}</span>}
      </label>
      <div className="campo__caixa">
        {inicio}
        {icone && <Icone nome={icone} />}
        <Elemento id={idCampo} aria-invalid={erro ? true : undefined} aria-labelledby={idRotulo} aria-describedby={[mensagem && idAjuda, idContador].filter(Boolean).join(' ') || undefined} {...resto} />
        {sufixo && <span className="campo__sufixo" aria-hidden="true">{sufixo}</span>}
        {acao}
      </div>
      {mensagem && (
        <p className="campo__ajuda" id={idAjuda} role={textoErro ? 'alert' : undefined}>
          <Icone nome={textoErro ? 'alerta' : ok ? 'check' : 'info'} classe="ic--p" />
          <span>{mensagem}</span>
        </p>
      )}
    </div>
  );
}

/* ---------- Selos ---------- */
export function Selo({ tipo = 'neutro', icone, children }) {
  return (
    <span className={`selo selo--${tipo}`}>
      {icone && <Icone nome={icone} classe="ic--p" />}
      {children}
    </span>
  );
}

/* ---------- Avatar e pessoa ---------- */
// Pessoa sem foto: círculo neutro com a silhueta, igual para todo mundo. iniciais = o pódio da entrada, que fica com as letras.
export function Avatar({ pessoa, tamanho = '', iniciais = false }) {
  const [falhou, setFalhou] = useState(null); // a foto que não abriu: volta a silhueta
  const cor = pessoa.eu || pessoa.cor === 'voce' ? 'avatar--voce' : `avatar--c${pessoa.cor}`;
  return (
    <span className={`avatar ${cor} ${tamanho ? `avatar--${tamanho}` : ''}`} aria-hidden="true">
      {iniciais ? pessoa.iniciais : pessoa.foto && falhou !== pessoa.foto ? <img src={pessoa.foto} alt="" onError={() => setFalhou(pessoa.foto)} /> : <Silhueta />}
    </span>
  );
}

function Silhueta() {
  return (
    <svg className="silhueta" viewBox="0 0 40 40" focusable="false">
      <circle cx="20" cy="16" r="6.5" />
      <path d="M7 40c0-8.5 5.8-14 13-14s13 5.5 13 14" />
    </svg>
  );
}

/* ---------- Movimento ligado ao conteúdo ---------- */
// Vira true uma vez, quando o elemento entra na tela. Sem IntersectionObserver (testes) ou com movimento reduzido, já nasce true:
// nada anima e o número aparece inteiro.
export const semMovimento = () => typeof IntersectionObserver === 'undefined' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

// Devolve um ref de função: funciona também quando o elemento só aparece depois (pódio que espera o placar carregar).
export function useVisto() {
  const [no, ref] = useState(null);
  const [visto, setVisto] = useState(semMovimento);
  useEffect(() => {
    if (visto || !no) return undefined;
    const o = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setVisto(true);
        o.disconnect();
      }
    }, { threshold: 0.35 });
    o.observe(no);
    return () => o.disconnect();
  }, [visto, no]);
  return [ref, visto];
}

// Placar eletrônico: o número sobe de 0 até o valor quando a seção aparece (e de novo se o valor trocar, como Engajador e Criador).
export function NumeroSobe({ valor, visto }) {
  const [direto] = useState(visto);
  const [n, setN] = useState(visto ? valor : 0);
  useEffect(() => {
    if (direto) return setN(valor);
    if (!visto) return undefined;
    let quadro;
    const t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / 500);
      setN(Math.round(valor * (1 - (1 - k) ** 3)));
      if (k < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [visto, valor, direto]);
  return formatar(n);
}

/* ---------- Estados ---------- */
export function Esqueleto({ linhas = 3, bloco = false }) {
  return (
    <div className="pilha" aria-hidden="true">
      {bloco && <div className="esqueleto esqueleto--bloco" />}
      <div className="esqueleto esqueleto--titulo" />
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esqueleto esqueleto--linha" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

// Indicador de carregando: o pulso da marca (decisão 8) com o texto, centrado e legível. Antes o pulso ficava
// sozinho, pequeno e apagado, e parecia sobra.
export function AvisoCarregando({ texto = 'Carregando' }) {
  return (
    <p className="carregando-aviso">
      <Assinatura classe="assinatura--carregando" />
      <span>{texto}…</span>
    </p>
  );
}

// solto: quando o carregando já está dentro de um card, mostra só as linhas do esqueleto (nada de card dentro de card).
export function Carregando({ texto = 'Carregando', blocos = 3, solto = false }) {
  return (
    <div className="pilha" role="status" aria-live="polite">
      <AvisoCarregando texto={texto} />
      {Array.from({ length: blocos }, (_, i) =>
        solto ? (
          <Esqueleto key={i} />
        ) : (
          <div key={i} className="card">
            <Esqueleto />
          </div>
        ),
      )}
    </div>
  );
}

// Esta parte da tela saiu com o foco dentro (o "Tentar de novo" que deu lugar ao carregando): ele vai para a janela ou para o conteúdo
// em volta, e o Tab segue dali em vez de recomeçar no alto da página.
function useFocoAoSair() {
  const ref = useRef(null);
  useLayoutEffect(
    () => () => {
      const el = ref.current;
      if (!el?.contains(document.activeElement)) return;
      const janela = el.closest('[role="dialog"]');
      const destino = janela ? janela.querySelector('[data-foco-inicial], button') : el.closest('main');
      requestAnimationFrame(() => document.activeElement === document.body && destino?.focus({ preventScroll: true }));
    },
    [],
  );
  return ref;
}

// O que houve, na primeira frase do erro de uma tela que não carregou. falha = o erro de api.js; sem ela, foi a conexão.
export function causa(falha) {
  const { status, dados, message } = falha || {};
  if (!status) return 'A conexão falhou.';
  if (status === 429) return `Muitos pedidos em pouco tempo; espere ${dados?.esperarSegundos ? plural(dados.esperarSegundos, 'segundo', 'segundos') : 'um minuto'}.`;
  if (status === 500) return 'O servidor teve um problema.';
  return status > 500 ? 'O servidor não está respondendo.' : message;
}

// falha (null = conexão) põe o que houve na frente do texto, que fica com o que não se perdeu e o que fazer.
export function Erro({ titulo = 'Não deu para carregar', falha, texto, onTentar, nivel = 2, reconectando = false, acao }) {
  const oQueHouve = texto === undefined || falha !== undefined ? `${causa(falha)} ` : '';
  const Titulo = `h${nivel}`; // nivel 1 quando o erro ocupa a página toda (sem outro título)
  const ref = useFocoAoSair();
  return (
    <div className="estado estado--erro" role="alert" ref={ref}>
      {/* o pulso da marca partido, com um raio vermelho no meio: a conexão caiu (enfeite, o leitor de tela pula) */}
      <svg className="estado__pulso" viewBox="0 0 160 40" aria-hidden="true" focusable="false">
        <path d="M2 24h52l6-12 6 18 4-6" />
        <path className="estado__raio" d="M80 6l-8 16h10l-6 14" />
        <path d="M94 24h14l6-10 6 18 4-8h34" />
      </svg>
      <Titulo className="subtitulo">{titulo}</Titulo>
      <p className="estado__texto">{texto === undefined && TEXTOS_LONGOS ? ERRO_LONGO : `${oQueHouve}${texto ?? 'Seus pontos estão salvos; tente de novo.'}`}</p>
      {reconectando && <p className="estado__texto">Tentando reconectar sozinho…</p>}
      {onTentar && (
        <Botao tipo="secundario" icone="recarregar" onClick={onTentar}>
          Tentar de novo
        </Botao>
      )}
      {acao}
    </div>
  );
}

// papel={false}: sem região viva própria (a tela já tem um contêiner role="status"/"alert" sempre presente em volta)
export function Alerta({ tipo = 'info', icone, children, classe = '', papel: comPapel = true }) {
  const padrao = { info: 'info', ok: 'check', aviso: 'relogio', erro: 'alerta' }[tipo];
  // ok, aviso e erro aparecem depois de uma ação (publicar, resgatar, espera): o leitor de tela anuncia
  const papel = { ok: 'status', aviso: 'status', erro: 'alert' }[tipo];
  return (
    <div className={`alerta alerta--${tipo} ${classe}`} role={comPapel ? papel : undefined}>
      <Icone nome={icone || padrao} />
      <div>{children}</div>
    </div>
  );
}

/* ---------- Cabeçalho de página: UM título por tela ---------- */
// idTitulo: o h1 ganha id e aceita foco por script (tabIndex -1), para a tela levar o foco ao título quando troca de conteúdo sem trocar de rota
export function CabecalhoPagina({ rotulo, titulo, apoio, acoes, idTitulo }) {
  return (
    <header className="cabecalho-pagina">
      <div className="pilha pilha--p">
        {rotulo && <p className="rotulo">{rotulo}</p>}
        <h1 className="titulo" id={idTitulo} tabIndex={idTitulo ? -1 : undefined}>
          {titulo}
        </h1>
        {apoio && <p className="apoio">{apoio}</p>}
      </div>
      {acoes && <div className="cabecalho-pagina__acoes">{acoes}</div>}
    </header>
  );
}

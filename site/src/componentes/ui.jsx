// Componentes do Design System. Todas as telas montam a interface só com estes blocos.
import { useEffect, useLayoutEffect, useRef, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { useEnvio } from '../estado.jsx';
import { INTERVALO, segundoToque } from '../clique-duplo.js';
import { PLATAFORMAS, REGRAS, tabelaRegras, fraseTetos, TEXTOS_LONGOS, ERRO_LONGO, formatar, plural } from '../dados.js';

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
export function Marca({ clara = false, para = '/', icone = true }) {
  return (
    <Link to={para} className={`marca ${clara ? 'marca--clara' : ''}`} aria-label="EngajaDev, ir para o feed">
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

/* Marca grande, sobre o azul do Login e do Cadastro (versão de fundo escuro da logo).
   compacta = celular: uma linha só, ícone à esquerda, centralizada no topo. */
export function MarcaGigante({ compacta = false }) {
  if (compacta) {
    return (
      <p className="marca-gigante marca-gigante--compacta" role="img" aria-label="EngajaDev">
        <IconeMarca />
        <span className="marca__engaja" aria-hidden="true">Engaja</span>
        <span className="marca__dev" aria-hidden="true">Dev</span>
      </p>
    );
  }
  return (
    <p className="marca-gigante" role="img" aria-label="EngajaDev">
      <span className="marca__engaja" aria-hidden="true">Engaja</span>
      <span className="marca__dev" aria-hidden="true">
        Dev <IconeMarca />
      </span>
    </p>
  );
}

/* ---------- Botão ---------- */
// tipo: 'primario' (a UMA ação principal da tela), 'secundario' (contorno, ação de apoio),
// 'texto' (Cancelar, Voltar, links leves), 'escuro' (só o topo das telas de entrada, como na Login)
// carregando: a largura de antes fica presa, para o botão não encolher nem empurrar o que está ao lado ("Publicar" e "Publicando");
// o respiro sai junto com ela (e só com ela), para o texto novo caber. Todo botão com aria-busy usa isto: o Botao ou, com miolo próprio, o hook.
export function useLarguraPresa(carregando) {
  const ref = useRef(null);
  const largura = useRef(0);
  if (!carregando) largura.current = 0;
  else if (!largura.current) largura.current = ref.current?.offsetWidth || 0;
  return [ref, largura.current ? { width: largura.current, paddingInline: 0 } : undefined];
}

export function Botao({ tipo = 'primario', icone, iconeFim, carregando = false, bloco = false, para, children, classe = '', style, ...resto }) {
  const [ref, presa] = useLarguraPresa(carregando && !bloco);
  const cls = `btn btn--${tipo} ${bloco ? 'btn--bloco' : ''} ${classe}`.trim();
  const miolo = (
    <>
      {carregando ? <span className="giro" aria-hidden="true" /> : icone && <Icone nome={icone} />}
      <span>{children}</span>
      {!carregando && iconeFim && <Icone nome={iconeFim} />}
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

// Botão só de ícone: sempre quadrado, do tamanho do alvo de toque, e nunca espremido.
export function BotaoIcone({ icone, rotulo, ...resto }) {
  return (
    <button type="button" className="btn btn--icone" aria-label={rotulo} title={rotulo} {...resto}>
      <Icone nome={icone} />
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

export function Pontos({ valor }) {
  return <span className="selo selo--pts">+{formatar(valor)}</span>;
}

export function Plataforma({ id }) {
  const p = PLATAFORMAS[id];
  return (
    <span className="plataforma">
      <span className={`plataforma__logo ${p.classe}`} aria-hidden="true">{p.sigla}</span>
      {p.nome}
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

export function Pessoa({ pessoa, meta, tamanho, link = true }) {
  const conteudo = (
    <>
      <Avatar pessoa={pessoa} tamanho={tamanho} />
      <span className="pilha pilha--junta pilha--p cresce">
        <span className="pessoa__nome nome-pessoa" title={pessoa.nome}>
          {pessoa.eu ? `${pessoa.nome} (você)` : pessoa.nome}
        </span>
        {meta && <span className="pessoa__meta">{meta}</span>}
      </span>
    </>
  );
  if (!link) return <span className="pessoa">{conteudo}</span>;
  return (
    <Link className="pessoa" to={`/u/${pessoa.usuario}`}>
      {conteudo}
    </Link>
  );
}

/* ---------- Progresso ---------- */
/* ---------- Movimento ligado ao conteúdo ---------- */
// Vira true uma vez, quando o elemento entra na tela. Sem IntersectionObserver (testes) ou com movimento reduzido, já nasce true:
// nada anima e o número aparece inteiro.
const semMovimento = () => typeof IntersectionObserver === 'undefined' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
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

// visto=false: a barra fica vazia e enche quando a seção aparece (a transição está em componentes.css).
export function Progresso({ valor, max, rotulo, variante = '', visto = true }) {
  const pct = visto ? Math.max(0, Math.min(100, Math.round((valor / max) * 100))) : 0;
  return (
    <div className={`progresso ${variante ? `progresso--${variante}` : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={valor} aria-label={rotulo}>
      <div className="progresso__valor" style={{ width: `${pct}%` }} />
    </div>
  );
}

// Anel (v3): progresso redondo, para saldo, limites e pontos. Enche quando aparece; o miolo leva o número.
export function Anel({ valor, max, rotulo, tamanho = 'm', children }) {
  const [ref, visto] = useVisto();
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((valor / max) * 100))) : 0;
  return (
    <span ref={ref} className={`anel anel--${tamanho}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(valor, max)} aria-label={rotulo} style={{ '--v': visto ? pct : 0 }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="anel__trilho" cx="50" cy="50" r="44" pathLength="100" />
        <circle className="anel__valor" cx="50" cy="50" r="44" pathLength="100" />
      </svg>
      <span className="anel__miolo" aria-hidden="true">{children}</span>
    </span>
  );
}

// Adesivos (v3): quanto vale cada ação, em selos redondos e um pouco tortos, como adesivo colado no notebook.
export function Adesivos({ classe = '' }) {
  return (
    <ul className={`adesivos ${classe}`.trim()} aria-label="Quanto vale cada ação">
      {tabelaRegras().map((r) => (
        <li key={r.nome} className="adesivo">
          <b>+{formatar(r.pts)}</b>
          <span>{r.nome}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Ações de pontos ---------- */
// Ações do post: ícone + número, sem selo de pontos (nada de +1/+3 nos botões).
// O nome não muda com a curtida: quem diz se está curtido é o aria-pressed.
// enviando: a curtida já aparece (otimista) e espera a rede; o botão fica ocupado (aria-busy) e não aceita outro toque.
export function AcaoCurtir({ total, curtido, onClick, enviando = false }) {
  return (
    <button type="button" className={`acao-pts${enviando ? ' acao-pts--enviando' : ''}`} aria-pressed={curtido} aria-busy={enviando || undefined} onClick={(e) => !segundoToque(e) && onClick?.()} aria-label={`Curtir, ${plural(total, 'curtida', 'curtidas')}`}>
      <Icone nome="app-curtir" cheio={curtido} />
      <span className="num">{formatar(total)}</span>
    </button>
  );
}

export function AcaoComentar({ total, onClick }) {
  return (
    <button type="button" className="acao-pts" onClick={onClick} aria-label={`Comentar, ${plural(total, 'comentário', 'comentários')}`}>
      <Icone nome="app-comentar" />
      <span>{formatar(total)}</span>
    </button>
  );
}

/* ---------- Escolhas: chips, segmentado, abas ---------- */
// Fileira que rola para o lado: marca data-esmaece="inicio", "fim" ou "inicio fim" conforme há conteúdo escondido
// de cada lado (a borda esmaece no CSS). Sem rolagem, nada muda.
function useEsmaecer() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // Espiar: se o corte da borda cai bem no fim de um item, o item seguinte quase some e a fileira parece acabar.
    // Nesse caso a fileira encolhe só o necessário para o item anterior ficar cortado sob o esmaecido (--espiar visível dele escondido).
    // Só lê e, no fim, escreve uma vez se o valor mudou: apagar a margem e medir de novo forçava um layout da
    // página inteira por fileira (era o que mais travava a thread no celular). A margem atual entra na conta.
    const espiar = () => {
      const atual = parseFloat(el.style.marginRight) || 0;
      let nova = 0;
      const sobra = el.scrollWidth - (el.clientWidth + atual);
      if (el.scrollLeft <= 1 && sobra > 1) {
        const minimo = parseFloat(getComputedStyle(el).getPropertyValue('--espiar')) || 0;
        const borda = el.getBoundingClientRect().right + atual;
        const filhos = [...el.children];
        const i = filhos.findIndex((f) => f.getBoundingClientRect().right > borda + 0.5);
        if (i > 0) {
          const aparece = borda - filhos[i].getBoundingClientRect().left;
          if (aparece < minimo) nova = borda - filhos[i - 1].getBoundingClientRect().right + minimo;
        }
      }
      if (Math.abs(nova - atual) < 0.5) return;
      if (nova) el.style.marginRight = `${nova}px`;
      else el.style.removeProperty('margin-right');
    };
    const medir = () => {
      const max = el.scrollWidth - el.clientWidth;
      const lados = [];
      if (max > 1 && el.scrollLeft > 1) lados.push('inicio');
      if (max > 1 && el.scrollLeft < max - 1) lados.push('fim');
      if (lados.length) el.dataset.esmaece = lados.join(' ');
      else delete el.dataset.esmaece;
    };
    const tudo = () => {
      espiar();
      medir();
    };
    el.addEventListener('scroll', medir, { passive: true });
    // Observa o pai: a largura disponível muda com a janela. O ResizeObserver já chama uma vez ao começar a observar,
    // no passo de desenho (com o layout pronto); sem ele (testes), mede na hora.
    const ro = typeof ResizeObserver === 'undefined' || !el.parentElement ? null : new ResizeObserver(tudo);
    if (ro) ro.observe(el.parentElement);
    else tudo();
    return () => {
      el.removeEventListener('scroll', medir);
      ro?.disconnect();
    };
  }, []);
  return ref;
}

export function Chips({ opcoes, valor, onChange, rotulo }) {
  const ref = useEsmaecer();
  return (
    <div className="chips" role="group" aria-label={rotulo} ref={ref}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" className="chip" aria-pressed={valor === o.valor} onClick={() => onChange(o.valor)}>
          {o.icone}
          {o.nome}
        </button>
      ))}
    </div>
  );
}

// Opções com "para" são links (as seções do Admin): a fileira vira uma navegação e a aberta leva aria-current.
export function Segmentado({ opcoes, valor, onChange, rotulo, bloco = false }) {
  const ref = useEsmaecer();
  // no celular a fileira de links rola: a seção aberta começa à vista
  useEffect(() => {
    const el = ref.current;
    const aberta = el.querySelector('[aria-current]');
    if (aberta) el.scrollLeft = aberta.offsetLeft - el.offsetLeft - (el.clientWidth - aberta.offsetWidth) / 2;
  }, [ref, valor]);
  if (opcoes[0].para) {
    return (
      <nav className="segmentado" aria-label={rotulo} ref={ref}>
        {opcoes.map((o) => (
          <Link key={o.valor} to={o.para} aria-current={valor === o.valor ? 'page' : undefined}>
            {o.nome}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <div className={`segmentado ${bloco ? 'segmentado--bloco' : ''}`} role="group" aria-label={rotulo} ref={ref}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={valor === o.valor} onClick={() => onChange(o.valor)}>
          {o.icone && <Icone nome={o.icone} />}
          {o.nome}
        </button>
      ))}
    </div>
  );
}

export function Abas({ abas, ativa, onChange, rotulo, idBase }) {
  const refs = useRef([]);
  const ref = useEsmaecer();
  const mover = (e, i) => {
    let novo = null;
    if (e.key === 'ArrowRight') novo = (i + 1) % abas.length;
    if (e.key === 'ArrowLeft') novo = (i - 1 + abas.length) % abas.length;
    if (e.key === 'Home') novo = 0;
    if (e.key === 'End') novo = abas.length - 1;
    if (novo !== null) {
      e.preventDefault();
      onChange(abas[novo].valor);
      refs.current[novo]?.focus();
    }
  };
  return (
    <div className="abas" role="tablist" aria-label={rotulo} ref={ref}>
      {abas.map((a, i) => (
        <button
          key={a.valor}
          ref={(el) => (refs.current[i] = el)}
          type="button"
          role="tab"
          id={`${idBase}-aba-${a.valor}`}
          aria-controls={`${idBase}-painel`}
          aria-selected={ativa === a.valor}
          tabIndex={ativa === a.valor ? 0 : -1}
          onClick={() => onChange(a.valor)}
          onKeyDown={(e) => mover(e, i)}
        >
          {a.icone && <Icone nome={a.icone} />}
          {a.nome}
        </button>
      ))}
    </div>
  );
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

// Vazio em duas formas:
// - sem children: cartão estreito e baixo (busca ou filtro sem resultado);
// - com children: um ingresso por preencher. De um lado o título e a ação; do outro, depois do picote, o que ajuda a sair
//   do vazio (LinhasAcao, um recibo, um pódio). No celular o conteúdo vem embaixo da ação.
export function Vazio({ icone = 'info', titulo, texto, acao, nivel = 2, children }) {
  const Titulo = `h${nivel}`; // nivel 1 quando o vazio ocupa a página toda (sem outro título)
  const mancha = (
    <span className="estado__icone estado__icone--mancha">
      <Icone nome={icone} classe="ic--g" />
    </span>
  );
  const corpo = (
    <>
      <Titulo className="subtitulo">{titulo}</Titulo>
      <p className="estado__texto">{texto}</p>
      {acao}
    </>
  );
  if (!children) {
    return (
      <div className="estado estado--vazio">
        {mancha}
        <div className="estado__corpo">{corpo}</div>
      </div>
    );
  }
  return (
    <div className="estado estado--ingresso">
      <div className="estado__corpo">
        {mancha}
        {corpo}
      </div>
      <div className="estado__lado">{children}</div>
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

export function Erro({ titulo = 'Não deu para carregar', texto = TEXTOS_LONGOS ? ERRO_LONGO : 'A conexão falhou. Seus pontos estão salvos; tente de novo.', onTentar, nivel = 2, reconectando = false, acao }) {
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
      <p className="estado__texto">{texto}</p>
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

// Estado do envio de um formulário (useEnvio): conexão lenta (aviso, sem cor de erro) ou falha (erro que diz que nada se perdeu).
// O botão do formulário mostra "Tentar de novo" na falha; aqui fica só a frase.
// recusado (modo api) = o servidor respondeu e recusou (link repetido, limite do dia): mostra a mensagem dele.
export function AvisoEnvio({ envio, falha, demora = 'A conexão está lenta. Ainda enviando; não precisa tocar de novo.' }) {
  if (envio.falhou) return <Alerta tipo="erro">{envio.recusado ? envio.recusado.message : falha}</Alerta>;
  if (envio.enviando && envio.demorou) return <Alerta tipo="aviso">{demora}</Alerta>;
  return null;
}

/* ---------- Gaveta e modal (foco preso, Esc fecha, foco volta) ---------- */
// Uma camada pode abrir sobre outra (denunciar dentro da gaveta do post): só a de cima ouve o teclado.
const camadas = [];
export function useCamada(aberta, onFechar, ref) {
  // onFechar costuma ser uma função nova a cada desenho: fica num ref, para digitar num campo da camada não levar o foco embora
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    if (!aberta) return undefined;
    const anterior = document.activeElement;
    const el = ref.current;
    camadas.push(el);
    const focaveis = () => el.querySelectorAll('a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])');
    (el.querySelector('[data-foco-inicial]') || focaveis()[0])?.focus();
    const tecla = (e) => {
      if (camadas.at(-1) !== el) return;
      if (e.key === 'Escape') fechar.current();
      if (e.key === 'Tab') {
        const lista = [...focaveis()];
        if (!lista.length) return;
        const primeiro = lista[0];
        const ultimo = lista[lista.length - 1];
        // foco fora da camada (clique no topo, aberta pelo endereço): o Tab volta para dentro, não anda na página de trás
        if (!el.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? ultimo : primeiro).focus();
        } else if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    };
    document.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      camadas.splice(camadas.indexOf(el), 1);
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
      anterior?.focus?.();
    };
  }, [aberta, ref]);
}

// Folha do celular: arrastar o puxador (ou a cabeça) para baixo fecha. Passou de ARRASTO_FECHA da altura,
// ou foi um puxão rápido (VELOCIDADE_FECHA px/ms), fecha; menos que isso, volta ao lugar. O botão Fechar e o Esc continuam.
const ARRASTO_FECHA = 0.25;
const VELOCIDADE_FECHA = 0.5;
const ARRASTO_MINIMO = 0.06; // fração da altura que um puxão rápido precisa andar para fechar
function useArrastarFolha(ref, puxador, onFechar) {
  const inicio = useRef(null);
  const [arrasto, setArrasto] = useState(0);
  const [saindo, setSaindo] = useState(false);
  const fechar = () => {
    let pediu = false;
    // onFechar devolve false quando a gaveta fica (rascunho a confirmar, envio no meio): a folha volta ao lugar
    const fim = () => {
      if (pediu) return;
      pediu = true;
      if (onFechar() !== false) return;
      setSaindo(false);
      setArrasto(0);
    };
    const semMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (semMovimento) return fim();
    setSaindo(true);
    const el = ref.current;
    el?.addEventListener('transitionend', fim, { once: true });
    setTimeout(fim, 400); // se a transição não disparar (aba de fundo)
  };
  // só no celular: o puxador existe (display) apenas quando a gaveta é folha
  const ativo = () => puxador.current && getComputedStyle(puxador.current).display !== 'none';
  const onPointerDown = (e) => {
    if (!ativo() || e.button > 0 || e.target.closest('button, a')) return;
    inicio.current = { y: e.clientY, t: performance.now(), altura: ref.current.offsetHeight };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (inicio.current) setArrasto(Math.max(0, e.clientY - inicio.current.y));
  };
  const soltar = (e) => {
    const i = inicio.current;
    if (!i) return;
    inicio.current = null;
    const d = Math.max(0, e.clientY - i.y);
    const v = d / Math.max(1, performance.now() - i.t);
    if (d > i.altura * ARRASTO_FECHA || (v > VELOCIDADE_FECHA && d > i.altura * ARRASTO_MINIMO)) fechar();
    else setArrasto(0);
  };
  const alca = { onPointerDown, onPointerMove, onPointerUp: soltar, onPointerCancel: () => { inicio.current = null; setArrasto(0); } };
  const arrastando = inicio.current !== null && arrasto > 0;
  const estilo = saindo ? { transform: 'translateY(100%)' } : arrasto ? { transform: `translateY(${arrasto}px)` } : undefined;
  const altura = ref.current?.offsetHeight || 1;
  const veu = saindo ? { opacity: 0 } : arrasto ? { opacity: Math.max(0, 1 - arrasto / altura) } : undefined;
  return { alca, estilo, veu, arrastando, saindo };
}

// classe: 'gaveta--leve' (post sobre o feed: 640 px, uma coluna) e 'gaveta--folha' (no celular sobe de baixo e fecha ao arrastar).
export function Gaveta({ titulo, onFechar, cabeca, pe, children, classe = '' }) {
  const ref = useRef(null);
  const puxador = useRef(null);
  useCamada(true, onFechar, ref);
  const folha = classe.includes('gaveta--folha');
  const { alca, estilo, veu, arrastando, saindo } = useArrastarFolha(ref, puxador, onFechar);
  const estado = `${arrastando ? ' gaveta--arrastando' : ''}${saindo ? ' gaveta--saindo' : ''}`;
  return (
    <>
      <Veu onFechar={onFechar} classe={saindo ? ' veu--saindo' : ''} style={veu} />
      <div className={`gaveta ${classe}${estado}`.trim()} role="dialog" aria-modal="true" aria-label={titulo} ref={ref} style={estilo}>
        {folha && (
          <div className="gaveta__puxador" ref={puxador} aria-hidden="true" {...alca}>
            <span />
          </div>
        )}
        <div className="gaveta__cabeca" {...(folha ? alca : {})}>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={onFechar} data-foco-inicial />
          {cabeca}
        </div>
        <div className="gaveta__corpo">{children}</div>
        {pe && <div className="gaveta__pe">{pe}</div>}
      </div>
    </>
  );
}

// O fundo escuro atrás da janela: tocar nele fecha. O clique duplo no botão que abre a janela cai aqui, e ela fecharia na hora:
// logo depois de abrir, o toque não conta.
function Veu({ onFechar, classe = '', ...resto }) {
  const abriu = useRef(0);
  useEffect(() => {
    abriu.current = performance.now();
  }, []);
  return <div className={`veu${classe}`} onClick={(e) => e.timeStamp - abriu.current >= INTERVALO && onFechar()} aria-hidden="true" {...resto} />;
}

// No fim do body: dentro de uma página (.pagina isola as camadas dela), o topo e a barra de baixo ficariam por cima da janela.
export function Modal({ titulo, onFechar, children }) {
  const ref = useRef(null);
  const idTitulo = useId();
  useCamada(true, onFechar, ref);
  return createPortal(
    <div className="sobre-tudo">
      <Veu onFechar={onFechar} />
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={idTitulo} ref={ref}>
        <div className="linha entre modal__cabeca">
          <h2 className="subtitulo" id={idTitulo}>
            {titulo}
          </h2>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={onFechar} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// Confirmação de uma ação que não tem volta (atender resgate, manter ou remover post). acao() devolve a promessa do envio.
// onMudou(erro): o servidor respondeu que outra pessoa já tratou (404 ou 409); a tela avisa e recarrega a lista.
// Sem resposta, não se sabe se o servidor fez. conferir() (a mesma promessa de acao(), só olhando) vira o botão nesse caso;
// sem ela, repetir é seguro: o servidor recusa o que já foi feito e onMudou avisa.
export function Confirmar({ titulo, tipo = 'primario', rotulo, fazendo, acao, conferir, onFeito, onMudou, onFechar, children }) {
  const envio = useEnvio();
  const fechar = () => !envio.enviando && onFechar();
  const confirmar = () => {
    if (envio.enviando) return;
    const jaTratado = (e) => {
      if (e?.status === 404 || e?.status === 409) return { mudou: e };
      throw e;
    };
    envio.enviar(titulo, (r) => (r?.mudou ? onMudou(r.mudou) : onFeito(r)), (envio.incerto && conferir ? conferir() : acao()).catch(jaTratado));
  };
  return (
    <Modal titulo={titulo} onFechar={fechar}>
      <div className="pilha">
        {children}
        <AvisoEnvio
          envio={envio}
          falha={
            !conferir
              ? 'A conexão falhou antes da resposta. Tente de novo: se já tiver sido feito, nada se repete.'
              : envio.incerto
                ? 'A conexão falhou antes da resposta e não sabemos se o pedido mudou. Confira antes de repetir.'
                : 'A conexão falhou, mas conferimos: o pedido ainda não mudou. Pode tentar de novo.'
          }
        />
        <div className="acoes-form">
          <Botao tipo="texto" onClick={fechar} disabled={envio.enviando}>
            Voltar
          </Botao>
          <Botao tipo={tipo} onClick={confirmar} carregando={envio.enviando}>
            {envio.enviando ? fazendo : envio.incerto && conferir ? 'Conferir' : envio.falhou ? 'Tentar de novo' : rotulo}
          </Botao>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Cabeçalho de página: UM título por tela ---------- */
/* ---------- Como ganhar pontos (Carteira e lateral do Placar) ---------- */
// O que a pessoa faz (curtir, comentar) e o que os posts dela recebem (ciano), como no extrato da Carteira.
const QUADRO_REGRA = { curtir: 'icone-quadro--curtir', comentar: '', curtidaRecebida: 'icone-quadro--ciano', comentarioRecebido: 'icone-quadro--ciano', publicar: 'icone-quadro--ciano' };

// Lista de ações: ícone, nome, legenda e, quando há, os pontos. É a tabela do "Como ganhar pontos" e o conteúdo ao lado do Vazio.
// itens = [{ nome, icone, legenda, pts, acao }]; acao (curtir, comentar, curtidaRecebida...) dá a cor do ícone.
export function LinhasAcao({ rotulo, itens }) {
  const id = useId();
  return (
    <>
      {rotulo && (
        <p className="rotulo" id={id}>
          {rotulo}
        </p>
      )}
      <ul className="lista-div lista-regras" aria-labelledby={rotulo ? id : undefined}>
        {itens.map((r) => (
          <li key={r.nome}>
            <span className={`icone-quadro ${QUADRO_REGRA[r.acao] || ''}`.trim()}>
              <Icone nome={r.icone} />
            </span>
            <span className="pilha pilha--junta cresce">
              <span className="pessoa__nome">{r.nome}</span>
              {r.legenda && <span className="legenda">{r.legenda}</span>}
            </span>
            {r.pts !== undefined && <Pontos valor={r.pts} />}
          </li>
        ))}
      </ul>
    </>
  );
}

// id="como-ganhar": o link "Como ganhar pontos" do Placar no celular leva até ele na Carteira (/carteira#como-ganhar).
export function ComoGanhar({ children, classe = '' }) {
  const id = useId();
  const { hash } = useLocation();
  const ref = useRef(null);
  useEffect(() => {
    if (hash === '#como-ganhar') ref.current?.scrollIntoView?.({ block: 'start' });
  }, [hash]);
  return (
    <section ref={ref} id="como-ganhar" className={`card pilha ${classe}`.trim()} aria-labelledby={id}>
      <h2 className="rotulo" id={id}>
        Como ganhar pontos
      </h2>
      <LinhasAcao itens={tabelaRegras().map((r) => ({ ...r, legenda: r.limite }))} />
      <p className="legenda">{fraseTetos()}</p>
      {children}
      <Link to="/feed" className="btn btn--texto">
        Ganhar pontos no feed <Icone nome="direita" />
      </Link>
    </section>
  );
}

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

// Componentes do Design System que só as telas de dentro usam (as que baixam sob demanda). Separados de ui.jsx para não pesar na
// primeira visita. A primeira tela não importa nada daqui: o teste primeira-carga confere.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import './icones-das-telas.js';
import { Alerta, Avatar, Botao, semMovimento, useVisto } from './ui.jsx';
import { useEnvio } from '../estado.jsx';
import { falhaDoServidor } from '../api.js';
import { INTERVALO, segundoToque } from '../clique-duplo.js';
import { useVoltarFecha } from '../voltar.js';
import { formatar, plural } from '../dados.js';

/* ---------- Botão ---------- */
// Botão só de ícone: sempre quadrado, do tamanho do alvo de toque, e nunca espremido.
export function BotaoIcone({ icone, rotulo, ...resto }) {
  return (
    <button type="button" className="btn btn--icone" aria-label={rotulo} title={rotulo} {...resto}>
      <Icone nome={icone} />
    </button>
  );
}

/* ---------- Selos ---------- */
export function Pontos({ valor }) {
  return <span className="selo selo--pts">+{formatar(valor)}</span>;
}

/* ---------- Avatar e pessoa ---------- */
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
// visto=false: a barra fica vazia e enche quando a seção aparece (a transição está em componentes.css).
export function Progresso({ valor, max, rotulo, variante = '', visto = true, teto = 100 }) {
  const pct = visto ? Math.max(0, Math.min(teto, Math.round((valor / max) * 100))) : 0;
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

// Estado do envio de um formulário (useEnvio): conexão lenta (aviso, sem cor de erro) ou falha (erro que diz que nada se perdeu).
// O botão do formulário mostra "Tentar de novo" na falha; aqui fica só a frase.
// recusado (modo api) = o servidor respondeu e recusou (link repetido, limite do dia): mostra a mensagem dele.
export function AvisoEnvio({ envio, falha, demora = 'A conexão está lenta. Ainda enviando; não precisa tocar de novo.' }) {
  if (envio.falhou) return <Alerta tipo="erro">{envio.recusado ? envio.recusado.message : falha}</Alerta>;
  if (envio.enviando && envio.demorou) return <Alerta tipo="aviso">{demora}</Alerta>;
  return null;
}

/* ---------- Gaveta e modal (foco preso, Esc e voltar fecham, foco volta) ---------- */
// Uma camada pode abrir sobre outra (denunciar dentro da gaveta do post): só a de cima ouve o teclado.
// temEndereco: a camada tem endereço próprio (o post no Feed, os seguidores), e o voltar já sai dele.
const camadas = [];
// No Safari o botão clicado não recebe o foco, que fica em algo em volta (o <main>, o <body>). O último botão clicado fica anotado
// para a camada que ele abriu devolver o foco a ele, como nos outros navegadores.
let clicado = null;
document.addEventListener('mousedown', (e) => (clicado = e.target.closest?.('button, a[href]')), true);

export function useCamada(aberta, onFechar, ref, { temEndereco = false } = {}) {
  // onFechar costuma ser uma função nova a cada desenho: fica num ref, para digitar num campo da camada não levar o foco embora
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useVoltarFecha(aberta && !temEndereco, onFechar);
  useEffect(() => {
    if (!aberta) return undefined;
    const foco = document.activeElement;
    const anterior = foco?.contains(clicado) ? clicado : foco;
    const el = ref.current;
    camadas.push(el);
    const focaveis = () => el.querySelectorAll('a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])');
    (el.querySelector('[data-foco-inicial]') || focaveis()[0])?.focus();
    const tecla = (e) => {
      if (camadas.at(-1) !== el) return;
      if (e.key === 'Escape') fechar.current();
      if (e.key === 'Tab') {
        const lista = [...focaveis()];
        const foco = document.activeElement;
        // há para onde ir dentro da camada, no sentido do Tab? O foco pode estar num lugar que não é parada (o corpo do histórico, ao abrir)
        const lado = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
        if (el.contains(foco) && lista.some((x) => foco.compareDocumentPosition(x) & lado)) return;
        // no fim da volta, ou com o foco fora da camada (clique no topo, aberta pelo endereço): segue pela outra ponta, não pela
        // página de trás. Sem nenhuma parada (carregando), o foco fica na camada
        e.preventDefault();
        (lista.at(e.shiftKey ? -1 : 0) || el.querySelector('[data-foco-inicial]'))?.focus();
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
export function Gaveta({ titulo, onFechar, cabeca, pe, children, classe = '', temEndereco }) {
  const ref = useRef(null);
  const puxador = useRef(null);
  useCamada(true, onFechar, ref, { temEndereco });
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
// Sem resposta, não se sabe se o servidor fez. conferir(causa) (a mesma promessa de acao(), só olhando) vira o botão nesse caso;
// sem ela, repetir é seguro: o servidor recusa o que já foi feito e onMudou avisa.
export function Confirmar({ titulo, tipo = 'primario', rotulo, fazendo, acao, conferir, onFeito, onMudou, onFechar, children }) {
  const envio = useEnvio();
  const doServidor = falhaDoServidor(envio.causa);
  const fechar = () => !envio.enviando && onFechar();
  const confirmar = () => {
    if (envio.enviando) return;
    const jaTratado = (e) => {
      if (e?.status === 404 || e?.status === 409) return { mudou: e };
      throw e;
    };
    envio.enviar(titulo, (r) => (r?.mudou ? onMudou(r.mudou) : onFeito(r)), (envio.incerto && conferir ? conferir(envio.causa) : acao()).catch(jaTratado));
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
                ? `${doServidor || 'A conexão falhou antes da resposta'} e não sabemos se o pedido mudou. Confira antes de repetir.`
                : `${doServidor || 'A conexão falhou'}, mas conferimos: o pedido ainda não mudou. Pode tentar de novo.`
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

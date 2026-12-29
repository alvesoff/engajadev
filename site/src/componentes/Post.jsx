// Blocos do post: card do feed, conteúdo do detalhe (usado na gaveta e na página inteira) e comentários.
import { useEffect, useRef, useState } from 'react';
import { esquecerRascunho, useRascunho } from '../sessao.js';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { IconeOrigem } from './Capa.jsx';
import { Botao, Avatar, Erro, useLarguraPresa } from './ui.jsx';
import { Anel, Pessoa, AcaoCurtir, AcaoComentar, Vazio } from './ui-telas.jsx';
import { pessoa, PLATAFORMAS, EU, REGRAS, formatar, comPts, plural } from '../dados.js';
import { useEstado, useEnvio } from '../estado.jsx';
import { segundoToque } from '../clique-duplo.js';
import { useComentarios } from '../comentarios.js';
import { AcoesPost } from './AcoesPost.jsx';
import { AcoesComentario } from './AcoesComentario.jsx';
import { API, servidor } from '../fonte.js';

const ehMeu = (post) => post.autor === 'eu' || post.autor === EU.usuario;

// A prévia do Cadastro: o post como uma linha, com o resumo, sem nada clicável. Sem pontos: no próprio post, curtir e comentar não pontuam.
function LinhaPrevia({ post, autor }) {
  return (
    <article className="linha-post" aria-labelledby="post-previa">
      <span className="bolinha" aria-hidden="true" />
      <div className="linha-post__corpo">
        <p className="linha-post__meta">
          <span className="linha-post__autor nome-pessoa" title={autor.nome}>
            {autor.nome}
          </span>{' '}
          <span className="linha-post__onde">
            {nomeDaRede(post.plataforma)} · {post.quando}
          </span>
        </p>
        <h2 className="subtitulo linha-post__titulo" id="post-previa">
          {post.titulo}
        </h2>
        {post.resumo && <p className="legenda linha-post__resumo">{post.resumo}</p>}
      </div>
    </article>
  );
}

// Nome da rede como aparece na linha do post ("LinkedIn", "Dev.to", "Instagram", "X").
function nomeDaRede(id) {
  return PLATAFORMAS[id]?.nome || id;
}

// "linkedin.com" de "https://www.linkedin.com/posts/ana".
const siteDo = (url) => String(url || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();
// De onde é o post: a rede ou, em blog e site ("outra"), o endereço dele.
const deOnde = (post) => (post.plataforma === 'outra' ? siteDo(post.url) || nomeDaRede('outra') : nomeDaRede(post.plataforma));

// O link do post num cartão, como na tela inicial: o ícone da rede, o mesmo do Feed, de um lado; o título e o site do outro. O cartão inteiro abre o link.
export function CartaoLink({ post, comoTitulo: Titulo = 'h2' }) {
  const abrir = { href: `https://${post.url}`, target: '_blank', rel: 'noreferrer', 'aria-label': `Abrir em outra aba, ${post.plataforma === 'outra' ? 'em' : 'no'} ${deOnde(post)}: ${post.titulo}` };
  return (
    <a className="cartao-link" {...abrir}>
      <span className="cartao-link__rede">
        <IconeOrigem nome={post.plataforma} />
      </span>
      <span className="cartao-link__texto">
        <Titulo className="titulo">
          {post.titulo}
        </Titulo>
        <span className="cartao-link__site" title={post.url}>
          {siteDo(post.url)}
        </span>
      </span>
    </a>
  );
}

// Formulário de comentário. modo 'caixa' (página: avatar + texto + rodapé) ou 'barra' (gaveta: barra fixa no pé).
// É o ÚNICO botão primário do detalhe.
// Envio com rede: "Enviando" (campo só de leitura), aviso de conexão lenta e, se falhar, o texto fica no campo e o botão vira "Tentar de novo".
// No próprio post comentar não pontua (backend/src/pontos.js): nada de prometer pontos, e a frase é para responder a quem comentou.
function FormComentario({ post, modo, campo, onEnviado, temDeOutros }) {
  const { comentar } = useEstado();
  const envio = useEnvio();
  const chave = `comentar:${post.id}`;
  const [texto, setTexto] = useRascunho(chave, '', { fica: true });
  const [erro, setErro] = useState('');
  // Comentário curto não pontua: o primeiro envio só avisa (guarda o texto avisado); enviar de novo o mesmo texto publica.
  const [avisado, setAvisado] = useState('');
  const primeiro = pessoa(post.autor).nome.split(' ')[0];
  const meu = ehMeu(post);
  const rotulo = meu ? 'Comentar no seu post' : `Comentar no post de ${primeiro}`;
  const curta = modo === 'barra'; // a linha da gaveta: a frase inteira não cabe no celular
  const dicaMinha = temDeOutros ? `Responda quem comentou${curta ? '' : ' no seu post'}.` : `Conte mais sobre o ${curta ? '' : 'seu '}post.`;
  const minimo = REGRAS.limites.comentarioMinCaracteres;
  const curto = texto.trim().length < minimo;
  // Como no backend: qualquer comentário é publicado; só os de REGRAS.limites.comentarioMinCaracteres+ caracteres pontuam.
  const enviar = (e) => {
    e.preventDefault();
    if (envio.enviando) return;
    const final = texto.trim();
    if (!final) {
      setErro('Escreva um comentário.');
      return;
    }
    setErro('');
    if (!meu && final.length < minimo && avisado !== final) {
      setAvisado(final);
      return;
    }
    setAvisado('');
    const espera = API ? servidor.comentar(post.id, final) : undefined;
    espera?.then(() => esquecerRascunho(chave), () => {}); // quem saiu da tela com o envio no meio não encontra o texto já enviado
    envio.enviar(
      chave,
      (resposta) => {
        const pts = comentar(post.id, final, resposta);
        onEnviado(final, pts, resposta?.comentario);
        setTexto('');
      },
      espera,
    );
  };
  const idErro = `erro-coment-${post.id}`;
  const problema = erro || envio.falhou;
  const avisoCurto = !erro && !envio.enviando && avisado && avisado === texto.trim() && curto;
  // O aviso entra em cima do botão e o empurra: se o formulário está na tela, ela rola até o botão ficar acima da barra de baixo.
  const pe = useRef(null);
  const avisou = !!problema || !!avisoCurto;
  useEffect(() => {
    if (!avisou || !pe.current) return;
    const { top, bottom } = pe.current.closest('form').getBoundingClientRect();
    if (bottom > 0 && top < window.innerHeight) pe.current.scrollIntoView?.({ block: 'nearest' });
  }, [avisou]);
  const comum = {
    ref: campo,
    value: texto,
    onChange: (e) => {
      setTexto(e.target.value);
      setAvisado('');
    },
    maxLength: REGRAS.texto.comentarioMax,
    readOnly: envio.enviando,
    'aria-invalid': erro ? true : undefined,
    'aria-describedby': problema || envio.demorou || avisoCurto ? idErro : undefined,
  };
  // uma mensagem por vez, no mesmo lugar: erro de validação, falha de envio ou conexão lenta
  const mensagem = erro ? (
    <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
      <Icone nome="alerta" classe="ic--p" />
      <span>{erro}</span>
    </p>
  ) : avisoCurto ? (
    <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
      <Icone nome="alerta" classe="ic--p" />
      <span>
        Esse comentário tem {plural(avisado.length, 'caractere', 'caracteres')} e não pontua: são precisos {minimo}. Escreva mais para ganhar +{REGRAS.pontos.comentar} pts ou use Publicar sem pontuar.
      </span>
    </p>
  ) : envio.falhou ? (
    <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
      <Icone nome="alerta" classe="ic--p" />
      <span>{envio.recusado ? `${envio.recusado.message} Seu comentário continua aqui.` : 'A conexão falhou antes da resposta. Seu comentário continua aqui; pode tentar de novo, ele não sai repetido.'}</span>
    </p>
  ) : (
    envio.enviando &&
    envio.demorou && (
      <p className="campo__ajuda" id={idErro} role="status">
        <Icone nome="relogio" classe="ic--p" />
        <span>A conexão está lenta. Ainda enviando; não precisa tocar de novo.</span>
      </p>
    )
  );
  const rotuloBotao = envio.enviando ? 'Enviando' : avisoCurto ? 'Publicar sem pontuar' : envio.falhou ? 'Tentar de novo' : 'Comentar';
  const iconeBotao = envio.falhou ? 'recarregar' : 'comentario';
  const [refBotao, larguraPresa] = useLarguraPresa(envio.enviando && modo === 'barra');
  const aoTocar = (e) => segundoToque(e) && e.preventDefault(); // o segundo toque não publica por cima do aviso de comentário curto
  if (modo === 'barra') {
    return (
      <form className="comentar-barra" onSubmit={enviar} noValidate aria-busy={envio.enviando || undefined}>
        <div className="comentar-barra__linha">
          <label className="sr-only" htmlFor={`coment-${post.id}-texto`}>
            {rotulo}
          </label>
          <input id={`coment-${post.id}-texto`} className="comentar-barra__campo" placeholder={meu ? dicaMinha : `Comentário: +${REGRAS.pontos.comentar} pts`} {...comum} />
          <button ref={refBotao} type="submit" onClick={aoTocar} className="btn btn--primario comentar-barra__enviar" aria-busy={envio.enviando || undefined} style={larguraPresa}>
            {envio.enviando ? (
              <span className="giro" aria-hidden="true" />
            ) : (
              <>
                <Icone nome={iconeBotao} classe="oculto-celular" />
                <Icone nome={envio.falhou ? 'recarregar' : 'enviar'} classe="so-celular" />
              </>
            )}
            <span className="oculto-celular">{rotuloBotao}</span>
            <span className="sr-only so-celular">{rotuloBotao}</span>
            {/* o mesmo +3 da página inteira ("+3 pts por comentário"), no botão que dá os pontos */}
            {!meu && !envio.enviando && !envio.falhou && !avisoCurto && (
              <>
                <span className="comentar-barra__pts" aria-hidden="true">
                  +{REGRAS.pontos.comentar}
                </span>
                <span className="sr-only">, vale {comPts(REGRAS.pontos.comentar)}</span>
              </>
            )}
          </button>
        </div>
        {mensagem}
      </form>
    );
  }
  return (
    <form className={`comentar-caixa ${problema ? 'comentar-caixa--erro' : ''}`.trim()} onSubmit={enviar} noValidate aria-busy={envio.enviando || undefined}>
      <div className="comentar-caixa__miolo">
        <Avatar pessoa={{ ...EU, eu: true }} tamanho="p" />
        <label className="sr-only" htmlFor={`coment-${post.id}-texto`}>
          {rotulo}
        </label>
        <textarea id={`coment-${post.id}-texto`} className="comentar-caixa__campo" rows={2} placeholder={meu ? dicaMinha : `Escreva um comentário útil para ${primeiro}: uma dúvida, uma dica ou o que funcionou para você.`} {...comum} />
      </div>
      {mensagem}
      <div className="comentar-caixa__pe" ref={pe}>
        {!meu && (
          <span className="rotulo rotulo--neutro">
            +{REGRAS.pontos.comentar} pts com {REGRAS.limites.comentarioMinCaracteres}+ caracteres
          </span>
        )}
        <Botao type="submit" onClick={aoTocar} icone={iconeBotao} carregando={envio.enviando}>
          {rotuloBotao}
        </Botao>
      </div>
    </form>
  );
}

// Lugar dos comentários enquanto a primeira página chega: os mesmos balões, sem texto.
function EsqueletoComentarios({ quantos }) {
  return (
    <div role="status">
      <span className="sr-only">Carregando os comentários…</span>
      <ul className="lista-div comentarios" aria-hidden="true">
        {Array.from({ length: quantos }, (_, i) => (
          <li key={i} className="comentario">
            <span className="esqueleto avatar" />
            <div className="pilha cresce">
              <div className="esqueleto esqueleto--linha esqueleto--curta" />
              <div className="esqueleto esqueleto--linha" />
              <div className="esqueleto esqueleto--linha" />
              <div className="esqueleto esqueleto--titulo" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// "Ver mais comentários": o texto e a largura não mudam enquanto carrega nem se falhar; a falha é dita logo embaixo.
function VerMais({ post, fase, falha, onVerMais }) {
  const idErro = `erro-mais-coment-${post.id}`;
  const falhou = fase === 'erro';
  return (
    <div className="pilha">
      <div>
        <Botao tipo="secundario" icone={falhou ? 'recarregar' : 'comentario'} carregando={fase === 'carregando'} aria-describedby={falhou ? idErro : undefined} onClick={onVerMais}>
          Ver mais comentários
        </Botao>
      </div>
      {falhou && (
        <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
          <Icone nome="alerta" classe="ic--p" />
          <span>{falha?.status ? falha.message : 'Não deu para carregar mais comentários: a conexão falhou. Tente de novo.'}</span>
        </p>
      )}
    </div>
  );
}

// modo 'pagina' (formulário em caixa acima da lista) ou 'gaveta' (lista e barra fixa no pé da gaveta).
// Cada comentário mostra o selo de pontos só quando se sabe que ele pontuou (o seu, recém-publicado): o backend não diz
// quais comentários antigos renderam ponto.
export function Comentarios({ post, modo = 'pagina', vazio = false }) {
  const campo = useRef(null);
  const { lista, total, fase, falha, primeira, temMais, esperados, carregarMais, publicar, retirar } = useComentarios(post, vazio);
  const itens = useRef(null);
  // Quem pediu a página pelo botão continua a leitura no primeiro comentário que chegou (o botão pode ter sumido). Se a pessoa
  // foi para outro lugar enquanto esperava (o campo de comentário), o foco fica onde está.
  const verMais = (e) => {
    const botao = e.currentTarget;
    carregarMais((primeiro) => {
      if (document.activeElement !== botao) return;
      requestAnimationFrame(() => [...(itens.current?.children || [])].find((li) => li.dataset.id === primeiro)?.focus({ preventScroll: true }));
    });
  };
  // O balão sai da lista: o foco vai para o que ficou no lugar dele (ou o anterior; sem nenhum, o campo de comentar).
  const saiu = (id) => (jaTinhaSaido) => {
    const i = lista.findIndex((c) => c.id === id);
    retirar(id, jaTinhaSaido);
    requestAnimationFrame(() => (itens.current?.children[i] || itens.current?.children[i - 1] || campo.current)?.focus({ preventScroll: true }));
  };
  const responder = (c) => {
    const el = campo.current;
    if (!el) return;
    el.focus();
  };
  const temDeOutros = total > lista.length || lista.some((c) => !c.p.eu); // os que ainda não chegaram contam como de outra pessoa
  const form = <FormComentario post={post} modo={modo === 'gaveta' ? 'barra' : 'caixa'} campo={campo} onEnviado={publicar} temDeOutros={temDeOutros} />;
  const semNenhum = lista.length === 0 && (fase === 'pronto' || (fase === 'carregando' && !total)); // o convite fica junto do campo, numa linha
  return (
    <section className={`comentarios-bloco comentarios-bloco--${modo}`} aria-labelledby={`coment-${post.id}`}>
      <div className="comentarios-bloco__cabeca">
        <h2 className="subtitulo num" id={`coment-${post.id}`}>
          Comentários · {formatar(total)}
        </h2>
        {semNenhum && (
          <p className="apoio">
            {ehMeu(post) ? 'Ninguém comentou ainda.' : `Seja a primeira pessoa a comentar e ganhe ${comPts(REGRAS.pontos.comentar)}.`}
          </p>
        )}
        {lista.length > 0 && (
          <span className="rotulo rotulo--neutro">{lista.length < total ? `Os ${lista.length} mais recentes` : 'Mais recentes primeiro'}</span>
        )}
      </div>
      {modo === 'pagina' && form}
      {lista.length > 0 && (
        <ul className="lista-div comentarios" ref={itens}>
          {lista.map((c) => (
            <li key={c.id} data-id={c.id} tabIndex={-1} className={`comentario ${c.p.eu ? 'comentario--seu' : c.p.usuario && c.p.usuario === pessoa(post.autor).usuario ? 'comentario--autor' : ''}`.trim()}>
              <Avatar pessoa={c.p} />
              <div className="pilha pilha--p cresce">
                <div className="linha entre comentario__cabeca">
                  <span className="linha linha--p">
                    <span className="pessoa__nome nome-pessoa" title={c.p.eu ? 'Você' : c.p.nome}>
                      {c.p.eu ? 'Você' : c.p.nome}
                    </span>
                    <span className="pessoa__meta">· {c.quando}</span>
                  </span>
                  {c.pts > 0 && <span className="selo selo--pts">+{comPts(c.pts)}</span>}
                </div>
                <p>{c.texto}</p>
                <div className="linha linha--p">
                  {!c.p.eu && (
                    <button type="button" className="btn btn--texto btn--texto-sem-linha comentario__responder" onClick={() => responder(c)}>
                      <Icone nome="responder" /> Responder<span className="sr-only"> a {c.p.nome}</span>
                    </button>
                  )}
                  <AcoesComentario post={post} comentario={c} onSaiu={saiu(c.id)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {primeira && fase === 'carregando' && total > lista.length && <EsqueletoComentarios quantos={esperados} />}
      {primeira && fase === 'erro' && (
        <Erro
          titulo="Não deu para carregar os comentários"
          texto={falha?.status ? falha.message : 'A conexão falhou. O post continua aqui; tente de novo.'}
          onTentar={() => carregarMais()}
          nivel={3}
        />
      )}
      {temMais && <VerMais post={post} fase={fase} falha={falha} onVerMais={verMais} />}
      {modo === 'gaveta' && form}
    </section>
  );
}

// Cabeça do post: autor, o cartão do link (com o título), resumo e a linha de ações. topo = o que entra no lugar do autor e do cartão
// (a página inteira põe a capa do Feed).
// enxuta = gaveta no celular: resumo em até 3 linhas com reticências e "Página inteira".
export function CabecaPost({ post, comoTitulo, topo, enxuta = false, onPaginaInteira, semComentarios = false }) {
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const t = totaisVisiveis(totais[post.id], post, semComentarios);
  const focarComentario = () => document.querySelector('.comentar-caixa__campo, .comentar-barra__campo')?.focus();
  return (
    <div className="cabeca-post">
      {topo || (
        <>
          <Pessoa pessoa={pessoa(post.autor)} meta={`${deOnde(post)}, ${post.quando}`} />
          <CartaoLink post={post} comoTitulo={comoTitulo} />
        </>
      )}
      {post.resumo && <p className={`cabeca-post__resumo ${enxuta ? 'cabeca-post__resumo--enxuta' : ''}`.trim()}>{post.resumo}</p>}
      <div className="linha linha--p">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={focarComentario} />
        <AcoesPost key={post.id} post={post} />
      </div>
      {enxuta && (
        <div className="linha so-celular cabeca-post__links">
          <button type="button" className="btn btn--texto btn--texto-sem-linha" onClick={onPaginaInteira}>
            <Icone nome="expandir" /> Página inteira
          </button>
        </div>
      )}
    </div>
  );
}

// Pontos que o post já rendeu, numa linha discreta embaixo das ações. É o único lugar com "pts gerados".
export function PontosPost({ post, semComentarios = false }) {
  const { totais } = useEstado();
  const t = totaisVisiveis(totais[post.id], post, semComentarios);
  // Modo api: o que o servidor somou. A contagem vezes a regra daria pontos a comentário curto, repetido ou do próprio autor.
  // Enquanto ele não disse, "—" no lugar do número.
  const { comentarios: pc, curtidas: pcur } = API ? t.pontosGerados || {} : { comentarios: t.comentarios * REGRAS.pontos.comentar, curtidas: t.curtidas * REGRAS.pontos.curtir };
  const total = pc === undefined ? undefined : pcur + pc;
  return (
    <p className="pontos-post">
      <span className="pts">{total === undefined ? '— pts' : comPts(total)}</span> {total === 1 ? 'gerado' : 'gerados'} neste post
    </p>
  );
}

// Uma linha dos limites de hoje (Carteira e detalhe do post): "Pontos curtindo e comentando 10/30" com a barra.
// max 0 = sem teto (o backend aceita 0 como "sem limite"): sem barra.
// v3: o limite é um anel pequeno com o que já entrou no miolo, ao lado do nome e da regra
export function LinhaLimite({ icone, rotulo, valor, max, children }) {
  return (
    <div className="linha-limite">
      {max > 0 && (
        <Anel tamanho="p" valor={valor} max={max} rotulo={rotulo}>
          <span className="anel__numero">{formatar(valor)}</span>
        </Anel>
      )}
      <div className="pilha pilha--p cresce">
        <div className="linha entre">
          <span className="linha linha--p pessoa__nome">
            <Icone nome={icone} /> {rotulo}
          </span>
          <span className="pts">{max ? `${formatar(valor)}/${formatar(max)}` : `${formatar(valor)} · sem teto`}</span>
        </div>
        {children && <span className="legenda">{children}</span>}
      </div>
    </div>
  );
}

// Detalhe vazio (?estado=vazio, "Ninguém comentou ainda"): o balão e os pontos do post contam só os comentários
// feitos ali, para nenhum número contradizer o vazio.
function totaisVisiveis(dados, post, semComentarios) {
  const t = dados || { curtidas: post.curtidas || 0, comentarios: post.comentarios || 0 };
  return semComentarios ? { ...t, comentarios: Math.max(0, t.comentarios - (post.comentarios || 0)) } : t;
}

// Link colado no Postar e no Cadastro: devolve a rede reconhecida (só post público das 4 redes) ou null.
// Modo api: as redes do backend (qualquer link http/https; o que não é rede conhecida vira "outra").
export function reconhecerLink(texto) {
  if (API) return servidor.redeDoLink(texto);
  const t = (texto || '').trim().toLowerCase();
  if (!/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}\/\S+/.test(t)) return null;
  const host = t.replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (host.startsWith('linkedin.com/')) return { id: 'linkedin', ...PLATAFORMAS.linkedin };
  if (host.startsWith('instagram.com/')) return { id: 'instagram', ...PLATAFORMAS.instagram };
  if (host.startsWith('dev.to/')) return { id: 'devto', ...PLATAFORMAS.devto };
  if (host.startsWith('x.com/') || host.startsWith('twitter.com/')) return { id: 'x', ...PLATAFORMAS.x };
  return null;
}

// Prévia do post no feed (Cadastro etapa 3): vazio ou a linha do post sem nada clicável. A do Postar é PostPrevia.jsx.
export function Previa({ rede, titulo, resumo, autor = EU }) {
  if (!rede) return <Vazio icone="olho" titulo="O card aparece aqui" texto="Cole o link de um post público para ver como ele vai ficar." />;
  const post = { id: 'previa', plataforma: rede.id, quando: 'agora', titulo: titulo || 'Título do seu post', resumo: resumo || '' };
  return (
    <div className="card lista-feed previa" role="group" aria-label="Prévia do post no feed">
      <LinhaPrevia post={post} autor={autor} />
    </div>
  );
}

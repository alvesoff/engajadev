// Blocos do post: card do feed, conteúdo do detalhe (usado na gaveta e na página inteira) e comentários.
import { useId, useRef, useState } from 'react';
import { useRascunho } from '../sessao.js';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Anel, Pessoa, AcaoCurtir, AcaoComentar, Botao, Avatar, Vazio, Erro, useLarguraPresa } from './ui.jsx';
import { pessoa, PLATAFORMAS, EU, REGRAS, formatar, comPts, plural } from '../dados.js';
import { useEstado, useEnvio } from '../estado.jsx';
import { useComentarios } from '../comentarios.js';
import { AcoesPost } from './AcoesPost.jsx';
import { AcoesComentario } from './AcoesComentario.jsx';
import { API, servidor } from '../fonte.js';

// O que falta fazer num post: curtir, comentar, os dois ou nada. Nos posts da própria pessoa não há o que fazer (não pontuam).
export const ehMeu = (post) => post.autor === 'eu' || post.autor === EU.usuario;
function useEngajou(post) {
  const { curtidos, comentados } = useEstado();
  const curtiu = curtidos.has(post.id);
  const comentou = comentados.has(post.id);
  return { meu: ehMeu(post), curtiu, comentou, feito: curtiu && comentou };
}

// Bolinha de estado: vazia (nada feito), meia (falta uma das duas ações) ou cheia com o check (feito). O texto ao lado diz o mesmo.
function Bolinha({ meia, feita }) {
  return (
    <span className={`bolinha ${feita ? 'bolinha--feita' : meia ? 'bolinha--meia' : ''}`.trim()} aria-hidden="true">
      {feita && <Icone nome="check" />}
    </span>
  );
}

// O que falta fazer num post e quanto rende, em palavras.
function oQueFalta({ meu, curtiu, comentou, feito }) {
  const { curtir, comentar } = REGRAS.pontos;
  if (meu) return 'Seu post';
  if (feito) return 'Curtiu e comentou';
  if (curtiu) return `Falta comentar · +${comPts(comentar)}`;
  if (comentou) return `Falta curtir · +${comPts(curtir)}`;
  return `Curtir e comentar · +${comPts(curtir + comentar)}`;
}

// Linha do post na fila do feed: bolinha de estado, "Autor · Rede · há 2 h", título e o que falta fazer com os pontos que rende.
// aberto = é o post que está no painel de leitura. previa = a mesma linha como as outras pessoas vão ver, com o resumo e sem
// nada clicável (Postar link e Cadastro).
export function LinhaPost({ post, autor: autorDado, hora, aberto = false, previa = false, titulo: Titulo = 'h2' }) {
  const engajou = useEngajou(post);
  const { meu, curtiu, comentou, feito } = previa ? {} : engajou;
  const autor = autorDado || pessoa(post.autor);
  const idTitulo = `post-${post.id}`;
  return (
    <article className={`linha-post ${aberto ? 'linha-post--aberto' : ''} ${feito ? 'linha-post--feito' : ''}`.trim()} aria-labelledby={idTitulo}>
      {meu ? <Icone nome="perfil" classe="linha-post__meu" /> : <Bolinha meia={curtiu || comentou} feita={feito} />}
      <div className="linha-post__corpo">
        <p className="linha-post__meta">
          <span className="linha-post__autor nome-pessoa" title={autor.nome}>
            {autor.nome}
          </span>{' '}
          <span className="linha-post__onde">
            {nomeDaRede(post.plataforma)} · {hora || post.quando}
          </span>
        </p>
        <Titulo className="subtitulo linha-post__titulo" id={idTitulo}>
          {previa ? (
            post.titulo
          ) : (
            <Link className="card-post__link" to={`/feed/p/${post.id}`} aria-current={aberto || undefined}>
              {post.titulo}
            </Link>
          )}
        </Titulo>
        {previa && post.resumo && <p className="legenda linha-post__resumo">{post.resumo}</p>}
        <p className="linha-post__falta">{oQueFalta({ meu, curtiu, comentou, feito })}</p>
      </div>
    </article>
  );
}

// Post Destaque: o mesmo post da fila num cartão marinho, com o título na letra de placar. É o que se nota primeiro na coluna.
// O cartão inteiro abre o post. A ação só vira pílula cheia enquanto há o que fazer e o post não está aberto ao lado;
// a contagem é a do estado e acompanha a curtida e o comentário de quem está na tela.
export function PostDestaque({ post, motivo, aberto = false }) {
  const engajou = useEngajou(post);
  const { totais } = useEstado();
  const { meu, feito } = engajou;
  const t = totais[post.id] || post;
  const idTitulo = `post-${post.id}`;
  return (
    <article className={`linha-post post-destaque capa-post ${aberto ? 'linha-post--aberto' : ''}`.trim()} aria-labelledby={idTitulo}>
      <h2 className="post-destaque__nome" id="destaque-nome">
        <Icone nome="raio" classe="ic--p" />
        {motivo === 'premio' ? 'Em destaque' : 'Destaque da semana'}
      </h2>
      <h3 className="post-destaque__titulo" id={idTitulo}>
        <Link className="card-post__link" to={`/feed/p/${post.id}`} aria-current={aberto || undefined}>
          {post.titulo}
        </Link>
      </h3>
      <Pessoa pessoa={pessoa(post.autor)} meta={`${nomeDaRede(post.plataforma)} · ${post.quando}`} link={false} />
      <div className="post-destaque__pe">
        <p className="num">
          {plural(t.curtidas, 'curtida', 'curtidas')} · {plural(t.comentarios, 'comentário', 'comentários')}
        </p>
        <p className={`post-destaque__acao ${meu || feito || aberto ? '' : 'post-destaque__acao--cheia'}`.trim()}>
          {feito && <Icone nome="check" classe="ic--p" />}
          {oQueFalta(engajou)}
        </p>
      </div>
    </article>
  );
}

// Nome da rede como aparece na linha do post ("LinkedIn", "Dev.to", "Instagram", "X").
function nomeDaRede(id) {
  return PLATAFORMAS[id]?.nome || id;
}

export function LinkOriginal({ post }) {
  const p = PLATAFORMAS[post.plataforma];
  return (
    <div className="link-original">
      <span className={`plataforma__logo link-original__logo ${p.classe}`} aria-hidden="true">
        {p.sigla}
      </span>
      <div className="pilha pilha--p cresce">
        <span className="rotulo rotulo--neutro">Link original</span>
        <span className="link-original__url" title={post.url}>
          {post.url}
        </span>
      </div>
      <a className="btn btn--secundario" href={`https://${post.url}`} target="_blank" rel="noreferrer">
        <Icone nome="externo" /> Abrir no {p.nome}
        <span className="sr-only">(abre em nova aba)</span>
      </a>
    </div>
  );
}

// Formulário de comentário. modo 'caixa' (página: avatar + texto + rodapé), 'painel' (a mesma
// caixa dentro do card Engajar, no painel do feed) ou 'barra' (gaveta: barra fixa no pé).
// É o ÚNICO botão primário do detalhe.
// Envio com rede: "Enviando" (campo só de leitura), aviso de conexão lenta e, se falhar, o texto fica no campo e o botão vira "Tentar de novo".
function FormComentario({ post, modo, campo, onEnviado }) {
  const { comentar, limites } = useEstado();
  const painel = modo === 'painel';
  const envio = useEnvio();
  const [texto, setTexto] = useRascunho(`comentar:${post.id}`);
  const [erro, setErro] = useState('');
  // Comentário curto não pontua: o primeiro envio só avisa (guarda o texto avisado); enviar de novo o mesmo texto publica.
  const [avisado, setAvisado] = useState('');
  const primeiro = pessoa(post.autor).nome.split(' ')[0];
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
    if (final.length < minimo && avisado !== final) {
      setAvisado(final);
      return;
    }
    setAvisado('');
    envio.enviar(
      `comentar:${post.id}`,
      (resposta) => {
        const pts = comentar(post.id, final, resposta);
        onEnviado(final, pts, resposta?.comentario);
        setTexto('');
      },
      API ? servidor.comentar(post.id, final) : undefined,
    );
  };
  const idErro = `erro-coment-${post.id}`;
  const problema = erro || envio.falhou;
  const avisoCurto = !erro && !envio.enviando && avisado && avisado === texto.trim() && curto;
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
        Esse comentário tem {plural(avisado.length, 'caractere', 'caracteres')} e não pontua: são precisos {minimo}. {post.autor === 'eu' || post.autor === EU.usuario ? 'Escreva mais ou use Publicar sem pontuar.' : `Escreva mais para ganhar +${REGRAS.pontos.comentar} pts ou use Publicar sem pontuar.`}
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
  if (modo === 'barra') {
    return (
      <form className="comentar-barra" onSubmit={enviar} noValidate aria-busy={envio.enviando || undefined}>
        <div className="comentar-barra__linha">
          <label className="sr-only" htmlFor={`coment-${post.id}-texto`}>
            Comentar no post de {primeiro}
          </label>
          <input id={`coment-${post.id}-texto`} className="comentar-barra__campo" placeholder={`Comentário: +${REGRAS.pontos.comentar} pts`} {...comum} />
          <button ref={refBotao} type="submit" className="btn btn--primario comentar-barra__enviar" aria-busy={envio.enviando || undefined} style={larguraPresa}>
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
            {!envio.enviando && !envio.falhou && !avisoCurto && (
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
        {!painel && <Avatar pessoa={{ ...EU, eu: true }} tamanho="p" />}
        <label className="sr-only" htmlFor={`coment-${post.id}-texto`}>
          Comentar no post de {primeiro}
        </label>
        <textarea id={`coment-${post.id}-texto`} className="comentar-caixa__campo" rows={2} placeholder={painel ? 'O que você achou? Uma dúvida, uma experiência parecida…' : `Escreva um comentário útil para ${primeiro}: uma dúvida, uma dica ou o que funcionou para você.`} {...comum} />
      </div>
      {mensagem}
      <div className="comentar-caixa__pe">
        <span className="rotulo rotulo--neutro">
          {painel && limites.engajadorMax > 0 ? `${formatar(limites.engajador)} de ${comPts(limites.engajadorMax)} de hoje` : `+${REGRAS.pontos.comentar} pts com ${REGRAS.limites.comentarioMinCaracteres}+ caracteres`}
        </span>
        <Botao type="submit" icone={iconeBotao} carregando={envio.enviando}>
          {rotuloBotao}
        </Botao>
      </div>
    </form>
  );
}

// Card "Engajar neste post" do painel do feed: as duas ações como tarefas, cada uma com a bolinha e o que rende.
// children = o formulário de comentário.
function Engajar({ post, children }) {
  const { pendentes, totais, curtir } = useEstado();
  const { meu, curtiu, comentou } = useEngajou(post);
  const t = totaisVisiveis(totais[post.id], post);
  const id = useId();
  const tarefas = [
    {
      nome: 'Curtir',
      feita: curtiu,
      pronto: 'Você já curtiu este post.',
      pts: REGRAS.pontos.curtir,
      texto: `Vale ${comPts(REGRAS.pontos.curtir)}.`,
      acao: (
        <Botao
          tipo="secundario"
          icone="coracao"
          classe="engajar__curtir"
          carregando={pendentes.has(post.id)}
          aria-pressed={curtiu}
          aria-label={`${curtiu ? 'Descurtir' : 'Curtir'}, ${plural(t.curtidas, 'curtida', 'curtidas')}`}
          onClick={() => curtir(post.id)}
        >
          {curtiu ? 'Descurtir' : 'Curtir'}
        </Botao>
      ),
    },
    {
      nome: 'Comentar',
      feita: comentou,
      pronto: 'Você já comentou neste post.',
      pts: REGRAS.pontos.comentar,
      texto: `Um comentário que acrescente algo, com ${REGRAS.limites.comentarioMinCaracteres}+ caracteres. Vale ${comPts(REGRAS.pontos.comentar)}.`,
    },
  ];
  return (
    <section className="card engajar" aria-labelledby={id}>
      <div className="engajar__cabeca">
        <h3 className="subtitulo" id={id}>
          Engajar neste post
        </h3>
        <span className="legenda num">
          {plural(t.curtidas, 'curtida', 'curtidas')} · {plural(t.comentarios, 'comentário', 'comentários')}
        </span>
      </div>
      {tarefas.map((x) => (
        <div key={x.nome} className="engajar__tarefa">
          <Bolinha feita={x.feita} />
          <div className="cresce">
            <p className="pessoa__nome">
              {x.nome}
              {x.feita && <span className="sr-only"> (feito)</span>}
            </p>
            <p className="legenda">{meu ? 'No seu próprio post não rende pontos.' : x.feita ? x.pronto : x.texto}</p>
          </div>
          {!meu && !x.feita && <span className="pts">+{x.pts}</span>}
          {x.acao}
        </div>
      ))}
      {children}
    </section>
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

// modo 'pagina' (formulário em caixa acima da lista), 'painel' (formulário no card Engajar, acima da lista) ou 'gaveta' (lista e
// barra fixa no pé da gaveta).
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
  const form = <FormComentario post={post} modo={{ gaveta: 'barra', painel: 'painel' }[modo] || 'caixa'} campo={campo} onEnviado={publicar} />;
  const semNenhum = lista.length === 0 && (fase === 'pronto' || (fase === 'carregando' && !total)); // o convite fica junto do campo, numa linha
  const conversa = (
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
  if (modo !== 'painel') return conversa;
  return (
    <>
      <Engajar post={post}>{form}</Engajar>
      {conversa}
    </>
  );
}

// Cabeça do post: autor, título, resumo, link original e a linha de ações (contorno).
// A rede aparece uma vez só: no link original ("Abrir no LinkedIn"); sem selo da rede no canto.
// enxuta = gaveta no celular: resumo em até 3 linhas com reticências e sem o card do link; "Abrir no LinkedIn" e "Página inteira" viram links.
// comAutor (página inteira): posts e posição no placar ficam junto do autor, no lugar do card "Quem postou".
export function CabecaPost({ post, comoTitulo = 'h2', idTitulo, enxuta = false, comAutor = false, onPaginaInteira, semComentarios = false }) {
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const autor = pessoa(post.autor);
  const t = totaisVisiveis(totais[post.id], post, semComentarios);
  const Titulo = comoTitulo;
  const rede = PLATAFORMAS[post.plataforma];
  const focarComentario = () => document.querySelector('.comentar-caixa__campo, .comentar-barra__campo')?.focus();
  return (
    <div className="cabeca-post">
      <Pessoa
        pessoa={autor}
        meta={
          comAutor ? (
            <>
              <span className="pessoa__meta-linha">@{autor.usuario} · {post.quando}</span>
              {/* no modo api o backend não manda a contagem de posts de quem postou junto do post (só a de quem já abriu o perfil): a contagem
                  some para todos, e a linha de um post tem a mesma forma que a do outro ("Xº no Top geral") */}
              {autor.topGeral && (
                <span className="pessoa__meta-linha">
                  {!API && autor.posts != null && `${plural(autor.posts, 'post', 'posts')} · `}{autor.topGeral}º no Top geral
                </span>
              )}
            </>
          ) : (
            `@${autor.usuario} · ${post.quando}`
          )
        }
      />
      <div className="pilha pilha--p">
        <Titulo className="titulo" id={idTitulo}>
          {post.titulo}
        </Titulo>
        {post.resumo && <p className={`apoio ${enxuta ? 'cabeca-post__resumo--enxuta' : ''}`.trim()}>{post.resumo}</p>}
      </div>
      <div className={enxuta ? 'oculto-celular' : ''}>
        <LinkOriginal post={post} />
      </div>
      <div className="linha linha--p">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={focarComentario} />
        <AcoesPost key={post.id} post={post} />
      </div>
      {enxuta && (
        <div className="linha entre so-celular cabeca-post__links">
          <a className="btn btn--texto btn--texto-sem-linha" href={`https://${post.url}`} target="_blank" rel="noreferrer">
            <Icone nome="externo" /> Abrir no {rede.nome}
            <span className="sr-only">(abre em nova aba)</span>
          </a>
          <button type="button" className="btn btn--texto btn--texto-sem-linha" onClick={onPaginaInteira}>
            <Icone nome="expandir" /> Página inteira
          </button>
        </div>
      )}
    </div>
  );
}

// "Pontos deste post": o ÚNICO lugar com "84 pts gerados" e "Comentar vale 3x".
// No celular vira o card compacto (número + duas colunas + dica numa linha).
export function PontosPost({ post, semComentarios = false }) {
  const { totais } = useEstado();
  const t = totaisVisiveis(totais[post.id], post, semComentarios);
  // Modo api: o que o servidor somou. A contagem vezes a regra daria pontos a comentário curto, repetido ou do próprio autor.
  // Enquanto ele não disse, "—" no lugar do número.
  const { comentarios: pc, curtidas: pcur } = API ? t.pontosGerados || {} : { comentarios: t.comentarios * REGRAS.pontos.comentar, curtidas: t.curtidas * REGRAS.pontos.curtir };
  const total = pc === undefined ? undefined : pcur + pc;
  const ptsOuTraco = (n) => (n === undefined ? '—' : comPts(n));
  const idTitulo = useId();
  return (
    <section className="card pontos-post" aria-labelledby={idTitulo}>
      <h2 className="rotulo" id={idTitulo}>
        Pontos deste post
      </h2>
      <div className="pontos-post__topo">
        {/* anel duplo (v3): por fora, a parte dos comentários; por dentro, a das curtidas; no miolo, o total */}
        <div className="anel-duplo">
          <Anel tamanho="g" valor={pc || 0} max={total || 1} rotulo="Pontos de comentários" />
          <Anel valor={pcur || 0} max={total || 1} rotulo="Pontos de curtidas">
            <span className="anel__numero">{total === undefined ? '—' : formatar(total)}</span> <span className="anel__legenda">pts gerados</span>
          </Anel>
        </div>
        <dl className="pontos-post__resumo so-ate-desktop">
          <div>
            <dt>{plural(t.comentarios, 'comentário', 'comentários')}</dt>
            <dd className="pts">{ptsOuTraco(pc)}{!API && ` · ×${REGRAS.pontos.comentar}`}</dd>
          </div>
          <div>
            <dt>{plural(t.curtidas, 'curtida', 'curtidas')}</dt>
            <dd className="pts">{ptsOuTraco(pcur)}{!API && ` · ×${REGRAS.pontos.curtir}`}</dd>
          </div>
        </dl>
      </div>
      <div className="pilha oculto-ate-desktop">
        <div className="pilha pilha--p">
          <div className="linha entre">
            <span className="pessoa__nome pontos-post__chave">Comentários</span>
            <span className="pts">{API ? ptsOuTraco(pc) : `${formatar(t.comentarios)} × ${comPts(REGRAS.pontos.comentar)} = ${formatar(pc)}`}</span>
          </div>
        </div>
        <div className="pilha pilha--p">
          <div className="linha entre">
            <span className="pessoa__nome pontos-post__chave pontos-post__chave--curtidas">Curtidas</span>
            <span className="pts">{API ? ptsOuTraco(pcur) : `${formatar(t.curtidas)} × ${comPts(REGRAS.pontos.curtir)} = ${formatar(pcur)}`}</span>
          </div>
        </div>
      </div>
      <div className="alerta alerta--ok pontos-post__dica">
        <Icone nome="raio" />
        <span>
          {REGRAS.pontos.curtir > 0 && REGRAS.pontos.comentar > REGRAS.pontos.curtir
            ? `Comentar vale ${formatar(REGRAS.pontos.comentar / REGRAS.pontos.curtir)}× mais que curtir.`
            : `Comentar vale ${comPts(REGRAS.pontos.comentar)} e curtir, ${comPts(REGRAS.pontos.curtir)}.`}
        </span>
      </div>
    </section>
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

// Pontos de hoje por papel, com o teto diário do backend (REGRAS.limites.pontosDiariosEngajador e ...Criador).
export function LimitesHoje() {
  const { limites } = useEstado();
  return (
    <section className="card pilha" aria-labelledby="limites-hoje">
      <h2 className="rotulo" id="limites-hoje">
        Limites de hoje
      </h2>
      {/* mesmos nomes, mesma ordem e mesmo formato da Carteira ("10/30") */}
      <LinhaLimite icone="raio" rotulo="Pontos curtindo e comentando" valor={limites.engajador} max={limites.engajadorMax} />
      <LinhaLimite icone="coracao" rotulo="Pontos dos seus posts" valor={limites.criador} max={limites.criadorMax} />
      <p className="legenda linha linha--p">
        <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
      </p>
    </section>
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

// Prévia do post no feed (Postar link e Cadastro etapa 3): carregando, vazio ou a própria linha do feed sem nada clicável.
// A linha do feed com o que já é certo (quem posta e o que falta fazer) e barras no lugar do título e da descrição: na
// prévia sem link ficam paradas; buscando, pulsam. O post chega na mesma forma.
function FormaDoPost({ autor, buscando }) {
  const { curtir, comentar } = REGRAS.pontos;
  return (
    <div className={`linha-post previa__forma ${buscando ? '' : 'previa__forma--parada'}`.trim()} aria-hidden="true">
      <Bolinha />
      <div className="linha-post__corpo">
        <p className="linha-post__meta">
          <span className="linha-post__autor nome-pessoa">{autor.nome}</span>
        </p>
        <span className="esqueleto esqueleto--titulo" />
        <span className="esqueleto esqueleto--linha" />
        <p className="linha-post__falta">Curtir e comentar · +{comPts(curtir + comentar)}</p>
      </div>
    </div>
  );
}

// forma: sem link, mostra a forma do post no lugar do aviso com ícone (Postar link).
export function Previa({ forma = false, rede, titulo, resumo, carregando, autor = EU, textoVazio = 'Cole o link de um post público para ver como ele vai ficar.' }) {
  if (carregando) {
    return (
      <div className="card lista-feed previa" role="status">
        <span className="sr-only">Carregando a prévia…</span>
        <FormaDoPost autor={autor} buscando />
      </div>
    );
  }
  if (!rede && forma) {
    return (
      <div className="card lista-feed previa">
        <FormaDoPost autor={autor} />
        <p className="legenda previa__dica">{textoVazio}</p>
      </div>
    );
  }
  if (!rede) {
    return <Vazio icone="olho" titulo="O card aparece aqui" texto={textoVazio} />;
  }
  // A prévia é a própria linha da fila do feed, sem nada clicável.
  const post = { id: 'previa', plataforma: rede.id, quando: 'agora', titulo: titulo || 'Título do seu post', resumo: resumo || '' };
  return (
    <div className="card lista-feed previa" role="group" aria-label="Prévia do post no feed">
      <LinhaPost post={post} autor={{ ...autor, eu: true }} previa />
    </div>
  );
}

// Blocos do post: card do feed, conteúdo do detalhe (usado na gaveta e na página inteira) e comentários.
import { useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Pessoa, AcaoCurtir, AcaoComentar, Botao, Avatar, Pontos, Vazio, Progresso } from './ui.jsx';
import { pessoa, COMENTARIOS, PLATAFORMAS, EU, REGRAS, formatar, comPts, plural } from '../dados.js';
import { useEstado, useEnvio } from '../estado.jsx';

// Linha do post na lista do feed (Layout 1 · Lista densa): avatar, "Autor  Rede · há 2 h", título (até 2 linhas),
// resumo de uma linha e as ações quietas à direita (no celular, embaixo do título). Sem selo de pontos.
// previa = mesma linha, sem nada clicável (prévia do Postar link e do Cadastro).
export function LinhaPost({ post, autor: autorDado, hora, espera, previa = false }) {
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const navegar = useNavigate();
  const autor = autorDado || pessoa(post.autor);
  const rede = nomeDaRede(post.plataforma);
  const t = totais[post.id] || { curtidas: post.curtidas || 0, comentarios: post.comentarios || 0 };
  const idTitulo = `post-${post.id}`;
  const Titulo = previa ? 'h2' : 'h3'; // na prévia (Postar e Cadastro) não há o título do dia antes
  return (
    <article className="linha-post" aria-labelledby={idTitulo}>
      <Avatar pessoa={autor} />
      <div className="linha-post__corpo">
        <p className="linha-post__meta">
          <span className="linha-post__autor nome-pessoa" title={autor.nome}>
            {autor.nome}
          </span>
          <span className="linha-post__onde">
            {rede} · {hora || post.quando}
          </span>
        </p>
        <Titulo className="subtitulo linha-post__titulo" id={idTitulo}>
          {previa ? (
            post.titulo
          ) : (
            <Link className="card-post__link" to={`/feed/p/${post.id}`}>
              {post.titulo}
            </Link>
          )}
        </Titulo>
        {post.resumo && <p className="legenda linha-post__resumo">{post.resumo}</p>}
      </div>
      {previa ? (
        <div className="linha-post__acoes" aria-hidden="true">
          <span className="acao-pts acao-pts--quieta">
            <Icone nome="coracao" /> <span>0</span>
          </span>
          <span className="acao-pts acao-pts--quieta">
            <Icone nome="comentario" /> <span>0</span>
          </span>
          <span className="btn btn--icone">
            <Icone nome="externo" />
          </span>
        </div>
      ) : (
        <div className="linha-post__acoes">
          <AcaoCurtir quieta total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} espera={espera} />
          <AcaoComentar quieta total={t.comentarios} onClick={() => navegar(`/feed/p/${post.id}`, { state: { comentar: true } })} />
          <a className="btn btn--icone" href={`https://${post.url}`} target="_blank" rel="noreferrer" aria-label={`Abrir o post no ${rede} (abre em nova aba)`} title={`Abrir no ${rede}`}>
            <Icone nome="externo" />
          </a>
        </div>
      )}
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

// Formulário de comentário. modo 'caixa' (página: avatar + texto + rodapé) ou 'barra' (gaveta: barra fixa no pé).
// É o ÚNICO botão primário do detalhe.
// Envio com rede: "Enviando" (campo só de leitura), aviso de conexão lenta e, se falhar, o texto fica no campo e o botão vira "Tentar de novo".
function FormComentario({ post, modo, focar, campo, onEnviado }) {
  const { comentar } = useEstado();
  const envio = useEnvio();
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const primeiro = pessoa(post.autor).nome.split(' ')[0];
  const enviar = (e) => {
    e.preventDefault();
    if (envio.enviando) return;
    if (texto.trim().length < 10) {
      setErro('Escreva pelo menos 10 caracteres: um comentário útil vale mais.');
      return;
    }
    setErro('');
    const final = texto.trim();
    envio.enviar(`comentar:${post.id}`, () => {
      if (comentar(post.id)) {
        onEnviado(final);
        setTexto('');
      }
    });
  };
  const idErro = `erro-coment-${post.id}`;
  const problema = erro || envio.falhou;
  const comum = {
    ref: campo,
    value: texto,
    onChange: (e) => setTexto(e.target.value),
    maxLength: 280,
    autoFocus: focar,
    readOnly: envio.enviando,
    'aria-invalid': erro ? true : undefined,
    'aria-describedby': problema || envio.demorou ? idErro : undefined,
  };
  // uma mensagem por vez, no mesmo lugar: erro de validação, falha de envio ou conexão lenta
  const mensagem = erro ? (
    <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
      <Icone nome="alerta" classe="ic--p" />
      <span>{erro}</span>
    </p>
  ) : envio.falhou ? (
    <p className="campo__ajuda campo__ajuda--erro" id={idErro} role="alert">
      <Icone nome="alerta" classe="ic--p" />
      <span>Não deu para enviar: a conexão falhou. Seu comentário continua aqui; é só tentar de novo.</span>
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
  const rotuloBotao = envio.enviando ? 'Enviando' : envio.falhou ? 'Tentar de novo' : 'Comentar';
  const iconeBotao = envio.falhou ? 'recarregar' : 'comentario';
  const botao = { type: 'submit', 'aria-busy': envio.enviando || undefined };
  if (modo === 'barra') {
    return (
      <form className="comentar-barra" onSubmit={enviar} noValidate aria-busy={envio.enviando || undefined}>
        <div className="comentar-barra__linha">
          <label className="sr-only" htmlFor={`coment-${post.id}-texto`}>
            Comentar no post de {primeiro}
          </label>
          <input id={`coment-${post.id}-texto`} className="comentar-barra__campo" placeholder={`Comente e ganhe +${REGRAS.pontos.comentar} pts`} {...comum} />
          <button className="btn btn--primario comentar-barra__enviar" {...botao}>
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
            {!envio.enviando && !envio.falhou && (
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
          Comentar no post de {primeiro}
        </label>
        <textarea id={`coment-${post.id}-texto`} className="comentar-caixa__campo" rows={2} placeholder={`Escreva um comentário útil para ${primeiro}: uma dúvida, uma dica ou o que funcionou para você.`} {...comum} />
      </div>
      {mensagem}
      <div className="comentar-caixa__pe">
        <span className="rotulo rotulo--neutro">
          +{REGRAS.pontos.comentar} pts por comentário
        </span>
        <button className="btn btn--primario" {...botao}>
          {envio.enviando ? <span className="giro" aria-hidden="true" /> : <Icone nome={iconeBotao} />}
          <span>{rotuloBotao}</span>
        </button>
      </div>
    </form>
  );
}

// modo 'pagina' (formulário em caixa acima da lista) ou 'gaveta' (lista e barra fixa no pé da gaveta).
export function Comentarios({ post, focar, modo = 'pagina', vazio = false }) {
  const { totais } = useEstado();
  const campo = useRef(null);
  const [lista, setLista] = useState(() => (vazio ? [] : (COMENTARIOS[post.id] || []).map((c) => ({ ...c, p: pessoa(c.autor) }))));
  const total = vazio ? lista.length : totais[post.id]?.comentarios ?? lista.length;
  const enviado = (texto) => setLista((l) => [{ p: { ...EU, eu: true }, quando: 'agora', texto }, ...l]);
  const responder = (c) => {
    const el = campo.current;
    if (!el) return;
    el.focus();
  };
  const form = <FormComentario post={post} modo={modo === 'gaveta' ? 'barra' : 'caixa'} focar={focar} campo={campo} onEnviado={enviado} />;
  return (
    <section className={`comentarios-bloco comentarios-bloco--${modo}`} aria-labelledby={`coment-${post.id}`}>
      <div className="comentarios-bloco__cabeca">
        <h2 className="subtitulo" id={`coment-${post.id}`}>
          Comentários · {formatar(total)}
        </h2>
        {lista.length > 0 && (
          <span className="rotulo rotulo--neutro">{lista.length < total ? `Os ${lista.length} mais recentes` : 'Mais recentes primeiro'}</span>
        )}
      </div>
      {modo === 'pagina' && form}
      {lista.length === 0 ? (
        <Vazio icone="comentario" titulo="Ninguém comentou ainda" texto={`Seja a primeira pessoa: um comentário útil vale +${REGRAS.pontos.comentar} pts para você.`} />
      ) : (
        <ul className="lista-div comentarios">
          {lista.map((c, i) => (
            <li key={i} className="comentario">
              <Avatar pessoa={c.p} />
              <div className="pilha pilha--p cresce">
                <div className="linha entre comentario__cabeca">
                  <span className="linha linha--p">
                    <span className="pessoa__nome nome-pessoa" title={c.p.eu ? 'Você' : c.p.nome}>
                      {c.p.eu ? 'Você' : c.p.nome}
                    </span>
                    <span className="pessoa__meta">· {c.quando}</span>
                  </span>
                  <span className="selo selo--pts">+{REGRAS.pontos.comentar} pts</span>
                </div>
                <p>{c.texto}</p>
                {!c.p.eu && (
                  <button type="button" className="btn btn--texto btn--texto-sem-linha comentario__responder" onClick={() => responder(c)}>
                    <Icone nome="responder" /> Responder<span className="sr-only"> a {c.p.nome}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {modo === 'gaveta' && form}
    </section>
  );
}

// Cabeça do post: autor, título, resumo, link original e a linha de ações (contorno).
// A rede aparece uma vez só: no link original ("Abrir no LinkedIn"); sem selo da rede no canto.
// enxuta = gaveta no celular: resumo em até 3 linhas com reticências e sem o card do link; "Abrir no LinkedIn" e "Página inteira" viram links.
// comAutor (página inteira): posts e posição no placar ficam junto do autor, no lugar do card "Quem postou" (decisão da Gabriela).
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
              <span className="pessoa__meta-linha">
                {plural(autor.posts, 'post', 'posts')} · {autor.topGeral}º no Top geral
              </span>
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
        <p className={`apoio ${enxuta ? 'cabeca-post__resumo--enxuta' : ''}`.trim()}>{post.resumo}</p>
      </div>
      <div className={enxuta ? 'oculto-celular' : ''}>
        <LinkOriginal post={post} />
      </div>
      <div className="linha linha--p">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={focarComentario} />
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
  const pc = t.comentarios * REGRAS.pontos.comentar;
  const pcur = t.curtidas * REGRAS.pontos.curtir;
  const total = t.curtidas + pc;
  const idTitulo = useId();
  return (
    <section className="card pontos-post" aria-labelledby={idTitulo}>
      <h2 className="rotulo" id={idTitulo}>
        Pontos deste post
      </h2>
      <div className="pontos-post__topo">
        <p className="numero numero--g">
          {formatar(total)}
          <span className="pontos-post__unidade">
            pts<span className="oculto-ate-desktop"> gerados</span>
          </span>
        </p>
        <dl className="pontos-post__resumo so-ate-desktop">
          <div>
            <dt>{plural(t.comentarios, 'comentário', 'comentários')}</dt>
            <dd className="mono">{comPts(pc)} · ×3</dd>
          </div>
          <div>
            <dt>{plural(t.curtidas, 'curtida', 'curtidas')}</dt>
            <dd className="mono">{comPts(t.curtidas)} · ×1</dd>
          </div>
        </dl>
      </div>
      <div className="pilha oculto-ate-desktop">
        <div className="pilha pilha--p">
          <div className="linha entre">
            <span className="pessoa__nome">Comentários</span>
            <span className="mono">{formatar(t.comentarios)} × {comPts(REGRAS.pontos.comentar)} = {formatar(pc)}</span>
          </div>
          <Progresso valor={pc} max={total} rotulo="Pontos de comentários" variante="escuro" />
        </div>
        <div className="pilha pilha--p">
          <div className="linha entre">
            <span className="pessoa__nome">Curtidas</span>
            <span className="mono">{formatar(t.curtidas)} × {comPts(REGRAS.pontos.curtir)} = {formatar(pcur)}</span>
          </div>
          <Progresso valor={t.curtidas} max={total} rotulo="Pontos de curtidas" variante="suave" />
        </div>
      </div>
      <div className="alerta alerta--ok pontos-post__dica">
        <Icone nome="raio" />
        <span>
          Comentar vale {REGRAS.pontos.comentar / REGRAS.pontos.curtir}× mais que curtir.
        </span>
      </div>
    </section>
  );
}

export function LimitesHoje() {
  const { limites } = useEstado();
  return (
    <section className="card pilha" aria-labelledby="limites-hoje">
      <h2 className="rotulo" id="limites-hoje">
        Limites de hoje
      </h2>
      {/* mesmo nome, mesma ordem e mesmo formato da Carteira (curtidas, depois comentários; "1/20") */}
      <div className="pilha pilha--p">
        <div className="linha entre">
          <span className="linha linha--p pessoa__nome">
            <Icone nome="coracao" /> Curtidas hoje
          </span>
          <span className="mono">
            {limites.curtidas}/{limites.curtidasMax}
          </span>
        </div>
        <Progresso valor={limites.curtidas} max={limites.curtidasMax} rotulo="Curtidas hoje" />
      </div>
      <div className="pilha pilha--p">
        <div className="linha entre">
          <span className="linha linha--p pessoa__nome">
            <Icone nome="comentario" /> Comentários hoje
          </span>
          <span className="mono">
            {limites.comentarios}/{limites.comentariosMax}
          </span>
        </div>
        <Progresso valor={limites.comentarios} max={limites.comentariosMax} rotulo="Comentários hoje" />
      </div>
      <p className="legenda linha linha--p">
        <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
      </p>
    </section>
  );
}

// Detalhe vazio (?estado=vazio, "Ninguém comentou ainda"): o balão e os pontos do post contam só os comentários
// feitos ali, para nenhum número contradizer o vazio.
function totaisVisiveis(t, post, semComentarios) {
  return semComentarios ? { ...t, comentarios: Math.max(0, t.comentarios - (post.comentarios || 0)) } : t;
}

// Link colado no Postar e no Cadastro: devolve a rede reconhecida (só post público das 4 redes) ou null.
export function reconhecerLink(texto) {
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
export function Previa({ rede, titulo, resumo, carregando, autor = EU, textoVazio = 'Cole o link de um post público para ver como ele vai ficar.' }) {
  if (carregando) {
    return (
      <div className="card previa" role="status">
        <span className="sr-only">Carregando a prévia…</span>
        <div className="pilha" aria-hidden="true">
          <div className="linha">
            <span className="esqueleto avatar" />
            <div className="esqueleto esqueleto--linha cresce" />
          </div>
          <div className="esqueleto esqueleto--titulo" />
          <div className="esqueleto esqueleto--linha" />
        </div>
      </div>
    );
  }
  if (!rede) {
    return <Vazio icone="olho" titulo="O card aparece aqui" texto={textoVazio} />;
  }
  // A prévia é a própria linha do feed (Layout 1 · Lista densa), sem nada clicável.
  const post = { id: 'previa', plataforma: rede.id, quando: 'agora', titulo: titulo || 'Título do seu post', resumo: resumo || 'A descrição curta aparece aqui.' };
  return (
    <div className="card lista-feed previa" role="group" aria-label="Prévia do post no feed">
      <LinhaPost post={post} autor={{ ...autor, eu: true }} previa />
    </div>
  );
}

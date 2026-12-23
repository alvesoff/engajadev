// Cartão do post no Feed, na ordem que as pessoas já conhecem de rede social: quem postou, prévia do link, curtir, comentar e
// abrir, título e descrição, quantas curtidas, comentários e tempo. O mesmo cartão para todos: os destaques ficam na fileira do alto.
// Cada toque tem um lugar: a prévia só responde a dois toques (curte), o título e os comentários abrem o post, e a seta é o
// único que sai do site.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Avatar, Botao } from './ui.jsx';
import { AcoesPost } from './AcoesPost.jsx';
import PreviaDoLink, { dominioDe } from './PreviaDoLink.jsx';
import { PLATAFORMAS, pessoa, plural } from '../dados.js';
import { useEstado } from '../estado.jsx';

const DOIS_TOQUES = 300; // ms entre um toque e outro na prévia
const CORACAO = 700; // ms do coração sobre a prévia (--coracao em tokens.css)

// Dois toques curtem e nunca descurtem. O primeiro toque não faz nada nem espera: não há clique simples para atrasar.
// children = o título, no destaque aberto. Sem imagem, no cartão, a prévia é a menor.
export function PreviaQueCurte({ post, children }) {
  const { curtidos, curtir } = useEstado();
  const ultimo = useRef(0);
  const [batida, setBatida] = useState(0);
  useEffect(() => {
    if (!batida) return undefined;
    const t = setTimeout(() => setBatida(0), CORACAO);
    return () => clearTimeout(t);
  }, [batida]);
  const tocar = (e) => {
    const dois = e.timeStamp - ultimo.current < DOIS_TOQUES;
    ultimo.current = dois ? 0 : e.timeStamp;
    if (!dois) return;
    setBatida(e.timeStamp);
    if (!curtidos.has(post.id)) curtir(post.id);
  };
  return (
    <div className="cartao-post__previa" onClick={tocar}>
      <PreviaDoLink post={post} menor={!children && !post.previa?.imagem} semLink>
        {children}
      </PreviaDoLink>
      {batida > 0 && <Icone key={batida} nome="coracao" cheio classe="cartao-post__coracao" />}
    </div>
  );
}

export const redeDoPost = (post) => (post.plataforma === 'outra' ? post.previa?.site || dominioDe(post.url) : PLATAFORMAS[post.plataforma].nome);

// doFeed: o post abriu de dentro do Feed, e fechar é o mesmo que voltar (a página de trás não se repete no histórico)
function useAbrir(post) {
  const { search } = useLocation(); // o filtro de rede continua valendo ao abrir e fechar o post
  return { to: { pathname: `/feed/p/${post.id}`, search }, state: { doFeed: true } };
}

// Curtir, comentar e abrir o link, só com ícone: no cartão e no destaque aberto. idTitulo = o título que diz de qual post é.
export function AcoesDoCartao({ post, idTitulo }) {
  const { curtidos, comentados, pendentes, curtir } = useEstado();
  const curtido = curtidos.has(post.id);
  const comentou = comentados.has(post.id);
  const enviando = pendentes.has(post.id);
  const abrirNo = post.plataforma === 'outra' ? 'Abrir o link' : `Abrir no ${PLATAFORMAS[post.plataforma].nome}`;
  const abrir = useAbrir(post);
  return (
    <div className="cartao-post__acoes">
      <button type="button" className="cartao-post__acao cartao-post__acao--curtir" aria-pressed={curtido} aria-busy={enviando || undefined} aria-label="Curtir" data-dica={curtido ? 'Descurtir' : 'Curtir'} aria-describedby={idTitulo} onClick={() => curtir(post.id)}>
        <Icone nome="coracao" cheio={curtido} />
      </button>
      <Link className="cartao-post__acao" to={abrir.to} state={{ ...abrir.state, comentar: true }} aria-label={comentou ? 'Comentar de novo' : 'Comentar'} data-dica="Comentar" aria-describedby={idTitulo}>
        <Icone nome="comentario" cheio={comentou} />
      </Link>
      <a className="cartao-post__acao cartao-post__abrir" href={`https://${post.url}`} target="_blank" rel="noreferrer" data-dica={abrirNo} aria-label={`${abrirNo} (abre em nova aba)`} aria-describedby={idTitulo}>
        <Icone nome="externo" />
      </a>
    </div>
  );
}

export default function CartaoPost({ post }) {
  const { totais } = useEstado();
  const autor = pessoa(post.autor);
  const t = totais[post.id] || post;
  const idTitulo = `post-${post.id}`;
  const abrir = useAbrir(post);
  return (
    <article className="card cartao-post" aria-labelledby={idTitulo}>
      <header className="cartao-post__topo">
        <Link className="cartao-post__autor" to={`/u/${autor.usuario}`}>
          <Avatar pessoa={autor} />
          <span className="cartao-post__quem">
            <span className="cartao-post__nome">
              <span className="pessoa__nome">{autor.nome}</span> <span className="cartao-post__rede">{redeDoPost(post)}</span>
            </span>
          </span>
        </Link>
        <AcoesPost post={post} emMenu>
          <Botao tipo="texto" classe="btn--texto-sem-linha" icone="filtro" para={`/feed?rede=${post.plataforma}`}>
            Só posts {post.plataforma === 'outra' ? 'de outros sites' : `do ${PLATAFORMAS[post.plataforma].nome}`}
          </Botao>
        </AcoesPost>
      </header>
      <PreviaQueCurte post={post} />
      <AcoesDoCartao post={post} idTitulo={idTitulo} />
      <div className="cartao-post__texto">
        <h2 className="subtitulo cartao-post__titulo" id={idTitulo}>
          <Link className="card-post__link" {...abrir}>
            {post.titulo}
          </Link>
        </h2>
        {post.resumo && <p className="cartao-post__resumo">{post.resumo}</p>}
        <p className="cartao-post__curtidas num">{plural(t.curtidas, 'curtida', 'curtidas')}</p>
        <Link className="cartao-post__comentarios num" {...abrir}>
          {t.comentarios > 1 ? `Ver os ${plural(t.comentarios, '', 'comentários')}` : t.comentarios === 1 ? 'Ver o comentário' : 'Ninguém comentou ainda'}
          <span className="sr-only">: {post.titulo}</span>
        </Link>
        <p className="cartao-post__tempo">{post.quando}</p>
      </div>
    </article>
  );
}

// O lugar do cartão enquanto os posts chegam: a mesma forma, sem texto.
export function CartaoCarregando() {
  return (
    <div className="card cartao-post">
      <div className="cartao-post__topo">
        <span className="esqueleto avatar" />
        <span className="esqueleto esqueleto--linha esqueleto--curta" />
      </div>
      <div className="esqueleto previa__link" />
      <div className="cartao-post__acoes" />
      <div className="cartao-post__texto pilha">
        <div className="esqueleto esqueleto--linha esqueleto--curta" />
        <div className="esqueleto esqueleto--titulo" />
        <div className="esqueleto esqueleto--linha" />
      </div>
    </div>
  );
}

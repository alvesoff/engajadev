// O post como aparece no Feed: a capa (Capa.jsx) e, embaixo dela, o pé, com curtir, comentar, as curtidas e o que a pessoa escreveu.
// Precisa de <AzulDoRetrato /> uma vez na página, para o retrato de quem publicou sair em azul.
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Capa, partesDoPost, useFalhas } from './Capa.jsx';
import { plural, formatar } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { segundoToque } from '../clique-duplo.js';
import '../estilos/feed.css';

// O pé do cartão, no Feed e na prévia. curtir e comentar: os botões; parado = na prévia eles são só desenho.
export function PeDoPost({ post, partes, curtidas, curtir, comentar, parado = false }) {
  return (
    <div className="post__pe">
      <div className="post__acoes" aria-hidden={parado || undefined}>
        {curtir}
        <p className="post__curtidas">
          {formatar(curtidas)}
          <span> {curtidas === 1 ? 'curtida' : 'curtidas'}</span>
        </p>
        {comentar}
      </div>
      <div className="post__texto">
        {partes.tituloEmbaixo && <h2>{partes.tituloEmbaixo}</h2>}
        {post.resumo && <p className="post__linha">{post.resumo}</p>}
      </div>
    </div>
  );
}

// comentar: propriedades a mais para o link de comentar (ref e onClick), para quem precisa devolver o foco na volta do post.
export function PostDoFeed({ post, primeira, comentar }) {
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const [falhou, aoFalhar] = useFalhas();
  const partes = partesDoPost(post, falhou);
  const { curtidas, comentarios } = totais[post.id] || post;
  const curtiu = curtidos.has(post.id);
  const nome = partes.autor.eu ? 'seu post' : `post de ${partes.autor.nome}`;
  return (
    <article className="post" aria-label={`${partes.tituloEmbaixo || partes.titulo}, ${nome}`}>
      <Capa post={post} partes={partes} onFalha={aoFalhar} primeira={primeira} />
      <PeDoPost
        post={post}
        partes={partes}
        curtidas={curtidas}
        curtir={
          <button type="button" className="post__acao" aria-pressed={curtiu} aria-busy={pendentes.has(post.id) || undefined} aria-label={`Curtir o ${nome}`} onClick={(e) => !segundoToque(e) && curtir(post.id)}>
            <Icone nome="app-curtir" cheio={curtiu} />
          </button>
        }
        comentar={
          <Link className="post__acao post__comentar" to={`/feed/p/${post.id}`} state={{ volta: true }} aria-label={`Comentar no ${nome}, ${plural(comentarios, 'comentário', 'comentários')}`} {...comentar}>
            <Icone nome="app-comentar" />
          </Link>
        }
      />
    </article>
  );
}

// O lugar dos posts enquanto eles chegam: a mesma forma, sem texto.
export function PostsCarregando({ quantos = 2, texto = 'Carregando posts' }) {
  return (
    <div role="status">
      <p className="sr-only">{texto}</p>
      {Array.from({ length: quantos }, (_, i) => (
        <div key={i} className="post post--carregando" aria-hidden="true">
          <div className="capa esqueleto" />
          <div className="post__pe">
            <div className="post__texto">
              <div className="esqueleto esqueleto--titulo" />
              <div className="esqueleto esqueleto--linha esqueleto--curta" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

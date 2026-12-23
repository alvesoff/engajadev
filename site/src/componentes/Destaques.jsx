// Posts em destaque no alto do Feed, no lugar dos stories: uma fileira que rola para o lado, com a foto de quem publicou, um anel
// e a estrela. O toque abre o post em tela cheia (/feed/destaque/:id), que só fecha quando a pessoa quer: nada passa sozinho.
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Avatar, BotaoIcone, useCamada } from './ui.jsx';
import { AcoesDoCartao, PreviaQueCurte, redeDoPost } from './CartaoPost.jsx';
import { pessoa } from '../dados.js';

const idDoLink = (post) => `destaque-${post.id}`;

export function FileiraDestaques({ posts }) {
  const { search } = useLocation();
  if (!posts.length) return null;
  return (
    <ul className="destaques" aria-label="Posts em destaque">
      {posts.map((p) => {
        const autor = pessoa(p.autor);
        return (
          <li key={p.id}>
            {/* no iPhone o toque não põe o foco no link: sem isto, ao fechar, o foco não teria para onde voltar */}
            <Link className="destaques__item" id={idDoLink(p)} to={{ pathname: `/feed/destaque/${p.id}`, search }} state={{ doFeed: true }} aria-label={`Destaque de ${autor.nome}: ${p.titulo}`} onClick={(e) => e.currentTarget.focus()}>
              <span className="destaques__foto">
                <Avatar pessoa={autor} tamanho="g" />
                <span className="destaques__estrela">
                  <Icone nome="estrela" cheio />
                </span>
              </span>
              <span className="destaques__nome">{autor.nome.split(' ')[0]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function DestaqueAberto({ post, onFechar }) {
  const ref = useRef(null);
  useCamada(true, onFechar, ref);
  const autor = pessoa(post.autor);
  // aberto pelo endereço, ou de volta dos comentários: ao fechar, o foco vai para a foto dele na fileira
  useEffect(
    () => () => {
      if (document.activeElement === document.body) document.getElementById(idDoLink(post))?.focus();
    },
    [post],
  );
  return (
    <div className="destaque-aberto" role="dialog" aria-modal="true" aria-label={`Post em destaque: ${post.titulo}`} ref={ref}>
      <div className="destaque-aberto__coluna">
        <header className="cartao-post__topo">
          <Link className="cartao-post__autor" to={`/u/${autor.usuario}`}>
            <Avatar pessoa={autor} />
            <span className="cartao-post__quem">
              <span className="cartao-post__nome">
                <span className="pessoa__nome">{autor.nome}</span> <span className="cartao-post__rede">{redeDoPost(post)}</span>
              </span>
              <span className="destaque-aberto__selo">
                <Icone nome="estrela" cheio classe="ic--p" /> Post em destaque
              </span>
            </span>
          </Link>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={onFechar} data-foco-inicial />
        </header>
        <PreviaQueCurte post={post}>
          <h2 className="subtitulo" id={`post-aberto-${post.id}`}>
            {post.titulo}
          </h2>
        </PreviaQueCurte>
        <AcoesDoCartao post={post} idTitulo={`post-aberto-${post.id}`} />
      </div>
    </div>
  );
}

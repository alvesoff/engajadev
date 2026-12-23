// Post Destaque no alto do Feed: uma fileira de estrelas que rola para o lado, com quem postou, e o post em tela cheia ao tocar.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Avatar, BotaoIcone, useCamada } from './ui.jsx';
import { AcoesCartao, AutorPost, PreviaQueCurte } from './CartaoPost.jsx';
import { temImagem } from './PreviaDoLink.jsx';
import { pessoa } from '../dados.js';

export function FileiraDestaques({ posts }) {
  if (!posts.length) return null;
  return (
    <section className="destaques" aria-label="Posts em destaque">
      <ul>
        {posts.map((p) => {
          const autor = pessoa(p.autor);
          const primeiro = autor.nome.split(' ')[0];
          return (
            <li key={p.id}>
              {/* state: quem abriu por aqui fecha voltando, como o botão voltar do celular */}
              <Link className="destaques__item" to={{ pathname: `/feed/destaque/${p.id}`, search: window.location.search }} state={{ daFila: true }} aria-label={`${primeiro}, post em destaque: ${p.titulo}`}>
                <span className="destaques__anel">
                  <Avatar pessoa={autor} tamanho="g" />
                  <span className="destaques__estrela">
                    <Icone nome="estrela" cheio />
                  </span>
                </span>
                <span className="destaques__nome">{primeiro}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// O destaque aberto. Fica na tela até a pessoa fechar: X, Esc, voltar do celular ou, no computador, o clique fora.
export function DestaqueAberto({ post, onFechar }) {
  const ref = useRef(null);
  const [, refazer] = useState(0);
  useCamada(true, onFechar, ref);
  const idTitulo = `destaque-${post.id}`;
  const naCapa = !temImagem(post);
  const titulo = (
    <h2 className={`cartao-post__titulo ${post.titulo.length > 60 ? 'cartao-post__titulo--longo' : ''}`} id={idTitulo}>
      {post.titulo}
    </h2>
  );
  return (
    <>
      <div className="veu" onClick={onFechar} aria-hidden="true" />
      <div className="destaque-aberto" role="dialog" aria-modal="true" aria-labelledby={idTitulo} ref={ref}>
        <div className="cartao-post__topo">
          <AutorPost post={post} detalhe={post.quando} />
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={onFechar} data-foco-inicial />
        </div>
        <PreviaQueCurte post={post} titulo={naCapa && titulo} aoFalhar={() => refazer((n) => n + 1)} />
        {(!naCapa || post.resumo) && (
          <div className="cartao-post__texto">
            {!naCapa && titulo}
            {post.resumo && <p className="cartao-post__resumo">{post.resumo}</p>}
          </div>
        )}
        <AcoesCartao post={post} idTitulo={idTitulo} troca />
      </div>
    </>
  );
}

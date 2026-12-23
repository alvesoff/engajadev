// Feed simples: uma coluna, um cartão por post, do mais novo para o mais antigo, e no alto a fileira dos destaques.
// Na tela só há o cabeçalho, os destaques, os posts e a barra de baixo. Pontos, limites e quantos posts de hoje a pessoa já engajou ficam em Como
// pontuar e na Carteira. Ver uma rede só (/feed?rede=linkedin) fica nos três pontos de cada post; ligado, um botão no alto desfaz.
// O post abre na gaveta por cima do feed, em qualquer largura.
import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Erro, Vazio, Gaveta } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios } from '../componentes/Post.jsx';
import CartaoPost, { CartaoCarregando } from '../componentes/CartaoPost.jsx';
import { FileiraDestaques, DestaqueAberto } from '../componentes/Destaques.jsx';
import { POSTS, FEED_EXEMPLO, PLATAFORMAS, postsEmDestaque, post as acharPost, idadeMin } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { servidor } from '../fonte.js';
import '../estilos/escuro/feed/tokens.css';
import '../estilos/feed.css';

const nomeDaRede = (id) => (id === 'outra' ? 'Outros sites' : PLATAFORMAS[id].nome);


function GavetaPost({ post, comentar, onFechar }) {
  const navegar = useNavigate();
  const paginaInteira = () => navegar(`/p/${post.id}`);
  // veio do botão Comentar: o cursor já entra no campo (a gaveta, sozinha, põe o foco no Fechar)
  useEffect(() => {
    if (comentar) document.querySelector('.comentar-barra__campo')?.focus();
  }, [comentar]);
  return (
    <Gaveta
      titulo={`Post: ${post.titulo}`}
      onFechar={onFechar}
      classe="gaveta--leve gaveta--folha"
      cabeca={
        <>
          <span className="rotulo cresce">Post</span>
          <button type="button" className="btn btn--texto btn--texto-sem-linha oculto-celular" onClick={paginaInteira}>
            <Icone nome="expandir" /> Abrir em página inteira
          </button>
        </>
      }
    >
      <div className="detalhe-gaveta">
        <CabecaPost post={post} comoTitulo="h2" enxuta onPaginaInteira={paginaInteira} />
        <Comentarios key={post.id} post={post} modo="gaveta" />
      </div>
    </Gaveta>
  );
}

export default function FeedSimples() {
  const { id, destaqueId } = useParams();
  const { state, key } = useLocation();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarFeed());
  const rede = PLATAFORMAS[params.get('rede')] ? params.get('rede') : null;
  // Fechar volta de onde o post abriu; aberto pelo endereço ou de outra tela, vai para o Feed. Uma vez por abertura: dois Esc
  // seguidos sairiam do Feed.
  const fechou = useRef(null);
  const fechar = useCallback(() => {
    if (fechou.current === key) return;
    fechou.current = key;
    if (state?.doFeed) navegar(-1);
    else navegar(rede ? `/feed?rede=${rede}` : '/feed', { replace: true });
  }, [navegar, rede, state, key]);
  useEffect(() => {
    fechou.current = null; // avançar no navegador reabre a mesma entrada do histórico: ela precisa poder fechar de novo
  }, [key]);

  const pronto = fase !== 'carregando' && fase !== 'erro';
  const posts = pronto && fase !== 'vazio' ? POSTS.filter((p) => !FEED_EXEMPLO || FEED_EXEMPLO.includes(p.id)) : [];
  const quantos = { nenhum: 0, um: 1 }[params.get('destaque')];
  const destaques = posts.length ? postsEmDestaque().filter((p) => !rede || p.plataforma === rede).slice(0, quantos) : [];
  const destaqueAberto = destaques.find((p) => p.id === destaqueId);
  const lista = posts
    .filter((p) => !rede || p.plataforma === rede)
    .sort((a, b) => idadeMin(a.quando, a.hora) - idadeMin(b.quando, b.hora));
  const pedido = id && acharPost(id);

  return (
    <>
      <section className="feed-simples" aria-labelledby="feed-titulo">
        <h1 className="sr-only" id="feed-titulo">
          Feed
        </h1>
        <FileiraDestaques posts={destaques} />
        {rede && posts.length > 0 && (
          <Botao tipo="secundario" classe="feed-simples__rede" iconeFim="fechar" para="/feed">
            Só {nomeDaRede(rede)}
            <span className="sr-only">. Ver todos os posts</span>
          </Botao>
        )}
        {fase === 'carregando' && (
          <div className="feed-simples__lista" role="status">
            <span className="sr-only">Carregando posts…</span>
            {[0, 1].map((i) => (
              <div key={i} aria-hidden="true">
                <CartaoCarregando />
              </div>
            ))}
          </div>
        )}
        {fase === 'erro' && <Erro titulo="Não deu para carregar o feed" texto="A conexão falhou. Suas curtidas estão salvas; tente de novo em instantes." onTentar={tentar} reconectando={reconectando} />}
        {pronto && !posts.length && (
          <Vazio
            icone="feed"
            titulo="Nenhum post por aqui ainda"
            texto="Quando alguém postar um link, ele aparece aqui. Que tal ser a primeira pessoa?"
            acao={
              <Botao tipo="primario" para="/postar">
                Postar link
              </Botao>
            }
          />
        )}
        {posts.length > 0 && !lista.length && (
          <Vazio
            icone="feed"
            titulo={rede === 'outra' ? 'Ninguém postou de outros sites ainda' : `Ninguém postou do ${nomeDaRede(rede)} ainda`}
            texto="Quando alguém postar, aparece aqui."
            acao={
              <Botao tipo="secundario" para="/feed">
                Ver todos os posts
              </Botao>
            }
          />
        )}
        {lista.length > 0 && (
          <ul className="feed-simples__lista">
            {lista.map((p) => (
              <li key={p.id}>
                <CartaoPost post={p} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {destaqueAberto && <DestaqueAberto key={destaqueAberto.id} post={destaqueAberto} onFechar={fechar} />}
      {pedido && <GavetaPost key={pedido.id} post={pedido} comentar={!!state?.comentar} onFechar={fechar} />}
    </>
  );
}

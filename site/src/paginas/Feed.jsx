// Feed: os posts um embaixo do outro; no computador, dois por linha. Cada post é a capa do link (Capa.jsx), curtir, comentar e o que a pessoa escreveu.
// Comentar abre a conversa numa gaveta por cima (/feed/p/:id); tocar na capa abre o link original.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Erro } from '../componentes/ui.jsx';
import { Vazio, Gaveta } from '../componentes/ui-telas.jsx';
import { Coluna } from '../componentes/Coluna.jsx';
import { CabecaPost, Comentarios } from '../componentes/Post.jsx';
import { AzulDoRetrato } from '../componentes/Capa.jsx';
import { PostDoFeed, PostsCarregando } from '../componentes/PostDoFeed.jsx';
import { POSTS, post as acharPost, idadeMin } from '../dados.js';
import { postDestaque } from '../post-destaque.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import '../estilos/feed-largo.css';

// O post do endereço (/feed/p/:id). No modo api, o que não está na lista do feed (post antigo, aberto pelo perfil ou por um
// link) é buscado pelo id. fase: 'pronto' | 'buscando' | 'sumiu' (não existe ou saiu do ar) | 'falhou'.
function usePostDoEndereco(id) {
  const post = id ? acharPost(id) : undefined;
  const [busca, setBusca] = useState({});
  const [tentativa, setTentativa] = useState(0);
  const fase = busca.id === id ? busca.fase : 'buscando';
  const falta = API && !!id && !(post && (fase === 'pronto' || servidor.jaNoFeed(post)));
  useEffect(() => {
    if (!falta) return undefined;
    let vivo = true;
    const terminou = (nova) => vivo && setBusca({ id, fase: nova });
    setBusca({ id, fase: 'buscando' });
    servidor.carregarPost(id, { soPost: true }).then(
      (p) => terminou(p ? 'pronto' : 'sumiu'),
      (e) => vivo && setBusca({ id, fase: 'falhou', falha: e }),
    );
    return () => {
      vivo = false;
    };
  }, [id, falta, tentativa]);
  return { post, fase: post ? 'pronto' : !API ? 'sumiu' : fase === 'pronto' ? 'buscando' : fase, falha: busca.falha, tentar: () => setTentativa((n) => n + 1) };
}

// O lugar do post enquanto ele é buscado, se a busca falha ou se ele não existe mais (os mesmos textos da página inteira).
function SemPost({ fase, falha, tentar }) {
  if (fase === 'buscando') return <Carregando texto="Carregando o post" blocos={1} solto />;
  if (fase === 'falhou') return <Erro titulo="Não deu para abrir o post" falha={falha} onTentar={tentar} />;
  return (
    <Vazio
      icone="busca"
      titulo="Esse post não existe mais"
      texto="Ele pode ter sido removido por quem postou."
      acao={
        <Botao tipo="secundario" para="/feed">
          Voltar ao feed
        </Botao>
      }
    />
  );
}

// O feed vem em páginas: a seguinte é pedida quando a pessoa chega perto do fim. O botão fica para o teclado, para o leitor de
// tela e para tentar de novo quando a conexão falha.
function MaisPosts({ onChegou }) {
  const [fase, setFase] = useState('parado');
  const lugar = useRef(null);
  const trazer = useCallback(() => {
    // o botão sai enquanto carrega: quem estava nele pelo teclado segue no primeiro post que chegou (ou no botão, se falhou)
    const lista = lugar.current.parentElement;
    const noBotao = lugar.current.contains(document.activeElement);
    const quantos = lista.querySelectorAll('.post').length;
    const focar = (achar) => noBotao && setTimeout(() => achar()?.focus());
    setFase('carregando');
    servidor.carregarMaisPosts().then(
      () => {
        setFase('parado');
        onChegou();
        focar(() => lista.querySelectorAll('.post')[quantos]?.querySelector('a'));
      },
      () => {
        setFase('erro');
        focar(() => lista.querySelector('.posts__mais button'));
      },
    );
  }, [onChegou]);
  useEffect(() => {
    if (fase !== 'parado' || !window.IntersectionObserver) return undefined;
    const olho = new IntersectionObserver(([e]) => e.isIntersecting && trazer(), { rootMargin: '100% 0%' });
    olho.observe(lugar.current);
    return () => olho.disconnect();
  }, [fase, trazer]);
  return (
    <div className="posts__mais" ref={lugar}>
      {fase === 'carregando' && <PostsCarregando texto="Carregando mais posts" />}
      {fase === 'erro' && <p role="alert">Não deu para carregar mais posts.</p>}
      {fase !== 'carregando' && (
        <Botao tipo="secundario" icone={fase === 'erro' ? 'recarregar' : undefined} onClick={trazer}>
          {fase === 'erro' ? 'Tentar de novo' : 'Ver mais posts'}
        </Botao>
      )}
    </div>
  );
}

function GavetaPost({ busca, onFechar }) {
  const navegar = useNavigate();
  const { post } = busca;
  const paginaInteira = () => navegar(`/p/${post.id}`);
  return (
    <Gaveta
      titulo={post ? `Post: ${post.titulo}` : 'Post'}
      onFechar={onFechar}
      temEndereco
      classe="gaveta--leve gaveta--folha"
      cabeca={
        <>
          <span className="rotulo cresce">Post</span>
          {post && (
            <button type="button" className="btn btn--texto btn--texto-sem-linha oculto-celular" onClick={paginaInteira}>
              <Icone nome="expandir" /> Abrir em página inteira
            </button>
          )}
        </>
      }
    >
      {/* Uma coluna só (conteúdo, ações, comentários). Pontos deste post, quem postou e limites ficam na página inteira. */}
      <div className="detalhe-gaveta">
        {post ? (
          <>
            <CabecaPost post={post} enxuta onPaginaInteira={paginaInteira} />
            <Comentarios key={post.id} post={post} modo="gaveta" />
          </>
        ) : (
          <SemPost {...busca} />
        )}
      </div>
    </Gaveta>
  );
}

export default function Feed() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { fase, tentar, falha, reconectando } = useEstadoTela(450, () => servidor.carregarFeed(), undefined, ['feed']);
  const [, chegou] = useState(0);
  const onChegou = useCallback(() => chegou((n) => n + 1), []);
  // Aberto numa lista (a do Feed ou a do perfil), fechar é voltar para ela. Aberto pelo endereço, fica o Feed no lugar (replace:
  // o voltar do navegador não reabre a gaveta).
  const deUmaLista = !!useLocation().state?.volta;
  const fechar = useCallback(() => (deUmaLista ? navegar(-1) : navegar('/feed', { replace: true })), [navegar, deUmaLista]);
  const pedido = usePostDoEndereco(id);
  const pronto = fase !== 'carregando' && fase !== 'erro';
  // modo api: POSTS guarda também os posts abertos pelo id e os dos perfis; na lista entram só os das páginas já trazidas
  const posts = !pronto || fase === 'vazio' ? [] : POSTS.filter((p) => !API || servidor.jaNoFeed(p)).sort((a, b) => idadeMin(a.quando, a.hora) - idadeMin(b.quando, b.hora));
  // Quem trocou pontos pelo prêmio "Post em destaque" tem o post no alto por 24 h; é um post como os outros, sem selo.
  const premio = posts.length ? postDestaque() : null;
  if (premio?.motivo === 'premio' && premio.post) posts.unshift(...posts.splice(posts.findIndex((p) => p.id === premio.post.id), 1));
  return (
    <>
      <h1 className="sr-only">Feed</h1>
      <AzulDoRetrato />
      <Coluna classe="posts capas-iguais">
        {fase === 'carregando' && <PostsCarregando />}
        {fase === 'erro' && (
          <Erro titulo="Não deu para carregar o feed" falha={falha} texto="Suas curtidas e seus pontos estão salvos; tente de novo em instantes." onTentar={tentar} reconectando={reconectando} />
        )}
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
        {posts.map((p, i) => (
          <PostDoFeed key={p.id} post={p} primeira={i === 0} />
        ))}
        {API && posts.length > 0 && servidor.temMaisPosts() && <MaisPosts onChegou={onChegou} />}
      </Coluna>
      {id && (pedido.post || pronto) && <GavetaPost busca={pedido} onFechar={fechar} />}
    </>
  );
}

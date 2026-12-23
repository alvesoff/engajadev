// Feed simples, versão A: a fileira de destaques e, embaixo, uma coluna com um post por cartão e a prévia grande. Só o essencial: pontos, metas e limites ficam
// na Carteira e em Como pontuar. Tocar em comentar abre o post numa gaveta por cima da lista, em qualquer largura.
import { useCallback } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, BotaoIcone, Erro, Gaveta, Vazio } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios } from '../componentes/Post.jsx';
import CartaoPost, { CartaoCarregando } from '../componentes/CartaoPost.jsx';
import { DestaqueAberto, FileiraDestaques } from '../componentes/Destaques.jsx';
import { PLATAFORMAS, destaquesDoFeed, idadeMin, post as acharPost, postsDoFeed } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { servidor } from '../fonte.js';

const nomeDaRede = (id) => (id === 'outra' ? 'Outros sites' : PLATAFORMAS[id].nome);

function GavetaPost({ post, onFechar }) {
  const navegar = useNavigate();
  const paginaInteira = () => navegar(`/p/${post.id}`);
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
  const { id, destaque: idDestaque } = useParams();
  const { state } = useLocation();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarFeed());
  // A rede escolhida fica no endereço (?rede=linkedin): voltar desfaz a escolha, e abrir um post não a perde.
  const rede = PLATAFORMAS[params.get('rede')] ? params.get('rede') : 'todas';
  const setRede = (r) => setParams(r === 'todas' ? {} : { rede: r });
  const fechar = useCallback(() => navegar({ pathname: '/feed', search: window.location.search }), [navegar]);

  const pronto = fase !== 'carregando' && fase !== 'erro';
  const posts = pronto && fase !== 'vazio' ? [...postsDoFeed()].sort((a, b) => idadeMin(a.quando, a.hora) - idadeMin(b.quando, b.hora)) : [];
  const destaques = posts.length ? destaquesDoFeed(params.has('destaques') ? Number(params.get('destaques')) : undefined) : [];
  const lista = posts.filter((p) => rede === 'todas' || p.plataforma === rede);
  const pedido = pronto && id && acharPost(id);
  const emDestaque = pronto && idDestaque && acharPost(idDestaque);
  // Aberto pela fileira, fechar é voltar: o histórico não guarda um destaque já fechado.
  const fecharDestaque = () => (state?.daFila ? navegar(-1) : navegar({ pathname: '/feed', search: window.location.search }, { replace: true }));

  return (
    <>
      <div className="feed-simples">
        <h1 className="sr-only">Feed</h1>
        <FileiraDestaques posts={destaques} />
        {rede !== 'todas' && (
          <div className="feed-simples__rede">
            <p>Só {nomeDaRede(rede)}</p>
            <BotaoIcone icone="fechar" rotulo="Ver todas as redes" onClick={() => setRede('todas')} />
          </div>
        )}
        {fase === 'carregando' && (
          <div role="status">
            <span className="sr-only">Carregando posts…</span>
            <div className="destaques destaques--vaga" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className="esqueleto avatar avatar--g" />
              ))}
            </div>
            <div className="feed-simples__lista" aria-hidden="true">
              <CartaoCarregando />
              <CartaoCarregando />
            </div>
          </div>
        )}
        {fase === 'erro' && <Erro titulo="Não deu para carregar o feed" texto="A conexão falhou. Suas curtidas e seus pontos estão salvos; tente de novo em instantes." onTentar={tentar} reconectando={reconectando} />}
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
            titulo={rede === 'outra' ? 'Nenhum post de outros sites ainda' : `Nenhum post do ${nomeDaRede(rede)} ainda`}
            texto="Quando alguém postar um link de lá, ele aparece aqui."
            acao={
              <Botao tipo="secundario" onClick={() => setRede('todas')}>
                Ver todas as redes
              </Botao>
            }
          />
        )}
        {lista.length > 0 && (
          <ul className="feed-simples__lista">
            {lista.map((p) => (
              <li key={p.id}>
                <CartaoPost post={p} verSo={rede === 'todas' ? { nome: `Ver só ${nomeDaRede(p.plataforma)}`, onClick: () => setRede(p.plataforma) } : null} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {pedido && <GavetaPost post={pedido} onFechar={fechar} />}
      {emDestaque && <DestaqueAberto key={emDestaque.id} post={emDestaque} onFechar={fecharDestaque} />}
    </>
  );
}

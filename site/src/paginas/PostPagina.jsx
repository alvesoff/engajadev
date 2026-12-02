// Detalhe do post em página inteira ("Detalhe do post - final" no Penpot): post e comentários + coluna de pontos.
// No celular: post, card compacto de pontos, comentários, quem postou e limites.
import { Link, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Erro, Vazio } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios, PontosPost, QuemPostou, LimitesHoje } from '../componentes/Post.jsx';
import { post as acharPost } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';

export default function PostPagina() {
  const { id } = useParams();
  const p = acharPost(id);
  const { fase, tentar } = useEstadoTela();

  if (!p) {
    return (
      <div className="conteiner pagina">
        <Vazio icone="busca" titulo="Esse post não existe mais" texto="Ele pode ter sido removido por quem postou." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
      </div>
    );
  }

  return (
    <div className="conteiner pagina">
      <Link to="/feed" className="btn btn--texto btn--texto-sem-linha">
        <Icone nome="esquerda" /> Voltar ao feed
      </Link>
      <div className="grade-lateral">
        <div className="pilha pilha--g detalhe-post">
          {fase === 'carregando' && <Carregando texto="Carregando o post" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para abrir o post" onTentar={tentar} />}
          {(fase === 'pronto' || fase === 'vazio') && (
            <>
              <article className="card">
                <CabecaPost post={p} comoTitulo="h1" />
              </article>
              <div className="so-ate-desktop">
                <PontosPost post={p} />
              </div>
              <div className="card">
                <Comentarios key={fase} post={p} vazio={fase === 'vazio'} />
              </div>
            </>
          )}
        </div>
        <aside className="pilha pilha--g" aria-label="Pontos, autor e limites">
          <div className="oculto-ate-desktop">
            <PontosPost post={p} />
          </div>
          <QuemPostou post={p} />
          <LimitesHoje />
        </aside>
      </div>
    </div>
  );
}

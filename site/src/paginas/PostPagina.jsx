// Detalhe do post em página inteira ("Detalhe do post - final" no Penpot): post e comentários + coluna de pontos.
// Posts e posição de quem postou ficam junto do autor, no topo. No celular: post, comentários, card compacto de pontos e limites.
import { useParams } from 'react-router-dom';
import { Botao, Carregando, Erro, Vazio } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios, PontosPost, LimitesHoje } from '../componentes/Post.jsx';
import { post as acharPost } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';
import '../estilos/escuro/tokens.css';

export default function PostPagina() {
  const { id } = useParams();
  // modo api: o post (e os comentários) vêm do servidor; enquanto chegam, a página mostra o carregando
  const { fase, tentar } = useEstadoTela(450, () => servidor.carregarPost(id), id);
  const p = acharPost(id);

  if (API && !p && fase !== 'pronto') {
    return (
      <PaginaConteudo voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
        {fase === 'erro' ? (
          <Erro titulo="Não deu para abrir o post" onTentar={tentar} nivel={1} />
        ) : (
          <>
            <h1 className="sr-only">Post</h1>
            <Carregando texto="Carregando o post" blocos={2} />
          </>
        )}
      </PaginaConteudo>
    );
  }

  if (!p) {
    return (
      <PaginaConteudo >
<Vazio nivel={1} icone="busca" titulo="Esse post não existe mais" texto="Ele pode ter sido removido por quem postou." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
</PaginaConteudo>
    );
  }

  return (
    <PaginaConteudo rotuloLateral="Pontos e limites" lateral={<>
          <div className="oculto-ate-desktop">
            <PontosPost post={p} semComentarios={fase === 'vazio'} />
          </div>
          <LimitesHoje />
        </>} voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
<div className="pilha pilha--g detalhe-post">
          {fase === 'carregando' && (
            <>
              <h1 className="sr-only">Post</h1>
              <Carregando texto="Carregando o post" blocos={2} />
            </>
          )}
          {fase === 'erro' && <Erro titulo="Não deu para abrir o post" onTentar={tentar} nivel={1} />}
          {(fase === 'pronto' || fase === 'vazio') && (
            <>
              <article className="card">
                <CabecaPost post={p} comoTitulo="h1" comAutor semComentarios={fase === 'vazio'} />
              </article>
              <div className="card">
                <Comentarios key={fase} post={p} vazio={fase === 'vazio'} />
              </div>
              <div className="so-ate-desktop">
                <PontosPost post={p} semComentarios={fase === 'vazio'} />
              </div>
            </>
          )}
        </div>
</PaginaConteudo>
  );
}

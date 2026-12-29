// Detalhe do post em página inteira: a capa do Feed (que abre o link original), o texto, a linha de pontos e a conversa.
import { useParams } from 'react-router-dom';
import { Botao, Carregando, Erro, Vazio } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios, PontosPost } from '../componentes/Post.jsx';
import { AzulDoRetrato, Capa, partesDoPost, useFalhas } from '../componentes/Capa.jsx';
import { post as acharPost } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';
import '../estilos/feed.css';

function PostAberto({ post, semComentarios }) {
  const [falhou, aoFalhar] = useFalhas();
  const partes = partesDoPost(post, falhou);
  // o título aparece uma vez só: embaixo da capa quando ela não o mostra; senão, o h1 é só para o leitor de tela
  const topo = (
    <>
      <Capa post={post} partes={partes} onFalha={aoFalhar} primeira />
      {partes.tituloEmbaixo ? (
        <div className="post__texto">
          <h1>{partes.tituloEmbaixo}</h1>
        </div>
      ) : (
        <h1 className="sr-only">{post.titulo}</h1>
      )}
    </>
  );
  return (
    <article className="capa-post post">
      <AzulDoRetrato />
      <CabecaPost post={post} topo={topo} semComentarios={semComentarios} />
      <PontosPost post={post} semComentarios={semComentarios} />
    </article>
  );
}

export default function PostPagina() {
  const { id } = useParams();
  // modo api: o post (e os comentários) vêm do servidor; enquanto chegam, a página mostra o carregando
  const { fase, tentar } = useEstadoTela(450, () => servidor.carregarPost(id), id);
  const p = acharPost(id);

  if (API && !p && fase !== 'pronto') {
    return (
      <PaginaConteudo coluna classe="modelo--post" voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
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
      <PaginaConteudo coluna>
        <Vazio nivel={1} icone="busca" titulo="Esse post não existe mais" texto="Ele pode ter sido removido por quem postou." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
      </PaginaConteudo>
    );
  }

  return (
    <PaginaConteudo coluna classe="modelo--post" voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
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
              <PostAberto post={p} semComentarios={fase === 'vazio'} />
              <div className="card">
                <Comentarios key={fase} post={p} vazio={fase === 'vazio'} />
              </div>
            </>
          )}
        </div>
</PaginaConteudo>
  );
}

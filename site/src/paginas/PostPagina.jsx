// Detalhe do post em página inteira: a capa do Feed (que abre o link original), o texto, a linha de pontos e a conversa, que no
// computador fica ao lado.
import { useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Botao, Erro, Esqueleto, EsqueletoPost } from '../componentes/ui.jsx';
import { Vazio } from '../componentes/ui-telas.jsx';
import { CabecaPost, Comentarios, PontosPost } from '../componentes/Post.jsx';
import { AzulDoRetrato, Capa, partesDoPost, useFalhas } from '../componentes/Capa.jsx';
import { post as acharPost } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import '../estilos/feed.css';
import '../estilos/post.css';

// O post fica preso no alto enquanto a conversa rola ao lado, mas só se couber inteiro entre o topo e a barra de baixo: curtir e comentar
// nunca ficam escondidos. Se não couber, a página rola normal.
function useCabeNaJanela() {
  const ref = useRef(null);
  const [cabe, setCabe] = useState(false);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const el = ref.current;
    const medir = () => setCabe(parseFloat(getComputedStyle(el).top) + el.offsetHeight <= (document.querySelector('.barra-baixo')?.offsetTop || window.innerHeight));
    const olho = new ResizeObserver(medir);
    olho.observe(el);
    window.addEventListener('resize', medir);
    return () => {
      olho.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, []);
  return [ref, cabe];
}

function PostAberto({ post, semComentarios }) {
  const [ref, cabe] = useCabeNaJanela();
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
    <article ref={ref} className={`capa-post post ${cabe ? 'post--preso' : ''}`.trim()}>
      <AzulDoRetrato />
      <CabecaPost post={post} topo={topo} semComentarios={semComentarios} />
      <PontosPost post={post} semComentarios={semComentarios} />
    </article>
  );
}

export default function PostPagina() {
  const { id } = useParams();
  // modo api: o post (e os comentários) vêm do servidor; enquanto chegam, a página mostra o carregando
  const { fase, falha, tentar } = useEstadoTela(450, () => servidor.carregarPost(id), id);
  const p = acharPost(id);

  if ((API && !p && fase !== 'pronto') || (p && ['carregando', 'erro'].includes(fase))) {
    return (
      <PaginaConteudo coluna classe="modelo--post" voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}>
        {fase === 'erro' ? (
          <Erro titulo="Não deu para abrir o post" falha={falha} onTentar={tentar} nivel={1} />
        ) : (
          <>
            <h1 className="sr-only">Post</h1>
            {/* as mesmas duas partes de quando ele chega: o post e a conversa */}
            <div className="detalhe-post capas-iguais" role="status">
              <p className="sr-only">Carregando o post</p>
              <EsqueletoPost />
              <div className="card">
                <Esqueleto linhas={4} />
              </div>
            </div>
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
      <div className="detalhe-post capas-iguais">
        <PostAberto post={p} semComentarios={fase === 'vazio'} />
        <div className="card">
          <Comentarios key={`${p.id}-${fase}`} post={p} vazio={fase === 'vazio'} />
        </div>
      </div>
    </PaginaConteudo>
  );
}

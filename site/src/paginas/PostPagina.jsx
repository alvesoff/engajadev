// Detalhe do post em página inteira: Layout 1 "Leitura" com a lateral de pontos (aberto pela gaveta do feed).
import { Link, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Pessoa, Progresso, Carregando, Erro, Vazio } from '../componentes/ui.jsx';
import { CabecaPost, Comentarios } from '../componentes/Post.jsx';
import { post as acharPost, pessoa } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';

function Linha({ nome, valor, max, texto, variante }) {
  return (
    <div className="pilha pilha--p">
      <div className="linha entre">
        <span className="pessoa__nome">{nome}</span>
        <span className="mono">{texto}</span>
      </div>
      <Progresso valor={valor} max={max} rotulo={nome} variante={variante} />
    </div>
  );
}

export default function PostPagina() {
  const { id } = useParams();
  const p = acharPost(id);
  const { totais, limites } = useEstado();
  const { fase, tentar } = useEstadoTela();

  if (!p) {
    return (
      <div className="conteiner pagina">
        <Vazio icone="busca" titulo="Esse post não existe mais" texto="Ele pode ter sido removido por quem postou." acao={<Botao tipo="primario" para="/feed">Voltar ao feed</Botao>} />
      </div>
    );
  }
  const t = totais[p.id];
  const autor = pessoa(p.autor);
  const total = t.curtidas + t.comentarios * 3;

  return (
    <div className="conteiner pagina">
      <Link to="/feed" className="btn btn--texto">
        <Icone nome="esquerda" /> Voltar ao feed
      </Link>
      <div className="grade-lateral">
        <div className="pilha pilha--g">
          {fase === 'carregando' && <Carregando texto="Carregando o post" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para abrir o post" onTentar={tentar} />}
          {(fase === 'pronto' || fase === 'vazio') && (
            <>
              <article className="card">
                <CabecaPost post={p} comoTitulo="h1" />
              </article>
              <div className="card">
                <Comentarios post={fase === 'vazio' ? { ...p, id: 'sem-comentarios', autor: p.autor } : p} />
              </div>
            </>
          )}
        </div>
        <aside className="pilha pilha--g" aria-label="Pontos e limites">
          <section className="card pilha" aria-labelledby="pts-post">
            <h2 className="rotulo" id="pts-post">
              Pontos deste post
            </h2>
            <p className="numero">
              {total}
              <small>pts gerados</small>
            </p>
            <Linha nome="Comentários" valor={t.comentarios * 3} max={total} texto={`${t.comentarios} × 3 pts = ${t.comentarios * 3}`} />
            <Linha nome="Curtidas" valor={t.curtidas} max={total} texto={`${t.curtidas} × 1 pt = ${t.curtidas}`} />
            <div className="alerta alerta--ok">
              <Icone nome="raio" />
              <span>Comentar vale 3× mais que curtir: cada comentário útil rende +3 pts para você.</span>
            </div>
          </section>
          <section className="card pilha" aria-labelledby="quem-postou">
            <h2 className="rotulo" id="quem-postou">
              Quem postou
            </h2>
            <Pessoa pessoa={autor} meta={`${autor.posts} posts · ${autor.topGeral}º no placar`} tamanho="g" />
            <Botao tipo="secundario" bloco para={`/u/${autor.usuario}`}>
              Ver perfil de {autor.nome.split(' ')[0]}
            </Botao>
          </section>
          <section className="card pilha" aria-labelledby="limites-hoje">
            <h2 className="rotulo" id="limites-hoje">
              Seus limites de hoje
            </h2>
            <Linha nome="Comentários" valor={limites.comentarios} max={limites.comentariosMax} texto={`${limites.comentarios} de ${limites.comentariosMax}`} />
            <Linha nome="Curtidas" valor={limites.curtidas} max={limites.curtidasMax} texto={`${limites.curtidas} de ${limites.curtidasMax}`} />
            <p className="rotulo rotulo--neutro">Voltam a zero à meia-noite</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

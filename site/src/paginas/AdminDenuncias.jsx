// Admin · Denúncias: um card por post ou comentário denunciado, os mais denunciados primeiro, com os motivos e quem denunciou.
// Duas saídas, as duas com confirmação: manter (fecha as denúncias) ou remover (fecha junto e tira os pontos de quem escreveu).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Confirmar, Erro, Selo, Vazio } from '../componentes/ui.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { RemoverComentario, trecho } from '../componentes/AcoesComentario.jsx';
import { RemoverPost } from '../componentes/AcoesPost.jsx';
import { acoesAdmin, dataHora } from '../admin-acoes.js';
import { EU, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';

// Posts e comentários numa fila só, na mesma ordem em que o servidor manda cada uma.
const naFila = ({ fila, comentarios = [] }) =>
  [...fila, ...comentarios].sort((a, b) => b.total - a.total || Math.max(...b.denuncias.map((d) => d.criadoEm)) - Math.max(...a.denuncias.map((d) => d.criadoEm)));

export default soAdmin(function AdminDenuncias() {
  const { avisar } = useEstado();
  const { fase, dados, mudar, tentar } = useListaAdmin(acoesAdmin.denuncias);
  const [escolha, setEscolha] = useState(null); // { item, acao: 'manter' | 'remover' }
  const fila = fase === 'vazio' || !dados ? [] : naFila(dados);
  const fechar = () => setEscolha(null);
  const saiuDaFila = (texto) => () => {
    fechar();
    avisar(texto);
    const sem = (lista) => lista?.filter((x) => x !== escolha.item);
    mudar((d) => ({ ...d, fila: sem(d.fila), comentarios: sem(d.comentarios) }));
  };
  const jaTratada = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    tentar();
  };
  const { post: doPost, comentario: doComentario, total } = escolha?.item || {};
  const autor = (doComentario || doPost)?.autor;
  const oQue = doComentario ? 'comentário' : 'post';
  const remocao = { meu: autor?.usuario === EU.usuario, nomeAutor: autor?.nome, onFechar: fechar, onMudou: jaTratada };

  return (
    <PaginaAdmin
      secao="denuncias"
      titulo="Denúncias"
      apoio="Tudo continua no ar até você decidir. Só quem administra vê quem denunciou."
      acoes={
        dados && fase === 'pronto' && (
          <p className="equacao__termo equacao__termo--total">
            <b>{formatar(fila.length)}</b>
            <span>{umOuVarios(fila.length, 'item para conferir', 'itens para conferir')}</span>
          </p>
        )
      }
      depois={
        escolha &&
        (escolha.acao === 'manter' ? (
          <Confirmar
            titulo={`Manter este ${oQue}?`}
            rotulo={`Manter ${oQue}`}
            fazendo="Mantendo"
            acao={() => (doComentario ? acoesAdmin.manterComentario(doComentario.id) : acoesAdmin.manter(doPost.id))}
            onFeito={saiuDaFila(doComentario ? 'Comentário mantido' : 'Post mantido')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            {doComentario ? <p className="apoio">“{trecho(doComentario.texto)}”</p> : <p className="pessoa__nome">{doPost.titulo}</p>}
            <p className="legenda">
              O {oQue} fica no {doComentario ? 'post' : 'feed'} e {plural(total, 'denúncia sai', 'denúncias saem')} da fila.
            </p>
          </Confirmar>
        ) : doComentario ? (
          <RemoverComentario {...remocao} postId={doPost.id} id={doComentario.id} texto={doComentario.texto} onFeito={saiuDaFila('Comentário removido')} />
        ) : (
          <RemoverPost {...remocao} post={doPost} onFeito={saiuDaFila('Post removido')} />
        ))
      }
    >
      {fase === 'carregando' && <Carregando texto="Carregando as denúncias" blocos={2} />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar as denúncias" texto="A conexão falhou. Nada mudou; tente de novo." onTentar={tentar} />}
      {(fase === 'pronto' || fase === 'vazio') && fila.length === 0 && <Vazio icone="check" titulo="Nenhuma denúncia para conferir" texto="Quando alguém denunciar um post ou um comentário, ele aparece aqui." />}
      {fila.map((item) => {
        const { post, comentario, denuncias, motivos } = item;
        const id = comentario ? `denuncia-comentario-${comentario.id}` : `denuncia-${post.id}`;
        const nome = comentario ? `comentário de ${comentario.autor.nome}` : `post: ${post.titulo}`;
        return (
          <section key={id} className="card pilha" aria-labelledby={id}>
            <div className="pilha pilha--p">
              {comentario ? (
                <>
                  <h2 className="subtitulo" id={id}>
                    Comentário de <Link className="link-toque" to={`/u/${comentario.autor.usuario}`}>{comentario.autor.nome}</Link>
                  </h2>
                  <p className="legenda">
                    No post <Link className="link-toque" to={`/p/${post.id}`}>{post.titulo}</Link>
                  </p>
                  <p>“{comentario.texto}”</p>
                </>
              ) : (
                <>
                  <h2 className="subtitulo" id={id}>
                    <Link className="link-toque" to={`/p/${post.id}`}>
                      {post.titulo}
                    </Link>
                  </h2>
                  <p className="legenda">
                    De <Link className="link-toque" to={`/u/${post.autor.usuario}`}>{post.autor.nome}</Link>
                  </p>
                  <a className="btn btn--texto btn--texto-sem-linha" href={post.url} target="_blank" rel="noreferrer">
                    <Icone nome="externo" /> Abrir o link original
                    <span className="sr-only">(abre em nova aba)</span>
                  </a>
                </>
              )}
            </div>
            <p className="linha linha--p">
              <span className="pessoa__nome">{plural(item.total, 'denúncia', 'denúncias')}</span>
              {Object.entries(motivos).map(([chave, n]) => (
                <Selo key={chave} tipo="aviso">
                  {dados.motivos[chave] || chave}
                  {n > 1 && ` (${n})`}
                </Selo>
              ))}
            </p>
            <ul className="lista-div lista-admin">
              {denuncias.map((d) => (
                <li key={d.id}>
                  <p className="legenda">
                    <strong>{d.quem.nome}</strong>, {dataHora(d.criadoEm)}: {dados.motivos[d.motivo] || d.motivo}
                  </p>
                  {d.detalhe && <p>{d.detalhe}</p>}
                </li>
              ))}
            </ul>
            <div className="acoes-form">
              <Botao tipo="secundario" icone="check" aria-label={`Manter ${nome}`} onClick={() => setEscolha({ item, acao: 'manter' })}>
                {comentario ? 'Manter comentário' : 'Manter post'}
              </Botao>
              <Botao tipo="texto" classe="btn--texto-sem-linha" icone="lixeira" aria-label={`Remover ${nome}`} onClick={() => setEscolha({ item, acao: 'remover' })}>
                {comentario ? 'Remover comentário' : 'Remover post'}
              </Botao>
            </div>
          </section>
        );
      })}
    </PaginaAdmin>
  );
});

// Admin · Denúncias: um card por post denunciado, os mais denunciados primeiro, com os motivos e quem denunciou.
// Duas saídas, as duas com confirmação: manter o post (fecha as denúncias) ou remover (fecha junto e tira os pontos de quem postou).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Confirmar, Erro, Selo, Vazio } from '../componentes/ui.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { RemoverPost } from '../componentes/AcoesPost.jsx';
import { acoesAdmin, dataHora } from '../admin-acoes.js';
import { EU, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';

export default soAdmin(function AdminDenuncias() {
  const { avisar } = useEstado();
  const { fase, dados, mudar, tentar } = useListaAdmin(acoesAdmin.denuncias);
  const [escolha, setEscolha] = useState(null); // { item, acao: 'manter' | 'remover' }
  const fila = fase === 'vazio' ? [] : dados?.fila || [];
  const [feitas, setFeitas] = useState(0);
  const fechar = () => setEscolha(null);
  const saiuDaFila = (texto) => () => {
    fechar();
    avisar(texto);
    setFeitas((n) => n + 1);
    mudar((d) => ({ ...d, fila: d.fila.filter((x) => x.post.id !== escolha.item.post.id) }));
  };
  const jaTratada = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    setFeitas((n) => n + 1);
    tentar();
  };
  const autor = escolha?.item.post.autor;

  return (
    <PaginaAdmin
      secao="denuncias"
      versao={feitas}
      titulo="Denúncias"
      apoio="O post continua no ar até você decidir. Só quem administra vê quem denunciou."
      acoes={
        dados && fase === 'pronto' && (
          <p className="equacao__termo">
            <b>{formatar(fila.length)}</b>
            <span>{umOuVarios(fila.length, 'post para conferir', 'posts para conferir')}</span>
          </p>
        )
      }
      depois={
        escolha &&
        (escolha.acao === 'manter' ? (
          <Confirmar
            titulo="Manter este post?"
            rotulo="Manter post"
            fazendo="Mantendo"
            acao={() => acoesAdmin.manter(escolha.item.post.id)}
            onFeito={saiuDaFila('Post mantido')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            <p className="pessoa__nome">{escolha.item.post.titulo}</p>
            <p className="legenda">O post fica no feed e {plural(escolha.item.total, 'denúncia sai', 'denúncias saem')} da fila.</p>
          </Confirmar>
        ) : (
          <RemoverPost post={escolha.item.post} meu={autor.usuario === EU.usuario} nomeAutor={autor.nome} onFechar={fechar} onFeito={saiuDaFila('Post removido')} onMudou={jaTratada} />
        ))
      }
    >
      {fase === 'carregando' && <Carregando texto="Carregando as denúncias" blocos={2} />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar as denúncias" texto="A conexão falhou. Nenhum post mudou; tente de novo." onTentar={tentar} />}
      {(fase === 'pronto' || fase === 'vazio') && fila.length === 0 && <Vazio icone="check" titulo="Nenhuma denúncia para conferir" texto="Quando alguém denunciar um post, ele aparece aqui." />}
      {fila.map((item) => {
        const { post, denuncias, motivos } = item;
        const id = `denuncia-${post.id}`;
        return (
          <section key={post.id} className="card pilha" aria-labelledby={id}>
            <div className="pilha pilha--p">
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
              <Botao tipo="secundario" icone="check" aria-label={`Manter post: ${post.titulo}`} onClick={() => setEscolha({ item, acao: 'manter' })}>
                Manter post
              </Botao>
              <Botao tipo="texto" classe="btn--texto-sem-linha" icone="lixeira" aria-label={`Remover post: ${post.titulo}`} onClick={() => setEscolha({ item, acao: 'remover' })}>
                Remover post
              </Botao>
            </div>
          </section>
        );
      })}
    </PaginaAdmin>
  );
});

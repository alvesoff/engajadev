// Admin · Denúncias: um card por post, comentário ou perfil denunciado, os mais denunciados primeiro, com os motivos e quem
// denunciou. Duas saídas, as duas com confirmação: manter (fecha as denúncias) ou tirar do ar (fecha junto): o post ou o
// comentário é removido e quem escreveu perde os pontos; do perfil sai só a foto, ou o nome, a bio e a foto, e a conta continua.
// A segunda aba tem os posts que a moderação já removeu, para devolver um que saiu por engano.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Erro, Selo } from '../componentes/ui.jsx';
import { Chips, Confirmar, Vazio } from '../componentes/ui-telas.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { RemoverComentario, trecho } from '../componentes/AcoesComentario.jsx';
import { RemoverPost } from '../componentes/AcoesPost.jsx';
import { acoesAdmin, dataHora, NOME_NEUTRO } from '../admin-acoes.js';
import { comPts, EU, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { useDepoisDeDesenhar } from '../depois-de-desenhar.js';
import '../estilos/foto.css';

const ABAS = [
  { valor: 'conferir', nome: 'Para conferir' },
  { valor: 'removidos', nome: 'Posts removidos' },
];
// Posts, comentários e perfis numa fila só, na mesma ordem em que o servidor manda cada uma.
const ultima = (item) => Math.max(...item.denuncias.map((d) => d.criadoEm));
const naFila = ({ fila, comentarios = [], perfis = [] }) => [...fila, ...comentarios, ...perfis].sort((a, b) => b.total - a.total || ultima(b) - ultima(a));

const desde = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

// pontos: quantos quem postou perdeu na remoção; null = o post saiu antes de o site guardar esse número.
function sobreOsPontos({ pontos, autor }) {
  if (pontos === null) return `Ele saiu do ar antes de o site guardar os pontos, então os que ${autor.nome} perdeu não voltam.`;
  if (!pontos) return `Ele não tinha rendido pontos para ${autor.nome}.`;
  if (pontos === 1) return `O ponto que ${autor.nome} perdeu volta, até o limite do dia em que foi ganho.`;
  return `Os ${formatar(pontos)} pontos que ${autor.nome} perdeu voltam, até o limite do dia em que foram ganhos.`;
}

// A aba "Posts removidos": os que a moderação tirou do ar, com quem removeu. O que a própria pessoa apagou não aparece: só ela decide.
// aoMudar(): um post voltou, por aqui ou por outra pessoa. aoSair(): a lista foi buscada de novo ou esvaziou, e o foco precisa de um lugar fora dela.
function PostsRemovidos({ aoMudar, aoSair }) {
  const itens = useRef(null);
  const { avisar } = useEstado();
  const { fase, dados, mudar, falha, tentar } = useListaAdmin(acoesAdmin.removidos);
  const [escolhido, setEscolhido] = useState(null);
  const [buscandoMais, setBuscandoMais] = useState(false);
  const depoisDeDesenhar = useDepoisDeDesenhar();
  const lista = fase === 'vazio' ? [] : dados?.posts || [];
  const fechar = () => setEscolhido(null);
  const verMais = () => {
    setBuscandoMais(true);
    acoesAdmin
      .removidos({ antes: dados.proximo })
      .then(
        (r) => mudar((d) => ({ ...r, posts: [...d.posts, ...r.posts] })),
        (e) => avisar(e.message, null, { erro: true, acao: { rotulo: 'Tentar de novo', onClick: verMais } }),
      )
      .finally(() => setBuscandoMais(false));
  };
  const feito = ({ pontos }) => {
    fechar();
    avisar(pontos ? `Post de volta ao feed, com ${comPts(pontos)} para ${escolhido.autor.nome}` : 'Post de volta ao feed');
    aoMudar();
    // acabou a página e ainda há mais: busca os próximos
    if (dados.posts.length === 1) aoSair();
    if (dados.posts.length === 1 && dados.proximo) return tentar();
    // o foco vai para o post que ficou no lugar do devolvido (ou o anterior)
    const i = dados.posts.indexOf(escolhido);
    depoisDeDesenhar(() => (itens.current?.children[i] || itens.current?.children[i - 1])?.focus({ preventScroll: true }));
    return mudar((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== escolhido.id) }));
  };
  const jaMudou = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    aoMudar();
    aoSair();
    tentar();
  };

  if (fase === 'carregando') return <Carregando texto="Carregando os posts removidos" blocos={2} />;
  if (fase === 'erro') return <Erro titulo="Não deu para carregar os posts removidos" falha={falha} texto="Nada mudou; tente de novo." onTentar={tentar} />;
  if (!lista.length) return <Vazio icone="check" titulo="Nenhum post removido" texto="Os posts que a moderação tirar do ar ficam aqui e podem voltar." />;
  return (
    <>
      <ul className="card lista-div lista-admin" aria-label="Posts removidos" ref={itens}>
        {lista.map((p) => (
          <li key={p.id} tabIndex={-1} className="linha entre">
            <div className="pilha pilha--p lista-admin__texto">
              <h2 className="subtitulo">{p.titulo}</h2>
              <p className="legenda">
                De <Link className="link-toque" to={`/u/${p.autor.usuario}`}>{p.autor.nome}</Link> · removido em {dataHora(p.removidoEm)}
                {p.removidoPor && ` por ${p.removidoPor.nome}`}
              </p>
              <a className="btn btn--texto btn--texto-sem-linha" href={p.url} target="_blank" rel="noreferrer">
                <Icone nome="externo" /> Abrir o link original
                <span className="sr-only">(abre em nova aba)</span>
              </a>
            </div>
            {p.autor.usuario === EU.usuario ? (
              <p className="legenda">O post é seu: outra pessoa que administra precisa decidir.</p>
            ) : (
              <Botao tipo="secundario" icone="recarregar" aria-label={`Devolver ao feed: ${p.titulo}`} onClick={() => setEscolhido(p)}>
                Devolver ao feed
              </Botao>
            )}
          </li>
        ))}
      </ul>
      {dados.proximo && (
        <Botao tipo="secundario" classe="lista-admin__mais" onClick={verMais} carregando={buscandoMais} disabled={buscandoMais}>
          {buscandoMais ? 'Carregando' : 'Ver mais posts'}
        </Botao>
      )}
      {escolhido && (
        <Confirmar titulo="Devolver este post ao feed?" rotulo="Devolver ao feed" fazendo="Devolvendo" acao={() => acoesAdmin.devolver(escolhido.id)} onFeito={feito} onMudou={jaMudou} onFechar={fechar}>
          <p className="pessoa__nome">{escolhido.titulo}</p>
          <p className="legenda">O post volta para todo mundo, com as curtidas e os comentários que tinha. {sobreOsPontos(escolhido)}</p>
        </Confirmar>
      )}
    </>
  );
}

// Denúncia sobre a única pessoa que administra: o que tira o item da fila (remover o que é seu encerra a denúncia).
const SOZINHO = {
  post: 'você remover o post: abra o post no Feed e toque em Remover post.',
  comentário: 'você apagar o comentário: abra o post no Feed e toque em Apagar no seu comentário.',
  perfil: 'outra pessoa passar a administrar.',
};

// O id do título do item na fila.
const idDoItem = ({ post, comentario, perfil }) => (perfil ? `denuncia-perfil-${perfil.id}` : comentario ? `denuncia-comentario-${comentario.id}` : `denuncia-${post.id}`);

export default soAdmin(function AdminDenuncias() {
  const { avisar } = useEstado();
  const { fase, dados, mudar, falha, tentar } = useListaAdmin(acoesAdmin.denuncias);
  const [escolha, setEscolha] = useState(null); // { item, acao: 'manter' | 'remover' | 'foto' }
  const fila = fase === 'vazio' || !dados ? [] : naFila(dados);
  const [aba, setAba] = useState('conferir');
  const abas = useRef(null);
  const depoisDeDesenhar = useDepoisDeDesenhar();
  const focarAba = () => depoisDeDesenhar(() => abas.current?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }));
  const [feitas, setFeitas] = useState(0);
  const fechar = () => setEscolha(null);
  const saiuDaFila = (texto) => () => {
    fechar();
    // o item decidido some com o botão que tinha o foco: ele vai para o seguinte (ou o anterior) e, sem nenhum, para a aba
    const i = fila.indexOf(escolha.item);
    const vizinho = fila[i + 1] || fila[i - 1];
    if (vizinho) depoisDeDesenhar(() => document.getElementById(idDoItem(vizinho))?.closest('section').focus({ preventScroll: true }));
    else focarAba();
    avisar(texto);
    setFeitas((n) => n + 1);
    const sem = (lista) => lista?.filter((x) => x !== escolha.item);
    mudar((d) => ({ ...d, fila: sem(d.fila), comentarios: sem(d.comentarios), perfis: sem(d.perfis) }));
  };
  const buscarDeNovo = () => {
    setFeitas((n) => n + 1);
    tentar();
  };
  const jaTratada = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    focarAba();
    buscarDeNovo();
  };
  const { post: doPost, comentario: doComentario, perfil: doPerfil, total } = escolha?.item || {};
  const autor = (doComentario || doPost)?.autor;
  const oQue = doPerfil ? 'perfil' : doComentario ? 'comentário' : 'post';
  const onde = doPerfil ? 'como está' : doComentario ? 'no post' : 'no feed';
  const remocao = { meu: autor?.usuario === EU.usuario, nomeAutor: autor?.nome, onFechar: fechar, onMudou: jaTratada };

  return (
    <PaginaAdmin
      secao="denuncias"
      versao={feitas}
      titulo="Denúncias"
      apoio="Tudo continua no ar até você decidir. Só quem administra vê quem denunciou."
      acoes={
        dados && fase === 'pronto' && (
          <p className="equacao__termo">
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
            acao={() => (doPerfil ? acoesAdmin.manterPerfil(doPerfil.id) : doComentario ? acoesAdmin.manterComentario(doComentario.id) : acoesAdmin.manter(doPost.id))}
            onFeito={saiuDaFila(doPerfil ? 'Perfil mantido' : doComentario ? 'Comentário mantido' : 'Post mantido')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            {doComentario ? <p className="apoio">“{trecho(doComentario.texto)}”</p> : <p className="pessoa__nome">{doPerfil ? doPerfil.nome : doPost.titulo}</p>}
            <p className="legenda">
              O {oQue} fica {onde} e {plural(total, 'denúncia sai', 'denúncias saem')} da fila. Quem denunciou recebe um aviso.
            </p>
          </Confirmar>
        ) : escolha.acao === 'foto' ? (
          <Confirmar
            titulo="Tirar a foto deste perfil?"
            tipo="perigo"
            rotulo="Tirar a foto"
            fazendo="Tirando"
            acao={() => acoesAdmin.removerFoto(doPerfil.id)}
            onFeito={saiuDaFila('Foto removida')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            <p className="pessoa__nome">{doPerfil.nome}</p>
            <p className="legenda">
              A foto é apagada para todo mundo. Não tem volta. O nome e a bio continuam, a pessoa pode enviar outra foto, e {plural(total, 'denúncia sai', 'denúncias saem')} da fila.
            </p>
          </Confirmar>
        ) : doPerfil ? (
          <Confirmar
            titulo="Limpar este perfil?"
            tipo="perigo"
            rotulo="Limpar perfil"
            fazendo="Limpando"
            acao={() => acoesAdmin.limparPerfil(doPerfil.id)}
            onFeito={saiuDaFila('Perfil limpo')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            <p className="pessoa__nome">{doPerfil.nome}</p>
            <p className="legenda">
              O nome vira “{NOME_NEUTRO}”, a bio fica vazia e a foto é apagada, para todo mundo. Não tem volta. A conta, o @{doPerfil.usuario}, os posts e os pontos continuam, e a pessoa pode escrever outro nome em Minha conta.
            </p>
          </Confirmar>
        ) : doComentario ? (
          <RemoverComentario {...remocao} postId={doPost.id} id={doComentario.id} texto={doComentario.texto} pontuou={doComentario.pontuou} onFeito={saiuDaFila('Comentário removido')} />
        ) : (
          <RemoverPost {...remocao} post={doPost} onFeito={saiuDaFila('Post removido')} />
        ))
      }
    >
      <div ref={abas}>
        <Chips rotulo="O que mostrar" opcoes={ABAS} valor={aba} onChange={setAba} />
      </div>
      {/* o post devolvido pode trazer de volta à fila a denúncia de um comentário dele */}
      {aba === 'removidos' ? (
        <PostsRemovidos aoMudar={buscarDeNovo} aoSair={focarAba} />
      ) : (
        <>
          {fase === 'carregando' && <Carregando texto="Carregando as denúncias" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar as denúncias" falha={falha} texto="Nada mudou; tente de novo." onTentar={tentar} />}
          {(fase === 'pronto' || fase === 'vazio') && fila.length === 0 && <Vazio icone="check" titulo="Nenhuma denúncia para conferir" texto="Quando alguém denunciar um post, um comentário ou um perfil, ele aparece aqui." />}
          {fila.map((item) => {
            const { post, comentario, perfil, denuncias, motivos } = item;
            const id = idDoItem(item);
            const nome = perfil ? `perfil de ${perfil.nome}` : comentario ? `comentário de ${comentario.autor.nome}` : `post: ${post.titulo}`;
            const oQue = perfil ? 'perfil' : comentario ? 'comentário' : 'post';
            const meu = (perfil || (comentario || post).autor).usuario === EU.usuario;
            return (
              <section key={id} tabIndex={-1} className="card pilha" aria-labelledby={id}>
                <div className="pilha pilha--p">
                  {perfil ? (
                    <>
                      <h2 className="subtitulo" id={id}>
                        Perfil de <Link className="link-toque" to={`/u/${perfil.usuario}`}>{perfil.nome}</Link>
                      </h2>
                      <p className="legenda">
                        @{perfil.usuario} · conta criada em {desde(perfil.criadoEm)} · {plural(perfil.posts, 'post', 'posts')}
                      </p>
                      {perfil.foto && <img className="foto-perfil foto-perfil--denuncia" src={perfil.fotoGrande || perfil.foto} alt={`Foto do perfil de ${perfil.nome}`} />}
                      <p>{perfil.bio ? `Bio: “${perfil.bio}”` : 'Sem bio.'}</p>
                    </>
                  ) : comentario ? (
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
                        {/* no que é de quem está vendo, o servidor não diz quem denunciou */}
                        {d.quem && <strong>{d.quem.nome}, </strong>}
                        {dataHora(d.criadoEm)}: {dados.motivos[d.motivo] || d.motivo}
                      </p>
                      {d.detalhe && <p>{d.detalhe}</p>}
                    </li>
                  ))}
                </ul>
                {meu && (
                  <>
                    <p className="legenda">É sobre você, então quem denunciou não aparece. Outra pessoa que administra precisa decidir.</p>
                    <p className="legenda">Se só você administra, ela fica nesta lista até {SOZINHO[oQue]}</p>
                  </>
                )}
                {!meu && (
                  <div className="acoes-form">
                    <Botao tipo="secundario" icone="check" aria-label={`Manter ${nome}`} onClick={() => setEscolha({ item, acao: 'manter' })}>
                      Manter {oQue}
                    </Botao>
                    {perfil?.foto && (
                      <Botao tipo="texto" classe="btn--texto-sem-linha" aria-label={`Tirar a foto do ${nome}`} onClick={() => setEscolha({ item, acao: 'foto' })}>
                        Tirar só a foto
                      </Botao>
                    )}
                    <Botao tipo="texto" classe="btn--texto-sem-linha" icone="lixeira" aria-label={`${perfil ? 'Limpar' : 'Remover'} ${nome}`} onClick={() => setEscolha({ item, acao: 'remover' })}>
                      {perfil ? 'Limpar perfil' : `Remover ${oQue}`}
                    </Botao>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </PaginaAdmin>
  );
});

// Admin · Denúncias: um card por post ou perfil denunciado, os mais denunciados primeiro, com os motivos e quem denunciou.
// Duas saídas, as duas com confirmação: manter (fecha as denúncias) ou tirar do ar (fecha junto): o post é removido e quem postou
// perde os pontos; do perfil saem o nome e a bio, e a conta continua.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Carregando, Confirmar, Erro, Selo, Vazio } from '../componentes/ui.jsx';
import { PaginaAdmin, soAdmin, useListaAdmin } from '../componentes/Admin.jsx';
import { RemoverPost } from '../componentes/AcoesPost.jsx';
import { acoesAdmin, dataHora, NOME_NEUTRO } from '../admin-acoes.js';
import { EU, formatar, plural, umOuVarios } from '../dados.js';
import { useEstado } from '../estado.jsx';

// Posts e perfis numa fila só, na mesma ordem em que o servidor manda cada uma.
const ultima = (item) => Math.max(...item.denuncias.map((d) => d.criadoEm));
const naFila = ({ fila, perfis = [] }) => [...fila, ...perfis].sort((a, b) => b.total - a.total || ultima(b) - ultima(a));

const desde = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

export default soAdmin(function AdminDenuncias() {
  const { avisar } = useEstado();
  const { fase, dados, mudar, tentar } = useListaAdmin(acoesAdmin.denuncias);
  const [escolha, setEscolha] = useState(null); // { item, acao: 'manter' | 'remover' }
  const fila = fase === 'vazio' || !dados ? [] : naFila(dados);
  const [feitas, setFeitas] = useState(0);
  const fechar = () => setEscolha(null);
  const saiuDaFila = (texto) => () => {
    fechar();
    avisar(texto);
    setFeitas((n) => n + 1);
    const sem = (lista) => lista?.filter((x) => x !== escolha.item);
    mudar((d) => ({ ...d, fila: sem(d.fila), perfis: sem(d.perfis) }));
  };
  const jaTratada = (e) => {
    fechar();
    avisar(e.message, null, { erro: true });
    setFeitas((n) => n + 1);
    tentar();
  };
  const { post: doPost, perfil: doPerfil, total } = escolha?.item || {};
  const oQue = doPerfil ? 'perfil' : 'post';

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
            acao={() => (doPerfil ? acoesAdmin.manterPerfil(doPerfil.id) : acoesAdmin.manter(doPost.id))}
            onFeito={saiuDaFila(doPerfil ? 'Perfil mantido' : 'Post mantido')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            <p className="pessoa__nome">{doPerfil ? doPerfil.nome : doPost.titulo}</p>
            <p className="legenda">
              O {oQue} fica {doPerfil ? 'como está' : 'no feed'} e {plural(total, 'denúncia sai', 'denúncias saem')} da fila. Quem denunciou recebe um aviso.
            </p>
          </Confirmar>
        ) : doPerfil ? (
          <Confirmar
            titulo="Limpar nome e bio?"
            tipo="perigo"
            rotulo="Limpar nome e bio"
            fazendo="Limpando"
            acao={() => acoesAdmin.limparPerfil(doPerfil.id)}
            onFeito={saiuDaFila('Nome e bio limpos')}
            onMudou={jaTratada}
            onFechar={fechar}
          >
            <p className="pessoa__nome">{doPerfil.nome}</p>
            <p className="legenda">
              O nome vira “{NOME_NEUTRO}” e a bio fica vazia, para todo mundo. Não tem volta. A conta, o @{doPerfil.usuario}, os posts e os pontos continuam, e a pessoa pode escrever outro nome em Minha conta.
            </p>
          </Confirmar>
        ) : (
          <RemoverPost post={doPost} meu={doPost.autor.usuario === EU.usuario} nomeAutor={doPost.autor.nome} onFechar={fechar} onFeito={saiuDaFila('Post removido')} onMudou={jaTratada} />
        ))
      }
    >
      {fase === 'carregando' && <Carregando texto="Carregando as denúncias" blocos={2} />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar as denúncias" texto="A conexão falhou. Nada mudou; tente de novo." onTentar={tentar} />}
      {(fase === 'pronto' || fase === 'vazio') && fila.length === 0 && <Vazio icone="check" titulo="Nenhuma denúncia para conferir" texto="Quando alguém denunciar um post ou um perfil, ele aparece aqui." />}
      {fila.map((item) => {
        const { post, perfil, denuncias, motivos } = item;
        const id = perfil ? `denuncia-perfil-${perfil.id}` : `denuncia-${post.id}`;
        const nome = perfil ? `perfil de ${perfil.nome}` : `post: ${post.titulo}`;
        const meu = (perfil || post.autor).usuario === EU.usuario;
        return (
          <section key={id} className="card pilha" aria-labelledby={id}>
            <div className="pilha pilha--p">
              {perfil ? (
                <>
                  <h2 className="subtitulo" id={id}>
                    Perfil de <Link className="link-toque" to={`/u/${perfil.usuario}`}>{perfil.nome}</Link>
                  </h2>
                  <p className="legenda">
                    @{perfil.usuario} · conta criada em {desde(perfil.criadoEm)} · {plural(perfil.posts, 'post', 'posts')}
                  </p>
                  <p>{perfil.bio ? `Bio: “${perfil.bio}”` : 'Sem bio.'}</p>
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
            {meu && <p className="legenda">É sobre você, então quem denunciou não aparece.{perfil && ' Outra pessoa que administra precisa decidir.'}</p>}
            {!(meu && perfil) && (
              <div className="acoes-form">
                <Botao tipo="secundario" icone="check" aria-label={`Manter ${nome}`} onClick={() => setEscolha({ item, acao: 'manter' })}>
                  {perfil ? 'Manter perfil' : 'Manter post'}
                </Botao>
                <Botao tipo="texto" classe="btn--texto-sem-linha" icone="lixeira" aria-label={`${perfil ? 'Limpar nome e bio do' : 'Remover'} ${nome}`} onClick={() => setEscolha({ item, acao: 'remover' })}>
                  {perfil ? 'Limpar nome e bio' : 'Remover post'}
                </Botao>
              </div>
            )}
          </section>
        );
      })}
    </PaginaAdmin>
  );
});

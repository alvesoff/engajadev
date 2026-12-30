// Histórico: quem começou a seguir você e o que aconteceu nos seus posts. É a tela /notificacoes no celular e o painel do
// coração no computador (Coracao.jsx); o arranjo de cada um está em historico.css.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Avatar, Botao, Erro } from './ui.jsx';
import { Vazio } from './ui-telas.jsx';
import { IconeOrigem, siteDoPost } from './Capa.jsx';
import Icone from './Icone.jsx';
import Atalhos, { ATALHOS } from './Atalhos.jsx';
import { NOTIFICACOES, COMENTARIOS, POSTS, formatar, pessoa } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { segundoToque } from '../clique-duplo.js';
import { useSeguir } from '../seguir.js';
import { API } from '../fonte.js';
import { historicoDeExemplo } from '../exemplo-retrato.js';
import '../estilos/historico.css';

const ESPERA_EXEMPLO = 300;
const VAZIO = { seguidores: [], posts: [], avisos: [] };

function useHistorico() {
  const { carregarHistorico } = useEstado();
  const [params] = useSearchParams();
  const forcada = API ? null : params.get('estado'); // no exemplo, ?estado=carregando|vazio|erro mostra os estados
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState({ fase: 'carregando' });
  useEffect(() => {
    let vivo = true;
    if (forcada && !tentativa) {
      if (forcada === 'vazio') carregarHistorico(); // sem nada na lista, a bolinha também some
      setEstado({ fase: forcada === 'erro' ? 'erro' : forcada === 'vazio' ? 'pronto' : 'carregando', dados: VAZIO });
      return undefined;
    }
    setEstado({ fase: 'carregando' });
    const pedido = API
      ? carregarHistorico()
      : new Promise((ok) => setTimeout(ok, ESPERA_EXEMPLO)).then(() => {
          carregarHistorico();
          return historicoDeExemplo({ comentarios: COMENTARIOS, posts: POSTS, avisos: NOTIFICACOES });
        });
    pedido.then(
      (dados) => vivo && setEstado({ fase: 'pronto', dados }),
      (falha) => vivo && setEstado({ fase: 'erro', falha }),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa, carregarHistorico, forcada]);
  return { ...estado, tentar: () => setTentativa((n) => n + 1) };
}

// Seguir de volta. Não aparece enquanto não se sabe se você segue a pessoa.
function Seguir({ quem }) {
  const { seguir, enviando } = useSeguir();
  if (typeof quem.sigo !== 'boolean') return null;
  return (
    <button type="button" className="historico__seguir" aria-pressed={quem.sigo} aria-label={`Seguir ${quem.nome}`} aria-busy={enviando.has(quem.usuario) || undefined} onClick={(e) => !segundoToque(e) && seguir(quem.usuario)}>
      <Icone nome={quem.sigo ? 'app-seguindo' : 'app-seguir'} />
    </button>
  );
}

function Seguidor({ quem, quando }) {
  const p = pessoa(quem);
  const [falhas, setFalhas] = useState([]);
  const foto = [p.fotoGrande, p.foto].find((f) => f && !falhas.includes(f)); // quem enviou uma foto pequena só tem a do avatar
  return (
    <li>
      <Link className="historico__pessoa" to={`/u/${p.usuario}`}>
        <span className={`historico__foto ${foto && foto !== p.fotoGrande ? 'historico__foto--pequena' : ''}`.trim()}>{foto ? <img src={foto} alt="" onError={() => setFalhas((f) => [...f, foto])} /> : <Icone nome="app-perfil" />}</span>
        <span className="historico__nome">
          <b>{p.nome}</b>
          <span className="historico__quando">{quando}</span>
        </span>
      </Link>
      <Seguir quem={p} />
    </li>
  );
}

function MeuPost({ post, curtidas, comentarios }) {
  const quem = curtidas?.quem.map(pessoa).filter(Boolean) || [];
  const mais = curtidas ? curtidas.total - 1 : 0;
  return (
    <li className="meu-post">
      <Link className="meu-post__titulo" to={`/p/${post.id}`}>
        <span className="meu-post__origem">
          <IconeOrigem nome={post.plataforma} />
        </span>
        <span>
          <h3>{post.titulo}</h3>
          {post.url && <span className="historico__quando">{siteDoPost(post)}</span>}
        </span>
      </Link>
      {quem.length > 0 && (
        <p className="meu-post__curtidas">
          <span className="meu-post__fotos">
            {quem.slice(0, 3).map((p) => (
              <Avatar key={p.usuario} pessoa={p} tamanho="p" />
            ))}
          </span>
          <span>
            <b>
              {quem[0].nome}
              {mais > 0 && ` e mais ${formatar(mais)}`}
            </b>{' '}
            {mais > 0 ? 'curtiram' : 'curtiu'} <span className="historico__quando">{curtidas.quando}</span>
          </span>
        </p>
      )}
      {comentarios.length > 0 && (
        <ul>
          {comentarios.map((c) => {
            const p = pessoa(c.quem);
            return (
              <li key={c.id} className="meu-post__comentario">
                <Avatar pessoa={p} />
                <p>
                  <b>{p.nome}</b> comentou <span className="historico__quando">{c.quando}</span>
                  {c.texto && <span className="meu-post__fala">{c.texto}</span>}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

const Esqueleto = () => (
  <div role="status">
    <p className="sr-only">Carregando o histórico</p>
    <ul className="historico__gente" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>
          <span className="historico__pessoa">
            <span className="historico__foto esqueleto" />
            <span className="historico__nome">
              <span className="esqueleto esqueleto--linha" />
            </span>
          </span>
        </li>
      ))}
    </ul>
  </div>
);

export default function Historico({ naPagina = false }) {
  const { fase, dados, falha, tentar } = useHistorico();
  const Titulo = naPagina ? 'h1' : 'h2';
  const SubTitulo = naPagina ? 'h2' : 'h3';
  const vazio = fase === 'pronto' && !dados.seguidores.length && !dados.posts.length && !dados.avisos.length;
  return (
    <div className="historico">
      <Titulo className="historico__titulo">Histórico</Titulo>
      {fase === 'carregando' && <Esqueleto />}
      {fase === 'erro' && <Erro titulo="Não deu para carregar o histórico" falha={falha} onTentar={tentar} />}
      {vazio && (
        <Vazio
          icone="app-curtir"
          titulo="Nada por aqui ainda"
          texto="Quem começar a seguir você, curtir ou comentar seus posts aparece aqui."
          acao={
            <Botao tipo="primario" para="/postar">
              Postar link
            </Botao>
          }
        />
      )}
      {/* na tela inteira do computador, para onde ir enquanto não há nada (historico.css) */}
      {vazio && naPagina && (
        <div className="historico__outras">
          <Atalhos rotulo="Outras telas" itens={ATALHOS} />
        </div>
      )}
      {fase === 'pronto' && dados.seguidores.length > 0 && (
        <section>
          <SubTitulo>Começaram a seguir você</SubTitulo>
          <ul className="historico__gente">
            {dados.seguidores.map((s) => (
              <Seguidor key={s.quem} {...s} />
            ))}
          </ul>
        </section>
      )}
      {fase === 'pronto' && dados.posts.length > 0 && (
        <section>
          <SubTitulo>Nos seus posts</SubTitulo>
          <ul>
            {dados.posts.map((p) => (
              <MeuPost key={p.post.id} {...p} />
            ))}
          </ul>
        </section>
      )}
      {fase === 'pronto' && dados.avisos.length > 0 && (
        <section>
          <SubTitulo>Avisos</SubTitulo>
          <ul className="historico__avisos">
            {dados.avisos.map((n) => (
              <li key={n.id}>
                <Link to={n.para}>
                  {n.texto} <span className="historico__quando">{n.quando}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

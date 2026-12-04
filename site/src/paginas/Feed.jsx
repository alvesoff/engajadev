// Feed: "Feed v2 · Layout 1 · Lista densa" (Penpot, página "Feed - 5 layouts v2"), escolha da Gabriela.
// Uma folha só com divisórias, agrupada por dia ("Hoje · domingo, 6 de dezembro"); cada post é uma linha de leitura
// (autor, título, resumo) com as ações quietas à direita. Sem selos de pontos, sem cartão de pontos: o saldo fica no topo
// do app e a posição só no Placar. Lateral à direita: "Mais comentados hoje".
import { useMemo, useState, useCallback } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, BotaoIcone, Chips, Segmentado, Erro, Vazio, Gaveta, Assinatura } from '../componentes/ui.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';
import { LinhaPost, CabecaPost, Comentarios, nomeDaRede } from '../componentes/Post.jsx';
import { POSTS, REGRAS, post as acharPost, pessoa, plural, idadeMin, agruparPorDia, diaDoPost } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';

const FILTROS = [
  { valor: 'todas', nome: 'Todas' },
  { valor: 'linkedin', nome: 'LinkedIn' },
  { valor: 'devto', nome: 'Dev.to' },
  { valor: 'instagram', nome: 'Instagram' },
  { valor: 'x', nome: 'X' },
];
const ORDENS = [
  { valor: 'recentes', nome: 'Mais recentes' },
  { valor: 'engajados', nome: 'Mais engajados' },
];

// Lateral: os 3 posts de hoje com mais comentários.
function MaisComentados({ carregando }) {
  const { totais } = useEstado();
  if (carregando) {
    return (
      <section className="card mais-comentados" aria-label="Mais comentados hoje" aria-busy="true">
        <div className="esqueleto esqueleto--linha esqueleto--curta" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="mais-comentados__item" aria-hidden="true">
            <div className="esqueleto esqueleto--linha" />
            <div className="esqueleto esqueleto--linha esqueleto--curta" />
          </div>
        ))}
      </section>
    );
  }
  const hoje = POSTS.filter((p) => diaDoPost(p.quando).hoje)
    .map((p) => ({ p, n: totais[p.id]?.comentarios ?? p.comentarios }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 3);
  if (!hoje.length) return null;
  return (
    <section className="card mais-comentados" aria-labelledby="mais-comentados">
      <h2 className="rotulo" id="mais-comentados">
        Mais comentados hoje
      </h2>
      <ol className="mais-comentados__lista">
        {hoje.map(({ p, n }) => (
          <li key={p.id} className="mais-comentados__item">
            <Link className="mais-comentados__link" to={`/feed/p/${p.id}`}>
              {p.titulo}
            </Link>
            <span className="legenda">
              {pessoa(p.autor).nome} · {plural(n, 'comentário', 'comentários')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Carregando: a mesma folha, com linhas de esqueleto no lugar dos posts.
function ListaCarregando() {
  return (
    <div className="card lista-feed" role="status" aria-live="polite">
      <span className="sr-only">Carregando posts…</span>
      <Assinatura classe="assinatura--carregando lista-feed__assinatura" />
      <div className="lista-feed__dia" aria-hidden="true">
        <div className="esqueleto esqueleto--linha esqueleto--curta" />
      </div>
      <ul className="lista-feed__posts" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="linha-post linha-post--esqueleto">
            <span className="esqueleto avatar" />
            <div className="linha-post__corpo">
              <div className="esqueleto esqueleto--linha esqueleto--curta" />
              <div className="esqueleto esqueleto--titulo" />
              <div className="esqueleto esqueleto--linha" />
            </div>
            <div className="linha-post__acoes">
              <div className="esqueleto esqueleto--linha esqueleto--acoes" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GavetaPost({ id, onFechar, focar }) {
  const p = acharPost(id);
  const navegar = useNavigate();
  if (!p) return null;
  const rede = nomeDaRede(p.plataforma);
  const paginaInteira = () => navegar(`/p/${p.id}`);
  return (
    <Gaveta
      titulo={`Post: ${p.titulo}`}
      onFechar={onFechar}
      classe="gaveta--leve gaveta--folha"
      cabeca={
        <>
          <span className="rotulo cresce">Post · {rede}</span>
          <button type="button" className="btn btn--texto btn--texto-sem-linha oculto-celular" onClick={paginaInteira}>
            <Icone nome="expandir" /> Abrir em página inteira
          </button>
        </>
      }
    >
      {/* Decisão 6 da Gabriela: gaveta leve de 640 px, uma coluna só (conteúdo, ações, comentários).
          Pontos deste post, quem postou e limites ficam na lateral da página inteira. */}
      <div className="detalhe-gaveta">
        <CabecaPost post={p} comoTitulo="h2" enxuta onPaginaInteira={paginaInteira} />
        <Comentarios post={p} focar={focar} modo="gaveta" />
      </div>
    </Gaveta>
  );
}

export default function Feed() {
  const { id } = useParams();
  const local = useLocation();
  const navegar = useNavigate();
  const { fase, tentar } = useEstadoTela();
  const [filtro, setFiltro] = useState('todas');
  const [ordem, setOrdem] = useState('recentes');
  const [ordemAberta, setOrdemAberta] = useState(false);
  const fechar = useCallback(() => navegar('/feed'), [navegar]);

  const lista = useMemo(() => {
    const base = POSTS.filter((p) => filtro === 'todas' || p.plataforma === filtro);
    return ordem === 'engajados'
      ? [...base].sort((a, b) => b.curtidas * REGRAS.pontos.curtir + b.comentarios * REGRAS.pontos.comentar - (a.curtidas * REGRAS.pontos.curtir + a.comentarios * REGRAS.pontos.comentar))
      : [...base].sort((a, b) => idadeMin(a.quando) - idadeMin(b.quando));
  }, [filtro, ordem]);
  const mostrar = fase === 'vazio' ? [] : lista;
  const redes = new Set(POSTS.map((p) => p.plataforma)).size;
  const nomeFiltro = FILTROS.find((f) => f.valor === filtro).nome;
  // primeiro post da lista com espera de 10 s para curtir de novo (estado de exemplo do cooldown)
  const idEspera = lista[1]?.id;

  // sem nenhum post: o vazio traz o único "Postar link" e a lateral some (não há "mais comentados" num feed vazio)
  const semPosts = fase === 'vazio';
  const grupos = ordem === 'recentes' ? agruparPorDia(mostrar) : [{ chave: 'engajados', nome: 'Mais engajados da semana', hoje: false, posts: mostrar }];

  return (
    <PaginaLista
      classe={`modelo--feed ${fase === 'erro' || semPosts ? 'modelo--sem-lateral' : ''}`.trim()}
      rotulo="Comunidade"
      titulo="O que a comunidade está postando"
      apoio={
        fase === 'carregando'
          ? 'Carregando os posts da semana.'
          : fase === 'erro' || semPosts
            ? 'Curta e comente o que te ajudar.'
            : `${plural(POSTS.length, 'post', 'posts')} de ${redes} redes. Curta e comente o que te ajudar.`
      }
      acoes={
        !semPosts && (
          <Botao tipo="primario" iconeFim="direita" para="/postar" classe="feed__postar">
            Postar link
          </Botao>
        )
      }
      barra={
        <div className="barra-feed barra-feed--lista">
          <div className="barra-feed__filtros">
            <Chips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar por rede" />
            <BotaoIcone
              icone="baixo"
              rotulo={ordemAberta ? 'Fechar a ordem dos posts' : 'Ordenar os posts'}
              aria-expanded={ordemAberta}
              aria-controls="feed-ordem"
              className={`btn btn--icone barra-feed__mais ${ordemAberta ? 'barra-feed__mais--aberto' : ''}`.trim()}
              onClick={() => setOrdemAberta((a) => !a)}
            />
          </div>
          <div id="feed-ordem" className={`barra-feed__ordem ${ordemAberta ? 'barra-feed__ordem--aberta' : ''}`.trim()}>
            <Segmentado rotulo="Ordenar posts" valor={ordem} onChange={setOrdem} opcoes={ORDENS} />
          </div>
        </div>
      }
      lateral={fase === 'erro' || semPosts ? null : <MaisComentados carregando={fase === 'carregando'} />}
      rotuloLateral="Mais comentados hoje"
      aoVivo
      depois={id && <GavetaPost id={id} onFechar={fechar} focar={local.state?.comentar} />}
    >
      {fase === 'carregando' && <ListaCarregando />}
      {fase === 'erro' && (
        <div className="card lista-feed lista-feed--estado">
          <Erro titulo="Não deu para carregar o feed" texto="A conexão falhou. Suas curtidas e seus pontos estão salvos; tente de novo em instantes." onTentar={tentar} />
        </div>
      )}
      {fase !== 'carregando' && fase !== 'erro' && mostrar.length === 0 && (
        <div className="card lista-feed lista-feed--estado">
          {filtro === 'todas' ? (
            <Vazio
              icone="feed"
              titulo="Nenhum post por aqui ainda"
              texto="Quando alguém postar um link, ele aparece aqui. Que tal ser a primeira pessoa?"
              acao={
                <Botao tipo="primario" iconeFim="direita" para="/postar">
                  Postar link
                </Botao>
              }
            />
          ) : (
            <Vazio
              icone="feed"
              titulo={`Ninguém postou do ${nomeFiltro} esta semana`}
              texto={`Quando alguém postar um link do ${nomeFiltro}, ele aparece aqui. Que tal ser a primeira pessoa?`}
              acao={
                <Botao tipo="secundario" onClick={() => setFiltro('todas')}>
                  Ver todas as redes
                </Botao>
              }
            />
          )}
        </div>
      )}
      {(fase === 'pronto' || fase === 'vazio') && mostrar.length > 0 && (
        <div className="card lista-feed">
          {grupos.map((g) => (
            <section key={g.chave} className="lista-feed__grupo" aria-labelledby={`dia-${g.chave}`}>
              <div className="lista-feed__dia">
                <h2 className="lista-feed__nome-dia" id={`dia-${g.chave}`}>
                  {g.hoje && <Icone nome="atividade" classe="ic--p lista-feed__pulso" />}
                  {g.nome}
                </h2>
                <span className="legenda">{plural(g.posts.length, 'post', 'posts')}</span>
              </div>
              <ul className="lista-feed__posts">
                {g.posts.map((p) => (
                  <li key={p.id}>
                    <LinhaPost post={p} hora={ordem === 'recentes' ? diaDoPost(p.quando).hora : undefined} espera={p.id === idEspera ? 10 : undefined} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PaginaLista>
  );
}


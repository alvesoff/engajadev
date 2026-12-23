// Feed em dois painéis: "Para engajar hoje" (desenho em redesign-v3/01-feed).
// À esquerda, a fila: quantos posts de hoje já têm curtida e comentário seus, as abas Hoje, Todos e Mais engajados e, em cada
// post, o que falta fazer e quanto rende. À direita, o post aberto: conteúdo, link original, as duas ações e os comentários.
// Abaixo de 768 px só a fila aparece; tocar num post abre a gaveta que sobe de baixo.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Erro, Vazio, LinhasAcao, Gaveta, AvisoCarregando, Pessoa } from '../componentes/ui.jsx';
import { LinhaPost, PostDestaque, CabecaPost, Comentarios, ehMeu } from '../componentes/Post.jsx';
import { AcoesPost } from '../componentes/AcoesPost.jsx';
import { POSTS, PLATAFORMAS, REGRAS, DESTAQUE, postDestaque, post as acharPost, pessoa, plural, comPts, formatar, idadeMin, agruparPorDia, diaDoPost } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { servidor } from '../fonte.js';

// Todas as redes de PLATAFORMAS: no modo api, fonte-api.js junta as que o backend reconhece antes de esta tela carregar.
const FILTROS = [
  { valor: 'todas', nome: 'Todas as redes' },
  ...[...new Set(['linkedin', 'devto', 'instagram', 'x', ...Object.keys(PLATAFORMAS)])].map((id) => ({ valor: id, nome: PLATAFORMAS[id].nome })),
];

// A largura mínima dos dois painéis fica em tokens.css, junto do breakpoint que o CSS usa.
const larguraDosPaineis = () => window.matchMedia?.(`(min-width: ${getComputedStyle(document.documentElement).getPropertyValue('--dois-paineis').trim()})`);
function useDoisPaineis() {
  const [cabem, setCabem] = useState(() => !!larguraDosPaineis()?.matches);
  useEffect(() => {
    const m = larguraDosPaineis();
    if (!m) return undefined;
    const mudou = () => setCabem(m.matches);
    m.addEventListener('change', mudou);
    return () => m.removeEventListener('change', mudou);
  }, []);
  return cabem;
}

const deHoje = (p) => diaDoPost(p.quando, p.hora).hoje;
const pontosDe = (p) => p.curtidas * REGRAS.pontos.curtir + p.comentarios * REGRAS.pontos.comentar;

// Quantos posts de hoje já têm as duas ações. Os da própria pessoa não contam: neles não há o que engajar.
function Progresso({ carregando, semPosts }) {
  const { curtidos, comentados } = useEstado();
  const posts = semPosts ? [] : POSTS.filter((p) => deHoje(p) && !ehMeu(p));
  const feitos = posts.filter((p) => curtidos.has(p.id) && comentados.has(p.id)).length;
  const rende = `Curtir e comentar rende ${comPts(REGRAS.pontos.curtir + REGRAS.pontos.comentar)} por post.`;
  // enquanto carrega, a frase e a barra já ocupam o lugar delas: as abas e a fila não descem quando os posts chegam
  if (carregando) {
    return (
      <>
        <p className="legenda">Estamos buscando os posts de hoje. {rende}</p>
        <div className="fila__progresso" aria-hidden="true">
          <span />
        </div>
      </>
    );
  }
  return (
    <>
      <p className="legenda">
        {posts.length > 0 && `Você engajou em ${feitos} de ${plural(posts.length, 'post', 'posts')} de hoje. `}
        {rende}
      </p>
      {posts.length > 0 && (
        <div className="fila__progresso" aria-hidden="true">
          {posts.map((p, i) => (
            <span key={p.id} className={i < feitos ? 'fila__feito' : undefined} />
          ))}
        </div>
      )}
    </>
  );
}

// Post Destaque, no alto da fila: o post da semana com mais curtidas + comentários de outras pessoas, ou o do prêmio
// "Post em destaque" (critério em dados.js e no backend). Vale para qualquer aba e rede, e o post dele não se repete na
// lista. Sem destaque, só uma linha discreta diz o que aparece aqui.
function Destaque({ destaque: d, abertoId }) {
  if (!d?.post) {
    return (
      <section className="fila__destaque-vazio" aria-label="Destaque da semana">
        <p className="legenda">Ainda sem destaque. O post desta semana com mais curtidas e comentários de outras pessoas aparece aqui.</p>
      </section>
    );
  }
  return (
    <section className="fila__destaque" aria-labelledby="destaque-nome">
      <PostDestaque post={d.post} motivo={d.motivo} aberto={abertoId === d.post.id} />
    </section>
  );
}

function FilaCarregando() {
  return (
    <div role="status">
      <AvisoCarregando texto="Carregando posts" />
      <div className="fila__destaque" aria-hidden="true">
        <div className="esqueleto esqueleto--bloco" />
      </div>
      <ul className="lista-feed__posts" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="linha-post">
            <span className="bolinha" />
            <div className="linha-post__corpo">
              <div className="esqueleto esqueleto--linha esqueleto--curta" />
              <div className="esqueleto esqueleto--titulo" />
              <div className="esqueleto esqueleto--linha esqueleto--curta" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Fim da fila: com poucos posts, o resto da coluna diz quanto ainda dá para ganhar hoje e por onde seguir. O número e a barra
// são o limite diário de quem engaja (o mesmo da Carteira); sem teto nas regras, só o que já entrou hoje.
// hoje = os posts de hoje de todas as redes, só na aba Hoje; naRede = nome e valor da rede do filtro, se houver.
// "Você viu tudo de hoje" só aparece quando não falta curtir nem comentar em nenhuma rede; se falta só fora do filtro, o
// título diz que acabou naquela rede.
function FimDaFila({ hoje, naRede, outros, onVerTodos }) {
  const { limites, curtidos, comentados } = useEstado();
  const pendentes = hoje?.filter((p) => !ehMeu(p) && !(curtidos.has(p.id) && comentados.has(p.id)));
  const faltaNaLista = pendentes?.some((p) => !naRede || p.plataforma === naRede.valor);
  const titulo = !hoje
    ? 'Fim da lista'
    : faltaNaLista
      ? 'Fim da lista de hoje'
      : pendentes.length
        ? `Você viu tudo do ${naRede.nome} hoje`
        : 'Você viu tudo de hoje';
  const { engajador: ganhos, engajadorMax: teto } = limites;
  const falta = Math.max(0, teto - ganhos);
  return (
    <section className="fila__fim" aria-labelledby="fim-da-fila">
      <h2 className="subtitulo" id="fim-da-fila">
        {titulo}
      </h2>
      {teto > 0 && !falta ? (
        <p className="apoio">Você chegou ao limite de {comPts(teto)} de hoje. Curtir e comentar volta a render à meia-noite.</p>
      ) : (
        <p>
          <strong className="fila__fim-pts">{comPts(teto ? falta : ganhos)}</strong> {teto ? 'ainda dá para ganhar hoje' : 'ganhos hoje, sem teto'}
        </p>
      )}
      {teto > 0 && (
        <>
          <div className="fila__progresso" aria-hidden="true">
            <span className="fila__feito" style={{ flexGrow: Math.min(ganhos, teto) }} />
            <span style={{ flexGrow: falta }} />
          </div>
          <p className="legenda num">
            {formatar(ganhos)} de {comPts(teto)} curtindo e comentando
          </p>
        </>
      )}
      <div className="linha linha--p">
        {outros > 0 && (
          <Botao tipo="secundario" onClick={onVerTodos}>
            Ver mais {plural(outros, 'post', 'posts')}
          </Botao>
        )}
        <Botao tipo={outros > 0 ? 'texto' : 'secundario'} icone="mais" para="/postar">
          Postar link
        </Botao>
      </div>
    </section>
  );
}

// O caminho do primeiro post, ao lado do vazio do feed: o que acontece depois de postar e o que quem postou ganha.
const caminhoDoPost = () => [
  { nome: 'Você cola o link', icone: 'link', legenda: 'de um post público seu' },
  { nome: 'Alguém curte', icone: 'coracao', acao: 'curtidaRecebida', legenda: 'você ganha por curtida', pts: REGRAS.pontos.curtidaRecebida },
  { nome: 'Alguém comenta', icone: 'comentario', acao: 'comentarioRecebido', legenda: 'você ganha por comentário', pts: REGRAS.pontos.comentarioRecebido },
  { nome: 'O mais engajado vira destaque', icone: 'raio', legenda: 'o post da semana fica no alto do feed' },
];

// Painel da direita: o post aberto.
function Leitura({ post }) {
  const autor = pessoa(post.autor);
  const rede = PLATAFORMAS[post.plataforma];
  return (
    <article className="leitura__post" aria-labelledby="leitura-titulo">
      <div className="leitura__autor">
        <Pessoa pessoa={autor} meta={[`@${autor.usuario}`, autor.cidade, post.quando].filter(Boolean).join(' · ')} />
        {autor.topGeral && <span className="selo selo--info">{autor.topGeral}º no placar</span>}
      </div>
      <div className="pilha">
        <h2 className="titulo" id="leitura-titulo">
          {post.titulo}
        </h2>
        {post.resumo && <p className="apoio">{post.resumo}</p>}
      </div>
      <a className="link-original leitura__link" href={`https://${post.url}`} target="_blank" rel="noreferrer">
        <span className={`plataforma__logo link-original__logo ${rede.classe}`} aria-hidden="true">
          {rede.sigla}
        </span>
        <span className="pilha pilha--junta cresce">
          <span className="pessoa__nome">
            Ler no {rede.nome} <span className="sr-only">(abre em nova aba)</span>
          </span>
          <span className="mono leitura__url" title={post.url}>
            {post.url}
          </span>
        </span>
        <Icone nome="externo" />
      </a>
      <Comentarios post={post} modo="painel" />
      <div className="linha entre">
        <Link className="btn btn--texto btn--texto-sem-linha" to={`/p/${post.id}`}>
          <Icone nome="expandir" /> Abrir em página inteira
        </Link>
        <span className="linha linha--p">
          <AcoesPost post={post} />
        </span>
      </div>
    </article>
  );
}

function GavetaPost({ post, onFechar }) {
  const navegar = useNavigate();
  const paginaInteira = () => navegar(`/p/${post.id}`);
  return (
    <Gaveta
      titulo={`Post: ${post.titulo}`}
      onFechar={onFechar}
      classe="gaveta--leve gaveta--folha"
      cabeca={
        <>
          <span className="rotulo cresce">Post</span>
          <button type="button" className="btn btn--texto btn--texto-sem-linha oculto-celular" onClick={paginaInteira}>
            <Icone nome="expandir" /> Abrir em página inteira
          </button>
        </>
      }
    >
      {/* Uma coluna só (conteúdo, ações, comentários). Pontos deste post, quem postou e limites ficam na página inteira. */}
      <div className="detalhe-gaveta">
        <CabecaPost post={post} comoTitulo="h2" enxuta onPaginaInteira={paginaInteira} />
        <Comentarios key={post.id} post={post} modo="gaveta" />
      </div>
    </Gaveta>
  );
}

export default function Feed() {
  const { id } = useParams();
  const navegar = useNavigate();
  const doisPaineis = useDoisPaineis();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarFeed());
  const [rede, setRede] = useState('todas');
  const [escolhida, setAba] = useState(null);
  const [params] = useSearchParams();
  const fechar = useCallback(() => navegar('/feed'), [navegar]);

  const pronto = fase !== 'carregando' && fase !== 'erro';
  const posts = pronto && fase !== 'vazio' ? [...POSTS].sort((a, b) => idadeMin(a.quando, a.hora) - idadeMin(b.quando, b.hora)) : [];
  const daRede = posts.filter((p) => rede === 'todas' || p.plataforma === rede);
  const hoje = daRede.filter(deHoje);
  // sem escolha da pessoa, a fila abre em Hoje; num dia em que ninguém postou, em Todos
  const aba = escolhida || (posts.some(deHoje) ? 'hoje' : 'todos');
  const lista = aba === 'hoje' ? hoje : aba === 'todos' ? daRede : [...daRede].sort((a, b) => pontosDe(b) - pontosDe(a));
  // O destaque já está no alto da fila: sai da lista, para o mesmo post não aparecer duas vezes (as abas seguem contando ele).
  const destaque = pronto && posts.length && params.get('destaque') !== 'nenhum' ? postDestaque() : null;
  const naLista = lista.filter((p) => p.id !== destaque?.post?.id);
  const abas = [
    { valor: 'hoje', nome: 'Hoje', n: hoje.length },
    { valor: 'todos', nome: 'Todos', n: daRede.length },
    { valor: 'engajados', nome: 'Mais engajados' },
  ];
  const pedido = id && acharPost(id);
  const aberto = doisPaineis && pronto ? pedido || lista[0] || posts[0] : null;
  const semPosts = fase === 'erro' || (pronto && !posts.length); // sem post na tela, também não há o que filtrar

  // outro post no painel: a leitura recomeça do alto (a fila fica onde estava)
  useEffect(() => {
    if (doisPaineis && id && window.scrollY) window.scrollTo(0, 0);
  }, [doisPaineis, id]);

  const nomeRede = FILTROS.find((f) => f.valor === rede).nome;
  const linha = (p, titulo) => (
    <li key={p.id}>
      <LinhaPost post={p} hora={aba === 'todos' ? diaDoPost(p.quando, p.hora).hora : undefined} aberto={aberto?.id === p.id} titulo={titulo} />
    </li>
  );

  return (
    <>
      <div className={`modelo modelo--paineis ${semPosts ? 'modelo--sem-leitura' : ''}`.trim()}>
        <section className="fila" aria-label="Posts para engajar">
          <div className="fila__cabeca">
            <div className="fila__titulo">
              <h1 className="titulo">Para engajar hoje</h1>
              {!semPosts && (
                <select className="fila__rede" aria-label="Filtrar por rede" value={rede} onChange={(e) => setRede(e.target.value)}>
                  {FILTROS.map((f) => (
                    <option key={f.valor} value={f.valor}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <Progresso carregando={fase === 'carregando'} semPosts={semPosts} />
            {!semPosts && (
              <div className="fila__abas" role="group" aria-label="Quais posts mostrar">
                {abas.map((a) => (
                  <button key={a.valor} type="button" aria-pressed={aba === a.valor} onClick={() => setAba(a.valor)}>
                    {a.nome}{' '}
                    {pronto && a.n !== undefined && <span className="num">{a.n}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* key: o vazio e o erro trocam o esqueleto inteiro, em vez de empurrar o que já estava na tela */}
          <div className="fila__lista" key={semPosts ? 'sem' : 'com'}>
            {fase === 'carregando' && <FilaCarregando />}
            {pronto && posts.length > 0 && !DESTAQUE.falhou && <Destaque destaque={destaque} abertoId={aberto?.id} />}
            {fase === 'erro' && (
              <Erro titulo="Não deu para carregar o feed" texto="A conexão falhou. Suas curtidas e seus pontos estão salvos; tente de novo em instantes." onTentar={tentar} reconectando={reconectando} />
            )}
            {pronto && !lista.length &&
              (rede !== 'todas' ? (
                <Vazio
                  icone="feed"
                  titulo={`Ninguém postou do ${nomeRede} ${aba === 'hoje' ? 'hoje' : 'por aqui ainda'}`}
                  texto={`Quando alguém postar um link do ${nomeRede}, ele aparece aqui.`}
                  acao={
                    <Botao tipo="secundario" onClick={() => setRede('todas')}>
                      Ver todas as redes
                    </Botao>
                  }
                />
              ) : posts.length ? (
                <Vazio
                  icone="feed"
                  titulo="Ninguém postou hoje ainda"
                  texto="Os posts dos outros dias também rendem pontos."
                  acao={
                    <Botao tipo="secundario" onClick={() => setAba('todos')}>
                      Ver todos os posts
                    </Botao>
                  }
                />
              ) : (
                <Vazio
                  icone="feed"
                  titulo="Nenhum post por aqui ainda"
                  texto="Quando alguém postar um link, ele aparece aqui. Que tal ser a primeira pessoa?"
                  acao={
                    <Botao tipo="primario" para="/postar">
                      Postar link
                    </Botao>
                  }
                >
                  <LinhasAcao rotulo="O caminho do seu post" itens={caminhoDoPost()} />
                </Vazio>
              ))}
            {naLista.length > 0 &&
              (aba === 'todos' ? (
                agruparPorDia(naLista).map((g) => (
                  <section key={g.chave} aria-labelledby={`dia-${g.chave}`}>
                    <h2 className="lista-feed__nome-dia" id={`dia-${g.chave}`}>
                      {g.nome}
                    </h2>
                    <ul className="lista-feed__posts">{g.posts.map((p) => linha(p, 'h3'))}</ul>
                  </section>
                ))
              ) : (
                <ul className="lista-feed__posts">{naLista.map((p) => linha(p))}</ul>
              ))}
            {lista.length > 0 && (
              <FimDaFila
                hoje={aba === 'hoje' ? posts.filter(deHoje) : null}
                naRede={rede === 'todas' ? null : { valor: rede, nome: nomeRede }}
                outros={aba === 'hoje' ? daRede.length - hoje.length : 0}
                onVerTodos={() => setAba('todos')}
              />
            )}
          </div>
        </section>
        {doisPaineis && !semPosts && (
          <section className="leitura" aria-label="Post aberto" aria-busy={!aberto || undefined}>
            {aberto ? (
              <Leitura key={aberto.id} post={aberto} />
            ) : (
              <div className="leitura__post" aria-hidden="true">
                <div className="esqueleto esqueleto--linha esqueleto--curta" />
                <div className="esqueleto esqueleto--titulo" />
                <div className="esqueleto esqueleto--linha" />
                <div className="esqueleto esqueleto--bloco" />
              </div>
            )}
          </section>
        )}
      </div>
      {pedido && !doisPaineis && <GavetaPost post={pedido} onFechar={fechar} />}
    </>
  );
}

// Perfil: quem é a pessoa num cartão só, o Placar numa linha própria e as abas (Posts e Atividade). No Posts, o mais recente é o cartão do
// Feed e os outros são linhas. No computador largo, a pessoa e o Placar ficam à esquerda e as abas à direita.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Avatar, Erro } from '../componentes/ui.jsx';
import { Abas, Vazio, Gaveta, Pessoa, AcaoCurtir, AcaoComentar } from '../componentes/ui-telas.jsx';
import { AzulDoRetrato, IconeOrigem, redeDoPost } from '../componentes/Capa.jsx';
import { PostDoFeed, PostsCarregando } from '../componentes/PostDoFeed.jsx';
import BotaoSeguir from '../componentes/Seguir.jsx';
import { POSTS, PLATAFORMAS, COMENTARIOS, EXTRATO, REGRAS, pessoa, formatar, umOuVarios, plural, comPts } from '../dados.js';
import { useListaSeguir, useSeguir } from '../seguir.js';
import '../estilos/pessoas-preto.css';
import '../estilos/perfil-preto.css';
import '../estilos/perfil-abas.css';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo } from '../componentes/ModelosDePagina.jsx';
import { MenuPerfil } from '../componentes/MenuConta.jsx';
import Atalhos, { ATALHOS } from '../componentes/Atalhos.jsx';
import { DenunciarPerfil } from '../componentes/AcoesPerfil.jsx';

// Número curto para seguidores e seguindo: 980, 12 mil, 1,2 mi.
const formatarCurto = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : n >= 1e4 ? `${Math.floor(n / 1e3)} mil` : formatar(n));

// O lugar de um texto que ainda vem: uma barra de n espaços, com a altura da letra que vai entrar ali.
const Vulto = ({ n }) => <span className="esqueleto">{'\u00a0'.repeat(n)}</span>;
const VultoBio = () => (
  <p className="perfil-topo__bio" aria-hidden="true">
    <Vulto n={56} />
    <br />
    <Vulto n={32} />
  </p>
);

// O cartão da pessoa enquanto não se sabe nada dela: a mesma forma, para nada pular quando ela chega.
const PessoaCarregando = () => (
  <div className="perfil-topo" aria-hidden="true">
    <div className="perfil-topo__pessoa">
      <span className="esqueleto avatar avatar--xg" />
      <div>
        <p className="perfil-topo__nome">
          <Vulto n={22} />
        </p>
        <p className="perfil-topo__arroba">
          <Vulto n={24} />
        </p>
      </div>
    </div>
    <VultoBio />
    <ul className="perfil-topo__numeros">
      {[13, 20, 16].map((n) => (
        <li key={n}>
          <span>
            <Vulto n={n} />
          </span>
        </li>
      ))}
    </ul>
    <div className="perfil-topo__acoes">
      <span className="esqueleto perfil-topo__espera" />
      <span className="btn btn--texto">
        <Vulto n={32} />
      </span>
    </div>
  </div>
);

// O post aberto por último numa destas listas: ao voltar dele, o foco vai para o link por onde a pessoa saiu.
let aberto = null;
function useVoltaAoPost(id) {
  const link = useRef(null);
  const voltou = useNavigationType() === 'POP';
  useEffect(() => {
    if (aberto !== id) return;
    aberto = null;
    if (voltou && document.activeElement === document.body) link.current.focus({ preventScroll: true });
  }, [id, voltou]);
  return {
    ref: link,
    onClick: () => {
      aberto = id;
    },
  };
}

// O mais recente: o mesmo cartão do Feed.
const PostRecente = ({ post }) => <PostDoFeed post={post} primeira comentar={useVoltaAoPost(post.id)} />;
// Na tela larga os outros posts ficam ao lado do mais recente: o lugar deles já aparece enquanto carrega.
const RecenteCarregando = () => (
  <>
    <PostsCarregando quantos={1} texto="Carregando o perfil" />
    <ul className="posts-perfil posts-perfil--carregando" aria-hidden="true">
      {[24, 32, 28, 36].map((n) => (
        <li key={n} className="post-linha">
          <div>
            <Vulto n={n} />
            <br />
            <Vulto n={n * 2} />
          </div>
        </li>
      ))}
    </ul>
  </>
);

// Os outros, em linhas: a linha inteira abre o post; curtir e comentar ficam por cima dela.
function LinhaPost({ post }) {
  const link = useVoltaAoPost(post.id);
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const t = totais[post.id] || { curtidas: post.curtidas || 0, comentarios: post.comentarios || 0 };
  return (
    <li className="post-linha">
      <div>
        <p className="post-linha__origem">
          <IconeOrigem nome={post.plataforma} />
          <span>
            {redeDoPost(post)}, {post.quando}
          </span>
        </p>
        <h2 className="post-linha__titulo">
          <Link className="card-post__link" to={`/feed/p/${post.id}`} state={{ volta: true }} {...link}>
            {post.titulo}
          </Link>
        </h2>
        {post.resumo && <p className="post-linha__resumo">{post.resumo}</p>}
      </div>
      <div className="post-linha__acoes">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={() => link.ref.current.click()} />
      </div>
    </li>
  );
}

const ICONE_ACAO = { curtida: 'app-curtir', comentario: 'app-comentar', post: 'link', recebido: 'app-curtir' };
// Atividade da pessoa, tirada dos mesmos dados das outras telas: o extrato (Ana), os posts e os comentários de cada um.
// "Entrou no pódio" só para quem está do 1º ao 3º (Engajador, ou Criador para quem postou).
function atividadeDe(p, semPosts) {
  const itens = [];
  if (p.eu) {
    (EXTRATO.map((d) => d.itens.filter((i) => !i.soCarteira)).find((l) => l.length) || []).filter((i) => !(semPosts && i.tipo === 'post')).slice(0, 3)
      .forEach((i) => itens.push({ icone: i.icone === 'comentario' ? 'app-comentar' : ICONE_ACAO[i.tipo], texto: i.texto, pts: i.pts }));
  } else {
    const post = semPosts ? null : POSTS.find((x) => x.autor === p.usuario);
    // No modo api o servidor não diz se a ação de outra pessoa rendeu pontos (comentário curto ou no próprio post não rende):
    // sem selo. No exemplo, publicar rende REGRAS.pontos.publicarPost (0 no padrão do backend, também sem selo).
    if (post) itens.push({ icone: 'link', texto: `Postou “${post.titulo}”`, pts: API ? null : REGRAS.pontos.publicarPost });
    const comentou = POSTS.find((x) => (COMENTARIOS[x.id] || []).some((c) => c.autor === p.usuario));
    if (comentou) itens.push({ icone: 'app-comentar', texto: `Comentou em “${comentou.titulo}”`, pts: API ? null : REGRAS.pontos.comentar });
  }
  const podio = [p.engajador?.lugar, semPosts ? null : p.criador?.lugar].some((l) => l && l <= 3);
  if (podio) itens.push({ icone: 'coroa', texto: 'Entrou no pódio da semana', conquista: true });
  return itens;
}

// A posição na semana e os pontos: uma linha só, que leva ao Placar. Sem posição, só os pontos.
function LinhaPlacar({ p = {}, criador, chegando }) {
  const lugares = [p.engajador && [p.engajador.lugar, 'em Engajador'], criador && [criador.lugar, 'em Criador']].filter(Boolean);
  if (!lugares.length && p.topGeral) lugares.push([p.topGeral, 'no geral']);
  if (!chegando && !lugares.length && p.pontos === undefined) return null;
  return (
    <section className="perfil-placar" aria-labelledby="titulo-placar">
      <h2 id="titulo-placar">Placar</h2>
      {chegando ? (
        <div className="perfil-placar__linha" aria-hidden="true">
          {[24, 20, 12].map((n) => (
            <span key={n}>
              <b>
                <Vulto n={6} />
              </b>{' '}
              <Vulto n={n} />
            </span>
          ))}
        </div>
      ) : (
        <Link to="/placar" className="perfil-placar__linha">
          {lugares.map(([lugar, onde]) => (
            <span key={onde}>
              <b>{formatar(lugar)}º</b> {onde}{' '}
            </span>
          ))}
          {p.pontos !== undefined && (
            <span>
              <b>{formatar(p.pontos)}</b> {umOuVarios(p.pontos, 'ponto', 'pontos')}
            </span>
          )}
        </Link>
      )}
    </section>
  );
}

// Aba sem nada para mostrar: a frase e, quando há o que fazer, um botão.
const Nada = ({ titulo, texto, acao }) => (
  <section className="perfil-nada">
    <h2>{titulo}</h2>
    <p>{texto}</p>
    {acao}
  </section>
);

// Um número da linha do perfil. Sem valor: esqueleto enquanto carrega, depois some. para = abre Seguidores ou Seguindo por cima do perfil.
function Numero({ nome, valor, texto, carregando, para }) {
  if (valor === undefined && !carregando) return null;
  const conteudo = (
    <>
      <strong>{valor === undefined ? <span className="esqueleto" aria-hidden="true" /> : texto}</strong> {nome}
    </>
  );
  return (
    <li>
      {para ? (
        <Link to={para} state={{ doPerfil: true }}>
          {conteudo}
        </Link>
      ) : (
        <span>{conteudo}</span>
      )}
    </li>
  );
}

// Lista vazia: o que falta para ela ter alguém.
function ListaVazia({ dono, lista }) {
  const nome = dono.nome.split(' ')[0];
  if (lista === 'seguidores') {
    return dono.eu ? (
      <Vazio
        icone="perfil"
        titulo="Ninguém segue você ainda"
        texto="Poste um link e comente nos posts da comunidade: é por ali que as pessoas chegam ao seu perfil."
        acao={<Botao tipo="primario" icone="link" para="/postar">Postar link</Botao>}
      />
    ) : (
      <Vazio icone="perfil" titulo={`${nome} ainda não tem seguidores`} texto="Que tal ser a primeira pessoa a seguir?" acao={<BotaoSeguir pessoa={dono} grande />} />
    );
  }
  return dono.eu ? (
    <Vazio
      icone="perfil"
      titulo="Você ainda não segue ninguém"
      texto="Abra o perfil de quem posta o que você gosta de ler e toque em Seguir."
      acao={<Botao tipo="primario" para="/placar">Ver quem está no placar</Botao>}
    />
  ) : (
    <Vazio icone="perfil" titulo={`${nome} ainda não segue ninguém`} texto="Quando seguir alguém, a pessoa aparece aqui." />
  );
}

// Seguidores ou Seguindo: folha que sobe de baixo no celular, janela no meio da tela a partir de 600 px.
function GavetaSeguir({ dono, lista, onFechar }) {
  const { pessoas, fase, falha, primeira, temMais, carregarMais } = useListaSeguir(dono, lista);
  const total = dono[lista];
  const nome = dono.nome.split(' ')[0];
  const titulo = lista === 'seguidores' ? (dono.eu ? 'Seus seguidores' : `Seguidores de ${nome}`) : dono.eu ? 'Quem você segue' : `Quem ${nome} segue`;
  const itens = useRef(null);
  const pediu = useRef(null); // { botao, antes }: quem pediu a página seguinte e quantas pessoas havia na tela
  const verMais = (e) => {
    pediu.current = { botao: e.currentTarget, antes: pessoas.length };
    carregarMais();
  };
  // Igual a "Ver mais notificações": quem pediu continua na primeira pessoa que chegou, a não ser que já tenha ido para outro lugar.
  useEffect(() => {
    const { botao, antes } = pediu.current || {};
    if (!botao || pessoas.length <= antes) return;
    pediu.current = null;
    if (document.activeElement === (botao.isConnected ? botao : document.body)) itens.current?.children[antes]?.querySelector('a')?.focus({ preventScroll: true });
  }, [pessoas.length]);
  // o perfil já disse que não há ninguém: o convite entra direto, sem esqueleto antes
  const vazia = pessoas.length === 0 && (primeira ? fase === 'carregando' && total === 0 : !temMais);
  const motivo = falha?.status ? falha.message : null;
  return (
    <Gaveta
      titulo={titulo}
      onFechar={onFechar}
      temEndereco
      classe="gaveta--folha gaveta--janela"
      cabeca={
        <h2 className="subtitulo cresce">
          {titulo}
          {total > 0 && <span className="legenda num"> · {formatar(total)}</span>}
        </h2>
      }
    >
      {primeira && fase === 'carregando' && !vazia && (
        <div role="status">
          <span className="sr-only">Carregando a lista</span>
          <ul className="lista-div lista-pessoas" aria-hidden="true">
            {Array.from({ length: Math.min(total || 3, 7) }, (_, i) => (
              <li key={i}>
                <span className="esqueleto avatar" />
                <span className="esqueleto esqueleto--linha" />
              </li>
            ))}
          </ul>
        </div>
      )}
      {primeira && fase === 'erro' && <Erro titulo="Não deu para carregar a lista" texto={motivo || 'A conexão falhou. Tente de novo.'} onTentar={carregarMais} nivel={3} />}
      {vazia && <ListaVazia dono={dono} lista={lista} />}
      {!primeira && pessoas.length > 0 && (
        <ul className="lista-div lista-pessoas" ref={itens}>
          {pessoas.map((p) => (
            <li key={p.usuario}>
              <Pessoa pessoa={p} meta={`@${p.usuario}`} />
              <BotaoSeguir pessoa={p} />
            </li>
          ))}
        </ul>
      )}
      {temMais && (
        <div className="pilha pilha--p lista-pessoas__mais">
          <Botao tipo="secundario" icone={fase === 'erro' ? 'recarregar' : 'perfil'} carregando={fase === 'carregando'} aria-describedby={fase === 'erro' ? 'erro-mais-pessoas' : undefined} onClick={verMais}>
            Ver mais pessoas
          </Botao>
          {fase === 'erro' && (
            <p className="campo__ajuda campo__ajuda--erro" id="erro-mais-pessoas" role="alert">
              <Icone nome="alerta" classe="ic--p" />
              <span>{motivo || 'Não deu para carregar mais pessoas. Tente de novo.'}</span>
            </p>
          )}
        </div>
      )}
    </Gaveta>
  );
}

export default function Perfil() {
  const { usuario } = useParams();
  const local = useLocation();
  const navegar = useNavigate();
  const lista = local.pathname.match(/\/(seguidores|seguindo)\/?$/)?.[1];
  // aberta pelo número, a lista fecha com o voltar do navegador; aberta pelo endereço, dá lugar ao perfil
  const fecharLista = () => (local.state?.doPerfil ? navegar(-1) : navegar(`/u/${usuario}`, { replace: true }));
  useSeguir(); // redesenha os números quando alguém é seguido, aqui ou na lista
  // modo api: o perfil (e os posts da pessoa) vêm do servidor; enquanto carrega, a pessoa pode ainda não estar em PESSOAS
  // no próprio perfil a Atividade sai do extrato: ele vem junto, para não dizer "nenhuma atividade" com o extrato antigo.
  // Se só o extrato falha, o perfil e os posts aparecem, e o erro fica na Atividade.
  const [semExtrato, setSemExtrato] = useState(null);
  const carregarExtrato = () => servidor.carregarCarteira().then(() => setSemExtrato(null), setSemExtrato);
  const { fase, falha, tentar, reconectando } = useEstadoTela(450, () => Promise.all([servidor.carregarPerfil(usuario), pessoa(usuario)?.eu && carregarExtrato()]), usuario, pessoa(usuario)?.eu && ['perfil', 'carteira']);
  const p = pessoa(usuario);
  const { avisar } = useEstado();
  const [aba, setAba] = useState('posts');
  const [menu, setMenu] = useState(false);

  const abas = (
    <Abas
      idBase="perfil"
      rotulo="Conteúdo do perfil"
      ativa={aba}
      onChange={setAba}
      abas={[
        { valor: 'posts', nome: 'Posts' },
        { valor: 'atividade', nome: 'Atividade' },
      ]}
    />
  );
  const painel = { role: 'tabpanel', id: 'perfil-painel', 'aria-labelledby': `perfil-aba-${aba}` };

  // a mesma árvore da tela pronta: as abas não são refeitas quando os dados chegam, e o toque e o foco nelas ficam
  if (!p && API && fase === 'carregando') {
    return (
      <>
        <AzulDoRetrato />
        <PaginaConteudo
          coluna
          classe="em-preto perfil-preto"
          antes={
            <div className="perfil-preto__lado">
              <h1 className="sr-only">Perfil</h1>
              <PessoaCarregando />
              <LinhaPlacar chegando />
            </div>
          }
        >
          {abas}
          <div {...painel}>
            <RecenteCarregando />
          </div>
        </PaginaConteudo>
      </>
    );
  }
  // o servidor ou a conexão falhou: não dá para dizer que a pessoa não existe (isso é só o 404)
  if (!p && API && fase === 'erro') {
    return (
      <PaginaConteudo coluna classe="em-preto perfil-preto">
        <Erro nivel={1} titulo="Não deu para carregar o perfil" falha={falha} texto="Tente de novo em instantes." onTentar={tentar} reconectando={reconectando} />
      </PaginaConteudo>
    );
  }
  if (!p) {
    return (
      <PaginaConteudo
        coluna
        classe="em-preto perfil-preto"
        titulo="Perfil não encontrado"
        apoio="Ninguém usa esse @ por aqui. Confira o endereço ou procure a pessoa no placar."
        acoes={<Botao tipo="primario" para="/placar">Ver placar</Botao>}
      >
        <Atalhos rotulo="Outras telas" itens={ATALHOS.filter((x) => x.para !== '/placar')} />
      </PaginaConteudo>
    );
  }
  const eu = !!p.eu;
  const posts = fase === 'vazio' ? [] : POSTS.filter((x) => x.autor === p.usuario);
  // Vazio = ainda não postou: sem post não há ponto de criador. Pontos de engajamento continuam.
  const semPosts = fase === 'vazio';
  const criador = semPosts ? null : p.criador;
  const chegando = fase === 'carregando'; // quem veio de uma lista pode ter só nome e @: os números chegam com o perfil
  const atividade = atividadeDe(p, semPosts);

  const compartilhar = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      avisar('Link do perfil copiado');
    } catch {
      avisar(`Link do perfil: ${url}`);
    }
  };

  const pronto = fase === 'pronto' || fase === 'vazio';
  const primeiroNome = p.nome.split(' ')[0];
  const metades = pronto && (eu ? posts.length === 1 : posts.length < 2); // na tela larga: sem a lista de posts ou de redes, não há terceira parte

  return (
    <>
      <AzulDoRetrato />
      <PaginaConteudo
        coluna
        classe={`em-preto perfil-preto ${metades ? 'perfil-metades' : ''}`}
        antes={
          <div className="perfil-preto__lado">
            <section className="perfil-topo" aria-labelledby="nome-perfil">
              <div className="perfil-topo__pessoa">
                <Avatar pessoa={p} tamanho="xg" />
                <div>
                  <h1 className="perfil-topo__nome" id="nome-perfil">
                    {p.nome}
                  </h1>
                  <p className="perfil-topo__arroba">@{p.usuario}</p>
                </div>
              </div>
              {p.bio ? <p className="perfil-topo__bio">{p.bio}</p> : chegando && p.bio === undefined && <VultoBio />}
              <ul className="perfil-topo__numeros" aria-label="Números do perfil">
                {/* vazio: o número não contradiz "ainda não postou" */}
                <Numero nome={umOuVarios(semPosts ? 0 : p.posts, 'post', 'posts')} valor={semPosts ? 0 : p.posts} texto={formatar(semPosts ? 0 : p.posts ?? 0)} carregando={chegando} />
                <Numero nome={umOuVarios(p.seguidores, 'seguidor', 'seguidores')} valor={p.seguidores} texto={formatarCurto(p.seguidores ?? 0)} carregando={chegando} para={`/u/${p.usuario}/seguidores`} />
                <Numero nome="seguindo" valor={p.seguindo} texto={formatarCurto(p.seguindo ?? 0)} carregando={chegando} para={`/u/${p.usuario}/seguindo`} />
              </ul>
              <div className="perfil-topo__acoes">
                {eu ? (
                  <>
                    <Botao tipo="secundario" classe="perfil-topo__editar" para="/conta">
                      Editar perfil
                    </Botao>
                    <Botao tipo="texto" classe="btn--texto-sem-linha" aria-haspopup="dialog" onClick={() => setMenu(true)}>
                      Menu da conta
                    </Botao>
                  </>
                ) : (
                  <>
                    {/* o lugar do botão enquanto não se sabe se você segue a pessoa */}
                    {chegando && p.sigo === undefined && <span className="esqueleto perfil-topo__espera" aria-hidden="true" />}
                    <BotaoSeguir pessoa={p} grande />
                    <Botao tipo="texto" classe="btn--texto-sem-linha" onClick={compartilhar}>
                      Copiar link do perfil
                    </Botao>
                    <DenunciarPerfil key={p.usuario} usuario={p.usuario} />
                  </>
                )}
              </div>
            </section>
            {/* no erro a posição pode ser antiga: some em vez de mentir */}
            {fase !== 'erro' && <LinhaPlacar p={p} criador={criador} chegando={chegando} />}
          </div>
        }
      >
        {abas}
        <div {...painel}>
          {chegando && <RecenteCarregando />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o perfil" falha={falha} onTentar={tentar} />}
          {pronto && aba === 'posts' && posts.length > 0 && (
            <>
              <PostRecente key={posts[0].id} post={posts[0]} />
              {posts.length > 1 && (
                <ul className="posts-perfil">
                  {posts.slice(1).map((x) => (
                    <LinhaPost key={x.id} post={x} />
                  ))}
                </ul>
              )}
              {/* a lista mostra só os mais recentes: diz quantos, para não contradizer o número de posts lá em cima */}
              <p className="perfil-preto__fim">
                {[posts.length < p.posts && (posts.length === 1 ? 'O post mais recente' : `Os ${posts.length} posts mais recentes`), p.desde && `no EngajaDev desde ${p.desde}`].filter(Boolean).join(' · ')}
              </p>
            </>
          )}
          {pronto && aba === 'posts' && !posts.length && (
            <Nada
              titulo={eu ? 'Você ainda não postou' : `${primeiroNome} ainda não postou`}
              texto={eu ? `Cada comentário que seu post receber vale +${comPts(REGRAS.pontos.comentarioRecebido)} e cada curtida, +${comPts(REGRAS.pontos.curtidaRecebida)}.`.replace(/ (?=pts?\b)/g, '\u00a0') : 'Quando postar, os posts aparecem aqui.'}
              acao={eu && <Botao tipo="primario" para="/postar">Postar link</Botao>}
            />
          )}
          {pronto && aba === 'posts' && !posts.length && eu && (
            <section className="perfil-redes">
              <h3>De onde pode vir o link</h3>
              <ul aria-label="Redes que o EngajaDev reconhece">
                {Object.keys(PLATAFORMAS).filter((id) => id !== 'outra').map((id) => (
                  <li key={id}>
                    <IconeOrigem nome={id} />
                    {PLATAFORMAS[id].nome}
                  </li>
                ))}
              </ul>
              <p>Blog, repositório ou outro site também vale. Você cola o link, escreve o título e a comunidade abre o original.</p>
            </section>
          )}
          {pronto && aba === 'atividade' && atividade.length === 0 && (eu && semExtrato ? (
            <Erro titulo="Não deu para carregar sua atividade" falha={semExtrato} onTentar={tentar} />
          ) : (
            <Nada
              titulo={eu ? 'Nada rendeu pontos ainda' : 'Nenhuma atividade para mostrar'}
              texto={eu ? 'Curta e comente posts no feed: cada ação que pontuar aparece aqui.' : `Quando ${primeiroNome} postar ou entrar no pódio da semana, aparece aqui.`}
              acao={eu && <Botao tipo="primario" para="/feed">Ir para o feed</Botao>}
            />
          ))}
          {pronto && aba === 'atividade' && atividade.length > 0 && (
            <ul className="atividade">
              {atividade.map((i) => (
                <li key={i.texto}>
                  <Icone nome={i.icone} />
                  <p>{i.texto}</p>{' '}
                  {i.conquista ? (
                    <span>Conquista</span>
                  ) : (
                    i.pts > 0 && (
                      <span>
                        <b>+{formatar(i.pts)}</b> {umOuVarios(i.pts, 'pt', 'pts')}
                      </span>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </PaginaConteudo>
      {menu && <MenuPerfil onFechar={() => setMenu(false)} onCopiar={() => { setMenu(false); compartilhar(); }} />}
      {lista && <GavetaSeguir key={`${p.usuario}/${lista}`} dono={p} lista={lista} onFechar={fecharLista} />}
    </>
  );
}

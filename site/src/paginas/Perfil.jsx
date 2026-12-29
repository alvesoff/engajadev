// Perfil público: a capa no chão marinho junta quem é a pessoa, os números e a posição na semana; embaixo, as abas (Posts, Conquistas, Atividade).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, BotaoIcone, Avatar, Abas, Carregando, Erro, Vazio, Esqueleto, Gaveta, Pessoa, Plataforma, AcaoCurtir, AcaoComentar } from '../componentes/ui.jsx';
import BotaoSeguir from '../componentes/Seguir.jsx';
import { POSTS, PLATAFORMAS, COMENTARIOS, EXTRATO, REGRAS, pessoa, formatar, formatarCurto, umOuVarios, plural, comPts, conquistasDe } from '../dados.js';
import { useListaSeguir, useSeguir } from '../seguir.js';
import '../estilos/pessoas-preto.css';
import '../estilos/perfil-preto.css';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo } from '../componentes/Paginas.jsx';
import { MenuPerfil } from '../componentes/MenuConta.jsx';
import Atalhos, { ATALHOS } from '../componentes/Atalhos.jsx';
import { DenunciarPerfil } from '../componentes/AcoesPerfil.jsx';

// O post aberto por último numa destas listas: ao voltar dele, o foco vai para o título, de onde a pessoa saiu.
let aberto = null;

function ItemPost({ post }) {
  const link = useRef(null);
  const voltou = useNavigationType() === 'POP';
  useEffect(() => {
    if (aberto !== post.id) return;
    aberto = null;
    if (voltou && document.activeElement === document.body) link.current.focus({ preventScroll: true });
  }, [post.id, voltou]);
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const t = totais[post.id] || { curtidas: post.curtidas || 0, comentarios: post.comentarios || 0 };
  return (
    <li className="post-linha">
      <p className="post-linha__origem">
        {PLATAFORMAS[post.plataforma]?.nome}, {post.quando}
      </p>
      <h2 className="post-linha__titulo">
        <Link
          className="card-post__link"
          to={`/feed/p/${post.id}`}
          state={{ volta: true }}
          ref={link}
          onClick={() => {
            aberto = post.id;
          }}
        >
          {post.titulo}
        </Link>
      </h2>
      {post.resumo && <p className="post-linha__resumo">{post.resumo}</p>}
      <div className="post-linha__acoes">
        <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} enviando={pendentes.has(post.id)} onClick={() => curtir(post.id)} />
        <AcaoComentar total={t.comentarios} onClick={() => document.querySelector(`[href="/feed/p/${post.id}"]`)?.click()} />
      </div>
    </li>
  );
}

const ICONE_ACAO = { curtida: 'coracao', comentario: 'comentario', post: 'link', recebido: 'coracao' };
// Atividade da pessoa, tirada dos mesmos dados das outras telas: o extrato (Ana), os posts e os comentários de cada um.
// "Entrou no pódio" só para quem está do 1º ao 3º (Engajador, ou Criador para quem postou).
function atividadeDe(p, semPosts) {
  const itens = [];
  if (p.eu) {
    (EXTRATO.map((d) => d.itens.filter((i) => !i.soCarteira)).find((l) => l.length) || []).filter((i) => !(semPosts && i.tipo === 'post')).slice(0, 3)
      .forEach((i) => itens.push({ icone: i.icone || ICONE_ACAO[i.tipo], texto: i.texto, pts: i.pts }));
  } else {
    const post = semPosts ? null : POSTS.find((x) => x.autor === p.usuario);
    // No modo api o servidor não diz se a ação de outra pessoa rendeu pontos (comentário curto ou no próprio post não rende):
    // sem selo. No exemplo, publicar rende REGRAS.pontos.publicarPost (0 no padrão do backend, também sem selo).
    if (post) itens.push({ icone: 'link', texto: `Postou “${post.titulo}”`, pts: API ? null : REGRAS.pontos.publicarPost });
    const comentou = POSTS.find((x) => (COMENTARIOS[x.id] || []).some((c) => c.autor === p.usuario));
    if (comentou) itens.push({ icone: 'comentario', texto: `Comentou em “${comentou.titulo}”`, pts: API ? null : REGRAS.pontos.comentar });
  }
  const podio = [p.engajador?.lugar, semPosts ? null : p.criador?.lugar].some((l) => l && l <= 3);
  if (podio) itens.push({ icone: 'coroa', texto: 'Entrou no pódio da semana', conquista: true });
  return itens;
}

// Pontos e posição na semana, numa linha discreta embaixo da bio que leva ao Placar. Sem posição, só os pontos.
function LinhaPlacar({ p, criador }) {
  const lugares = [p.engajador && `${p.engajador.lugar}º em Engajador`, criador && `${criador.lugar}º em Criador`].filter(Boolean).join(' e ');
  const texto = [p.pontos !== undefined && plural(p.pontos, 'ponto', 'pontos'), lugares || (p.topGeral && `${p.topGeral}º no geral`)].filter(Boolean).join(' · ');
  if (!texto) return null;
  return (
    <Link to="/placar" className="perfil-topo__placar">
      <Icone nome="placar" classe="ic--p" />
      <span>{texto}</span>
    </Link>
  );
}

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
  const [semExtrato, setSemExtrato] = useState(false);
  const carregarExtrato = () => servidor.carregarCarteira().then(() => setSemExtrato(false), () => setSemExtrato(true));
  const { fase, tentar } = useEstadoTela(450, () => Promise.all([servidor.carregarPerfil(usuario), pessoa(usuario)?.eu && carregarExtrato()]), usuario);
  const p = pessoa(usuario);
  const { avisar } = useEstado();
  const [aba, setAba] = useState('posts');
  const [menu, setMenu] = useState(false);

  if (!p && API && fase === 'carregando') {
    return (
      <PaginaConteudo classe="em-preto perfil-preto">
        <h1 className="sr-only">Perfil</h1>
        <div className="perfil-topo" aria-hidden="true">
          <div className="perfil-topo__pessoa">
            <span className="esqueleto avatar avatar--xg" />
            <Esqueleto linhas={2} />
          </div>
        </div>
        <Carregando texto="Carregando o perfil" blocos={2} />
      </PaginaConteudo>
    );
  }
  if (!p) {
    return (
      <PaginaConteudo
        classe="em-preto"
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
  // Vazio = ainda não postou: sem post não há ponto de criador nem conquista de post. Pontos de engajamento continuam.
  const semPosts = fase === 'vazio';
  const criador = semPosts ? null : p.criador;
  const chegando = fase === 'carregando'; // quem veio de uma lista pode ter só nome e @: os números chegam com o perfil
  const feitas = conquistasDe(p, semPosts);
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

  return (
    <>
    <PaginaConteudo classe="em-preto perfil-preto" antes={<section className="perfil-topo" aria-labelledby="nome-perfil">
        <div className="perfil-topo__pessoa">
          <Avatar pessoa={p} tamanho="xg" />
          <div className="cresce">
            <h1 className="perfil-topo__nome nome-pessoa" id="nome-perfil" title={p.nome}>
              {p.nome}
            </h1>
            <p className="perfil-topo__arroba">@{p.usuario}</p>
          </div>
          {eu ? (
            <BotaoIcone icone="menu" rotulo="Menu da conta" aria-haspopup="dialog" onClick={() => setMenu(true)} />
          ) : (
            <BotaoIcone icone="compartilhar" rotulo="Copiar link do perfil" onClick={compartilhar} />
          )}
        </div>
        <ul className="perfil-topo__numeros" aria-label="Números do perfil">
          {/* vazio: o número não contradiz "ainda não postou" */}
          <Numero nome={umOuVarios(semPosts ? 0 : p.posts, 'post', 'posts')} valor={semPosts ? 0 : p.posts} texto={formatar(semPosts ? 0 : p.posts ?? 0)} carregando={chegando} />
          <Numero nome={umOuVarios(p.seguidores, 'seguidor', 'seguidores')} valor={p.seguidores} texto={formatarCurto(p.seguidores ?? 0)} carregando={chegando} para={`/u/${p.usuario}/seguidores`} />
          <Numero nome="seguindo" valor={p.seguindo} texto={formatarCurto(p.seguindo ?? 0)} carregando={chegando} para={`/u/${p.usuario}/seguindo`} />
        </ul>
        <div className="perfil-topo__bio">
          {p.bio && <p>{p.bio}</p>}
          {/* no erro a posição pode ser antiga: some em vez de mentir */}
          {fase !== 'erro' && !chegando && <LinhaPlacar p={p} criador={criador} />}
        </div>
        <div className="perfil-topo__acoes">
          {eu ? (
            <Botao tipo={semPosts ? 'secundario' : 'primario'} classe="btn--bloco" para="/conta">
              Editar perfil
            </Botao>
          ) : (
            <>
              <BotaoSeguir pessoa={p} grande />
              <DenunciarPerfil key={p.usuario} usuario={p.usuario} />
            </>
          )}
        </div>
      </section>}>
            <Abas
              idBase="perfil"
              rotulo="Conteúdo do perfil"
              ativa={aba}
              onChange={setAba}
              abas={[
                { valor: 'posts', nome: 'Posts' },
                ...(API ? [] : [{ valor: 'conquistas', nome: 'Conquistas' }]),
                { valor: 'atividade', nome: 'Atividade' },
              ]}
            />
          <div role="tabpanel" id="perfil-painel" aria-labelledby={`perfil-aba-${aba}`}>
            {fase === 'carregando' && <Carregando texto="Carregando o perfil" blocos={2} />}
            {fase === 'erro' && <Erro titulo="Não deu para carregar o perfil" onTentar={tentar} />}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'posts' &&
              (posts.length ? (
                <ul className="posts-perfil">
                  {posts.map((x) => (
                    <ItemPost key={x.id} post={x} />
                  ))}
                </ul>
              ) : (
                <Vazio
                  icone="link"
                  titulo={eu ? 'Você ainda não postou' : `${p.nome.split(' ')[0]} ainda não postou`}
                  texto={eu ? `Cada comentário que seu post receber vale +${comPts(REGRAS.pontos.comentarioRecebido)} e cada curtida, +${comPts(REGRAS.pontos.curtidaRecebida)}.` : 'Quando postar, os posts aparecem aqui.'}
                  acao={eu && <Botao tipo="primario" icone="link" para="/postar">Postar link</Botao>}
                >
                  {eu && (
                    <>
                      <p className="rotulo">De onde pode vir o link</p>
                      <ul className="linha linha--p" aria-label="Redes que o EngajaDev reconhece">
                        {Object.keys(PLATAFORMAS).filter((id) => id !== 'outra').map((id) => (
                          <li key={id}>
                            <Plataforma id={id} />
                          </li>
                        ))}
                      </ul>
                      <p className="apoio">Blog, repositório ou outro site também vale. Você cola o link, escreve o título e a comunidade abre o original.</p>
                    </>
                  )}
                </Vazio>
              ))}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'conquistas' && (
              <ul className="grade-conquistas">
                {feitas.map((c) => (
                  <li key={c.nome} className={`card conquista ${c.feita ? '' : 'conquista--bloqueada'}`}>
                    <span className="icone-quadro">
                      <Icone nome={c.feita ? c.icone : 'cadeado'} />
                    </span>
                    <span className="subtitulo">{c.nome}</span>
                    <span className="rotulo rotulo--neutro">{c.feita ? 'Conquistada' : 'Bloqueada'}</span>
                  </li>
                ))}
              </ul>
            )}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'atividade' && atividade.length === 0 && (eu && semExtrato ? (
              <Erro titulo="Não deu para carregar sua atividade" onTentar={tentar} />
            ) : (
              <Vazio
                icone="atividade"
                titulo={eu ? 'Nada rendeu pontos ainda' : 'Nenhuma atividade para mostrar'}
                texto={eu ? 'Curta e comente posts no feed: cada ação que pontuar aparece aqui.' : `Quando ${p.nome.split(' ')[0]} postar ou entrar no pódio da semana, aparece aqui.`}
                acao={eu && <Botao tipo="primario" para="/feed">Ir para o feed</Botao>}
              />
            ))}
            {(fase === 'pronto' || fase === 'vazio') && aba === 'atividade' && atividade.length > 0 && (
              <ul className="lista-div atividade">
                {atividade.map((i) => (
                  <li key={i.texto}>
                    <Icone nome={i.icone} /> <span className="cresce">{i.texto}</span>{' '}
                    {i.conquista ? <span className="selo selo--info">Conquista</span> : i.pts > 0 && <span className="selo selo--pts">+{i.pts}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* a lista mostra só os mais recentes: diz quantos, para não contradizer o número de posts lá em cima */}
          {aba === 'posts' && fase === 'pronto' && posts.length > 0 && (
            <p className="perfil-preto__fim">
              {[posts.length < p.posts && (posts.length === 1 ? 'O post mais recente' : `Os ${posts.length} posts mais recentes`), p.desde && `no EngajaDev desde ${p.desde}`].filter(Boolean).join(' · ')}
            </p>
          )}
</PaginaConteudo>
    {menu && <MenuPerfil onFechar={() => setMenu(false)} onCopiar={() => { setMenu(false); compartilhar(); }} />}
    {lista && <GavetaSeguir key={`${p.usuario}/${lista}`} dono={p} lista={lista} onFechar={fecharLista} />}
    </>
  );
}

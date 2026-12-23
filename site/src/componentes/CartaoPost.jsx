// Cartão do Feed simples, na ordem que as pessoas já conhecem: quem postou e a rede; a prévia do link; curtir, comentar e abrir o
// link, só com ícones e a contagem; título e descrição; quando. Todos os posts têm a mesma forma; os destaques ficam na fileira do alto (Destaques.jsx).
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Avatar, Botao, BotaoIcone } from './ui.jsx';
import { AcoesPost } from './AcoesPost.jsx';
import PreviaDoLink, { dominioDe, temImagem } from './PreviaDoLink.jsx';
import { PLATAFORMAS, formatar, pessoa, plural } from '../dados.js';
import { useEstado } from '../estado.jsx';

const DOIS_TOQUES = 300; // ms entre os dois toques que curtem
const PERTO = 32; // px entre eles: dois toques longe um do outro não são um toque duplo

// Três pontos: ver só os posts desta rede, denunciar e, no próprio post ou para quem administra, remover. As ações ficam montadas com o menu fechado, porque
// é delas a janela que abre em seguida.
function MenuPost({ post, nome, verSo }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const id = useId();
  const botao = () => caixa.current?.querySelector('button');
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => !caixa.current?.contains(e.target) && setAberto(false);
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      setAberto(false);
      botao()?.focus();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('focusin', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('focusin', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);
  // A escolha fecha o menu e devolve o foco aos três pontos: é para lá que ele volta quando a janela fecha.
  const escolher = (e) => {
    if (!e.currentTarget.contains(e.target) || !e.target.closest('button')) return;
    botao()?.focus();
    setAberto(false);
  };
  return (
    <div className="cartao-post__menu" ref={caixa}>
      <BotaoIcone icone="pontos" rotulo={`Mais opções do post de ${nome}`} aria-expanded={aberto} aria-controls={id} onClick={() => setAberto((a) => !a)} />
      <div id={id} className="cartao-post__opcoes" hidden={!aberto} onClickCapture={escolher}>
        {verSo && (
          <Botao tipo="texto" classe="btn--texto-sem-linha" icone="filtro" onClick={verSo.onClick}>
            {verSo.nome}
          </Botao>
        )}
        <AcoesPost post={post} />
      </div>
    </div>
  );
}

const redeDe = (post) => (post.plataforma === 'outra' ? dominioDe(post.url) : PLATAFORMAS[post.plataforma].nome);

// Quem postou, com a rede ao lado: o toque abre o perfil.
export function AutorPost({ post, detalhe }) {
  const autor = pessoa(post.autor);
  return (
    <Link className="cartao-post__autor" to={`/u/${autor.usuario}`}>
      <Avatar pessoa={autor} />
      <span className="cartao-post__quem">
        <span className="pessoa__nome cartao-post__nome">{autor.nome}</span> <span className="pessoa__meta cartao-post__rede">{[redeDe(post), detalhe].filter(Boolean).join(' · ')}</span>
      </span>
    </Link>
  );
}

// A prévia do link. Dois toques curtem e nunca descurtem; o primeiro toque não faz nada, então não há espera nem link aberto sem querer.
// O título aparece uma vez só: sem imagem, é ele que faz a capa; com imagem, vem depois dela (titulo volta para quem chamou).
export function PreviaQueCurte({ post, titulo, aoFalhar }) {
  const { curtidos, pendentes, curtir } = useEstado();
  const [pulso, setPulso] = useState(0);
  const ultimo = useRef(null);
  const tocar = (e) => {
    const antes = ultimo.current;
    const agora = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (!antes || agora.t - antes.t > DOIS_TOQUES || Math.hypot(agora.x - antes.x, agora.y - antes.y) > PERTO) {
      ultimo.current = agora;
      return;
    }
    ultimo.current = null;
    setPulso((n) => n + 1);
    if (!curtidos.has(post.id) && !pendentes.has(post.id)) curtir(post.id);
  };
  return (
    <div className="cartao-post__previa" onClick={tocar}>
      <PreviaDoLink post={post} noFeed aoFalhar={aoFalhar}>
        {titulo}
      </PreviaDoLink>
      {pulso > 0 && (
        <span key={pulso} className="cartao-post__pulso" aria-hidden="true">
          <Icone nome="coracao" cheio />
        </span>
      )}
    </div>
  );
}

// Curtir, comentar e abrir o link: só ícones, com a contagem ao lado. O nome de cada um fica para o leitor de tela e na dica do mouse.
export function AcoesCartao({ post, idTitulo, troca = false }) {
  const { curtidos, pendentes, totais, curtir } = useEstado();
  const { curtidas, comentarios } = totais[post.id] || post;
  const abrir = post.plataforma === 'outra' ? 'Abrir o site' : `Abrir no ${redeDe(post)}`;
  return (
    <div className="cartao-post__acoes">
      <button type="button" className="acao-feed acao-feed--curtir num" title="Curtir" aria-label={`Curtir, ${plural(curtidas, 'curtida', 'curtidas')}`} aria-pressed={curtidos.has(post.id)} aria-busy={pendentes.has(post.id) || undefined} aria-describedby={idTitulo} onClick={() => curtir(post.id)}>
        <Icone nome="coracao" />
        {curtidas > 0 && formatar(curtidas)}
      </button>
      <Link className="acao-feed num" to={{ pathname: `/feed/p/${post.id}`, search: window.location.search }} replace={troca} title="Comentar" aria-label={`Comentar, ${plural(comentarios, 'comentário', 'comentários')}`} aria-describedby={idTitulo}>
        <Icone nome="comentario" />
        {comentarios > 0 && formatar(comentarios)}
      </Link>
      <a className="acao-feed acao-feed--abrir" href={`https://${post.url}`} target="_blank" rel="noreferrer" title={abrir} aria-label={`${abrir} (nova aba)`} aria-describedby={idTitulo}>
        <Icone nome="externo" />
      </a>
    </div>
  );
}

export default function CartaoPost({ post, verSo }) {
  const [, refazer] = useState(0);
  const idTitulo = `post-${post.id}`;
  const naCapa = !temImagem(post);
  const titulo = (
    <h2 className="cartao-post__titulo" id={idTitulo}>
      {post.titulo}
    </h2>
  );
  return (
    <article className="cartao-post" aria-labelledby={idTitulo}>
      <header className="cartao-post__topo">
        <AutorPost post={post} />
        <MenuPost post={post} nome={pessoa(post.autor).nome} verSo={verSo} />
      </header>
      <PreviaQueCurte post={post} titulo={naCapa && titulo} aoFalhar={() => refazer((n) => n + 1)} />
      <AcoesCartao post={post} idTitulo={idTitulo} />
      <div className="cartao-post__texto">
        {!naCapa && titulo}
        {post.resumo && <p className="cartao-post__resumo">{post.resumo}</p>}
        <p className="cartao-post__quando">{post.quando}</p>
      </div>
    </article>
  );
}

// O cartão enquanto os posts chegam: a mesma forma, para nada pular de lugar.
export function CartaoCarregando() {
  return (
    <div className="cartao-post">
      <div className="cartao-post__topo">
        <span className="esqueleto avatar" />
        <span className="esqueleto esqueleto--linha esqueleto--curta" />
      </div>
      <div className="esqueleto cartao-post__vaga" />
      <div className="cartao-post__acoes" />
      <div className="cartao-post__texto">
        <span className="esqueleto esqueleto--linha esqueleto--curta" />
        <span className="esqueleto esqueleto--linha" />
      </div>
    </div>
  );
}

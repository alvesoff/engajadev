// Notificações do sino: a lista (agrupada por Hoje, Ontem e Antes), o painel do desktop e o botão do sino.
// No desktop o sino abre um painel; no celular o sino leva à tela /notificacoes (com Voltar).
import { Suspense, lazy, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Preto } from './icones-pretos.js';
import { Avatar, Botao, Carregando, Vazio, Erro, useCamada } from './ui.jsx';
import { pessoa, plural } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { API } from '../fonte.js';

// Quem começou a seguir você: dá para seguir de volta dali mesmo. Arquivo à parte, baixado só com o aviso na tela.
const BotaoSeguir = lazy(() => import('./Seguir.jsx'));

// Um ícone e uma cor por tipo. Notificação de pessoa: avatar + selinho do tipo.
// Notificação do sistema: o ícone grande JÁ é o do tipo (na cor do tipo), sem selinho.
export const TIPOS_NOTIFICACAO = {
  comentario: { icone: 'comentario', nome: 'Comentário', classe: '', quadro: '' },
  curtida: { icone: 'coracao', nome: 'Curtida', classe: 'notif__tipo--curtir', quadro: 'icone-quadro--curtir' },
  seguidor: { icone: 'perfil', nome: 'Novo seguidor', classe: '', quadro: '' },
  pontos: { icone: 'raio', nome: 'Pontos ganhos', classe: 'notif__tipo--ok', quadro: 'icone-quadro--ok' },
  placar: { icone: 'sobe', nome: 'Subiu no Placar', classe: 'notif__tipo--ciano', quadro: 'icone-quadro--ciano' },
  premio: { icone: 'premio', nome: 'Prêmio liberado', classe: '', quadro: '' },
  resgate: { icone: 'premio', nome: 'Pedido de prêmio', classe: '', quadro: '' },
  removido: { icone: 'alerta', nome: 'Post removido', classe: '', quadro: '' },
};
const GRUPOS = ['Hoje', 'Ontem', 'Antes'];
const LIMITE_PAINEL = 5; // o painel mostra as 5 mais novas; "Ver todas" abre a tela com o resto

// Quem fez: no máximo 2 linhas (nome completo no title). Embaixo, o que fez + o título do post (entre aspas),
// no máximo em 2 linhas com reticências, igual ao card do Feed: o verbo nunca some.
function TextoNotificacao({ nome, texto }) {
  const m = texto.match(/“(.*)”/s);
  return (
    <>
      {nome && (
        <strong className="notif__nome nome-pessoa" title={nome}>
          {nome}
        </strong>
      )}
      {m ? (
        <span className="notif__post" title={m[1]}>
          {texto}
        </span>
      ) : (
        <span>{texto}</span>
      )}
    </>
  );
}

export function ItemNotificacao({ n, onAbrir }) {
  const preto = useContext(Preto);
  const tipo = TIPOS_NOTIFICACAO[n.tipo];
  const p = n.quem ? pessoa(n.quem) : null;
  return (
    <li>
      <Link to={n.para} className={`notif ${n.lida ? '' : 'notif--nova'}`.trim()} onClick={() => onAbrir(n)}>
        <span className="notif__figura">
          {p ? (
            <>
              <Avatar pessoa={p} />
              <span className={`notif__tipo ${tipo.classe}`.trim()} aria-hidden="true">
                <Icone nome={tipo.icone} classe="ic--p" />
              </span>
            </>
          ) : (
            <span className={`icone-quadro notif__sistema ${tipo.quadro}`.trim()} aria-hidden="true" data-tipo={n.tipo}>
              <Icone nome={tipo.icone} />
            </span>
          )}
        </span>
        <span className="pilha pilha--junta cresce">
          <span className="notif__texto">
            <span className="sr-only">{tipo.nome}{n.lida ? '' : ', não lida'}: </span>
            <TextoNotificacao nome={p?.nome} texto={n.texto} />
          </span>
          <span className="legenda">{n.quando}</span>
        </span>
        {!n.lida && <span className="notif__ponto" aria-hidden="true" />}
      </Link>
      {preto && n.tipo === 'seguidor' && p && (
        <Suspense fallback={null}>
          <BotaoSeguir pessoa={p} redondo />
        </Suspense>
      )}
    </li>
  );
}

// fase: 'carregando' | 'vazio' | 'erro' | 'pronto'. limite: quantas mostrar (o painel mostra as mais novas).
// Grupo sem item nunca mostra título.
export function ListaNotificacoes({ fase = 'pronto', onTentar, onAbrir, limite, nivel = 3 }) {
  const Titulo = `h${nivel}`; // no painel do sino o título do painel é h2; na página, h1, então os grupos são h2
  const { notificacoes: todas, marcarLida } = useEstado();
  const notificacoes = limite ? todas.slice(0, limite) : todas;
  const abrir = (n) => {
    marcarLida(n.id);
    onAbrir?.(n);
  };
  if (fase === 'carregando') return <Carregando texto="Carregando notificações" blocos={1} />;
  if (fase === 'erro') return <Erro titulo="Não deu para carregar as notificações" onTentar={onTentar} />;
  if (fase === 'vazio' || notificacoes.length === 0)
    return <Vazio icone="sino" titulo="Nenhuma notificação por aqui" texto="Quando alguém curtir ou comentar seus posts ou seguir você, aparece aqui." />;
  return (
    <div className="pilha">
      {GRUPOS.map((g) => {
        const itens = notificacoes.filter((n) => n.grupo === g);
        if (!itens.length) return null;
        return (
          <section key={g} className="pilha pilha--p" aria-label={g}>
            <Titulo className={nivel === 2 ? 'numero' : 'rotulo rotulo--neutro'}>{g}</Titulo>
            <ul className="lista-notif">
              {itens.map((n) => (
                <ItemNotificacao key={n.id} n={n} onAbrir={abrir} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// focar = id do título que recebe o foco: o botão fica desativado depois de marcar, e o foco não pode cair no body.
// Na página é o h1; no painel do sino é o h2 do painel (o h1 da página fica fora do modal).
export function MarcarTodas({ focar }) {
  const { naoLidas, marcarTodas } = useEstado();
  const marcar = () => {
    document.getElementById(focar)?.focus();
    marcarTodas();
  };
  return (
    <Botao tipo="texto" icone="check" onClick={marcar} disabled={naoLidas === 0}>
      Marcar todas como lidas
    </Botao>
  );
}

export function PainelNotificacoes({ onFechar }) {
  const ref = useRef(null);
  const { carregarNotificacoes } = useEstado();
  const [fase, setFase] = useState('carregando');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setFase('carregando');
    const busca = API ? carregarNotificacoes() : new Promise((ok) => setTimeout(ok, 300));
    busca.then(
      () => vivo && setFase('pronto'),
      () => vivo && setFase('erro'),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa, carregarNotificacoes]);
  useCamada(true, onFechar, ref);
  return (
    <>
      <div className="veu veu--transparente" onClick={onFechar} aria-hidden="true" />
      <div className="painel-notif" role="dialog" aria-modal="true" aria-labelledby="titulo-notif" ref={ref}>
        <div className="painel-notif__cabeca">
          <h2 className="subtitulo" id="titulo-notif" tabIndex={-1}>
            Notificações
          </h2>
          <MarcarTodas focar="titulo-notif" />
        </div>
        <div className="painel-notif__lista">
          <ListaNotificacoes fase={fase} onTentar={() => setTentativa((n) => n + 1)} onAbrir={onFechar} limite={LIMITE_PAINEL} />
        </div>
        <Link to="/notificacoes" className="btn btn--texto" onClick={onFechar}>
          Ver todas <Icone nome="direita" />
        </Link>
      </div>
    </>
  );
}

// Quantas novidades não lidas há, conferidas ao trocar de tela e ao voltar para a aba, e o nome que o botão delas leva para o
// leitor de tela ("Notificações: 3 novas"). Vale para qualquer botão que abra /notificacoes: o sino de hoje ou um coração.
export function useNaoLidas(nome) {
  const { naoLidas: lidasDoEstado, conferirNaoLidas } = useEstado();
  const local = useLocation();
  // Na tela de notificações quem traz a contagem é a própria lista.
  useEffect(() => {
    if (local.pathname !== '/notificacoes') conferirNaoLidas();
    document.addEventListener('visibilitychange', conferirNaoLidas);
    return () => document.removeEventListener('visibilitychange', conferirNaoLidas);
  }, [local.pathname, conferirNaoLidas]);
  // o ponto segue a lista da tela: na tela de notificações vazia (?estado=vazio) não há não lidas
  const telaVazia = local.pathname === '/notificacoes' && new URLSearchParams(local.search).get('estado') === 'vazio';
  const naoLidas = telaVazia ? 0 : lidasDoEstado;
  return { naoLidas, rotulo: naoLidas ? `${nome}: ${plural(naoLidas, 'nova', 'novas')}` : nome };
}

// Sino do topo: botão que abre o painel (desktop) e link para a tela (celular). O sino nunca gera aviso.
export function Sino() {
  const { naoLidas, rotulo } = useNaoLidas('Notificações');
  const [aberto, setAberto] = useState(false);
  const fechar = useCallback(() => setAberto(false), []);
  return (
    <span className="sino">
      <button type="button" className="btn btn--icone sino__botao" aria-label={rotulo} title="Notificações" aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        <Icone nome="app-curtir" />
      </button>
      <Link to="/notificacoes" className="btn btn--icone sino__link" aria-label={rotulo} title="Notificações">
        <Icone nome="app-curtir" />
      </Link>
      {naoLidas > 0 && <span className="sino__ponto" aria-hidden="true" />}
      {aberto && <PainelNotificacoes onFechar={fechar} />}
    </span>
  );
}

// Tela /notificacoes (celular, e "Ver todas" do painel).

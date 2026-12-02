// Notificações do sino: a lista (agrupada por Hoje, Ontem e Antes), o painel do desktop e o botão do sino.
// No desktop o sino abre um painel; no celular o sino leva à tela /notificacoes (com Voltar).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Avatar, Botao, Carregando, Vazio, Erro, useCamada } from './ui.jsx';
import { pessoa } from '../dados.js';
import { useEstado } from '../estado.jsx';

// Um ícone e uma cor por tipo de notificação.
export const TIPOS_NOTIFICACAO = {
  comentario: { icone: 'comentario', nome: 'Comentário', classe: '' },
  curtida: { icone: 'coracao', nome: 'Curtida', classe: 'notif__tipo--curtir' },
  pontos: { icone: 'raio', nome: 'Pontos ganhos', classe: 'notif__tipo--ok' },
  placar: { icone: 'sobe', nome: 'Subiu no Placar', classe: 'notif__tipo--ciano' },
  premio: { icone: 'premio', nome: 'Prêmio liberado', classe: 'notif__tipo--ciano' },
};
const GRUPOS = ['Hoje', 'Ontem', 'Antes'];

export function ItemNotificacao({ n, onAbrir }) {
  const tipo = TIPOS_NOTIFICACAO[n.tipo];
  const p = n.quem ? pessoa(n.quem) : null;
  return (
    <li>
      <Link to={n.para} className={`notif ${n.lida ? '' : 'notif--nova'}`.trim()} onClick={() => onAbrir(n)}>
        <span className="notif__figura">
          {p ? (
            <Avatar pessoa={p} />
          ) : (
            <span className="icone-quadro" aria-hidden="true">
              <Icone nome="atividade" />
            </span>
          )}
          <span className={`notif__tipo ${tipo.classe}`.trim()} aria-hidden="true">
            <Icone nome={tipo.icone} classe="ic--p" />
          </span>
        </span>
        <span className="pilha pilha--junta cresce">
          <span className="notif__texto">
            <span className="sr-only">{tipo.nome}{n.lida ? '' : ', não lida'}: </span>
            {p && <strong>{p.nome} </strong>}
            {n.texto}
          </span>
          <span className="legenda">{n.quando}</span>
        </span>
        {!n.lida && <span className="notif__ponto" aria-hidden="true" />}
      </Link>
    </li>
  );
}

// fase: 'carregando' | 'vazio' | 'erro' | 'pronto'
export function ListaNotificacoes({ fase = 'pronto', onTentar, onAbrir }) {
  const { notificacoes, marcarLida } = useEstado();
  const abrir = (n) => {
    marcarLida(n.id);
    onAbrir?.(n);
  };
  if (fase === 'carregando') return <Carregando texto="Carregando notificações" blocos={1} />;
  if (fase === 'erro') return <Erro titulo="Não deu para carregar as notificações" onTentar={onTentar} />;
  if (fase === 'vazio' || notificacoes.length === 0)
    return <Vazio icone="sino" titulo="Nenhuma notificação por aqui" texto="Quando alguém curtir ou comentar seus posts, aparece aqui." />;
  return (
    <div className="pilha">
      {GRUPOS.map((g) => {
        const itens = notificacoes.filter((n) => n.grupo === g);
        if (!itens.length) return null;
        return (
          <section key={g} className="pilha pilha--p" aria-label={g}>
            <h3 className="rotulo rotulo--neutro">{g}</h3>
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

export function MarcarTodas() {
  const { naoLidas, marcarTodas } = useEstado();
  return (
    <Botao tipo="texto" icone="check" onClick={marcarTodas} disabled={naoLidas === 0}>
      Marcar todas como lidas
    </Botao>
  );
}

export function PainelNotificacoes({ onFechar }) {
  const ref = useRef(null);
  const [fase, setFase] = useState('carregando');
  const carregar = useCallback(() => {
    setFase('carregando');
    return setTimeout(() => setFase('pronto'), 300);
  }, []);
  useEffect(() => {
    const t = carregar();
    return () => clearTimeout(t);
  }, [carregar]);
  useCamada(true, onFechar, ref);
  return (
    <>
      <div className="veu veu--transparente" onClick={onFechar} aria-hidden="true" />
      <div className="painel-notif" role="dialog" aria-modal="true" aria-labelledby="titulo-notif" ref={ref}>
        <div className="painel-notif__cabeca">
          <h2 className="subtitulo" id="titulo-notif">
            Notificações
          </h2>
          <MarcarTodas />
        </div>
        <div className="painel-notif__lista">
          <ListaNotificacoes fase={fase} onTentar={carregar} onAbrir={onFechar} />
        </div>
        <Link to="/notificacoes" className="btn btn--texto" onClick={onFechar}>
          Ver todas <Icone nome="direita" />
        </Link>
      </div>
    </>
  );
}

// Sino do topo: botão que abre o painel (desktop) e link para a tela (celular). O sino nunca gera aviso.
export function Sino() {
  const { naoLidas } = useEstado();
  const [aberto, setAberto] = useState(false);
  const fechar = useCallback(() => setAberto(false), []);
  const rotulo = naoLidas ? `Notificações: ${naoLidas} novas` : 'Notificações';
  return (
    <span className="sino">
      <button type="button" className="btn btn--icone sino__botao" aria-label={rotulo} title="Notificações" aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        <Icone nome="sino" />
      </button>
      <Link to="/notificacoes" className="btn btn--icone sino__link" aria-label={rotulo} title="Notificações">
        <Icone nome="sino" />
      </Link>
      {naoLidas > 0 && <span className="sino__ponto" aria-hidden="true" />}
      {aberto && <PainelNotificacoes onFechar={fechar} />}
    </span>
  );
}

// Tela /notificacoes (celular, e "Ver todas" do painel).
export function VoltarNotificacoes() {
  const navegar = useNavigate();
  return (
    <Botao tipo="texto" icone="esquerda" onClick={() => (window.history.length > 1 ? navegar(-1) : navegar('/feed'))}>
      Voltar
    </Botao>
  );
}

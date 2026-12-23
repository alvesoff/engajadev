// Moldura das telas logadas: menu do topo (1080 a 1279) ou lateral (1280+), barra inferior (celular), rodapé e avisos.
import { Suspense, lazy } from 'react';
import Fronteira from './Fronteira.jsx';
import { Link, Outlet, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Marca, Avatar } from './ui.jsx';
import { Sino } from './Notificacoes.jsx';
import { BarraBaixo, MenuIcones, MenuTopo } from './Menus.jsx';
import { useEstado, useNumerosConta } from '../estado.jsx';
import { EU, formatar, formatarCurto, comPts, plural } from '../dados.js';
import { API, servidor } from '../fonte.js';

// Aviso de termos atualizados: arquivo próprio, baixado só por quem tem o aceite pendente.
const AvisoTermos = lazy(() => import('./AvisoTermos.jsx'));

export function Topo() {
  const { saldo } = useNumerosConta();
  // No Admin o topo não mostra os pontos de quem administra: mostra que é o Admin.
  const admin = useLocation().pathname.startsWith('/admin') && (!API || EU.admin);
  return (
    <header className="topo">
      <div className="conteiner topo__barra">
        <Marca para="/feed" />
        <MenuTopo />
        <div className="topo__direita">
          {/* a entrada do Admin: só para quem administra (no celular fica no lugar do saldo, que está na Carteira, na barra de baixo) */}
          {EU.admin && !admin && (
            <Link to="/admin/resgates" className="saldo-chip" aria-label="Admin: resgates, denúncias, prêmios e regras">
              <Icone nome="grade" classe="ic--p" />
              Admin
            </Link>
          )}
          {admin ? (
            <span className="selo selo--info">Admin</span>
          ) : (
          <Link to="/carteira" className={`saldo-chip ${EU.admin ? 'oculto-ate-desktop' : ''}`.trim()} aria-label={`Saldo ${plural(saldo, 'ponto', 'pontos')}. Abrir carteira`}>
            <Icone nome="placar" classe="ic--p" />
            <span>
              {/* Saldo de 5 dígitos ou mais: forma curta ("1,2 mi") até 1279 px, onde o menu do topo deixa pouco espaço. */}
              <span className={`saldo-chip__palavra ${saldo >= 10000 ? 'oculto-ate-largo' : ''}`.trim()}>Saldo </span>
              <span className={`pts ${saldo >= 10000 ? 'oculto-ate-largo' : 'oculto-ate-desktop'}`}>{formatar(saldo)}</span>
              <span className={`pts ${saldo >= 10000 ? 'so-ate-largo' : 'so-ate-desktop'}`}>{formatarCurto(saldo)}</span>
            </span>
          </Link>
          )}
          <Sino />
          <Link to={`/u/${EU.usuario}`} className="avatar-link" aria-label={`Meu perfil, ${EU.iniciais}`}>
            <Avatar pessoa={{ ...EU, eu: true }} />
          </Link>
        </div>
      </div>
    </header>
  );
}

// Cabeçalho do Feed simples: a marca à esquerda e, à direita, o coração que abre o histórico de curtidas (a tela de notificações).
// O saldo está na Carteira; o perfil, na barra; a entrada do Admin, no cabeçalho das outras telas.
function TopoSimples() {
  const { naoLidas } = useEstado();
  return (
    <header className="topo">
      <div className="conteiner topo__barra">
        <Marca para="/feed" />
        <MenuIcones noTopo />
        <div className="topo__direita">
          <Link to="/notificacoes" className="topo__coracao" title="Curtidas e novidades" aria-label={`Curtidas e novidades${naoLidas ? `, ${plural(naoLidas, 'nova', 'novas')}` : ''}`}>
            <Icone nome="coracao" />
            {naoLidas > 0 && <span className="ponto-novo" />}
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Rodape() {
  return (
    <footer className="rodape">
      <div className="conteiner">
        <span>Iniciativa independente · comunidade AceleraDev</span>
        <span className="linha linha--p">
          <Link to="/conta" className="btn btn--texto">
            Minha conta
          </Link>
          <Link to="/termos" className="btn btn--texto">
            Termos
          </Link>
          <Link to="/privacidade" className="btn btn--texto">
            Privacidade
          </Link>
          {/* modo api: encerra a sessão no servidor e volta ao login do zero */}
          <Link
            to="/entrar"
            className="btn btn--texto"
            onClick={(e) => {
              if (!API) return;
              e.preventDefault();
              servidor.sair();
            }}
          >
            Sair
          </Link>
        </span>
      </div>
    </footer>
  );
}

// Aviso de falha (erro): ícone de alerta e, quando dá para repetir, o botão "Tentar de novo" dentro do aviso.
export function Avisos() {
  const { avisos, fecharAviso } = useEstado();
  return (
    <div className="avisos" role="status" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className={`aviso ${a.erro ? 'aviso--erro' : ''}`.trim()}>
          <Icone nome={a.erro ? 'alerta' : a.pts ? 'check' : 'info'} />
          <span className="cresce">{a.texto}</span>
          {a.pts && <span className="selo selo--pts">+{comPts(a.pts)}</span>}
          {a.acao && (
            <button
              type="button"
              className="aviso__acao"
              aria-label={a.acao.descricao ? `${a.acao.rotulo}: ${a.acao.descricao}` : undefined}
              onClick={() => {
                fecharAviso();
                a.acao.onClick();
              }}
            >
              <Icone nome="recarregar" classe="ic--p" />
              {a.acao.rotulo}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Moldura() {
  const { pathname } = useLocation();
  const noFeed = pathname.startsWith('/feed');
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      {noFeed ? <TopoSimples /> : <Topo />}
      <main id="conteudo" className="com-barra" tabIndex={-1}>
        {API && EU.termosPendente && (
          <Suspense fallback={null}>
            <AvisoTermos />
          </Suspense>
        )}
        <Fronteira chave={pathname}>
          <Suspense fallback={<div className="tela-carregando" aria-busy="true" />}>
            <Outlet />
          </Suspense>
        </Fronteira> {/* o topo e a barra de baixo ficam enquanto a tela carrega o próprio arquivo */}
        {!noFeed && <Rodape />} {/* o Feed é só a lista; Termos, Privacidade e Sair ficam no pé das outras telas */}
      </main>
      {noFeed ? <MenuIcones /> : <BarraBaixo />}
      <Avisos />
    </>
  );
}

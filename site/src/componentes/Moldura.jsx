// Moldura das telas logadas: menu do topo (1080 a 1279) ou lateral (1280+), barra inferior (celular), rodapé e avisos.
import { Suspense, lazy } from 'react';
import Fronteira from './Fronteira.jsx';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Marca, Avatar } from './ui.jsx';
import { Sino } from './Notificacoes.jsx';
import { useEstado, useNumerosConta } from '../estado.jsx';
import { EU, formatar, formatarCurto, comPts, plural } from '../dados.js';
import { API, servidor } from '../fonte.js';

// Aviso de termos atualizados: arquivo próprio, baixado só por quem tem o aceite pendente.
const AvisoTermos = lazy(() => import('./AvisoTermos.jsx'));

// 5 itens no menu do topo, com Postar; o perfil abre pelo avatar. No celular a barra troca Prêmios por Perfil e Prêmios abre pela Carteira.
// No desktop largo (1280+) o menu vira a coluna lateral e cada item mostra o ícone.
const itensMenu = [
  { para: '/feed', nome: 'Feed', icone: 'feed' },
  { para: '/postar', nome: 'Postar', icone: 'mais' },
  { para: '/placar', nome: 'Placar', icone: 'placar' },
  { para: '/premios', nome: 'Prêmios', icone: 'premio' },
  { para: '/carteira', nome: 'Carteira', icone: 'carteira' },
];

const itensBaixo = () => [
  { para: '/feed', nome: 'Feed', icone: 'feed' },
  { para: '/placar', nome: 'Placar', icone: 'placar' },
  { para: '/postar', nome: 'Postar', icone: 'mais', classe: 'barra-baixo__postar' },
  { para: '/carteira', nome: 'Carteira', icone: 'carteira', tambem: ['/premios'] },
  { para: `/u/${EU.usuario}`, nome: 'Perfil', icone: 'perfil' },
];

export function Topo() {
  const { saldo } = useNumerosConta();
  // No Admin o topo não mostra os pontos de quem administra: mostra que é o Admin.
  const admin = useLocation().pathname.startsWith('/admin') && (!API || EU.admin);
  return (
    <header className="topo">
      <div className="conteiner topo__barra">
        <Marca para="/feed" />
        <nav className="menu" aria-label="Menu principal">
          {itensMenu.map((i) => (
            <NavLink key={i.para} to={i.para}>
              <Icone nome={i.icone} />
              {i.nome}
            </NavLink>
          ))}
        </nav>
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

export function BarraBaixo() {
  const { pathname } = useLocation();
  return (
    <nav className="barra-baixo" aria-label="Menu principal">
      <ul>
        {itensBaixo().map((i) => (
          <li key={i.para}>
            {i.tambem?.some((r) => pathname.startsWith(r)) ? (
              <Link to={i.para} className={i.classe} aria-current="page">
                <Icone nome={i.icone} />
                {i.nome}
              </Link>
            ) : (
              <NavLink to={i.para} className={i.classe}>
                <Icone nome={i.icone} />
                {i.nome}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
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
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <Topo />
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
        <Rodape />
      </main>
      <BarraBaixo />
      <Avisos />
    </>
  );
}

// Moldura das telas logadas, igual em todas as larguras: cabeçalho, barra de baixo e avisos. Sem rodapé: o que era dele fica no MenuConta.
import { Suspense, lazy, useRef } from 'react';
import Fronteira from './Fronteira.jsx';
import { Outlet, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Marca } from './ui.jsx';
import { Coracao } from './Coracao.jsx';
import { BarraBaixo } from './Menus.jsx';
import { useEstado } from '../estado.jsx';
import { useLugarDoAviso } from './lugar-do-aviso.js';
import { EU, comPts } from '../dados.js';
import { API, servidor } from '../fonte.js';

// Aviso de termos atualizados: arquivo próprio, baixado só por quem tem o aceite pendente. Vem na abertura (fonte-api.js); o lazy
// fica para quando aquele pedido falhou.
const AvisoTermos = lazy(() => import('./AvisoTermos.jsx'));

// O cabeçalho de todas as telas de dentro: o nome à esquerda e o coração (histórico) à direita.
export function Topo() {
  return (
    <header className="topo">
      <div className="topo__barra">
        <Marca para="/feed" icone={false} />
        <Coracao />
      </div>
    </header>
  );
}

// Aviso de falha (erro): ícone de alerta e, quando dá para repetir, o botão "Tentar de novo" dentro do aviso.
export function Avisos() {
  const { avisos, fecharAviso } = useEstado();
  const ref = useRef(null);
  useLugarDoAviso(ref, avisos[0]?.id);
  return (
    <div className="avisos" ref={ref} role="status" aria-live="polite">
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
  const Aviso = servidor.AvisoTermos || AvisoTermos;
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      {/* o menu vem depois de todos os posts, e a lista cresce quando se chega ao fim */}
      {pathname.startsWith('/feed') && (
        <a className="pular-link" href="#menu">
          Pular para o menu
        </a>
      )}
      <Topo />
      <main id="conteudo" className="com-barra" tabIndex={-1}>
        {API && EU.termosPendente && (
          <Suspense fallback={null}>
            <Aviso />
          </Suspense>
        )}
        <Fronteira chave={pathname}>
          <Suspense fallback={<div className="tela-carregando" aria-busy="true" />}>
            <Outlet />
          </Suspense>
        </Fronteira> {/* o topo e a barra de baixo ficam enquanto a tela carrega o próprio arquivo */}
      </main>
      <BarraBaixo />
      <Avisos />
    </>
  );
}

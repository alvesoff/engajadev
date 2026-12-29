// O coração do cabeçalho: abre o histórico. No celular leva à tela /notificacoes; no computador abre o painel à direita, com o
// Feed escurecido atrás. Tocar de novo fecha, nos dois. A bolinha aparece quando há novidade e nunca gera aviso.
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icone from './Icone.jsx';
import { useCamada } from './ui-telas.jsx';
import { plural } from '../dados.js';
import { comEstilos } from '../estilos-das-telas.js';
import { useEstado } from '../estado.jsx';

const Historico = lazy(() => comEstilos(() => import('./Historico.jsx')));

function Painel({ onFechar }) {
  const ref = useRef(null);
  useCamada(true, onFechar, ref);
  return (
    <>
      <div className="veu veu--historico" onClick={onFechar} aria-hidden="true" />
      <div className="painel-historico" role="dialog" aria-modal="true" aria-label="Histórico" ref={ref}>
        <div tabIndex={-1} data-foco-inicial className="painel-historico__corpo">
          <Suspense fallback={null}>
            <Historico />
          </Suspense>
        </div>
      </div>
    </>
  );
}

export function Coracao() {
  const { naoLidas, conferirNaoLidas } = useEstado();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [abertoEm, setAbertoEm] = useState(null); // a tela em que o painel abriu: ao ir para outra, ele fecha
  const naTela = pathname === '/notificacoes';
  const aberto = abertoEm === pathname && !naTela;
  const fechar = useCallback(() => setAbertoEm(null), []);
  // Conferida ao trocar de tela e ao voltar para a aba. No histórico quem traz a contagem é ele mesmo.
  useEffect(() => {
    if (!naTela) conferirNaoLidas();
    document.addEventListener('visibilitychange', conferirNaoLidas);
    return () => document.removeEventListener('visibilitychange', conferirNaoLidas);
  }, [naTela, conferirNaoLidas]);
  const rotulo = naoLidas ? `Histórico: ${plural(naoLidas, 'novidade', 'novidades')}` : 'Histórico';
  // Fechar a tela é voltar para onde a pessoa estava; aberta pelo endereço, não há para onde voltar: vai ao Feed.
  const sair = (e) => {
    if (!naTela) return;
    e.preventDefault();
    if (window.history.state?.idx > 0) navegar(-1);
    else navegar('/feed', { replace: true });
  };
  return (
    <span className="coracao">
      <button type="button" className="btn btn--icone coracao__botao" aria-label={rotulo} aria-haspopup="dialog" aria-expanded={aberto || naTela} onClick={(e) => (naTela ? sair(e) : setAbertoEm(aberto ? null : pathname))}>
        <Icone nome="app-curtir" cheio={aberto || naTela} />
      </button>
      <Link to="/notificacoes" className="btn btn--icone coracao__link" aria-label={rotulo} aria-current={naTela ? 'page' : undefined} onClick={sair}>
        <Icone nome="app-curtir" cheio={naTela} />
      </Link>
      {naoLidas > 0 && <span className="coracao__ponto" aria-hidden="true" />}
      {aberto && <Painel onFechar={fechar} />}
    </span>
  );
}

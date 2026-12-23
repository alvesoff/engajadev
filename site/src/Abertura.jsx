// Abertura do site: a casca da tela pedida (cabeçalho, menus e esqueleto) enquanto o servidor responde (até ~50 s quando a
// API grátis estava dormindo) ou o arquivo da tela chega. Nenhum dado: nem saldo, nem nome, nem post. O aviso "servidor
// acordando" é de api.js e flutua por cima, sem empurrar nada. Os menus ficam inertes: ainda não há tela para abrir.
import { matchPath, useLocation } from 'react-router-dom';
import Icone from './componentes/Icone.jsx';
import { BarraBaixo, MenuIcones, MenuTopo } from './componentes/Menus.jsx';
import FeedCarregando from './componentes/FeedCarregando.jsx';
import { PaginaEntrada } from './componentes/Paginas.jsx';
import { Botao, Esqueleto, Marca } from './componentes/ui.jsx';
import { COM_CONTA } from './rotas-telas.js';

const Carregando = () => (
  <p className="sr-only" role="status">
    Carregando a página
  </p>
);

// Campos do formulário de cada tela de entrada (as outras: 1), para o cartão já nascer perto da altura final.
const CAMPOS = { '/': 2, '/entrar': 2, '/redefinir-senha': 2, '/cadastro': 4 };
const COM_PODIO = ['/', '/entrar', '/esqueci-senha', '/redefinir-senha', '/confirmar-email']; // o mesmo arranjo da tela que vem

function AberturaEntrada({ pathname }) {
  const irPara = pathname === '/' || pathname === '/entrar' ? ['/cadastro', 'Criar conta'] : ['/entrar', 'Entrar'];
  return (
    <PaginaEntrada
      podio={COM_PODIO.includes(pathname)}
      topoDireita={
        <Botao tipo="escuro" para={irPara[0]}>
          {irPara[1]}
        </Botao>
      }
    >
      <Carregando />
      <div className="form-entrada" aria-hidden="true">
        <Esqueleto linhas={1} />
        {Array.from({ length: CAMPOS[pathname] || 1 }, (_, i) => (
          <div key={i} className="campo">
            <div className="esqueleto esqueleto--linha esqueleto--curta" />
            <div className="campo__caixa" />
          </div>
        ))}
        {CAMPOS[pathname] === 2 && <div className="esqueleto esqueleto--titulo esqueleto--curta" />}
        <div className="campo__caixa esqueleto" />
      </div>
    </PaginaEntrada>
  );
}

export default function Abertura() {
  const { pathname } = useLocation();
  const legal = pathname === '/termos' || pathname === '/privacidade';
  const comConta = pathname !== '/' && COM_CONTA.some((rota) => matchPath(rota, pathname));
  if (!legal && !comConta) return <AberturaEntrada pathname={pathname} />;
  const noFeed = pathname.startsWith('/feed');
  return (
    <>
      <header className="topo" inert>
        <div className="conteiner topo__barra">
          <Marca />
          {noFeed && (
            <>
              <MenuIcones noTopo />
              <div className="topo__direita">
                <span className="topo__coracao">
                  <Icone nome="coracao" />
                </span>
              </div>
            </>
          )}
          {comConta && !noFeed && (
            <>
              <MenuTopo />
              <div className="topo__direita">
                <span className="saldo-chip">
                  <Icone nome="placar" classe="ic--p" />
                  <span className="saldo-chip__palavra">Saldo</span>
                </span>
                <span className="btn btn--icone">
                  <Icone nome="sino" />
                </span>
                <span className="avatar-link">
                  <span className="esqueleto avatar" />
                </span>
              </div>
            </>
          )}
        </div>
      </header>
      <main id="conteudo" className={comConta ? 'com-barra' : undefined} aria-busy="true" tabIndex={-1}>
        <Carregando />
        {noFeed ? (
          <div className="feed-simples">
            <FeedCarregando />
          </div>
        ) : (
          <div className={`conteiner pagina modelo tela-carregando ${legal ? 'modelo--estreita modelo--documento' : ''}`.trim()} aria-hidden="true">
            <div className="cabecalho-pagina">
              <div className="cresce">
                <Esqueleto linhas={1} />
              </div>
            </div>
            <div className="card">
              <Esqueleto linhas={4} />
            </div>
          </div>
        )}
      </main>
      {comConta && (
        <div inert>
          {noFeed ? <MenuIcones /> : <BarraBaixo />}
        </div>
      )}
    </>
  );
}

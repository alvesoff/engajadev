// Abertura do site: a casca da tela pedida (cabeçalho, menus e esqueleto) enquanto o servidor responde (até ~50 s quando a
// API grátis estava dormindo) ou o arquivo da tela chega. Nenhum dado: nem saldo, nem nome, nem post. O aviso "servidor
// acordando" é de api.js e flutua por cima, sem empurrar nada. Os menus ficam inertes: ainda não há tela para abrir.
import { matchPath, useLocation } from 'react-router-dom';
import Icone from './componentes/Icone.jsx';
import { BarraBaixo } from './componentes/Menus.jsx';
import { MolduraEntrar } from './componentes/MolduraEntrar.jsx';
import { PaginaEntrada } from './componentes/Paginas.jsx';
import { Botao, Esqueleto, Marca } from './componentes/ui.jsx';
import { COM_CONTA } from './rotas-telas.js';

const Carregando = () => (
  <p className="sr-only" role="status">
    Carregando a página
  </p>
);

// Campos do formulário de cada tela de entrada (as outras: 1), para o cartão já nascer perto da altura final.
const CAMPOS = { '/redefinir-senha': 2, '/cadastro': 4 };
const COM_PODIO = ['/esqueci-senha', '/redefinir-senha', '/confirmar-email']; // o mesmo arranjo da tela que vem

const Campos = ({ quantos }) =>
  Array.from({ length: quantos }, (_, i) => (
    <div key={i} className="campo">
      <div className="esqueleto esqueleto--linha esqueleto--curta" />
      <div className="campo__caixa" />
    </div>
  ));

// A raiz e /entrar: a tela que vem, com o cartão só com o título e o lugar dos campos.
const AberturaEntrar = () => (
  <MolduraEntrar abrindo>
    <Carregando />
    <div className="entrar__cartao" aria-hidden="true">
      <p className="titulo">Entrar</p>
      <Campos quantos={2} />
    </div>
  </MolduraEntrar>
);

function AberturaEntrada({ pathname }) {
  return (
    <PaginaEntrada
      podio={COM_PODIO.includes(pathname)}
      topoDireita={
        <Botao tipo="texto" para="/entrar">
          Entrar
        </Botao>
      }
      painel={<div />}
    >
      <Carregando />
      <div className="form-entrada" aria-hidden="true">
        <Esqueleto linhas={1} />
        <Campos quantos={CAMPOS[pathname] || 1} />
        {CAMPOS[pathname] === 2 && <div className="esqueleto esqueleto--titulo esqueleto--curta" />}
        <div className="campo__caixa esqueleto" />
      </div>
    </PaginaEntrada>
  );
}

const AberturaFeed = () => (
  <div className="coluna posts" aria-hidden="true">
    {/* .post: a capa se mede por ele, e já nasce da altura da que vem; o texto, no lugar do dela */}
    {[0, 1].map((i) => (
      <div key={i} className="post post--carregando">
        <div className="capa esqueleto" />
        <div className="post__pe">
          <div className="post__texto">
            <div className="esqueleto esqueleto--titulo" />
            <div className="esqueleto esqueleto--linha esqueleto--curta" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export default function Abertura() {
  const { pathname } = useLocation();
  const legal = pathname === '/termos' || pathname === '/privacidade';
  const comConta = COM_CONTA.some((rota) => matchPath(rota, pathname));
  if (pathname === '/' || pathname === '/entrar') return <AberturaEntrar />;
  if (!legal && !comConta) return <AberturaEntrada pathname={pathname} />;
  return (
    <>
      <header className="topo" inert>
        <div className="topo__barra">
          <Marca icone={false} />
          {comConta && (
            <span className="coracao">
              <span className="btn btn--icone">
                <Icone nome="app-curtir" />
              </span>
            </span>
          )}
        </div>
      </header>
      <main id="conteudo" className={comConta ? 'com-barra' : undefined} aria-busy="true" tabIndex={-1}>
        <Carregando />
        {pathname.startsWith('/feed') ? (
          <AberturaFeed />
        ) : (
          <div className={`${pathname === '/padrao' ? 'conteiner' : 'coluna'} pagina modelo tela-carregando ${legal ? 'modelo--documento' : ''}`.trim()} aria-hidden="true">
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
          <BarraBaixo />
        </div>
      )}
    </>
  );
}

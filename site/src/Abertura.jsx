// Abertura do site: a casca da tela pedida (cabeçalho, menus e esqueleto) enquanto o servidor responde (até ~50 s quando a
// API grátis estava dormindo) ou o arquivo da tela chega. Nenhum dado: nem saldo, nem nome, nem post. O aviso "servidor
// acordando" é de api.js e flutua por cima, sem empurrar nada. Os menus ficam inertes: ainda não há tela para abrir.
import { matchPath, useLocation } from 'react-router-dom';
import Icone from './componentes/Icone.jsx';
import { BarraBaixo, MenuTopo } from './componentes/Menus.jsx';
import { PaginaEntrada } from './componentes/Paginas.jsx';
import { Botao, Esqueleto, Marca, MarcaGigante } from './componentes/ui.jsx';
import { COM_CONTA } from './rotas-telas.js';
import { telaEsperada } from './ja-entrou.js';

const Carregando = () => (
  <p className="sr-only" role="status">
    Carregando a página
  </p>
);

// Campos do formulário de cada tela de entrada (as outras: 1), para o cartão já nascer perto da altura final.
const CAMPOS = { '/entrar': 2, '/cadastro': 4 };

function AberturaEntrada({ pathname }) {
  const irPara = pathname === '/entrar' ? ['/cadastro', 'Criar conta'] : ['/entrar', 'Entrar'];
  return (
    <PaginaEntrada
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

// Página pública (/): só o chão marinho e a marca, sem esqueleto de formulário que ela não tem.
function AberturaInicio() {
  return (
    <main id="conteudo" className="entrada" aria-busy="true" tabIndex={-1}>
      <div className="entrada__topo">
        <MarcaGigante compacta />
      </div>
      <Carregando />
    </main>
  );
}

function AberturaFeed() {
  return (
    <div className="modelo modelo--paineis" aria-hidden="true">
      <div className="fila">
        <div className="fila__cabeca" style={{ paddingBottom: 'var(--e-5)' }}>
          <Esqueleto linhas={2} />
        </div>
        <ul className="lista-feed__posts">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="linha-post">
              <span className="bolinha" />
              <Esqueleto linhas={1} />
            </li>
          ))}
        </ul>
      </div>
      <div className="leitura oculto-celular">
        <div className="leitura__post">
          <Esqueleto linhas={4} bloco />
        </div>
      </div>
    </div>
  );
}

export default function Abertura() {
  const pathname = telaEsperada(useLocation().pathname); // na raiz, quem já entrou aqui espera na casca do Feed
  const legal = pathname === '/termos' || pathname === '/privacidade';
  const comConta = COM_CONTA.some((rota) => matchPath(rota, pathname));
  if (pathname === '/') return <AberturaInicio />;
  if (!legal && !comConta) return <AberturaEntrada pathname={pathname} />;
  return (
    <>
      <header className="topo" inert>
        <div className="conteiner topo__barra">
          <Marca />
          {comConta && (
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
        {pathname.startsWith('/feed') ? (
          <AberturaFeed />
        ) : (
          <div className={`conteiner pagina modelo tela-carregando ${legal ? 'modelo--estreita' : ''}`.trim()} aria-hidden="true">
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

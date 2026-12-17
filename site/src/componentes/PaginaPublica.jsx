// e) Página pública · Início: o quinto modelo de página (os outros quatro estão em Paginas.jsx), num arquivo próprio
// porque só a página pública o usa e ela carrega à parte. Fundo escuro de ponta a ponta; topo com a marca, as seções da
// página e a conta (Entrar, Criar conta); no celular as seções e a conta vão para o menu. Rodapé com a chamada final, os
// links e o nome EngajaDev na largura toda.
// Grade: largura máxima 1312 px e margens 16 / 32 / 64 px (o mesmo .conteiner das outras telas); seções com 64 px
// acima e abaixo no celular e 128 px a partir de 1080.
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Botao, IconeMarca, Marca } from './ui.jsx';

// Fecha o menu do celular depois de escolher um item (o <details> não fecha sozinho ao seguir uma âncora).
function MenuCelular({ secoes }) {
  const menu = useRef(null);
  const fechar = () => menu.current?.removeAttribute('open');
  return (
    <details className="publica__menu" ref={menu}>
      <summary className="publica__menu-botao">
        <Icone nome="menu" />
        <span>Menu</span>
      </summary>
      <div className="publica__menu-painel">
        <nav aria-label="Seções da página">
          <ul>
            {secoes.map(([href, nome]) => (
              <li key={href}>
                <a className="publica__menu-link" href={href} onClick={fechar}>
                  {nome}
                </a>
              </li>
            ))}
            <li>
              <Link className="publica__menu-link" to="/entrar">
                Entrar
              </Link>
            </li>
          </ul>
        </nav>
        <Botao tipo="claro" para="/cadastro" bloco>
          Criar conta
        </Botao>
      </div>
    </details>
  );
}

export default function PaginaPublica({ secoes, fecho, children }) {
  return (
    <div className="publica">
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="publica__topo conteiner">
        <Marca clara para="/" rotulo="EngajaDev, início" />
        <nav className="publica__secoes" aria-label="Seções da página">
          <ul>
            {secoes.map(([href, nome]) => (
              <li key={href}>
                <a className="publica__link" href={href}>
                  {nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="publica__conta">
          <Link className="publica__link" to="/entrar">
            Entrar
          </Link>
          <Botao tipo="claro" para="/cadastro">
            Criar conta
          </Botao>
        </div>
        <MenuCelular secoes={secoes} />
      </header>
      <main id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <footer className="publica__rodape conteiner">
        <div className="publica__fecho">
          {fecho}
          <nav className="publica__colunas" aria-label="Rodapé">
            <div>
              <h2 className="publica__coluna-titulo">Nesta página</h2>
              <ul>
                {secoes.map(([href, nome]) => (
                  <li key={href}>
                    <a className="publica__link" href={href}>
                      {nome}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="publica__coluna-titulo">Sua conta</h2>
              <ul>
                <li>
                  <Link className="publica__link" to="/entrar">
                    Entrar
                  </Link>
                </li>
                <li>
                  <Link className="publica__link" to="/cadastro">
                    Criar conta
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>
        <p className="publica__nome" aria-hidden="true">
          <IconeMarca />
          <span>
            Engaja<span className="publica__nome-dev">Dev</span>
          </span>
        </p>
        <div className="publica__pe">
          <p>Iniciativa independente · comunidade AceleraDev</p>
          <a className="publica__link" href="#inicio">
            Voltar ao topo
            <Icone nome="sobe" />
          </a>
        </div>
      </footer>
    </div>
  );
}

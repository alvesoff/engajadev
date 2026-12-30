// A entrada do site (a raiz e /entrar), na largura da página: o cartão de Entrar, a frase e o pódio lado a lado e o fio, que passa embaixo do
// cartão e para antes do pódio. De 1024 a 1599, a frase fica em cima do pódio. No celular, uma coluna só: cartão, pulso, frase e pódio. Só essas duas telas usam este arranjo (entrar.css); as
// outras de entrada seguem Entrada.jsx.
import { Link } from 'react-router-dom';
import { Chamada, PodioExemplo, RodapeEntrada } from './Entrada.jsx';
import { Marca } from './ui.jsx';

// abrindo: a tela de espera (Abertura.jsx) fica parada, com o pulso e os degraus por desenhar; eles se movem uma vez só, na tela pronta.
export function MolduraEntrar({ abrindo = false, children }) {
  return (
    <div className={`entrar ${abrindo ? 'entrar--abrindo' : ''}`.trim()}>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="entrar__topo">
        <Marca icone={false} rotulo="EngajaDev, página inicial" />
        <p>
          Ainda não tem conta? <Link to="/cadastro" className="link-toque">Criar conta</Link>
        </p>
      </header>
      <div className="entrar__conjunto">
        <main id="conteudo" tabIndex={-1}>
          {children}
        </main>
        {/* enfeite: o leitor de tela pula. O andar é CSS; o balanço com o mouse só é baixado quando ele acaba, e sem ele o fio fica parado */}
        <svg className="entrar__pulso" viewBox="0 0 1440 280" preserveAspectRatio="none" aria-hidden="true" focusable="false" onAnimationEnd={(e) => import('../fio.js').then((m) => m.default(e.target), () => {})}>
          <path d="M-9999 214H600L640 90L700 267L765 6L800 214H1374" />
          <path d="M-29999 265H100L320 164L640 277L980 66L1170 265" />
          <path d="M0 160H600L630 60L672 250L716 20L752 160H820L846 118L872 160H1440" />
        </svg>
        <section aria-label="Sobre o EngajaDev">
          <Chamada destaque="lido por quem programa." apoio="Divulgue seus posts na comunidade AceleraDev, engaje nos dos colegas e suba no placar.">
            Seu post de tecnologia,
          </Chamada>
          <PodioExemplo parado={abrindo} />
        </section>
      </div>
      <RodapeEntrada />
    </div>
  );
}

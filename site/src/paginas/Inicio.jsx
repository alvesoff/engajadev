// A página de quem ainda não tem conta (/), no desenho do Feed: a capa com o título por cima, um post de exemplo, quanto vale
// cada ação (ListaDePontos.jsx) e Criar conta.
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { AzulDoRetrato, Capa } from '../componentes/Capa.jsx';
import { Coluna } from '../componentes/Coluna.jsx';
import { ListaDePontos } from '../componentes/ListaDePontos.jsx';
import { TopoPublico } from '../componentes/TopoPublico.jsx';
import { Botao } from '../componentes/ui.jsx';
import maos from '../imagens/maos-no-laptop.webp';
import codigo from '../imagens/codigo-na-tela.webp';
import '../estilos/feed.css';
import '../estilos/inicio.css';

const EXEMPLO = { plataforma: 'devto', url: 'dev.to', titulo: 'De quatro arquivos de CSS para um', resumo: 'Juntei o que dava e apaguei o que ninguém usava.', previa: { site: 'dev.to' } };

const Acoes = () => (
  <div className="inicio__acoes">
    <Botao tipo="turquesa" para="/cadastro">
      Criar conta
    </Botao>
    <Botao tipo="texto" para="/entrar">
      Entrar
    </Botao>
  </div>
);

export default function Inicio() {
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <TopoPublico>
        <Botao tipo="texto" para="/entrar">
          Entrar
        </Botao>
      </TopoPublico>
      <main id="conteudo" tabIndex={-1}>
        <Coluna classe="posts inicio">
          <AzulDoRetrato />
          <section className="post" aria-labelledby="titulo-inicio">
            <div className="capa">
              <span className="capa__rosto">
                <img src={maos} alt="" fetchPriority="high" />
              </span>
              <div className="inicio__titulo">
                <div className="capa__texto">
                  <h1 id="titulo-inicio">
                    <strong>Mostre seu post para outros devs</strong>
                  </h1>
                  <p className="capa__corpo">Cole o link do que você publicou.</p>
                </div>
              </div>
            </div>
            <div className="inicio__pe">
              <Acoes />
              <p>Vale post do LinkedIn, Instagram, X, YouTube, Dev.to, Medium, GitHub, TabNews ou do seu blog. Outros devs curtem e comentam aqui dentro.</p>
            </div>
          </section>

          <article className="post" aria-label="Post de exemplo">
            <Capa post={EXEMPLO} partes={{ imagem: codigo }} exemplo />
            <div className="post__pe">
              <div className="post__acoes">
                <Link className="post__acao" to="/cadastro" aria-label="Criar conta para curtir">
                  <Icone nome="app-curtir" />
                </Link>
                <Link className="post__acao" to="/cadastro" aria-label="Criar conta para comentar">
                  <Icone nome="app-comentar" />
                </Link>
              </div>
              <div className="post__texto">
                <h2>{EXEMPLO.titulo}</h2>
                <p className="post__linha">{EXEMPLO.resumo}</p>
              </div>
            </div>
          </article>

          <ListaDePontos>
            <Acoes />
            <p className="inicio__legais">
              <Link to="/termos" className="link-toque">
                Termos
              </Link>
              <Link to="/privacidade" className="link-toque">
                Privacidade
              </Link>
            </p>
          </ListaDePontos>
        </Coluna>
      </main>
    </>
  );
}

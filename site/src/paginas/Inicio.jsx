// A página de quem ainda não tem conta (/), no desenho do Feed: a capa com o título por cima, um post de exemplo, quanto vale
// cada ação e Criar conta. Os pontos saem das regras (dados.js e, no modo api, o servidor).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { AzulDoRetrato, Capa } from '../componentes/Capa.jsx';
import { TopoPublico } from '../componentes/TopoPublico.jsx';
import { Botao } from '../componentes/ui.jsx';
import { formatar, fraseTetos, tabelaRegras } from '../dados.js';
import { servidor } from '../fonte.js';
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

// As regras de agora, sem segurar a página: se o servidor demorar ou falhar, valem as que vêm com o site.
function useRegras() {
  const [, redesenhar] = useState(0);
  useEffect(() => {
    let vivo = true;
    servidor.carregarRegras?.().then(
      () => vivo && redesenhar((n) => n + 1),
      () => {},
    );
    return () => {
      vivo = false;
    };
  }, []);
  return tabelaRegras();
}

export default function Inicio() {
  const regras = useRegras();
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
      <main id="conteudo" className="posts inicio" tabIndex={-1}>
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

        <section className="post" aria-labelledby="titulo-pontos">
          <div className="inicio__pontos">
            <h2 id="titulo-pontos">Como você ganha pontos</h2>
            <ul>
              {regras.map((r) => (
                <li key={r.acao}>
                  <span>
                    <b>{r.nome}</b>
                    <span className="inicio__limite">{r.limite}</span>
                  </span>
                  <strong>
                    {formatar(r.pts)} <span>{r.pts === 1 ? 'ponto' : 'pontos'}</span>
                  </strong>
                </li>
              ))}
            </ul>
            <p className="inicio__limite">{fraseTetos()}</p>
            <Acoes />
          </div>
        </section>
      </main>
    </>
  );
}

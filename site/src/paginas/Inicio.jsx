// Início: a página pública do EngajaDev (modelo e, PaginaPublica). Fundo escuro; seções na ordem: topo com a chamada e
// três cards de exemplo (um post, o placar e a carteira), como funciona, placar e prêmios, dúvidas e o rodapé com a
// chamada final. Todo número da página sai de dados.js (pontos, limites, reset, redes, prêmios): nada escrito à mão.
// Movimento (só sem prefers-reduced-motion, e a página fica inteira sem ele): os cards do topo abrem em leque com a
// rolagem e o pulso do pódio se desenha ao aparecer.
import { useEffect, useRef } from 'react';
import PaginaPublica from '../componentes/PaginaPublica.jsx';
import { PlacarMini } from '../componentes/Entrada.jsx';
import Icone from '../componentes/Icone.jsx';
import { Assinatura, Avatar, Botao, IconeMarca, Plataforma, Progresso } from '../componentes/ui.jsx';
import { EU, PLATAFORMAS, PONTOS_PRIMEIRO_POST, PREMIOS, REGRAS, comPts, formatar, pessoa, placarDaSemana, post } from '../dados.js';
import '../estilos/publica.css';

const SECOES = [
  ['#como-funciona', 'Como funciona'],
  ['#placar', 'Placar e prêmios'],
  ['#duvidas', 'Dúvidas'],
];

// "LinkedIn, Instagram, Dev.to e X"
const lista = (itens) => `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
const REDES = Object.values(PLATAFORMAS).map((p) => p.nome);
const PREMIOS_POR_PTS = [...PREMIOS].sort((a, b) => a.pts - b.pts);
const { pontos, limites, cooldown, reset } = REGRAS;
// O pódio da semana (engajador), com a Ana pelo nome: quem visita a página pública não tem posição.
const PODIO = placarDaSemana(EU.semana)
  .slice(0, 3)
  .map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l));

/* ---------- Topo: os três cards de exemplo ---------- */
function ExemploPost() {
  const p = post('build-monorepo');
  const autor = pessoa(p.autor);
  return (
    <div className="card vitrine__card vitrine__card--post">
      <div className="linha linha--p">
        <Avatar pessoa={autor} tamanho="p" />
        <span className="pessoa__nome cresce">{autor.nome}</span>
        <Plataforma id={p.plataforma} />
      </div>
      <p className="subtitulo">{p.titulo}</p>
      <p className="vitrine__acoes legenda">
        <span>
          <Icone nome="coracao" classe="ic--p" /> {p.curtidas}
        </span>
        <span>
          <Icone nome="comentario" classe="ic--p" /> {p.comentarios}
        </span>
      </p>
    </div>
  );
}

function ExemploCarteira() {
  // o prêmio mais barato que o saldo ainda não cobre (nenhum, quando o saldo cobre todos)
  const alvo = PREMIOS_POR_PTS.find((p) => p.pts > EU.saldo);
  return (
    <div className="card vitrine__card vitrine__card--carteira">
      <p className="rotulo">Carteira</p>
      <p className="numero">
        {formatar(EU.saldo)} <small>pts</small>
      </p>
      {alvo ? (
        <>
          <p className="legenda">
            Próximo prêmio: {alvo.nome}, faltam {comPts(alvo.pts - EU.saldo)}
          </p>
          <Progresso valor={EU.saldo} max={alvo.pts} rotulo={`Até ${alvo.nome}`} />
        </>
      ) : (
        <p className="legenda">O saldo já cobre qualquer prêmio da vitrine.</p>
      )}
    </div>
  );
}

function Vitrine() {
  return (
    <div className="vitrine" aria-hidden="true">
      <ExemploPost />
      <div className="vitrine__card vitrine__card--placar">
        <PlacarMini />
      </div>
      <ExemploCarteira />
    </div>
  );
}

/* ---------- Como funciona ---------- */
const PASSOS = [
  {
    icone: 'link',
    titulo: 'Cole o link do post',
    texto: `Vale post do ${lista(REDES)}. Ele entra no feed com título e prévia, e rende ${comPts(pontos.postar)}.`,
    prova: (
      <ul className="passo__redes" aria-label="Redes aceitas">
        {Object.keys(PLATAFORMAS).map((id) => (
          <li key={id}>
            <Plataforma id={id} />
          </li>
        ))}
      </ul>
    ),
  },
  {
    icone: 'comentario',
    titulo: 'Engaje nos posts dos colegas',
    texto: `Cada curtida vale ${comPts(pontos.curtir)} e cada comentário, ${comPts(pontos.comentar)}. Comentar pesa mais porque é o que faz a conversa andar.`,
    prova: <p className="passo__prova mono">+{pontos.curtir} curtida · +{pontos.comentar} comentário</p>,
  },
  {
    icone: 'placar',
    titulo: 'Suba no placar da semana',
    texto: 'Dois placares: Engajador, para quem curte e comenta, e Criador, para quem posta. Quem chegou ontem disputa de igual.',
    prova: <p className="passo__prova mono">zera {reset.semanalDia}, {reset.semanalHora}</p>,
  },
  {
    icone: 'premio',
    titulo: 'Troque os pontos por prêmio',
    texto: 'O saldo fica na carteira até você escolher: adesivo, caneca, mentoria, revisão de portfólio.',
    prova: <p className="passo__prova mono">a partir de {comPts(PREMIOS_POR_PTS[0].pts)}</p>,
  },
];

function ComoFunciona() {
  return (
    <section id="como-funciona" className="publica__secao conteiner" aria-labelledby="como-funciona-titulo">
      <div className="publica__cabeca">
        <h2 className="publica__titulo-secao" id="como-funciona-titulo">
          Do link colado ao prêmio na mão.
        </h2>
        <p className="publica__apoio">Quatro coisas acontecem, sempre nesta ordem. Nenhuma depende de algoritmo.</p>
      </div>
      <ol className="passos-publicos">
        {PASSOS.map((p, i) => (
          <li key={p.titulo} className="passo">
            <span className="passo__topo">
              <span className="passo__numero mono" aria-hidden="true">
                0{i + 1}
              </span>
              <span className="passo__icone">
                <Icone nome={p.icone} />
              </span>
            </span>
            <h3 className="subtitulo">{p.titulo}</h3>
            <p className="publica__apoio">{p.texto}</p>
            {p.prova}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- Placar e prêmios ---------- */
function PlacarEPremios() {
  return (
    <section id="placar" className="publica__secao conteiner" aria-labelledby="placar-titulo">
      <div className="publica__metades">
        <div className="pilha pilha--g">
          <div className="publica__cabeca publica__cabeca--esquerda">
            <h2 className="publica__titulo-secao" id="placar-titulo">
              Um placar que zera toda {reset.semanalDia}.
            </h2>
            <p className="publica__apoio">
              Segunda às {reset.semanalHora} ({reset.fuso}) a semana recomeça para todo mundo. O placar zera; o saldo da carteira, não.
            </p>
          </div>
          <section className="card card--azul podio-card podio-publico" aria-label="Pódio da semana, engajador">
            <div className="linha entre">
              <span className="rotulo rotulo--claro">Engajador da semana</span>
              <Assinatura classe="podio-card__assinatura podio-publico__pulso" />
            </div>
            <ol className="podio">
              {[1, 0, 2].map((i) => {
                const { p, pts } = PODIO[i];
                return (
                  <li key={p.nome} className={`podio__lugar podio__lugar--${i + 1}`}>
                    {i === 0 && <Icone nome="coroa" classe="podio__coroa" />}
                    <span className="podio__avatar">
                      <Avatar pessoa={p} tamanho="g" />
                    </span>
                    <span className="subtitulo nome-pessoa" title={p.nome}>
                      <span className="sr-only">{i + 1}º lugar: </span>
                      {p.nome}
                    </span>
                    <span className="mono">{comPts(pts)}</span>
                    <span className="podio__degrau" aria-hidden="true">
                      {i + 1}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
        <div className="pilha pilha--g">
          <h3 className="subtitulo publica__subtitulo">Na vitrine de prêmios</h3>
          <ul className="premios-publicos">
            {PREMIOS_POR_PTS.slice(0, 5).map((p) => (
              <li key={p.id} className="premio-publico">
                <span className="passo__icone">
                  <Icone nome={p.icone} />
                </span>
                <span className="pilha pilha--junta cresce">
                  <span className="pessoa__nome">{p.nome}</span>
                  <span className="publica__legenda">{p.descricao}</span>
                </span>
                <span className="premio-publico__pts mono">{comPts(p.pts)}</span>
              </li>
            ))}
          </ul>
          <p className="publica__legenda">
            E mais {PREMIOS.length - 5} na vitrine, até {comPts(PREMIOS_POR_PTS.at(-1).pts)}.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------- Dúvidas ---------- */
const DUVIDAS = [
  ['Quais redes eu posso divulgar?', `${lista(REDES)}. Cole o link do post; o título e a prévia vêm sozinhos, e dá para ajustar antes de publicar.`],
  ['Quanto vale cada ação?', `Curtir vale ${comPts(pontos.curtir)}, comentar ${comPts(pontos.comentar)} e postar um link ${comPts(pontos.postar)}. O primeiro post da conta rende mais ${comPts(pontos.primeiroPost)} de bônus.`],
  ['Dá para curtir tudo só pelos pontos?', `Não compensa. São até ${limites.curtidas} curtidas, ${limites.comentarios} comentários e ${limites.posts} posts por dia, com ${cooldown.comentarioSeg} s entre um comentário e outro. O limite existe para o placar contar conversa, não clique.`],
  ['Quando o placar zera?', `Toda ${reset.semanalDia} às ${reset.semanalHora} (${reset.fuso}). O Top geral não zera, e o saldo da carteira continua lá até você trocar por prêmio.`],
  ['Como troco os pontos?', `Na Carteira, abra Prêmios e escolha um que o seu saldo cobre. Hoje a vitrine vai de ${comPts(PREMIOS_POR_PTS[0].pts)} a ${comPts(PREMIOS_POR_PTS.at(-1).pts)}.`],
];

function Duvidas() {
  return (
    <section id="duvidas" className="publica__secao conteiner" aria-labelledby="duvidas-titulo">
      <div className="publica__metades publica__metades--duvidas">
        <h2 className="publica__titulo-secao" id="duvidas-titulo">
          Dúvidas de quem está chegando
        </h2>
        <div className="duvidas">
          {DUVIDAS.map(([pergunta, resposta], i) => (
            <details key={pergunta} className="duvida" open={i === 0}>
              <summary className="duvida__pergunta">
                <span>{pergunta}</span>
                <Icone nome="mais" classe="duvida__sinal" />
              </summary>
              <p className="duvida__resposta">{resposta}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// Fecho do rodapé: a chamada final.
function Fecho() {
  return (
    <div className="pilha pilha--g publica__chamada-final">
      <h2 className="publica__titulo-secao">Seu próximo post já tem quem leia.</h2>
      <div className="publica__acoes">
        <Botao tipo="claro" para="/cadastro" iconeFim="direita">
          Criar conta
        </Botao>
        <p className="publica__apoio">O primeiro post rende {comPts(PONTOS_PRIMEIRO_POST)}.</p>
      </div>
    </div>
  );
}

// Leque dos cards do topo: --abre vai de 0 (topo da página) a 1 (depois de rolar 60% da altura da janela).
function useMovimento(raiz) {
  useEffect(() => {
    const el = raiz.current;
    // sem matchMedia (ambiente sem navegador), a página fica parada, como com movimento reduzido
    if (!el || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true)) return undefined;
    el.setAttribute('data-movimento', '');
    let quadro = 0;
    const abrir = () => {
      quadro = 0;
      const abre = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.6)));
      el.style.setProperty('--abre', abre.toFixed(3));
    };
    const pedir = () => {
      if (!quadro) quadro = requestAnimationFrame(abrir);
    };
    abrir();
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir, { passive: true });
    let olhar;
    const pulso = el.querySelector('.podio-publico');
    if (pulso && 'IntersectionObserver' in window) {
      olhar = new IntersectionObserver(
        (vistos) => {
          if (!vistos.some((v) => v.isIntersecting)) return;
          pulso.setAttribute('data-visto', '');
          olhar.disconnect();
        },
        { threshold: 0.5 },
      );
      olhar.observe(pulso);
    }
    return () => {
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', pedir);
      if (quadro) cancelAnimationFrame(quadro);
      olhar?.disconnect();
      el.removeAttribute('data-movimento');
    };
  }, [raiz]);
}

export default function Inicio() {
  const raiz = useRef(null);
  useMovimento(raiz);
  return (
    <PaginaPublica secoes={SECOES} fecho={<Fecho />}>
      <div ref={raiz}>
        <section id="inicio" className="publica__abertura" aria-labelledby="inicio-titulo">
          <div className="conteiner publica__abertura-texto">
            <p className="publica__sobre">
              <span className="publica__rostos" aria-hidden="true">
                {PODIO.map(({ p }) => (
                  <Avatar key={p.nome} pessoa={p} tamanho="p" />
                ))}
              </span>
              Para quem escreve sobre tecnologia na comunidade AceleraDev
            </p>
            <h1 className="publica__vitrine-titulo" id="inicio-titulo">
              <span className="publica__vitrine-a">Postou e ninguém viu?</span>{' '}
              <span className="publica__vitrine-b">
                Aqui quem programa lê, comenta e{' '}
                <span className="publica__sem-quebra">
                  <IconeMarca />
                  pontua.
                </span>
              </span>
            </h1>
            <p className="publica__chamada">
              Divulgue seus posts, engaje nos posts dos colegas e junte pontos para trocar por prêmio. O placar zera toda {reset.semanalDia}.
            </p>
            <div className="publica__acoes publica__acoes--centro">
              <Botao tipo="claro" para="/cadastro" iconeFim="direita">
                Criar conta
              </Botao>
              <Botao tipo="contorno-claro" para="/entrar">
                Já tenho conta
              </Botao>
            </div>
          </div>
          <Vitrine />
        </section>
        <ComoFunciona />
        <PlacarEPremios />
        <Duvidas />
      </div>
    </PaginaPublica>
  );
}

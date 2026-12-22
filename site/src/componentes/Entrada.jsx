// Arranjo das telas de entrada (Login e Cadastro): formulário centrado e vitrine azul da marca à direita.
import { Link } from 'react-router-dom';
import { MarcaGigante, Avatar, NumeroSobe, useVisto } from './ui.jsx';
import { EU, formatar, placarDaSemana } from '../dados.js';

// Prévia do placar na Login: o pódio da semana (v3), com as 3 primeiras pessoas pelo nome (sem "Você": quem ainda não
// entrou não tem posição). A lista segue a ordem do placar (1º, 2º, 3º) para o leitor de tela; o CSS põe o 1º no meio.
// Os degraus sobem e os pontos contam quando o pódio aparece. A 3ª é a Ana Souza com os mesmos pontos do Placar.
export function PlacarMini() {
  const [ref, visto] = useVisto();
  // modo api sem sessão: só as pessoas do placar real (sem uma linha "Você" vazia); placar vazio não aparece
  const linhas = placarDaSemana(EU.semana)
    .filter((l) => !l.p.eu || EU.usuario)
    .map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l))
    .slice(0, 3);
  if (!linhas.length) return null;
  return (
    <section ref={ref} className={`placar-mini ${visto ? 'visto' : ''}`.trim()} aria-label="Placar da semana">
      <h2 className="rotulo">
        Placar da semana <span className="placar-mini__zera">zera toda segunda</span>
      </h2>
      <ol className="placar-mini__lista">
        {linhas.map((l, i) => (
          <li key={l.p.nome} className={`placar-mini__lugar placar-mini__lugar--${i + 1}`}>
            <span className="placar-mini__avatar">
              <Avatar pessoa={l.p} />
            </span>
            <span className="mono indice-lista placar-mini__posicao">{i + 1}º</span>
            <span className="pessoa__nome nome-pessoa" title={l.p.nome}>
              {l.p.nome}
            </span>
            <span className="placar-mini__pts" title={`${formatar(l.pts)} pts`}>
              <NumeroSobe valor={l.pts} visto={visto} />
            </span>
            <span className="placar-mini__degrau" aria-hidden="true" />
          </li>
        ))}
      </ol>
    </section>
  );
}

// Arranjo no estilo das telas de entrada do ProLineVoice: página branca, topo enxuto (marca à esquerda, troca de tela
// à direita), formulário à esquerda e, a partir de 1080, a vitrine marinho com o pulso do Batimento no pé.
// A marca é a mesma (Batimento), na versão escura sobre o branco.
export default function Entrada({ painel, topoDireita, lateral, children }) {
  return (
    <div className="entrada">
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="entrada__topo">
        <MarcaGigante compacta />
        <div className="entrada__topo-direita">{topoDireita}</div>
      </header>
      <div className="entrada__grade">
        <main id="conteudo" className="entrada__centro" tabIndex={-1}>
          {children}
        </main>
        <section className="entrada__painel" aria-label="Sobre o EngajaDev">
          {lateral}
          {painel}
          {/* o pulso: a linha do Batimento atravessando o fundo, com o batimento à direita do formulário (enfeite, o leitor de tela pula) */}
          <svg className="entrada__pulso" viewBox="0 0 600 96" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path pathLength="1" d="M0 64 H400 L410 64 L420 28 L432 84 L446 12 L458 64 H484 L494 46 L504 64 H600" />
          </svg>
        </section>
      </div>
      <footer className="entrada__rodape rotulo rotulo--neutro">
        Iniciativa independente · comunidade AceleraDev · <Link to="/termos" className="link-toque">Termos</Link> · <Link to="/privacidade" className="link-toque">Privacidade</Link>
      </footer>
    </div>
  );
}

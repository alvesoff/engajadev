// Arranjo das telas de entrada (Login e Cadastro): formulário centrado e vitrine azul da marca à direita.
import { Link } from 'react-router-dom';
import { MarcaGigante, Avatar, Botao, NumeroSobe, useVisto } from './ui.jsx';
import { EU, formatar, placarDaSemana } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';

// Prévia do placar na Login: o pódio da semana (v3), com as 3 primeiras pessoas pelo nome (sem "Você": quem ainda não
// entrou não tem posição). A lista segue a ordem do placar (1º, 2º, 3º) para o leitor de tela; o CSS põe o 1º no meio.
// Os degraus sobem e os pontos contam quando o pódio aparece. A 3ª é a Ana Souza com os mesmos pontos do Placar.
// O bloco aparece sempre, com os 3 lugares e do mesmo tamanho: com menos de 3 pessoas os lugares que sobram ficam
// livres; sem ninguém, diz que ninguém pontuou; carregando ou com erro, diz isso, e nunca que o placar está vazio.
export function PlacarMini() {
  const [ref, visto] = useVisto();
  const { fase, tentar } = useEstadoTela(450, () => servidor.carregarPlacar(), undefined, !API || servidor.placarPronto);
  const carregando = fase === 'carregando';
  const erro = fase === 'erro';
  // modo api sem sessão: só as pessoas do placar real (sem uma linha "Você" vazia)
  const linhas = carregando || erro || fase === 'vazio'
    ? []
    : placarDaSemana(EU.semana)
        .filter((l) => !l.p.eu || EU.usuario)
        .map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l));
  const aviso = carregando || erro || !linhas.length;
  return (
    <section ref={ref} className={`placar-mini ${aviso ? 'placar-mini--aviso' : ''} ${visto ? 'visto' : ''}`.trim()} aria-label="Placar da semana" aria-busy={carregando}>
      <h2 className="rotulo">
        Placar da semana <span className="placar-mini__zera">zera toda segunda</span>
      </h2>
      <ol className="placar-mini__lista" aria-hidden={carregando || erro || undefined}>
        {[0, 1, 2].map((i) => {
          const l = linhas[i];
          return (
            <li key={i} className={`placar-mini__lugar placar-mini__lugar--${i + 1} ${l ? '' : 'placar-mini__lugar--livre'}`.trim()}>
              <span className="placar-mini__avatar">
                {l ? <Avatar pessoa={l.p} /> : <span className={`avatar ${carregando ? 'esqueleto' : ''}`.trim()} aria-hidden="true" />}
              </span>
              <span className="mono indice-lista placar-mini__posicao">{i + 1}º</span>
              {/* sem resposta do servidor, a linha do nome fica reservada, sem dizer que o lugar está livre */}
              <span className={`pessoa__nome nome-pessoa ${carregando ? 'esqueleto esqueleto--curta' : ''}`.trim()} title={l?.p.nome}>
                {l ? l.p.nome : carregando || erro ? '\u00a0' : 'livre'}
              </span>
              {/* lugar livre ao lado de quem pontuou guarda a linha dos pontos, vazia, para os degraus ficarem na altura certa */}
              {!aviso && (
                <span className="placar-mini__pts" title={l && `${formatar(l.pts)} pts`} aria-hidden={!l || undefined}>
                  {l ? <NumeroSobe valor={l.pts} visto={visto} /> : '\u00a0'}
                </span>
              )}
              <span className="placar-mini__degrau" aria-hidden="true" />
            </li>
          );
        })}
      </ol>
      <div className="placar-mini__aviso" role="status">
        {carregando && 'Carregando o placar…'}
        {erro && (
          <>
            Não deu para carregar o placar.
            <Botao tipo="texto" onClick={tentar}>
              Tentar de novo
            </Botao>
          </>
        )}
        {aviso && !carregando && !erro && (
          <>
            Ainda ninguém pontuou nesta semana. <br />
            Quem pontuar agora fica em 1º.
          </>
        )}
      </div>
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

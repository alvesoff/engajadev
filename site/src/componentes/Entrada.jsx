// Arranjo das telas de entrada (Login e Cadastro): painel azul da marca à esquerda, card no meio, texto à direita.
import { Marca, MarcaGigante, MarcaA, Avatar } from './ui.jsx';
import { EU, formatar, formatarCurto, placarDaSemana } from '../dados.js';

// Prévia do placar na Login: as 3 primeiras pessoas da semana, pelo nome (sem "Você": quem ainda não entrou não tem posição).
// A 3ª é a Ana Souza com os mesmos pontos do Placar; pular a Ana mostraria a 4ª pessoa como "03".
export function PlacarMini() {
  const linhas = placarDaSemana(EU.semana).map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l)).slice(0, 3);
  return (
    <section className="card placar-mini" aria-label="Placar da semana">
      <h2 className="rotulo">Placar da semana</h2>
      <ol className="placar-mini__lista">
        {linhas.map((l, i) => (
          <li key={l.p.nome}>
            <span className="mono texto-2 indice-lista">0{i + 1}</span>
            <Avatar pessoa={l.p} tamanho="p" />
            <span className="pessoa__nome nome-pessoa cresce" title={l.p.nome}>
              {l.p.nome}
            </span>
            <span className="mono" title={formatar(l.pts)}>{formatarCurto(l.pts)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// marca: 'b' = Pulso V1 (padrão, Cadastro); 'a' = Marca A, só na Login.
export default function Entrada({ painel, topoDireita, lateral, children, marca = 'b' }) {
  const a = marca === 'a';
  return (
    <div className={`entrada ${a ? 'entrada--marca-a' : ''}`.trim()}>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="entrada__azul" aria-hidden="true" />
      <header className="entrada__topo">
        <div className="entrada__marca-celular">
          {a ? (
            <>
              <MarcaA compacta />
            </>
          ) : (
            <Marca clara para="/entrar" />
          )}
        </div>
        <div className="entrada__topo-direita">{topoDireita}</div>
      </header>
      <div className="entrada__grade">
        <section className="entrada__painel" aria-label="Sobre o EngajaDev">
          <div className="entrada__marca">
            {a ? <MarcaA /> : <MarcaGigante />}
          </div>
          {painel}
        </section>
        <main id="conteudo" className="entrada__centro" tabIndex={-1}>
          {children}
        </main>
        <aside className="entrada__lateral">{lateral}</aside>
      </div>
      <footer className="entrada__rodape rotulo rotulo--neutro">
        Iniciativa independente · comunidade AceleraDev
      </footer>
    </div>
  );
}

// Arranjo das telas de entrada (Login e Cadastro): painel azul da marca à esquerda, card no meio, texto à direita.
import { Link } from 'react-router-dom';
import { Marca, MarcaGigante, MarcaA, Avatar, Selo } from './ui.jsx';
import { PESSOAS, EU } from '../dados.js';

export function PlacarMini() {
  const linhas = [
    { p: PESSOAS.biaramos, pts: String(PESSOAS.biaramos.engajador.pts) },
    { p: PESSOAS.caiomendes, pts: String(PESSOAS.caiomendes.engajador.pts) },
    { p: { ...EU, eu: true, nome: 'Você' }, pts: String(EU.semana) },
  ];
  return (
    <section className="card placar-mini" aria-label="Placar da semana">
      <h2 className="rotulo">Placar da semana</h2>
      <ol className="placar-mini__lista">
        {linhas.map((l, i) => (
          <li key={l.p.nome} className={l.p.eu ? 'placar-mini__eu' : ''}>
            <span className="mono texto-2">0{i + 1}</span>
            <Avatar pessoa={l.p} tamanho="p" />
            <span className="pessoa__nome cresce">{l.p.nome}</span>
            <span className="mono">{l.pts}</span>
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
              <Selo tipo="vidro">● COMUNIDADE DEV</Selo>
              <MarcaA compacta />
            </>
          ) : (
            <Marca clara para="/entrar" />
          )}
        </div>
        <div className="entrada__topo-direita">{topoDireita}</div>
      </header>
      <div className="entrada__grade">
        <div className="entrada__painel">
          <div className="entrada__marca">
            <Selo tipo="vidro">● COMUNIDADE DEV</Selo>
            {a ? <MarcaA /> : <MarcaGigante />}
          </div>
          {painel}
        </div>
        <main id="conteudo" className="entrada__centro" tabIndex={-1}>
          {children}
        </main>
        <aside className="entrada__lateral">{lateral}</aside>
      </div>
      <footer className="entrada__rodape rotulo rotulo--neutro">
        iniciativa independente · comunidade AceleraDev · <Link to="/padrao">padrão visual</Link>
      </footer>
    </div>
  );
}

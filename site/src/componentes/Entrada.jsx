// Arranjo das telas de entrada (Cadastro, senha e e-mail; Entrar tem o seu, em MolduraEntrar.jsx): o cabeçalho do Feed, o formulário direto no preto e, embaixo, uma capa como a dos posts.
import { Link } from 'react-router-dom';
import { Coluna } from './Coluna.jsx';
import { TopoPublico } from './TopoPublico.jsx';
import { Avatar, NumeroSobe, Selo, useVisto } from './ui.jsx';
import { formatar } from '../dados.js';

// Pódio de exemplo, para a semana em que ninguém pontuou: pessoas inventadas e pontos que as regras
// permitem (curtir 1, comentar 3). Fica aqui, e não em dados.js, para nunca chegar ao Placar de dentro do site.
export const PODIO_EXEMPLO = [
  { p: { nome: 'Lívia Rocha', iniciais: 'LR', cor: 5 }, pts: 10 },
  { p: { nome: 'Davi Moura', iniciais: 'DM', cor: 2 }, pts: 8 },
  { p: { nome: 'Iara Reis', iniciais: 'IR', cor: 4 }, pts: 7 },
];

// Um lugar do pódio. Sem pessoa (l): vago, ou o espaço guardado enquanto o servidor não responde.
export function Lugar({ i, l, visto, carregando = false, erro = false }) {
  return (
    <li className={`placar-mini__lugar placar-mini__lugar--${i + 1} ${l ? '' : 'placar-mini__lugar--livre'}`.trim()}>
      <span className="placar-mini__avatar">
        {l ? <Avatar pessoa={{ ...l.p, foto: undefined }} /> : <span className={`avatar ${carregando ? 'esqueleto' : ''}`.trim()} aria-hidden="true" />}
      </span>
      <span className="mono indice-lista placar-mini__posicao">{i + 1}º</span>
      {/* sem resposta do servidor, a linha do nome fica reservada, sem dizer que o lugar está vago */}
      <span className={`pessoa__nome nome-pessoa ${carregando ? 'esqueleto esqueleto--curta' : ''}`.trim()} title={l?.p.nome}>
        {l ? l.p.nome : carregando || erro ? '\u00a0' : 'pode ser você'}
      </span>
      {/* sem pontos, a linha deles fica guardada e vazia: nada pula quando o placar chega */}
      <span className="placar-mini__pts" title={l && `${formatar(l.pts)} pts`} aria-hidden={!l || undefined}>
        {l ? <NumeroSobe valor={l.pts} visto={visto} /> : '\u00a0'}
      </span>
      <span className="placar-mini__degrau" aria-hidden="true" />
    </li>
  );
}

// O pódio de quem abre o site sem conta (MolduraEntrar.jsx): sempre o de exemplo. Nome e pontos de quem usa o site não aparecem ali,
// então ele não pede nada ao servidor.
export function PodioExemplo({ parado = false }) {
  const [ref, naTela] = useVisto();
  const visto = naTela && !parado;
  return (
    <section ref={ref} className={`placar-mini ${visto ? 'visto' : ''}`.trim()} aria-label="Placar da semana (exemplo)">
      <h2 className="rotulo">
        Placar da semana <span className="placar-mini__zera">zera toda segunda</span> <Selo tipo="vidro">Exemplo</Selo>
      </h2>
      <ol className="placar-mini__lista" style={{ '--letras': 2 }}>
        {PODIO_EXEMPLO.map((l, i) => (
          <Lugar key={i} i={i} l={l} visto={visto} />
        ))}
      </ol>
      <p className="sr-only">Placar de exemplo, com pessoas e pontos inventados.</p>
    </section>
  );
}

// A chamada ao lado do formulário: a frase em duas cores e o apoio. Sem rótulo acima da frase.
export function Chamada({ destaque, apoio, children }) {
  return (
    <div className="pilha pilha--g">
      <p className="frase-entrada">
        {children} <span className="destaque">{destaque}</span>
      </p>
      <p className="apoio">{apoio}</p>
    </div>
  );
}

// Na coluna central do Feed (Coluna.jsx): o formulário e, embaixo dele, a capa em marinho com a frase (lateral) e o
// placar ou a lista de pontos (painel). podio: telas com o placar (senha e e-mail), em que os degraus saem do pé da capa.
// Sem lateral nem painel (página não encontrada), não há capa.
export default function Entrada({ painel, topoDireita, lateral, podio = false, children }) {
  return (
    <div className={`entrada ${podio ? 'entrada--podio' : ''}`.trim()}>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <TopoPublico>{topoDireita && <div className="entrada__topo-direita">{topoDireita}</div>}</TopoPublico>
      <Coluna classe="pagina entrada__grade">
        <main id="conteudo" className="entrada__centro" tabIndex={-1}>
          {children}
        </main>
        {(lateral || painel) && (
          <section className="card entrada__painel" aria-label="Sobre o EngajaDev">
            {lateral}
            {painel}
          </section>
        )}
      </Coluna>
      <RodapeEntrada />
    </div>
  );
}

// O rodapé de quem ainda não entrou: nas telas de entrada, em Termos e em Privacidade.
export function RodapeEntrada() {
  return (
    <footer className="entrada__rodape rotulo rotulo--neutro">
      Iniciativa independente · comunidade AceleraDev · <Link to="/termos" className="link-toque">Termos</Link> · <Link to="/privacidade" className="link-toque">Privacidade</Link>
    </footer>
  );
}

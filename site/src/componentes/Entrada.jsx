// Arranjo das telas de entrada (Entrar, Cadastro, senha e e-mail): o cabeçalho do Feed, o formulário direto no preto e, embaixo, uma capa como a dos posts.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Coluna } from './Coluna.jsx';
import { TopoPublico } from './TopoPublico.jsx';
import { Avatar, Botao, NumeroSobe, Selo, useVisto } from './ui.jsx';
import { EU, formatar, placarDaSemana } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';

// Pódio de exemplo, para a semana em que ninguém pontuou: pessoas inventadas e pontos que as regras
// permitem (curtir 1, comentar 3). Fica aqui, e não em dados.js, para nunca chegar ao Placar de dentro do site.
const PODIO_EXEMPLO = [
  { p: { nome: 'Lívia Rocha', iniciais: 'LR', cor: 5 }, pts: 10 },
  { p: { nome: 'Davi Moura', iniciais: 'DM', cor: 2 }, pts: 8 },
  { p: { nome: 'Iara Reis', iniciais: 'IR', cor: 4 }, pts: 7 },
];

// Prévia do placar na Login: o pódio da semana (v3), com as 3 primeiras pessoas pelo nome (sem "Você": quem ainda não
// entrou não tem posição). A lista segue a ordem do placar (1º, 2º, 3º) para o leitor de tela; o CSS põe o 1º no meio.
// Todo mundo com o avatar neutro: a foto de quem usa o site não aparece para quem está sem conta.
// Os degraus sobem e os pontos contam quando o pódio aparece. A 3ª é a Ana Souza com os mesmos pontos do Placar.
// O bloco aparece sempre, com os 3 lugares e do mesmo tamanho: com 1 ou 2 pessoas, o lugar vago diz "pode ser você"; sem
// ninguém, mostra o pódio de exemplo. Pessoa inventada aparece sempre com o selo "Exemplo" (o pódio de exemplo e, no modo
// demonstração, as pessoas de dados.js); placar que veio do servidor, com gente de verdade, nunca leva o selo.
// Carregando ou com erro, diz isso: nunca o exemplo, nem que o placar está vazio.
export function PlacarMini() {
  const [ref, visto] = useVisto();
  const { fase, tentar } = useEstadoTela(450, () => servidor.carregarPlacar(), undefined, !API || servidor.placarPronto);
  const carregando = fase === 'carregando';
  const erro = fase === 'erro';
  // modo api sem sessão: só as pessoas do placar real (sem uma linha "Você" vazia)
  const reais = carregando || erro || fase === 'vazio'
    ? []
    : placarDaSemana(EU.semana)
        .filter((l) => !l.p.eu || EU.usuario)
        .map((l) => (l.p.eu ? { ...l, p: { ...EU, cor: 5 } } : l));
  const pronto = !carregando && !erro;
  const mostraExemplo = pronto && (!API || !reais.length);
  const linhas = pronto && !reais.length ? PODIO_EXEMPLO : reais;
  const aviso = !linhas.length;
  return (
    <section ref={ref} className={`placar-mini ${aviso ? 'placar-mini--aviso' : ''} ${visto ? 'visto' : ''}`.trim()} aria-label={mostraExemplo ? 'Placar da semana (exemplo)' : 'Placar da semana'} aria-busy={carregando}>
      <h2 className="rotulo">
        Placar da semana <span className="placar-mini__zera">zera toda segunda</span>
        {mostraExemplo && <> <Selo tipo="vidro">Exemplo</Selo></>}
      </h2>
      <ol className="placar-mini__lista" style={linhas[0] && { '--letras': formatar(linhas[0].pts).length }} aria-hidden={carregando || erro || undefined}>
        {[0, 1, 2].map((i) => {
          const l = linhas[i];
          return (
            <li key={i} className={`placar-mini__lugar placar-mini__lugar--${i + 1} ${l ? '' : 'placar-mini__lugar--livre'}`.trim()}>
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
        })}
      </ol>
      <div className="placar-mini__aviso" role="status">
        {carregando && 'Carregando o placar…'}
        {mostraExemplo && <span className="sr-only">Placar de exemplo, com pessoas e pontos inventados.{!reais.length && ' Ainda ninguém pontuou nesta semana.'}</span>}
        {erro && (
          <>
            Não deu para carregar o placar.
            <Botao tipo="texto" onClick={tentar}>
              Tentar de novo
            </Botao>
          </>
        )}
      </div>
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

const CORES_RESULTADO = {
  ok: { color: 'var(--sucesso)', '--mancha': 'var(--sucesso-fundo)' },
  aviso: { color: 'var(--aviso)', '--mancha': 'var(--aviso-fundo)' },
};

// Como um link do e-mail terminou: deu certo (ok), venceu (aviso) ou veio incompleto. Um título, uma frase e uma ação só.
// O foco vai para o título, para o leitor de tela contar o que mudou.
export function ResultadoEntrada({ tipo = '', icone, titulo, acao, nivel = 1, children }) {
  const Titulo = `h${nivel}`; // na /padrao, um nível abaixo e sem levar o foco
  const ref = useRef(null);
  useEffect(() => {
    if (nivel === 1) ref.current?.focus();
  }, [nivel]);
  return (
    <section className="form-entrada resultado" aria-labelledby="titulo-resultado">
      <span className="estado__icone">
        <span className="estado__icone--mancha" style={CORES_RESULTADO[tipo]}>
          <Icone nome={icone} classe="ic--g" />
        </span>
      </span>
      <div className="pilha pilha--p">
        <Titulo className="titulo" id="titulo-resultado" tabIndex={-1} ref={ref}>
          {titulo}
        </Titulo>
        <p className="apoio" role={tipo === 'ok' ? 'status' : 'alert'}>
          {children}
        </p>
      </div>
      <div style={{ marginTop: 'var(--e-2)' }}>{acao}</div>
    </section>
  );
}

// Na coluna central do Feed (Coluna.jsx): o formulário e, embaixo dele, a capa em marinho com a frase (lateral) e o
// placar ou a lista de pontos (painel). podio: telas com o placar (Entrar, senha e e-mail), em que os degraus saem do pé da capa.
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

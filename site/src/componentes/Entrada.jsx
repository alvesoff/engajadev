// Arranjo das telas de entrada (Login e Cadastro): formulário centrado e vitrine azul da marca à direita.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import { MarcaGigante, Avatar, Botao, NumeroSobe, Selo, useVisto } from './ui.jsx';
import { EU, formatar, placarDaSemana } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';

// Pódio de exemplo, só para a tela Entrar numa semana em que ninguém pontuou: pessoas inventadas e pontos que as regras
// permitem (curtir 1, comentar 3). Fica aqui, e não em dados.js, para nunca chegar ao Placar de dentro do site.
const PODIO_EXEMPLO = [
  { p: { nome: 'Lívia Rocha', iniciais: 'LR', cor: 5 }, pts: 10 },
  { p: { nome: 'Davi Moura', iniciais: 'DM', cor: 2 }, pts: 8 },
  { p: { nome: 'Iara Reis', iniciais: 'IR', cor: 4 }, pts: 7 },
];

// Prévia do placar na Login: o pódio da semana (v3), com as 3 primeiras pessoas pelo nome (sem "Você": quem ainda não
// entrou não tem posição). A lista segue a ordem do placar (1º, 2º, 3º) para o leitor de tela; o CSS põe o 1º no meio.
// Os degraus sobem e os pontos contam quando o pódio aparece. A 3ª é a Ana Souza com os mesmos pontos do Placar.
// O bloco aparece sempre, com os 3 lugares e do mesmo tamanho: com 1 ou 2 pessoas, o lugar vago diz "pode ser você"; sem
// ninguém, mostra o pódio de exemplo com o selo "Exemplo" (só com `exemplo`, na tela Entrar) ou diz que ninguém pontuou.
// Carregando ou com erro, diz isso: nunca o exemplo, nem que o placar está vazio.
export function PlacarMini({ exemplo = false }) {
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
  const mostraExemplo = exemplo && !carregando && !erro && !reais.length;
  const linhas = mostraExemplo ? PODIO_EXEMPLO : reais;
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
                {l ? <Avatar pessoa={l.p} iniciais /> : <span className={`avatar ${carregando ? 'esqueleto' : ''}`.trim()} aria-hidden="true" />}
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
        {mostraExemplo && <span className="sr-only">Placar de exemplo, com pessoas e pontos inventados. Ainda ninguém pontuou nesta semana.</span>}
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

// Arranjo no estilo das telas de entrada do ProLineVoice: página branca, topo enxuto (marca à esquerda, troca de tela
// à direita), formulário à esquerda e, a partir de 1080, a vitrine marinho com o pulso do Batimento no pé.
// A marca é a mesma (Batimento), na versão escura sobre o branco.
// podio: telas com o placar ao lado (Entrar, senha e e-mail). No computador, o pódio tem a altura do formulário e o pulso corre
// numa faixa só dele, embaixo. Sem podio (Cadastro, página não encontrada), o arranjo é o de sempre.
export default function Entrada({ painel, topoDireita, lateral, podio = false, children }) {
  return (
    <div className={`entrada ${podio ? 'entrada--podio' : ''}`.trim()}>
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

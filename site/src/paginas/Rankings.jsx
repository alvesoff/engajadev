// Placar: Layout 1 "Pódio + lista": top 3 só no pódio, lista do 4º em diante com a sua linha em destaque.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Avatar, Carregando, Erro, Assinatura, useVisto, NumeroSobe } from '../componentes/ui.jsx';
import { Segmentado, Progresso } from '../componentes/ui-telas.jsx';
import { AGORA, FORA_DA_LISTA, RANKING, RANKING_GERAL, PONTOS_GERAL, PONTOS_SEMANA, REGRAS, pessoa, EU, comPts, formatar, plural, umOuVarios, EXEMPLO_LIDER } from '../dados.js';
import { bastamComentarios, frasePlacar, fraseReset, segundosAteReset, tempoQueFalta } from '../contas-do-jogo.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import '../estilos/placar.css';

function quem(u) {
  return u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u);
}

// Top da semana: pontos do Engajador ou do Criador nesta semana. Top geral: pontos totais desde o início (não zera),
// numa lista só (sem Engajador/Criador). Nos dois, a ordem, o total e a frase saem dos pontos do
// próprio placar, nunca do saldo ou do perfil.
const pontosBase = (tipo, u) => (tipo === 'geral' ? PONTOS_GERAL : PONTOS_SEMANA[tipo])[u];
const ordemBase = (tipo) => (tipo === 'geral' ? RANKING_GERAL : RANKING.semana[tipo]);
// ?placar=lider: você em 1º, 40 pts à frente de quem era o 1º (só para ver o card de quem lidera).
const ordemDe = (tipo) => (EXEMPLO_LIDER ? ['eu', ...ordemBase(tipo).filter((u) => u !== 'eu')] : ordemBase(tipo));
const pontosDe = (tipo, u) => (EXEMPLO_LIDER && u === 'eu' ? pontosBase(tipo, ordemDe(tipo)[1]) + 40 : pontosBase(tipo, u));

// Placar sem ninguém: o que falta para o pódio abrir, com os valores das regras. O Top geral não zera e tem um mínimo de
// pontos para entrar, somando os dois papéis: o texto dele não fala da semana. No Criador, o que abre o pódio é postar.
function textoLivre(tipo) {
  const { curtir, comentar, curtidaRecebida, comentarioRecebido } = REGRAS.pontos;
  if (tipo === 'geral') {
    const minimo = comPts(Math.max(1, REGRAS.ranking.limiarTopGeral));
    return `Ninguém entrou no Top geral ainda. Entra quem junta ${minimo}, somando o que ganha curtindo e comentando e o que os próprios posts recebem.`;
  }
  if (tipo === 'criador') return `Ninguém pontuou ainda esta semana com os próprios posts. Cada curtida que seu post recebe vale ${comPts(curtidaRecebida)} e cada comentário, ${comPts(comentarioRecebido)}.`;
  return `Ninguém pontuou ainda esta semana. Curtir vale ${comPts(curtir)} e comentar, ${comPts(comentar)}.`;
}

// Quanto falta para a semana zerar, pelo relógio de agora (no modo exemplo, o AGORA dos dados mais o tempo de tela aberta).
// Só troca de valor (e redesenha a tela, com o dia da frase ao lado) quando o minuto muda. aoVirar: a semana acabou de zerar.
function useContagem(aoVirar) {
  const [ler] = useState(() => {
    const abriu = Date.now();
    return () => Math.floor(segundosAteReset(API ? Date.now() : AGORA.getTime() + Date.now() - abriu) / 60);
  });
  const [min, setMin] = useState(ler);
  const virar = useRef(aoVirar);
  virar.current = aoVirar;
  useEffect(() => {
    let antes = min;
    const t = setInterval(() => {
      const falta = ler();
      if (falta === antes) return;
      if (API) servidor.acertarRelogio();
      if (falta > antes) virar.current();
      antes = falta;
      setMin(falta);
    }, 1000);
    return () => clearInterval(t);
  }, [ler]);
  return tempoQueFalta(min);
}

function LinhaRanking({ u, pos, tipo }) {
  const p = quem(u);
  const geral = tipo === 'geral';
  const conteudo = (
    <>
      <span className="subtitulo texto-2 linha-ranking__pos">{String(pos).padStart(2, '0')}</span>
      <Avatar pessoa={p} />
      <span className="pilha pilha--junta cresce">
        <span className="pessoa__nome nome-pessoa" title={p.nome}>
          {p.nome}
        </span>
        {geral && p.posts !== undefined && <span className="legenda linha-ranking__legenda-geral">{plural(p.posts, 'post', 'posts')}</span>}
      </span>
      <span className="pilha pilha--junta alinha-fim-texto">
        <span className="linha-ranking__pts">
          <span className="subtitulo">{formatar(pontosDe(tipo, u))}</span>
          <span className="rotulo rotulo--neutro oculto-celular"> {umOuVarios(pontosDe(tipo, u), 'pt', 'pts')}</span>
        </span>
      </span>
    </>
  );
  return (
    <li className={`linha-ranking ${p.eu ? 'linha-ranking--eu' : ''}`}>
      {p.eu ? <div className="linha-ranking__miolo">{conteudo}</div> : <Link className="linha-ranking__miolo" to={`/u/${p.usuario}`}>{conteudo}</Link>}
    </li>
  );
}

// "Perto de você": 2 acima e 2 abaixo, com a sua linha em destaque. Só para quem está fora do top 10: até o 10º, o pódio e o
// começo da lista, logo embaixo, já mostram quem está perto.
const TOPO = 10;
function pertoDe(ordem, posEu) {
  const inicio = Math.max(0, Math.min(posEu - 2, ordem.length - 5));
  return { inicio, ordem: ordem.slice(inicio, inicio + 5) };
}
function PertoDeVoce({ tipo, inicio, ordem }) {
  return (
    <div className="pilha pilha--p separador">
      <h3 className="rotulo rotulo--neutro" id="perto-de-voce">
        Perto de você
      </h3>
      <ol className="lista-ranking lista-ranking--perto" aria-labelledby="perto-de-voce">
        {ordem.map((u, i) => {
          const p = quem(u);
          const conteudo = (
            <>
              <span className="subtitulo texto-2 linha-ranking__pos">{String(inicio + i + 1).padStart(2, '0')}</span>
              <Avatar pessoa={p} tamanho="p" />
              <span className="pessoa__nome nome-pessoa cresce" title={p.nome}>
                {p.nome}
              </span>
              <span className="linha-ranking__pts pts">
                {formatar(pontosDe(tipo, u))}
                <span className="oculto-celular"> {umOuVarios(pontosDe(tipo, u), 'pt', 'pts')}</span>
              </span>
            </>
          );
          return (
            <li key={u} className={`linha-ranking ${p.eu ? 'linha-ranking--eu' : ''}`.trim()} aria-current={p.eu ? 'true' : undefined}>
              {p.eu ? <div className="linha-ranking__miolo">{conteudo}</div> : <Link className="linha-ranking__miolo" to={`/u/${p.usuario}`}>{conteudo}</Link>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// Para todos: quem ainda não pontuou é quem mais precisa. Fica no fim de "Sua posição" ou, sem posição, logo abaixo do pódio.
function LinkComoGanhar() {
  return (
    <Link to="/como-pontuar" state={{ doPlacar: true }} className="btn btn--texto placar__como-ganhar">
      Como ganhar pontos
    </Link>
  );
}

// "Sua posição": logo abaixo do pódio, sem esperar as linhas da lista. Termina com o link para Como pontuar.
// perto: { inicio, ordem }, as linhas em volta da sua (da lista ou, depois do último da lista, as que o servidor mandou à parte); null no top 10.
function SuaPosicao({ tipo, posEu, frase, perto }) {
  const [ref, visto] = useVisto();
  const comentarios = frase?.falta > 0 && bastamComentarios(frase.falta, tipo);
  return (
    <section ref={ref} className="card pilha placar__posicao" aria-labelledby="sua-posicao">
      <h2 className="rotulo" id="sua-posicao">
        Sua posição · {tipo === 'geral' ? 'Top geral' : tipo}
      </h2>
      <div className="linha">
        <span className="numero">{posEu + 1}º</span>
        <span className="subtitulo num">{comPts(pontosDe(tipo, 'eu'))}</span>
      </div>
      {frase && (
        <div className="pilha pilha--p separador">
          <p className="pessoa__nome">{frase.texto}</p>
          {frase.falta > 0 && (
            <>
              <Progresso valor={frase.valor} max={frase.max} rotulo="Progresso até a próxima posição" visto={visto} />
              {comentarios && <p className="legenda">{comentarios}</p>}
            </>
          )}
        </div>
      )}
      {perto && <PertoDeVoce tipo={tipo} {...perto} />}
      <LinkComoGanhar />
    </section>
  );
}

// Pódio: 2º, 1º e 3º, nessa ordem. Lugar sem ninguém (1 ou 2 pessoas no placar) mostra só o degrau, com o nome do lugar.
function Podio({ podio, tipo, visto }) {
  return (
    <ol className="podio">
      {[1, 0, 2].map((i) => {
        const p = podio[i] && quem(podio[i]);
        return (
          <li key={podio[i] || i} className={`podio__lugar podio__lugar--${i + 1} ${p ? '' : 'podio__lugar--livre'}`.trim()}>
            {/* a posição fica só no número em cima da foto: sem selo no avatar */}
            {p && <span className="podio__avatar"><Avatar pessoa={p} tamanho="g" /></span>}
            <span className="subtitulo nome-pessoa" title={p?.nome}>
              {p && <span className="sr-only">{i + 1}º lugar: </span>}
              {p ? p.nome : `${i + 1}º lugar`}
              {!p && <span className="sr-only">: ninguém ainda</span>}
            </span>
            {p && (
              <span className={`numero ${formatar(pontosDe(tipo, podio[i])).length > 6 ? 'podio__pts--longo' : ''}`.trim()}>
                <NumeroSobe valor={pontosDe(tipo, podio[i])} visto={visto} />
                <small>pts</small>
              </span>
            )}
            <span className="podio__degrau" aria-hidden="true">
              {i + 1}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Rankings() {
  const { fase: faseTela, tentar, falha, reconectando } = useEstadoTela(450, () => servidor.carregarPlacar(), undefined, ['placar']);
  // a aba escolhida fica no endereço (?periodo=geral, ?tipo=criador), no lugar do anterior: Voltar abre o Placar nela
  const [params, setParams] = useSearchParams();
  const periodo = params.get('periodo') === 'geral' ? 'geral' : 'semana';
  const tipoSemana = params.get('tipo') === 'criador' ? 'criador' : 'engajador';
  const escolher = (nome, valor, padrao) =>
    setParams((antes) => {
      if (valor === padrao) antes.delete(nome);
      else antes.set(nome, valor);
      return antes;
    }, { replace: true });
  const setPeriodo = (v) => escolher('periodo', v, 'semana');
  const setTipo = (v) => escolher('tipo', v, 'engajador');
  const zeraEm = useContagem(() => API && tentar());
  const geral = periodo === 'geral';
  const tipo = geral ? 'geral' : tipoSemana;
  const ordem = ordemDe(tipo);
  const fora = ordem.includes('eu') ? null : FORA_DA_LISTA[tipo];
  const posEu = fora ? fora.inicio + fora.ordem.indexOf('eu') : ordem.indexOf('eu');
  const [refPodio, podioVisto] = useVisto();
  // A lista começa no 4º: o top 3 fica só no pódio. Fora do top 3, a sua linha é o destaque azul na própria lista.
  const resto = ordem.slice(3);
  const frase = frasePlacar((fora?.ordem ?? ordem).map((u) => ({ p: quem(u), pts: pontosDe(tipo, u) })));
  // modo api: placar sem ninguém é o estado vazio; fora do placar (Top geral só a partir do limiar, ou sem ponto na
  // semana), "Sua posição" não aparece
  const fase = faseTela === 'pronto' && ordem.length === 0 ? 'vazio' : faseTela;
  const temPosicao = posEu >= 0;
  // lista cheia: pode haver mais gente que pontuou, e o servidor não diz quanta
  const soOTopo = RANKING.pontuaram === undefined && ordem.length >= REGRAS.ranking.tamanho;
  const podio = ordem.slice(0, 3);

  return (
    <PaginaLista coluna classe="placar" titulo="Placar"
        apoio={geral ? `Quem mais pontuou desde o início (a partir de ${comPts(REGRAS.ranking.limiarTopGeral)}).` : `Quem mais ${tipo === 'engajador' ? 'engaja a comunidade' : 'recebe engajamento nos posts'} esta semana.`}
        acoes={
          <Segmentado
            rotulo="Período"
            valor={periodo}
            onChange={setPeriodo}
            opcoes={[
              { valor: 'semana', nome: 'Top da semana' },
              { valor: 'geral', nome: 'Top geral' },
            ]}
          />
        }>
          {fase === 'carregando' && <Carregando texto="Carregando o placar" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" falha={falha} onTentar={tentar} reconectando={reconectando} />}
          {(fase === 'pronto' || fase === 'vazio') && (
            <>
              <section ref={refPodio} className={`card card--azul podio-card ${fase === 'vazio' ? 'podio-card--livre' : ''} ${podioVisto ? 'visto' : ''}`} aria-label={`Pódio ${tipo}`}>
                <div className="linha entre podio-card__topo">
                  {geral ? (
                    <span className="selo selo--vidro">Desde o início · não zera</span>
                  ) : (
                    <>
                      <Segmentado
                        rotulo="Tipo de placar"
                        valor={tipo}
                        onChange={setTipo}
                        opcoes={[
                          { valor: 'engajador', nome: 'Engajador' },
                          { valor: 'criador', nome: 'Criador' },
                        ]}
                      />
                      <span className="linha linha--p">
                        <span className="selo selo--vidro num">
                          <Icone nome="relogio" classe="ic--p" /> Zera em {zeraEm}
                        </span>
                        <span className="legenda oculto-ate-desktop">{fraseReset()}</span>
                      </span>
                    </>
                  )}
                  <Assinatura classe="podio-card__assinatura" />
                </div>
                {fase === 'vazio' && (
                  <div className="podio-card__texto">
                    <h2 className="titulo">O 1º lugar pode ser seu</h2>
                    <p className="apoio">{textoLivre(tipo)}</p>
                    <Botao tipo="primario" para={tipo === 'criador' ? '/postar' : '/feed'}>
                      {tipo === 'criador' ? 'Postar link' : 'Ir para o feed'}
                    </Botao>
                  </div>
                )}
                {fase === 'pronto' && <Podio podio={podio} tipo={tipo} visto={podioVisto} />}
              </section>

              {fase === 'pronto' && temPosicao ? <SuaPosicao tipo={tipo} posEu={posEu} frase={frase} perto={fora ?? (posEu >= TOPO ? pertoDe(ordem, posEu) : null)} /> : <LinkComoGanhar />}

              {fase === 'pronto' && resto.length > 0 && (
              <section className="card placar-lista" aria-labelledby="lista-completa">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="lista-completa">
                    {ordem.length === 4 ? '4º lugar' : `Do 4º ao ${ordem.length}º`} · {geral ? 'Top geral' : tipo}
                  </h2>
                  <span className="rotulo rotulo--neutro">
                    {soOTopo ? `${formatar(ordem.length)} primeiros` : <>{formatar(RANKING.pontuaram ?? ordem.length)} devs<span className="oculto-celular"> pontuaram</span></>}
                  </span>
                </div>
                <ol className="lista-ranking">
                  {resto.map((u, i) => (
                    <LinhaRanking key={u} u={u} pos={4 + i} tipo={tipo} />
                  ))}
                </ol>
              </section>
              )}
            </>
          )}
        
</PaginaLista>
  );
}

// Placar: título com o prazo ao lado, a escolha do placar, o pódio e a lista do 4º em diante. A sua linha diz o que falta para subir.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Avatar, Erro, useVisto, NumeroSobe } from '../componentes/ui.jsx';
import { Abas, Progresso } from '../componentes/ui-telas.jsx';
import { AGORA, FORA_DA_LISTA, RANKING, RANKING_GERAL, PONTOS_GERAL, PONTOS_SEMANA, REGRAS, pessoa, EU, comPts, formatar, umOuVarios, EXEMPLO_LIDER } from '../dados.js';
import { bastamComentarios, frasePlacar, segundosAteReset, tempoQueFalta } from '../contas-do-jogo.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import '../estilos/tela-grande.css';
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
function quantoVale(tipo) {
  const { curtir, comentar, curtidaRecebida, comentarioRecebido } = REGRAS.pontos;
  if (tipo === 'criador') return `Cada curtida que seu post recebe vale ${comPts(curtidaRecebida)} e cada comentário, ${comPts(comentarioRecebido)}.`;
  return `Curtir vale ${comPts(curtir)} e comentar, ${comPts(comentar)}.`;
}
function textoLivre(tipo) {
  if (tipo === 'geral') {
    const minimo = comPts(Math.max(1, REGRAS.ranking.limiarTopGeral));
    return `Ninguém entrou no geral ainda. Entra quem junta ${minimo}, curtindo, comentando ou com o que os próprios posts recebem.`;
  }
  if (tipo === 'criador') return `Ninguém pontuou ainda esta semana com os próprios posts. ${quantoVale(tipo)}`;
  return `Ninguém pontuou ainda esta semana. ${quantoVale(tipo)}`;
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

// Os dois placares da semana, com o que cada um conta.
const TIPOS = [
  { valor: 'engajador', nome: 'Engajador', conta: 'Pontos de quem curte e comenta' },
  { valor: 'criador', nome: 'Criador', conta: 'Pontos que seus posts recebem' },
];
const PERIODOS = [
  { valor: 'semana', nome: 'Da semana' },
  { valor: 'geral', nome: 'Geral' },
];

// A foto de quem pontuou; sem foto, o contorno de pessoa.
const Retrato = ({ p }) => <Avatar pessoa={p} semFoto={<Icone nome="app-perfil" />} />;

function LinkComoGanhar() {
  return (
    <Link to="/como-pontuar" state={{ doPlacar: true }} className="link-leve">
      Como ganhar pontos
    </Link>
  );
}

// O que falta para passar quem está acima, a barra e quantos comentários cobrem. Para quem lidera, só a frase.
function Passo({ tipo, frase }) {
  const [ref, visto] = useVisto();
  const comentarios = frase.falta > 0 && bastamComentarios(frase.falta, tipo).replace(/\.$/, '');
  return (
    <div ref={ref} className="placar__passo">
      <p className="placar__frase">{frase.texto}</p>
      {frase.falta > 0 && <Progresso valor={frase.valor} max={frase.max} teto={98} rotulo="Progresso até a próxima posição" visto={visto} />}
      <div className="placar__fim">
        {comentarios && <p>{comentarios}</p>}
        <LinkComoGanhar />
      </div>
    </div>
  );
}

// Uma pessoa por linha, com link para o perfil. A sua fica em destaque e, com frase, diz o que falta para subir.
function Linha({ u, pos, tipo, frase }) {
  const p = quem(u);
  const pts = pontosDe(tipo, u);
  const conteudo = (
    <>
      <span className="pos__lugar">{formatar(pos)}º</span>
      <Retrato p={p} />
      <span className="pos__nome" title={p.nome}>
        {p.nome}
      </span>
      <span className="pos__pts">
        {formatar(pts)}<small> {umOuVarios(pts, 'pt', 'pts')}</small>
      </span>
    </>
  );
  if (!p.eu) return <li><Link className="pos" to={`/u/${p.usuario}`}>{conteudo}</Link></li>;
  return (
    <li className="ordem__eu" aria-current="true">
      <div className="pos">{conteudo}</div>
      {frase && <Passo tipo={tipo} frase={frase} />}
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

// Pódio: 2º, 1º e 3º, nessa ordem. Lugar sem ninguém mostra só o degrau, com o número do lugar.
function Podio({ podio, tipo }) {
  const [ref, visto] = useVisto();
  const letras = Math.max(2, ...podio.map((u) => formatar(pontosDe(tipo, u)).length));
  return (
    <ol ref={ref} className={`podio ${visto ? 'visto' : ''}`.trim()} aria-label="Pódio" style={{ '--letras': letras }}>
      {[1, 0, 2].map((i) => {
        const p = podio[i] && quem(podio[i]);
        if (!p) {
          return (
            <li key={i} className="podio__livre">
              <span className="podio__degrau">
                {i + 1}º<span className="sr-only"> lugar, ninguém ainda</span>
              </span>
            </li>
          );
        }
        return (
          <li key={podio[i]} className={p.eu ? 'podio__eu' : undefined}>
            <Retrato p={p} />
            <span className="podio__lugar">
              {i + 1}º<span className="sr-only"> lugar: </span>
            </span>
            <span className="podio__nome" title={p.nome}>
              {p.nome}
            </span>
            <span className="podio__pts">
              <NumeroSobe valor={pontosDe(tipo, podio[i])} visto={visto} />
              <span className="sr-only"> {umOuVarios(pontosDe(tipo, podio[i]), 'ponto', 'pontos')}</span>
            </span>
            <span className="podio__degrau" />
          </li>
        );
      })}
    </ol>
  );
}

// Carregando: o pódio e a lista no lugar em que vão aparecer, sem número nem nome.
function PodioEspera() {
  return (
    <div role="status">
      <span className="sr-only">Carregando o placar</span>
      <div className="podio podio--espera visto" aria-hidden="true">
        {[1, 0, 2].map((i) => (
          <div key={i}>
            <span className="avatar esqueleto" />
            <span className="podio__lugar">&nbsp;</span>
            <span className="podio__nome">&nbsp;</span>
            <span className="podio__pts">&nbsp;</span>
            <span className="podio__degrau" />
          </div>
        ))}
      </div>
    </div>
  );
}
function ListaEspera() {
  return (
    <div className="lista lista--espera" aria-hidden="true">
      <div className="lista__alto">&nbsp;</div>
      <div className="ordem">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pos">
            <span />
            <span className="avatar esqueleto" />
            <span className="esqueleto esqueleto--linha" />
          </div>
        ))}
      </div>
    </div>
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
  // A lista começa no 4º: o top 3 fica só no pódio.
  const resto = ordem.slice(3);
  const frase = frasePlacar((fora?.ordem ?? ordem).map((u) => ({ p: quem(u), pts: pontosDe(tipo, u) })));
  // placar sem ninguém é o estado vazio; quem está fora do placar (Geral só a partir do limiar, ou sem ponto na semana) não tem frase
  const fase = faseTela === 'pronto' && ordem.length === 0 ? 'vazio' : faseTela;
  const chegou = fase === 'pronto' || fase === 'vazio';
  // lista cheia: pode haver mais gente que pontuou, e o servidor não diz quanta
  const soOTopo = RANKING.pontuaram === undefined && ordem.length >= REGRAS.ranking.tamanho;
  const perto = fora ?? (posEu >= TOPO ? pertoDe(ordem, posEu) : null);
  const minimo = REGRAS.ranking.limiarTopGeral;
  // no computador, a lista fica ao lado do pódio. Sem lista, esse lugar é do convite, do erro ou, com até três pessoas, do pódio
  const comLista = fase === 'carregando' || (fase === 'pronto' && (!!perto || resto.length > 0));
  const arranjo = comLista ? '' : `placar--sem-lista ${{ vazio: 'placar--livre', pronto: 'placar--so', erro: '' }[fase]}`;

  return (
    <PaginaLista coluna classe={`tela-grande placar ${arranjo}`}>
      <div className="placar__frente">
        <header className="placar__alto">
          <div className="placar__titulo">
            <h1 className="tela-grande__titulo">Placar</h1>
            {chegou && <p className="placar__prazo">{geral ? 'Não zera' : `Zera em ${zeraEm}`}</p>}
          </div>
          <Abas rotulo="Período" idBase="placar" ativa={periodo} onChange={setPeriodo} abas={PERIODOS} />
        </header>
        <div className="placar__painel" role="tabpanel" id="placar-painel" aria-labelledby={`placar-aba-${periodo}`}>
          {geral ? (
            <p className="placar__explica">Todos os pontos desde o início{minimo > 1 && `, de quem já juntou ${formatar(minimo)} ou mais`}.</p>
          ) : (
            <div className="papel" role="group" aria-label="Tipo de placar">
              {TIPOS.map((t) => (
                <button key={t.valor} type="button" aria-pressed={tipo === t.valor} aria-label={t.nome} aria-describedby={`placar-${t.valor}`} onClick={() => setTipo(t.valor)}>
                  <b>{t.nome}</b>
                  <span id={`placar-${t.valor}`}>{t.conta}</span>
                </button>
              ))}
            </div>
          )}
          {fase === 'carregando' && <PodioEspera />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" falha={falha} onTentar={tentar} reconectando={reconectando} />}
          {fase === 'vazio' && (
            <div className="convite">
              <h2 className="tela-grande__frase">O 1º lugar pode ser seu</h2>
              <p>{textoLivre(tipo)}</p>
              <div className="convite__acoes">
                <Botao tipo="primario" para={tipo === 'criador' ? '/postar' : '/feed'}>
                  {tipo === 'criador' ? 'Postar link' : 'Ir para o feed'}
                </Botao>
                <LinkComoGanhar />
              </div>
            </div>
          )}
          {chegou && <Podio podio={fase === 'vazio' ? [] : ordem.slice(0, 3)} tipo={tipo} />}
          {fase === 'pronto' && posEu >= 0 && posEu < 3 && (
            <section className="placar__meu" aria-label="Sua posição">
              <Passo tipo={tipo} frase={frase} />
            </section>
          )}
          {fase === 'pronto' && !frase && (
            <div className="placar__solto">
              {/* só na tela larga, onde este bloco fica ao lado do pódio */}
              {!comLista && <p className="placar__vale">{quantoVale(tipo)}</p>}
              <LinkComoGanhar />
            </div>
          )}
        </div>
      </div>
      {comLista && (
        <div className="placar__lado" role="tabpanel" aria-labelledby={`placar-aba-${periodo}`}>
          {fase === 'carregando' && <ListaEspera />}
          {fase === 'pronto' && perto && (
            <section className="lista" aria-labelledby="perto-de-voce">
              <div className="lista__alto">
                <h2 id="perto-de-voce">Perto de você</h2>
              </div>
              <ol className="ordem ordem--alta">
                {perto.ordem.map((u, i) => (
                  <Linha key={u} u={u} pos={perto.inicio + i + 1} tipo={tipo} frase={frase} />
                ))}
              </ol>
            </section>
          )}
          {fase === 'pronto' && resto.length > 0 && (
            <section className="lista" aria-labelledby="lista-completa">
              <div className="lista__alto">
                <h2 id="lista-completa">{ordem.length === 4 ? '4º lugar' : `Do 4º ao ${ordem.length}º`}</h2>
                <p>{soOTopo ? `${formatar(ordem.length)} primeiros` : `${formatar(RANKING.pontuaram ?? ordem.length)} devs pontuaram`}</p>
              </div>
              <ol className="ordem">
                {resto.map((u, i) => (
                  <Linha key={u} u={u} pos={4 + i} tipo={tipo} frase={!perto && frase} />
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
    </PaginaLista>
  );
}

// Placar: Layout 1 "Pódio + lista": top 3 só no pódio, lista do 4º em diante com a sua linha em destaque.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Segmentado, Avatar, Progresso, Carregando, Erro, Assinatura, ComoGanhar, useVisto, NumeroSobe } from '../componentes/ui.jsx';
import { AGORA, RANKING, RANKING_GERAL, PONTOS_GERAL, PONTOS_SEMANA, VARIACAO, ACOES_SEMANA, REGRAS, pessoa, EU, comPts, formatar, plural, umOuVarios, bastamComentarios, segundosAteReset, tempoQueFalta, fraseReset, frasePlacar, EXEMPLO_LIDER } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/Paginas.jsx';

function quem(u) {
  return u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u);
}

// Top da semana: pontos do Engajador ou do Criador nesta semana. Top geral: pontos totais desde o início (não zera),
// numa lista só (sem Engajador/Criador e sem variação do dia). Nos dois, a ordem, o total e a frase saem dos pontos do
// próprio placar, nunca do saldo ou do perfil.
const pontosBase = (tipo, u) => (tipo === 'geral' ? PONTOS_GERAL : PONTOS_SEMANA[tipo])[u];
const ordemBase = (tipo) => (tipo === 'geral' ? RANKING_GERAL : RANKING.semana[tipo]);
// ?placar=lider: você em 1º, 40 pts à frente de quem era o 1º (só para ver o card de quem lidera).
const ordemDe = (tipo) => (EXEMPLO_LIDER ? ['eu', ...ordemBase(tipo).filter((u) => u !== 'eu')] : ordemBase(tipo));
const pontosDe = (tipo, u) => (EXEMPLO_LIDER && u === 'eu' ? pontosBase(tipo, ordemDe(tipo)[1]) + 40 : pontosBase(tipo, u));

// Variação e curtidas/comentários da semana são do modo exemplo: o backend não manda esses números, e no modo api
// essas partes não aparecem (nada de "=" ou "0 curtidas" inventados).
// Selo de variação com largura fixa (igual ao Penpot): "▲ 2", "▼ 1" e "=" ocupam o mesmo espaço e os avatares ficam alinhados.
function Variacao({ v }) {
  if (v === undefined) return null;
  if (v > 0)
    return (
      <span className="selo selo--pts selo--variacao">
        <span aria-hidden="true">▲ {v}</span>
        <span className="sr-only">subiu {v}</span>
      </span>
    );
  if (v < 0)
    return (
      <span className="selo selo--erro selo--variacao">
        <span aria-hidden="true">▼ {-v}</span>
        <span className="sr-only">caiu {-v}</span>
      </span>
    );
  return (
    <span className="selo selo--neutro selo--variacao">
      <span aria-hidden="true">=</span>
      <span className="sr-only">manteve a posição</span>
    </span>
  );
}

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
  const acoes = ACOES_SEMANA[u];
  const geral = tipo === 'geral';
  const conteudo = (
    <>
      <span className="subtitulo texto-2 linha-ranking__pos">{String(pos).padStart(2, '0')}</span>
      {!geral && VARIACAO[u] !== undefined && (
        <span className="oculto-celular">
          <Variacao v={VARIACAO[u]} />
        </span>
      )}
      <Avatar pessoa={p} />
      <span className="pilha pilha--junta cresce">
        <span className="pessoa__nome nome-pessoa" title={p.nome}>
          {p.nome}
        </span>
        {geral ? (
          p.posts !== undefined && <span className="legenda linha-ranking__legenda-geral">{plural(p.posts, 'post', 'posts')}</span>
        ) : (
          acoes && (
            <>
              <span className="legenda oculto-celular">
                {plural(acoes[0], 'curtida', 'curtidas')} · {plural(acoes[1], 'comentário', 'comentários')}
              </span>
              <span className="legenda so-celular">
                {plural(acoes[0], 'curt.', 'curt.')} · {plural(acoes[1], 'coment.', 'coment.')}
              </span>
            </>
          )
        )}
      </span>
      <span className="pilha pilha--junta alinha-fim-texto">
        <span className="linha-ranking__pts">
          <span className="subtitulo">{formatar(pontosDe(tipo, u))}</span>
          <span className="rotulo rotulo--neutro oculto-celular"> {umOuVarios(pontosDe(tipo, u), 'pt', 'pts')}</span>
        </span>
        {!geral && VARIACAO[u] !== undefined && (
          <span className="so-celular">
            <Variacao v={VARIACAO[u]} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className={`linha-ranking ${p.eu ? 'linha-ranking--eu' : ''}`}>
      {p.eu ? <div className="linha-ranking__miolo">{conteudo}</div> : <Link className="linha-ranking__miolo" to={`/u/${p.usuario}`}>{conteudo}</Link>}
    </li>
  );
}

// "Perto de você": 2 acima e 2 abaixo, com a sua linha em destaque. Aparece mesmo quando você está no pódio
// (a lista do 4º em diante não te mostra) ou fora do top 10.
function PertoDeVoce({ id, tipo, ordem, posEu }) {
  const inicio = Math.max(0, Math.min(posEu - 2, ordem.length - 5));
  const vizinhos = ordem.slice(inicio, inicio + 5);
  return (
    <div className="pilha pilha--p separador">
      <h3 className="rotulo rotulo--neutro" id={id}>
        Perto de você
      </h3>
      <ol className="lista-ranking lista-ranking--perto" aria-labelledby={id}>
        {vizinhos.map((u, i) => {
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

// "Sua posição": na lateral do computador; abaixo de 1280, logo abaixo do pódio, sem esperar as 10 linhas.
// Abaixo de 1080 (sem o card "Como ganhar pontos" na lateral), termina com o link para a tabela da Carteira.
// vizinhos: "Perto de você" só ao lado do placar, no computador; no celular a lista completa vem logo embaixo.
function SuaPosicao({ id, classe, tipo, posEu, frase, ordem, vizinhos = false }) {
  const [ref, visto] = useVisto();
  return (
    <section ref={ref} className={`card pilha ${classe}`} aria-labelledby={id}>
      <h2 className="rotulo" id={id}>
        Sua posição · {tipo === 'geral' ? 'Top geral' : tipo}
      </h2>
      <div className="linha">
        <span className="numero">{posEu + 1}º</span>
        <div className="pilha pilha--junta">
          <span className="subtitulo num">{comPts(pontosDe(tipo, 'eu'))}</span>
          {tipo !== 'geral' && VARIACAO.eu !== undefined && (
            <span className="linha linha--p">
              <Variacao v={VARIACAO.eu} /> <span className="rotulo rotulo--neutro">hoje</span>
            </span>
          )}
        </div>
      </div>
      {frase && (
        <div className="pilha pilha--p separador">
          <p className="pessoa__nome">{frase.texto}</p>
          {frase.falta > 0 && (
            <>
              <Progresso valor={frase.valor} max={frase.max} rotulo="Progresso até a próxima posição" visto={visto} />
              <p className="legenda">
                {bastamComentarios(frase.falta)}
              </p>
            </>
          )}
        </div>
      )}
      {vizinhos && <PertoDeVoce id={`${id}-perto`} tipo={tipo} ordem={ordem} posEu={posEu} />}
      <Link to="/carteira#como-ganhar" className="btn btn--texto so-ate-desktop">
        Como ganhar pontos <Icone nome="direita" />
      </Link>
    </section>
  );
}

// Pódio: 2º, 1º e 3º, nessa ordem. Lugar sem ninguém (0, 1 ou 2 pessoas no placar) mostra só o degrau, com o nome do lugar.
function Podio({ podio, tipo, visto }) {
  return (
    <ol className="podio">
      {[1, 0, 2].map((i) => {
        const p = podio[i] && quem(podio[i]);
        return (
          <li key={podio[i] || i} className={`podio__lugar podio__lugar--${i + 1} ${p ? '' : 'podio__lugar--livre'}`.trim()}>
            {i === 0 && <Icone nome="coroa" classe="podio__coroa" />}
            {/* a posição fica só no degrau (e na coroa do 1º): sem selo numerado no avatar */}
            {p && <span className="podio__avatar"><Avatar pessoa={p} tamanho="g" /></span>}
            <span className="subtitulo nome-pessoa" title={p?.nome}>
              {(p || i === 0) && <span className="sr-only">{i + 1}º lugar: </span>}
              {p ? p.nome : i === 0 ? 'Pode ser você' : `${i + 1}º lugar`}
              {!p && i > 0 && <span className="sr-only">: ninguém ainda</span>}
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
  const { fase: faseTela, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarPlacar());
  const [periodo, setPeriodo] = useState('semana');
  const [tipoSemana, setTipo] = useState('engajador');
  const zeraEm = useContagem(() => API && tentar());
  const geral = periodo === 'geral';
  const tipo = geral ? 'geral' : tipoSemana;
  const ordem = ordemDe(tipo);
  const posEu = ordem.indexOf('eu');
  const [refPodio, podioVisto] = useVisto();
  // A lista começa no 4º: o top 3 fica só no pódio. Fora do top 3, a sua linha é o destaque azul na própria lista.
  const resto = ordem.slice(3);
  const frase = frasePlacar(ordem.map((u) => ({ p: quem(u), pts: pontosDe(tipo, u) })));
  const posicao = { tipo, posEu, frase, ordem };
  // modo api: placar sem ninguém é o estado vazio; fora do placar (Top geral só a partir do limiar, ou sem ponto na
  // semana), "Sua posição" não aparece
  const fase = faseTela === 'pronto' && ordem.length === 0 ? 'vazio' : faseTela;
  const naLista = posEu >= 0;
  const podio = fase === 'vazio' ? [] : ordem.slice(0, 3);

  return (
    <PaginaLista titulo="Placar"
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
        } rotuloLateral="Sua posição" lateral={fase === 'pronto' && <>
          {/* só com o placar carregado: no vazio ninguém pontuou, no erro e no carregando não há posição para mostrar */}
          {naLista && <SuaPosicao id="sua-posicao" classe="oculto-ate-largo" vizinhos {...posicao} />}
          {/* a tabela inteira, a mesma da Carteira; abaixo de 1080 vira o link no fim de "Sua posição" */}
          <ComoGanhar classe="oculto-ate-desktop" />
        </>}>

          {fase === 'carregando' && <Carregando texto="Carregando o placar" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" onTentar={tentar} reconectando={reconectando} />}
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
                <Podio podio={podio} tipo={tipo} visto={podioVisto} />
              </section>

              {fase === 'pronto' && naLista && <SuaPosicao id="sua-posicao-celular" classe="so-ate-largo" {...posicao} />}

              {fase === 'pronto' && resto.length > 0 && (
              <section className="card placar-lista" aria-labelledby="lista-completa">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="lista-completa">
                    {ordem.length === 4 ? '4º lugar' : `Do 4º ao ${ordem.length}º`} · {geral ? 'Top geral' : tipo}
                  </h2>
                  <span className="rotulo rotulo--neutro">
                    {formatar(RANKING.pontuaram ?? ordem.length)} devs<span className="oculto-celular"> pontuaram</span>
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

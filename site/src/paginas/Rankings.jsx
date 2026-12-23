// Placar: Layout 1 "Pódio + lista": top 3 só no pódio, lista do 4º em diante com a sua linha em destaque.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Segmentado, Avatar, Progresso, Carregando, Erro, Vazio, Assinatura, ComoGanhar, useVisto, NumeroSobe } from '../componentes/ui.jsx';
import { RANKING, RANKING_GERAL, PONTOS_SEMANA, VARIACAO, ACOES_SEMANA, REGRAS, pessoa, EU, comPts, formatar, plural, umOuVarios, bastamComentarios, segundosAteReset, fraseReset, frasePlacar, EXEMPLO_LIDER } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
import { servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/Paginas.jsx';

function quem(u) {
  return u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u);
}

// Top da semana: pontos do Engajador ou do Criador nesta semana. Top geral: pontos totais desde o início (não zera),
// numa lista só (sem Engajador/Criador e sem variação do dia).
const pontosBase = (tipo, u) => (tipo === 'geral' ? quem(u).pontos : PONTOS_SEMANA[tipo][u]);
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

// O Top geral não zera e tem um mínimo de pontos para entrar, contado em cada papel: o vazio dele não fala da semana.
const VAZIO_SEMANA = { titulo: 'Ninguém pontuou ainda esta semana', texto: 'O placar zerou na segunda. Curta e comente para abrir o pódio.' };
const vazioGeral = () => {
  const minimo = comPts(Math.max(1, REGRAS.ranking.limiarTopGeral));
  return { titulo: 'Ninguém entrou no Top geral ainda', texto: `Entra quem junta ${minimo} curtindo e comentando, ou ${minimo} com os próprios posts. Aqui os pontos não zeram.` };
};

function useContagem() {
  const [seg, setSeg] = useState(segundosAteReset);
  useEffect(() => {
    const t = setInterval(() => setSeg((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, []);
  const h = String(Math.floor(seg / 3600)).padStart(2, '0');
  const m = String(Math.floor((seg % 3600) / 60)).padStart(2, '0');
  const s = String(seg % 60).padStart(2, '0');
  return { h, m, s };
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
function SuaPosicao({ id, classe, tipo, posEu, frase, ordem }) {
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
      <PertoDeVoce id={`${id}-perto`} tipo={tipo} ordem={ordem} posEu={posEu} />
      <Link to="/carteira#como-ganhar" className="btn btn--texto so-ate-desktop">
        Como ganhar pontos <Icone nome="direita" />
      </Link>
    </section>
  );
}

export default function Rankings() {
  const { fase: faseTela, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarPlacar());
  const [periodo, setPeriodo] = useState('semana');
  const [tipoSemana, setTipo] = useState('engajador');
  const { h, m, s } = useContagem();
  const geral = periodo === 'geral';
  const tipo = geral ? 'geral' : tipoSemana;
  const ordem = ordemDe(tipo);
  const podio = ordem.slice(0, 3);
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
        } rotuloLateral="Sua posição" lateral={<>
          {/* "Sua posição" só com o placar carregado: no vazio ninguém pontuou, no erro e no carregando não há posição para mostrar */}
          {fase === 'pronto' && naLista && <SuaPosicao id="sua-posicao" classe="oculto-ate-largo" {...posicao} />}
          {/* no celular a contagem fica no selo do pódio; sem pódio (vazio, erro, carregando), o card aparece abaixo do principal */}
          <section className={`card pilha ${fase === 'pronto' ? 'oculto-ate-desktop' : ''}`.trim()} aria-labelledby="zera">
            <h2 className="rotulo" id="zera">
              A semana zera em
            </h2>
            <div className="contagem" role="timer" aria-label={`${plural(Number(h), 'hora', 'horas')} e ${plural(Number(m), 'minuto', 'minutos')}`}>
              {[
                [h, 'horas'],
                [m, 'min'],
                [s, 'seg'],
              ].map(([v, n]) => (
                <span key={n} className="contagem__bloco">
                  <span className="numero">{v}</span>
                  <span className="rotulo rotulo--neutro">{n}</span>
                </span>
              ))}
            </div>
            <p className="legenda">
              {fraseReset()}
              <br />
              <strong>Top geral não zera.</strong>
            </p>
          </section>
          {/* a tabela inteira, a mesma da Carteira; abaixo de 1080 vira o link no fim de "Sua posição" */}
          {fase === 'pronto' && <ComoGanhar classe="oculto-ate-desktop" />}
        </>}>

          {fase === 'carregando' && <Carregando texto="Carregando o placar" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" onTentar={tentar} reconectando={reconectando} />}
          {fase === 'vazio' && <Vazio icone="placar" {...(geral ? vazioGeral() : VAZIO_SEMANA)} acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />}
          {fase === 'pronto' && (
            <>
              {!geral && <div className="so-ate-desktop placar-tipo">
                <Segmentado
                  rotulo="Tipo de placar"
                  bloco
                  valor={tipo}
                  onChange={setTipo}
                  opcoes={[
                    { valor: 'engajador', nome: 'Engajador' },
                    { valor: 'criador', nome: 'Criador' },
                  ]}
                />
              </div>}
              <section ref={refPodio} className={`card card--azul podio-card ${podioVisto ? 'visto' : ''}`.trim()} aria-label={`Pódio ${tipo}`}>
                <div className="linha entre">
                  {geral ? <span className="selo selo--vidro">Desde o início</span> : <span className="oculto-ate-desktop podio-card__tipo">
                    <Segmentado
                    rotulo="Tipo de placar"
                    valor={tipo}
                    onChange={setTipo}
                    opcoes={[
                      { valor: 'engajador', nome: 'Engajador' },
                      { valor: 'criador', nome: 'Criador' },
                    ]}
                  />
                  </span>}
                  {!geral && <span className="selo selo--vidro num so-ate-desktop">
                    <Icone nome="relogio" classe="ic--p" /> Zera em {Number(h)}h {m}min
                  </span>}
                  <Assinatura classe="podio-card__assinatura" />
                </div>
                <ol className="podio">
                  {[1, 0, 2].filter((i) => podio[i]).map((i) => {
                    const p = quem(podio[i]);
                    return (
                      <li key={podio[i]} className={`podio__lugar podio__lugar--${i + 1}`}>
                        {i === 0 && <Icone nome="coroa" classe="podio__coroa" />}
                        {/* a posição fica só no degrau (e na coroa do 1º): sem selo numerado no avatar */}
                        <span className="podio__avatar">
                          <Avatar pessoa={p} tamanho="g" />
                        </span>
                        <span className="subtitulo nome-pessoa" title={p.nome}>
                          <span className="sr-only">{i + 1}º lugar: </span>
                          {p.nome}
                        </span>
                        <span className="numero">
                          <NumeroSobe valor={pontosDe(tipo, podio[i])} visto={podioVisto} />
                          <small>pts</small>
                        </span>
                        <span className="podio__degrau" aria-hidden="true">
                          {i + 1}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {naLista && <SuaPosicao id="sua-posicao-celular" classe="so-ate-largo" {...posicao} />}

              {resto.length > 0 && (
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

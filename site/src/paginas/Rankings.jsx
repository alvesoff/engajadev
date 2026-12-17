// Placar: Layout 1 "Pódio + lista": top 3 só no pódio, lista do 4º em diante com a sua linha em destaque.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Segmentado, Avatar, Progresso, Carregando, Erro, Vazio, Assinatura } from '../componentes/ui.jsx';
import { RANKING, RANKING_GERAL, PONTOS_SEMANA, VARIACAO, ACOES_SEMANA, pessoa, EU, comPts, formatar, plural, bastamComentarios, segundosAteReset, fraseReset, frasePlacar, EXEMPLO_LIDER } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';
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

// Selo de variação com largura fixa (igual ao Penpot): "▲ 2", "▼ 1" e "=" ocupam o mesmo espaço e os avatares ficam alinhados.
function Variacao({ v }) {
  if (v > 0)
    return (
      <span className="selo selo--pts selo--variacao" aria-label={`subiu ${v}`}>
        <span aria-hidden="true">▲</span> {v}
      </span>
    );
  if (v < 0)
    return (
      <span className="selo selo--erro selo--variacao" aria-label={`caiu ${-v}`}>
        <span aria-hidden="true">▼</span> {-v}
      </span>
    );
  return (
    <span className="selo selo--neutro selo--variacao" aria-label="manteve a posição">
      =
    </span>
  );
}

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
  const [curt, com] = ACOES_SEMANA[u];
  const geral = tipo === 'geral';
  const conteudo = (
    <>
      <span className="mono texto-2 linha-ranking__pos">{String(pos).padStart(2, '0')}</span>
      {!geral && (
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
          <span className="legenda linha-ranking__legenda-geral">{plural(p.posts, 'post', 'posts')}</span>
        ) : (
          <>
            <span className="legenda oculto-celular">
              {plural(curt, 'curtida', 'curtidas')} · {plural(com, 'comentário', 'comentários')}
            </span>
            <span className="legenda so-celular">
              {plural(curt, 'curt.', 'curt.')} · {plural(com, 'coment.', 'coment.')}
            </span>
          </>
        )}
      </span>
      <span className="pilha pilha--junta alinha-fim-texto">
        <span className="linha-ranking__pts valor">
          {formatar(pontosDe(tipo, u))}
          <small className="oculto-celular"> pts</small>
        </span>
        {!geral && (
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
              <span className="mono texto-2 linha-ranking__pos">{String(inicio + i + 1).padStart(2, '0')}</span>
              <Avatar pessoa={p} tamanho="p" />
              <span className="pessoa__nome nome-pessoa cresce" title={p.nome}>
                {p.nome}
              </span>
              <span className="linha-ranking__pts valor">
                {formatar(pontosDe(tipo, u))}
                <small className="oculto-celular"> pts</small>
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

// "Sua posição": na lateral do computador; abaixo de 1280, logo abaixo do pódio (decisão da Gabriela), sem esperar as 10 linhas.
// Um card só com a posição, quem está perto e quando a semana zera (no lugar de três cards empilhados na lateral);
// termina com o link para a tabela de pontos da Carteira.
function SuaPosicao({ id, classe, tipo, posEu, frase, ordem, contagem }) {
  return (
    <section className={`card pilha ${classe}`} aria-labelledby={id}>
      <h2 className="rotulo" id={id}>
        Sua posição · {tipo === 'geral' ? 'Top geral' : tipo}
      </h2>
      <div className="linha">
        <span className="numero">{posEu + 1}º</span>
        <div className="pilha pilha--junta">
          <span className="subtitulo">{comPts(pontosDe(tipo, 'eu'))}</span>
          {tipo !== 'geral' && (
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
              <Progresso valor={frase.valor} max={frase.max} rotulo="Progresso até a próxima posição" />
              <p className="legenda">
                {bastamComentarios(frase.falta)}
              </p>
            </>
          )}
        </div>
      )}
      <PertoDeVoce id={`${id}-perto`} tipo={tipo} ordem={ordem} posEu={posEu} />
      <div className="pilha pilha--p separador">
        <h3 className="rotulo rotulo--neutro" id={`${id}-zera`}>
          A semana zera em
        </h3>
        <Contagem contagem={contagem} />
      </div>
      {/* a tabela de pontos fica num lugar só, a Carteira */}
      <Link to="/carteira#como-ganhar" className="btn btn--texto">
        Como ganhar pontos <Icone nome="direita" />
      </Link>
    </section>
  );
}

// Contagem até o reset da semana: números com uma linha fina, sem caixinha por número.
function Contagem({ contagem: { h, m, s } }) {
  return (
    <>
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
    </>
  );
}

export default function Rankings() {
  const { fase, tentar } = useEstadoTela();
  const [periodo, setPeriodo] = useState('semana');
  const [tipoSemana, setTipo] = useState('engajador');
  const contagem = useContagem();
  const geral = periodo === 'geral';
  const tipo = geral ? 'geral' : tipoSemana;
  const ordem = ordemDe(tipo);
  const podio = ordem.slice(0, 3);
  const posEu = ordem.indexOf('eu');
  // A lista começa no 4º: o top 3 fica só no pódio. Fora do top 3, a sua linha é o destaque azul na própria lista.
  const resto = ordem.slice(3);
  const frase = frasePlacar(ordem.map((u) => ({ p: quem(u), pts: pontosDe(tipo, u) })));
  const posicao = { tipo, posEu, frase, ordem, contagem };

  return (
    <PaginaLista titulo="Placar"
        apoio={geral ? 'Quem mais pontuou desde o início.' : `Quem mais ${tipo === 'engajador' ? 'engaja a comunidade' : 'recebe engajamento nos posts'} esta semana.`}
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
          {fase === 'pronto' && <SuaPosicao id="sua-posicao" classe="oculto-ate-largo" {...posicao} />}
          {/* sem placar (vazio, erro, carregando) não há posição: a contagem fica sozinha, abaixo do principal */}
          {fase !== 'pronto' && (
            <section className="card pilha" aria-labelledby="zera">
              <h2 className="rotulo" id="zera">
                A semana zera em
              </h2>
              <Contagem contagem={contagem} />
            </section>
          )}
        </>}>

          {fase === 'carregando' && <Carregando texto="Carregando o placar" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" onTentar={tentar} />}
          {fase === 'vazio' && <Vazio icone="placar" titulo="Ninguém pontuou ainda esta semana" texto="O placar zerou na segunda. Curta e comente para abrir o pódio." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />}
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
              <section className="card card--azul podio-card" aria-label={`Pódio ${tipo}`}>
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
                  <Assinatura classe="podio-card__assinatura" />
                </div>
                {/* pódio baixo e sem coroa: quem lê procura o número, então os pontos são o maior texto do card */}
                <ol className="podio">
                  {[1, 0, 2].map((i) => {
                    const p = quem(podio[i]);
                    return (
                      <li key={podio[i]} className={`podio__lugar podio__lugar--${i + 1}`}>
                        {/* a posição fica só no degrau: sem selo numerado no avatar */}
                        <span className="podio__avatar">
                          <Avatar pessoa={p} tamanho="g" />
                        </span>
                        <span className="subtitulo nome-pessoa" title={p.nome}>
                          <span className="sr-only">{i + 1}º lugar: </span>
                          {p.nome}
                        </span>
                        <span className="podio__pts">
                          <span className="numero">{formatar(pontosDe(tipo, podio[i]))}</span>
                          <span className="rotulo rotulo--claro"> pts</span>
                        </span>
                        <span className="podio__degrau" aria-hidden="true">
                          {i + 1}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <SuaPosicao id="sua-posicao-celular" classe="so-ate-largo" {...posicao} />

              <section className="card placar-lista" aria-labelledby="lista-completa">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="lista-completa">
                    Do 4º ao {ordem.length}º · {geral ? 'Top geral' : tipo}
                  </h2>
                  <span className="rotulo rotulo--neutro">
                    1.284 devs<span className="oculto-celular"> pontuaram</span>
                  </span>
                </div>
                <ol className="lista-ranking">
                  {resto.map((u, i) => (
                    <LinhaRanking key={u} u={u} pos={4 + i} tipo={tipo} />
                  ))}
                </ol>
              </section>
            </>
          )}
        
</PaginaLista>
  );
}

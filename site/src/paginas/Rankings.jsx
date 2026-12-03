// Placar: Layout 1 "Pódio + lista" com o foco do Layout 4 ("Quem está perto de você").
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Segmentado, Avatar, Progresso, Carregando, Erro, Vazio, CabecalhoPagina, ComoGanhar } from '../componentes/ui.jsx';
import { RANKING, PONTOS_SEMANA, VARIACAO, ACOES_SEMANA, pessoa, EU, comPts, formatar, plural, bastamComentarios } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';

function quem(u) {
  return u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u);
}

function Variacao({ v }) {
  if (v > 0)
    return (
      <span className="selo selo--pts" aria-label={`subiu ${v}`}>
        <span aria-hidden="true">▲</span> {v}
      </span>
    );
  if (v < 0)
    return (
      <span className="selo selo--erro" aria-label={`caiu ${-v}`}>
        <span aria-hidden="true">▼</span> {-v}
      </span>
    );
  return (
    <span className="selo selo--neutro" aria-label="manteve a posição">
      =
    </span>
  );
}

function useContagem() {
  const [seg, setSeg] = useState(9 * 3600 + 32 * 60 + 8);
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
  const conteudo = (
    <>
      <span className="mono texto-2 linha-ranking__pos">{String(pos).padStart(2, '0')}</span>
      <span className="oculto-celular">
        <Variacao v={VARIACAO[u]} />
      </span>
      <Avatar pessoa={p} />
      <span className="pilha pilha--junta cresce">
        <span className="pessoa__nome nome-pessoa" title={p.nome}>
          {p.nome}
        </span>
        <span className="legenda oculto-celular">
          {plural(curt, 'curtida', 'curtidas')} · {plural(com, 'comentário', 'comentários')}
        </span>
        <span className="legenda so-celular">
          {plural(curt, 'curt.', 'curt.')} · {plural(com, 'coment.', 'coment.')}
        </span>
      </span>
      <span className="pilha pilha--junta alinha-fim-texto">
        <span className="subtitulo">{formatar(PONTOS_SEMANA[tipo][u])}</span>
        <span className="rotulo rotulo--neutro oculto-celular">pts</span>
        <span className="so-celular">
          <Variacao v={VARIACAO[u]} />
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

export default function Rankings() {
  const { fase, tentar } = useEstadoTela();
  const [periodo, setPeriodo] = useState('semana');
  const [tipo, setTipo] = useState('engajador');
  const { h, m, s } = useContagem();
  const ordem = RANKING.semana[tipo];
  const podio = ordem.slice(0, 3);
  const posEu = ordem.indexOf('eu');
  // "Perto de você" vai até 2 posições abaixo; a lista seguinte começa logo depois, sem repetir ninguém.
  const inicioPerto = Math.max(0, posEu - 2);
  const fimPerto = Math.min(ordem.length, Math.max(inicioPerto, posEu + 3));
  const perto = ordem.slice(inicioPerto, fimPerto);
  const resto = ordem.slice(fimPerto);
  const acima = ordem[posEu - 1];
  const falta = acima ? PONTOS_SEMANA[tipo][acima] - PONTOS_SEMANA[tipo].eu + 1 : 0;

  return (
    <div className="conteiner pagina">
      <CabecalhoPagina
        titulo="Placar"
        apoio={`Quem mais ${tipo === 'engajador' ? 'engaja a comunidade' : 'recebe engajamento nos posts'} ${periodo === 'semana' ? 'esta semana' : 'desde o início'}. Curtir vale +1, comentar vale +3.`}
        acoes={
          <Segmentado
            rotulo="Período"
            valor={periodo}
            onChange={setPeriodo}
            opcoes={[
              { valor: 'semana', nome: 'Top da semana', icone: 'calendario' },
              { valor: 'geral', nome: 'Top geral', icone: 'placar' },
            ]}
          />
        }
      />
      <div className="grade-lateral">
        <div className="pilha pilha--g">
          {fase === 'carregando' && <Carregando texto="Carregando o placar" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o placar" onTentar={tentar} />}
          {fase === 'vazio' && <Vazio icone="placar" titulo="Ninguém pontuou ainda esta semana" texto="O placar zerou na segunda. Curta e comente para abrir o pódio." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />}
          {fase === 'pronto' && (
            <>
              <div className="so-ate-desktop placar-tipo">
                <Segmentado
                  rotulo="Tipo de placar"
                  bloco
                  valor={tipo}
                  onChange={setTipo}
                  opcoes={[
                    { valor: 'engajador', nome: 'Engajador', icone: 'raio' },
                    { valor: 'criador', nome: 'Criador', icone: 'megafone' },
                  ]}
                />
              </div>
              <section className="card card--azul podio-card" aria-label={`Pódio ${tipo}`}>
                <div className="linha entre">
                  <span className="oculto-ate-desktop podio-card__tipo">
                    <Segmentado
                    rotulo="Tipo de placar"
                    valor={tipo}
                    onChange={setTipo}
                    opcoes={[
                      { valor: 'engajador', nome: 'Engajador', icone: 'raio' },
                      { valor: 'criador', nome: 'Criador', icone: 'megafone' },
                    ]}
                  />
                  </span>
                  <span className="selo selo--vidro so-ate-desktop">
                    <Icone nome="relogio" classe="ic--p" /> Zera em {Number(h)}h {m}min
                  </span>
                </div>
                <ol className="podio">
                  {[1, 0, 2].map((i) => {
                    const p = quem(podio[i]);
                    return (
                      <li key={podio[i]} className={`podio__lugar podio__lugar--${i + 1}`}>
                        {i === 0 && <Icone nome="coroa" classe="podio__coroa" />}
                        <span className="podio__avatar">
                          <Avatar pessoa={p} tamanho="g" />
                          <span className="podio__num" aria-hidden="true">
                            {i + 1}
                          </span>
                        </span>
                        <span className="subtitulo nome-pessoa" title={p.nome}>
                          <span className="sr-only">{i + 1}º lugar: </span>
                          {p.nome}
                        </span>
                        <span className="mono">{comPts(PONTOS_SEMANA[tipo][podio[i]])}</span>
                        <span className="podio__degrau" aria-hidden="true">
                          {i + 1}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <section className="card placar-lista" aria-labelledby="perto">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="perto">
                    Quem está perto de você
                  </h2>
                  <span className="rotulo rotulo--neutro">
                    1.284 devs<span className="oculto-celular"> pontuaram</span>
                  </span>
                </div>
                <ol className="lista-ranking">
                  {perto.map((u) => (
                    <LinhaRanking key={u} u={u} pos={ordem.indexOf(u) + 1} tipo={tipo} />
                  ))}
                </ol>
              </section>

              <section className="card placar-lista" aria-labelledby="lista-completa">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="lista-completa">
                    Do {fimPerto + 1}º ao {ordem.length}º · {tipo}
                  </h2>
                  <span className="rotulo rotulo--neutro oculto-celular">posição na semana · pts</span>
                </div>
                <ol className="lista-ranking">
                  {resto.map((u, i) => (
                    <LinhaRanking key={u} u={u} pos={fimPerto + i + 1} tipo={tipo} />
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>

        <aside className="pilha pilha--g" aria-label="Sua posição">
          <section className="card pilha" aria-labelledby="sua-posicao">
            <h2 className="rotulo" id="sua-posicao">
              Sua posição · {tipo}
            </h2>
            <div className="linha">
              <span className="numero">{posEu + 1}º</span>
              <div className="pilha pilha--junta">
                <span className="subtitulo">{comPts(PONTOS_SEMANA[tipo].eu)}</span>
                <span className="linha linha--p">
                  <Variacao v={VARIACAO.eu} /> <span className="rotulo rotulo--neutro">hoje</span>
                </span>
              </div>
            </div>
            {acima && (
              <div className="pilha pilha--p separador">
                <p className="pessoa__nome">
                  {PONTOS_SEMANA[tipo][acima] === PONTOS_SEMANA[tipo].eu ? `Empate com ${quem(acima).nome.split(' ')[0]} · ${comPts(falta)} para passar` : `Faltam ${comPts(falta)} para passar ${quem(acima).nome.split(' ')[0]}`}
                </p>
                <Progresso valor={PONTOS_SEMANA[tipo].eu} max={PONTOS_SEMANA[tipo][acima] + 1} rotulo="Progresso até a próxima posição" />
                <p className="legenda">
                  {bastamComentarios(falta)}
                </p>
              </div>
            )}
          </section>
          <section className="card pilha oculto-ate-desktop" aria-labelledby="zera">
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
              Hoje, domingo · zera à meia-noite (Brasília)
              <br />
              <strong>Top geral não zera.</strong>
            </p>
          </section>
          <ComoGanhar />
        </aside>
      </div>
    </div>
  );
}

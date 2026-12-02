// Placar: Layout 1 "Pódio + lista" com o foco do Layout 4 ("Quem está perto de você").
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Segmentado, Avatar, Progresso, Carregando, Erro, Vazio, CabecalhoPagina, Pontos } from '../componentes/ui.jsx';
import { RANKING, PONTOS_SEMANA, VARIACAO, ACOES_SEMANA, pessoa, EU } from '../dados.js';
import { useEstadoTela } from '../estado.jsx';

function quem(u) {
  return u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u);
}

function Variacao({ v }) {
  if (v > 0)
    return (
      <span className="selo selo--pts" aria-label={`subiu ${v}`}>
        <Icone nome="sobe" classe="ic--p" />
        {v}
      </span>
    );
  if (v < 0)
    return (
      <span className="selo selo--erro" aria-label={`caiu ${-v}`}>
        <Icone nome="desce" classe="ic--p" />
        {-v}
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
      <Variacao v={VARIACAO[u]} />
      <Avatar pessoa={p} />
      <span className="pilha pilha--junta cresce">
        <span className="pessoa__nome">{p.nome}</span>
        <span className="legenda">
          {curt} curtidas · {com} comentários
        </span>
      </span>
      <span className="pilha pilha--junta alinha-fim-texto">
        <span className="subtitulo">{PONTOS_SEMANA[tipo][u]}</span>
        <span className="rotulo rotulo--neutro">pts</span>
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
  const perto = ordem.slice(Math.max(0, posEu - 2), posEu + 3);
  const acima = ordem[posEu - 1];
  const falta = acima ? PONTOS_SEMANA[tipo][acima] - PONTOS_SEMANA[tipo].eu + 1 : 0;

  return (
    <div className="conteiner pagina">
      <CabecalhoPagina
        titulo="Ranking"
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
          {fase === 'carregando' && <Carregando texto="Carregando o ranking" blocos={2} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o ranking" onTentar={tentar} />}
          {fase === 'vazio' && <Vazio icone="placar" titulo="Ninguém pontuou ainda esta semana" texto="O placar zerou na segunda. Curta e comente para abrir o pódio." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />}
          {fase === 'pronto' && (
            <>
              <section className="card card--azul podio-card" aria-label={`Pódio ${tipo}`}>
                <div className="linha entre">
                  <Segmentado
                    rotulo="Tipo de ranking"
                    valor={tipo}
                    onChange={setTipo}
                    opcoes={[
                      { valor: 'engajador', nome: 'Engajador', icone: 'raio' },
                      { valor: 'criador', nome: 'Criador', icone: 'megafone' },
                    ]}
                  />
                  <span className="selo selo--vidro">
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
                        <span className="subtitulo">
                          <span className="sr-only">{i + 1}º lugar: </span>
                          {p.nome}
                        </span>
                        <span className="mono">{PONTOS_SEMANA[tipo][podio[i]]} pts</span>
                        <span className="podio__degrau" aria-hidden="true">
                          {i + 1}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <section className="card" aria-labelledby="perto">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="perto">
                    Quem está perto de você
                  </h2>
                  <span className="rotulo rotulo--neutro">1.284 devs pontuaram</span>
                </div>
                <ol className="lista-ranking">
                  {perto.map((u) => (
                    <LinhaRanking key={u} u={u} pos={ordem.indexOf(u) + 1} tipo={tipo} />
                  ))}
                </ol>
                {acima && (
                  <p className="selo selo--info perto__falta">
                    Faltam {falta} pts para você passar {quem(acima).nome.split(' ')[0]}
                  </p>
                )}
              </section>

              <section className="card" aria-labelledby="lista-completa">
                <div className="card__cabeca">
                  <h2 className="rotulo" id="lista-completa">
                    Do 4º ao 10º · {tipo}
                  </h2>
                  <span className="rotulo rotulo--neutro">posição na semana · pts</span>
                </div>
                <ol className="lista-ranking">
                  {ordem.slice(3).map((u, i) => (
                    <LinhaRanking key={u} u={u} pos={i + 4} tipo={tipo} />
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
                <span className="subtitulo">{PONTOS_SEMANA[tipo].eu} pts</span>
                <span className="linha linha--p">
                  <Variacao v={VARIACAO.eu} /> <span className="rotulo rotulo--neutro">hoje</span>
                </span>
              </div>
            </div>
            {acima && (
              <div className="pilha pilha--p">
                <p className="pessoa__nome">
                  Faltam {falta} pts para passar {quem(acima).nome.split(' ')[0]}
                </p>
                <Progresso valor={PONTOS_SEMANA[tipo].eu} max={PONTOS_SEMANA[tipo][acima] + 1} rotulo="Progresso até a próxima posição" />
                <p className="legenda">Comente {Math.ceil(falta / 3)} posts (+3 cada) e você chega lá.</p>
              </div>
            )}
          </section>
          <section className="card pilha" aria-labelledby="zera">
            <h2 className="rotulo" id="zera">
              A semana zera em
            </h2>
            <div className="contagem" role="timer" aria-label={`${Number(h)} horas e ${Number(m)} minutos`}>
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
            <p className="legenda">Zera à meia-noite de domingo (Brasília). O top geral não zera.</p>
          </section>
          <section className="card card--dica pilha" aria-labelledby="ganhe">
            <h2 className="subtitulo" id="ganhe">
              Ganhe pontos engajando
            </h2>
            <ul className="lista-div lista-regras">
              <li>
                <Icone nome="coracao" /> <span className="cresce">Curtir um post</span> <Pontos valor={1} />
              </li>
              <li>
                <Icone nome="comentario" /> <span className="cresce">Comentar com algo útil</span> <Pontos valor={3} />
              </li>
              <li>
                <Icone nome="link" /> <span className="cresce">Postar seu link</span> <Pontos valor={10} />
              </li>
            </ul>
            <p className="legenda">Até 20 curtidas e 10 comentários por dia.</p>
            <Botao tipo="primario" para="/feed" iconeFim="direita">
              Ir para o feed
            </Botao>
          </section>
        </aside>
      </div>
    </div>
  );
}

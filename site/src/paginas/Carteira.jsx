// Carteira de pontos: Layout 1 "Painel e extrato".
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Progresso, Carregando, Erro, Vazio, CabecalhoPagina, Pontos, ComoGanhar } from '../componentes/ui.jsx';
import { EXTRATO, PREMIOS, REGRAS, formatar, comPts, umOuVarios } from '../dados.js';
import { useEstado, useEstadoTela } from '../estado.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'post', nome: 'Posts' },
];
const ICONE = { curtida: 'coracao', comentario: 'comentario', post: 'link' };

export default function Carteira() {
  const { saldo, hoje, limites } = useEstado();
  const { fase, tentar } = useEstadoTela();
  const [filtro, setFiltro] = useState('tudo');
  const proximo = PREMIOS.filter((p) => p.pts > saldo).sort((a, b) => a.pts - b.pts)[0];
  const dias = fase === 'vazio' ? [] : EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length);

  return (
    <PaginaLista titulo="Carteira de pontos"
        apoio="Seu saldo, o que cada ação rendeu e quanto ainda dá para ganhar hoje."
        acoes={
          <Botao tipo="secundario" icone="premio" para="/premios">
            Ver prêmios
          </Botao>
        } rotuloLateral="Regras" lateral={<>
          <ComoGanhar>
            <p className="legenda linha linha--p">
              <Icone nome="lua" classe="ic--p" /> Os limites voltam a zero à meia-noite.
            </p>
            <p className="legenda linha linha--p">
              <Icone nome="placar" classe="ic--p" /> Placar da semana é separado: resgatar não muda a posição.
            </p>
          </ComoGanhar>
          <section className="card card--dica pilha pilha--p" aria-labelledby="dica">
            <h2 className="subtitulo" id="dica">
              Comentar rende 3 vezes mais
            </h2>
            <p className="legenda">{REGRAS.limites.comentarios} comentários por dia somam +{comPts(REGRAS.limites.comentarios * REGRAS.pontos.comentar)}.</p>
          </section>
        </>} antes={<div className="grade-carteira">
        <section className="card card--azul pilha" aria-labelledby="saldo">
          <h2 className="rotulo rotulo--claro" id="saldo">
            Seu saldo
          </h2>
          <p className="numero">
            {formatar(saldo)}
            <small>pts</small>
          </p>
          <p className="apoio">disponíveis para trocar por prêmios</p>
          <div className="linha linha--p">
            <span className="selo selo--vidro">+{formatar(hoje)} hoje</span>
          </div>
        </section>
        <section className="card pilha" aria-labelledby="limites">
          <div className="card__cabeca">
            <h2 className="rotulo" id="limites">
              Limites de hoje
            </h2>
            <span className="rotulo rotulo--neutro">+{formatar(limites.curtidas * REGRAS.pontos.curtir + limites.comentarios * REGRAS.pontos.comentar)} de +{comPts(limites.curtidasMax * REGRAS.pontos.curtir + limites.comentariosMax * REGRAS.pontos.comentar)}</span>
          </div>
          <div className="pilha pilha--p">
            <div className="linha entre">
              <span className="linha linha--p pessoa__nome">
                <Icone nome="coracao" /> Curtidas hoje
              </span>
              <span className="mono">
                {limites.curtidas}/{limites.curtidasMax}
              </span>
            </div>
            <Progresso valor={limites.curtidas} max={limites.curtidasMax} rotulo="Curtidas hoje" />
            <span className="legenda">+{REGRAS.pontos.curtir} cada · ainda dá para ganhar +{comPts((limites.curtidasMax - limites.curtidas) * REGRAS.pontos.curtir)} hoje</span>
          </div>
          <div className="pilha pilha--p">
            <div className="linha entre">
              <span className="linha linha--p pessoa__nome">
                <Icone nome="comentario" /> Comentários hoje
              </span>
              <span className="mono">
                {limites.comentarios}/{limites.comentariosMax}
              </span>
            </div>
            <Progresso valor={limites.comentarios} max={limites.comentariosMax} rotulo="Comentários hoje" />
            <span className="legenda">+{REGRAS.pontos.comentar} cada · ainda dá para ganhar +{comPts((limites.comentariosMax - limites.comentarios) * REGRAS.pontos.comentar)} hoje</span>
          </div>
        </section>
        {proximo && (
          <section className="card pilha" aria-labelledby="proximo">
            <h2 className="rotulo" id="proximo">
              Próximo prêmio
            </h2>
            <div className="linha">
              <span className="icone-quadro icone-quadro--g">
                <Icone nome={proximo.icone} classe="ic--g" />
              </span>
              <span className="pilha pilha--junta">
                <span className="subtitulo">{proximo.nome}</span>
                <span className="mono destaque">{formatar(proximo.pts)} pts</span>
              </span>
            </div>
            <Progresso valor={saldo} max={proximo.pts} rotulo={`Progresso até ${proximo.nome}`} />
            <div className="linha entre">
              <span className="rotulo rotulo--neutro">
                {formatar(saldo)} de {formatar(proximo.pts)} · {umOuVarios(proximo.pts - saldo, 'falta', 'faltam')} {formatar(proximo.pts - saldo)}
              </span>
              <Link to="/premios" className="btn btn--texto">
                Ver prêmios <Icone nome="direita" />
              </Link>
            </div>
          </section>
        )}
      </div>}>
<section className="card pilha pilha--g" aria-labelledby="extrato">
          <div className="linha entre">
            <h2 className="rotulo" id="extrato">
              Extrato
            </h2>
            <Chips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar extrato" />
          </div>
          {fase === 'carregando' && <Carregando texto="Carregando o extrato" blocos={1} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o extrato" onTentar={tentar} />}
          {(fase === 'pronto' || fase === 'vazio') &&
            (dias.length === 0 ? (
              <Vazio icone="carteira" titulo="Nada por aqui ainda" texto="Curta e comente posts no feed: cada ação aparece aqui com os pontos que rendeu." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
            ) : (
              dias.map((d) => (
                <div key={d.dia} className="pilha pilha--p">
                  <div className="linha entre extrato__dia">
                    <h3 className="rotulo">{d.dia}</h3>
                    <span className="mono ok">+{comPts(d.total)}</span>
                  </div>
                  <ul className="lista-div">
                    {d.itens.map((i) => (
                      <li key={i.texto + i.meta} className="extrato__item">
                        <span className={`icone-quadro ${i.tipo === 'curtida' ? 'icone-quadro--curtir' : ''}`}>
                          <Icone nome={ICONE[i.tipo]} />
                        </span>
                        <span className="pilha pilha--junta cresce">
                          <span className="pessoa__nome">{i.texto}</span>
                          <span className="legenda">{i.meta}</span>
                        </span>
                        <Pontos valor={i.pts} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ))}
        </section>
</PaginaLista>
  );
}

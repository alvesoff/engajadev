// Carteira de pontos: Layout 1 "Painel e extrato".
import { useState } from 'react';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Progresso, Carregando, Erro, Vazio, CabecalhoPagina, Pontos, ComoGanhar } from '../componentes/ui.jsx';
import { EXTRATO, REGRAS, formatar, comPts } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'post', nome: 'Posts' },
];
const ICONE = { curtida: 'coracao', comentario: 'comentario', post: 'link' };

export default function Carteira() {
  const { saldo, hoje, limites } = useNumerosConta();
  const { fase, tentar } = useEstadoTela();
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = fase === 'vazio' ? [] : EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  // limites de hoje com os posts: a soma do card é o mesmo "+N hoje" do saldo
  const ptsHoje = limites.curtidas * REGRAS.pontos.curtir + limites.comentarios * REGRAS.pontos.comentar + limites.posts * REGRAS.pontos.postar;
  const ptsMax = limites.curtidasMax * REGRAS.pontos.curtir + limites.comentariosMax * REGRAS.pontos.comentar + limites.postsMax * REGRAS.pontos.postar;

  return (
    <PaginaLista titulo="Carteira de pontos"
        apoio="Seu saldo, o que cada ação rendeu e quanto ainda dá para ganhar hoje."
        acoes={
          <Botao tipo="secundario" icone="premio" para="/premios">
            Ver prêmios
          </Botao>
        } rotuloLateral="Limites e regras" lateral={<>
          <section className="card pilha" aria-labelledby="limites">
            <div className="card__cabeca">
              <h2 className="rotulo" id="limites">
                Limites de hoje
              </h2>
              <span className="rotulo rotulo--neutro">+{formatar(ptsHoje)} de +{comPts(ptsMax)}</span>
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
            <div className="pilha pilha--p">
              <div className="linha entre">
                <span className="linha linha--p pessoa__nome">
                  <Icone nome="link" /> Posts hoje
                </span>
                <span className="mono">
                  {limites.posts}/{limites.postsMax}
                </span>
              </div>
              <Progresso valor={limites.posts} max={limites.postsMax} rotulo="Posts hoje" />
              <span className="legenda">+{REGRAS.pontos.postar} cada · ainda dá para ganhar +{comPts((limites.postsMax - limites.posts) * REGRAS.pontos.postar)} hoje</span>
            </div>
          </section>
          <ComoGanhar>
            <p className="legenda linha linha--p">
              <Icone nome="lua" classe="ic--p" /> Os limites voltam a zero à meia-noite.
            </p>
            <p className="legenda linha linha--p">
              <Icone nome="placar" classe="ic--p" /> Placar da semana é separado: resgatar não muda a posição.
            </p>
          </ComoGanhar>
        </>} antes={
        <section className="card card--azul saldo-carteira" aria-labelledby="saldo">
          <div className="pilha pilha--p">
          <h2 className="rotulo rotulo--claro" id="saldo">
            Seu saldo
          </h2>
          <p className="numero">
            {formatar(saldo)}
            <small>pts</small>
          </p>
          <p className="apoio">disponíveis para trocar por prêmios</p>
          </div>
          <div className="linha linha--p">
            {hoje > 0 && <span className="selo selo--vidro">+{formatar(hoje)} hoje</span>}
          </div>
        </section>
        }>
<section className="card pilha pilha--g" aria-labelledby="extrato">
          <div className="linha entre">
            <h2 className="rotulo" id="extrato">
              Extrato
            </h2>
            <Chips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar extrato" />
          </div>
          {fase === 'carregando' && <Carregando texto="Carregando o extrato" blocos={1} solto />}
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
                          <span className="legenda">{i.meta.replaceAll(' · ', ' · ')}</span>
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

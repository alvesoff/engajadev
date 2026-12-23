// Carteira de pontos: Layout 1 "Painel e extrato".
import { useState } from 'react';
import Icone from '../componentes/Icone.jsx';
import { Anel, Botao, Chips, Carregando, Erro, Vazio, Pontos, ComoGanhar } from '../componentes/ui.jsx';
import { EXTRATO, REGRAS, formatar, comPts } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { servidor } from '../fonte.js';
import { LinhaLimite } from '../componentes/Post.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'recebido', nome: 'Nos seus posts' },
];
// o que a pessoa fez (curtida, comentário) ou o que um post dela recebeu (recebido: o ícone vem no item)
const ICONE = { curtida: 'coracao', comentario: 'comentario', post: 'link' };
const QUADRO = { curtida: 'icone-quadro--curtir', recebido: 'icone-quadro--ciano' };

export default function Carteira() {
  const { saldo, hoje, limites } = useNumerosConta();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarCarteira());
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = fase === 'vazio' ? [] : EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  // limites de hoje: os pontos de cada papel somam o mesmo "+N hoje" do saldo; o teto é o do backend
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const falta = (v, max) => comPts(Math.max(0, max - v));
  const { pontos: p } = REGRAS;

  return (
    <PaginaLista titulo="Carteira de pontos"
        apoio="Seu saldo, o que cada ação rendeu e quanto ainda dá para ganhar hoje."
        acoes={
          <>
            <Botao tipo="secundario" icone="info" para="/como-pontuar">
              Como pontuar
            </Botao>
            <Botao tipo="secundario" icone="premio" para="/premios">
              Ver prêmios
            </Botao>
          </>
        } rotuloLateral="Limites e regras" lateral={<>
          <section className="card pilha" aria-labelledby="limites">
            <div className="card__cabeca">
              <h2 className="rotulo" id="limites">
                Limites de hoje
              </h2>
              <span className="rotulo rotulo--neutro">{ptsMax ? `+${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `+${comPts(ptsHoje)}`}</span>
            </div>
            <LinhaLimite icone="raio" rotulo="Pontos curtindo e comentando" valor={limites.engajador} max={limites.engajadorMax}>
              Curtir +{p.curtir} · comentar +{p.comentar}
              {limites.engajadorMax > 0 && ` · ainda dá para ganhar +${falta(limites.engajador, limites.engajadorMax)} hoje`}
            </LinhaLimite>
            <LinhaLimite icone="coracao" rotulo="Pontos dos seus posts" valor={limites.criador} max={limites.criadorMax}>
              Curtida recebida +{p.curtidaRecebida} · comentário recebido +{p.comentarioRecebido}
              {limites.criadorMax > 0 && ` · ainda dá para receber +${falta(limites.criador, limites.criadorMax)} hoje`}
            </LinhaLimite>
            <LinhaLimite icone="link" rotulo="Posts hoje" valor={limites.posts} max={limites.postsMax}>
              {p.publicarPost > 0 ? `+${p.publicarPost} cada` : 'Postar não rende ponto: os pontos vêm do que o post recebe'}
            </LinhaLimite>
          </section>
          <ComoGanhar>
            <p className="legenda linha linha--p">
              <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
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
          <p className="numero numero--g">
            {formatar(saldo)}
            <small>pts</small>
          </p>
          <p className="apoio">disponíveis para trocar por prêmios</p>
          </div>
          <Anel tamanho="g" valor={ptsHoje} max={ptsMax || ptsHoje} rotulo={ptsMax ? `Hoje: +${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `Hoje: +${comPts(ptsHoje)}`}>
            <span className="anel__numero">{hoje > 0 ? `+${formatar(hoje)}` : '0'}</span>
            {' '}
            <span className="anel__legenda">{hoje > 0 ? (ptsMax ? `hoje, de ${formatar(ptsMax)}` : 'hoje') : 'nada hoje ainda'}</span>
          </Anel>
        </section>
        }>
<section className="card pilha pilha--g recibo" aria-labelledby="extrato">
          <div className="linha entre">
            <h2 className="rotulo" id="extrato">
              Extrato
            </h2>
            <Chips opcoes={FILTROS} valor={filtro} onChange={setFiltro} rotulo="Filtrar extrato" />
          </div>
          {fase === 'carregando' && <Carregando texto="Carregando o extrato" blocos={1} solto />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o extrato" onTentar={tentar} reconectando={reconectando} />}
          {(fase === 'pronto' || fase === 'vazio') &&
            // o servidor manda só os lançamentos mais recentes: o texto não afirma nada sobre os antigos
            (dias.length === 0 && fase === 'pronto' && EXTRATO.length > 0 ? (
              <Vazio icone="busca" titulo="Nenhum lançamento recente neste filtro" texto="Há outros lançamentos no seu extrato. Veja todos ou escolha outro filtro." acao={<Botao tipo="secundario" onClick={() => setFiltro('tudo')}>Ver tudo</Botao>} />
            ) : dias.length === 0 ? (
              <Vazio icone="carteira" titulo="Seu extrato está vazio" texto="Curta e comente posts no feed: cada ação que pontuou aparece aqui com os pontos que rendeu." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
            ) : (
              dias.map((d) => (
                <div key={d.dia} className="pilha pilha--p">
                  <div className="linha entre extrato__dia">
                    <h3 className="rotulo">{d.dia}</h3>
                    <span className="pts ok">+{comPts(d.total)}</span>
                  </div>
                  <ul className="lista-div">
                    {d.itens.map((i) => (
                      <li key={i.texto + i.meta} className="extrato__item">
                        <span className={`icone-quadro ${QUADRO[i.tipo] || ''}`.trim()}>
                          <Icone nome={i.icone || ICONE[i.tipo]} />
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

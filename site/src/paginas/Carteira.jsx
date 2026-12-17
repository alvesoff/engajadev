// Carteira de pontos: Layout 1 "Painel e extrato". No topo, o saldo e os limites de hoje num painel só (sem o banner azul);
// "Como ganhar pontos" fica só aqui (o Placar leva para cá).
import { useState } from 'react';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Progresso, Carregando, Erro, Vazio, Pontos, ComoGanhar } from '../componentes/ui.jsx';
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

  // uma linha por limite: o que já fez hoje, a barra e quanto ainda rende
  const LIMITES = [
    { id: 'curtidas', nome: 'Curtidas', feito: limites.curtidas, max: limites.curtidasMax, pts: REGRAS.pontos.curtir },
    { id: 'comentarios', nome: 'Comentários', feito: limites.comentarios, max: limites.comentariosMax, pts: REGRAS.pontos.comentar },
    { id: 'posts', nome: 'Posts', feito: limites.posts, max: limites.postsMax, pts: REGRAS.pontos.postar },
  ];

  return (
    <PaginaLista titulo="Carteira de pontos"
        apoio="Seu saldo, quanto ainda dá para ganhar hoje e o que cada ação rendeu."
        acoes={
          <Botao tipo="secundario" icone="premio" para="/premios">
            Ver prêmios
          </Botao>
        } rotuloLateral="Como ganhar pontos" lateral={
          <ComoGanhar>
            <p className="legenda">Placar da semana é separado: resgatar não muda a posição.</p>
          </ComoGanhar>
        } antes={
        // Painel do topo (decisão 8): o saldo grande, sem caixa azul, e ao lado o que ainda dá para ganhar hoje.
        <div className="card painel-saldo">
          <section className="painel-saldo__saldo" aria-labelledby="saldo">
            <h2 className="rotulo" id="saldo">
              Seu saldo
            </h2>
            <p className="numero numero--g">
              {formatar(saldo)}
              <small>pts</small>
            </p>
            <p className="legenda">
              {hoje > 0 && <><strong className="ok">+{formatar(hoje)} hoje</strong> · </>}disponíveis para trocar por prêmios
            </p>
          </section>
          <section className="painel-saldo__hoje" aria-labelledby="limites">
            <div className="card__cabeca">
              <h2 className="rotulo" id="limites">
                Limites de hoje
              </h2>
              <span className="valor">
                +{formatar(ptsMax - ptsHoje)}
                <small> pts ainda hoje</small>
              </span>
            </div>
            <ul className="limites-hoje">
              {LIMITES.map((l) => (
                <li key={l.id}>
                  <span className="pessoa__nome">{l.nome}</span>
                  <span className="legenda">+{l.pts} cada</span>
                  <span className="mono">
                    {l.feito}/{l.max}
                  </span>
                  <Progresso valor={l.feito} max={l.max} rotulo={`${l.nome} hoje`} />
                </li>
              ))}
            </ul>
            <p className="legenda">Os limites zeram à meia-noite.</p>
          </section>
        </div>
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
              <Vazio icone="carteira" titulo="Seu extrato está vazio" texto="Curta e comente posts no feed: cada ação aparece aqui com os pontos que rendeu." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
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

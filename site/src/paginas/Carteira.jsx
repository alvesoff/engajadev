// Carteira de pontos, numa coluna: o saldo (com o próximo prêmio), os limites de hoje, o extrato e como ganhar pontos.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Carregando, Erro, Vazio, Progresso, LinhasAcao } from '../componentes/ui.jsx';
import { EXTRATO, PREMIOS, REGRAS, comPts, diaCurto, formatar, tabelaRegras, umOuVarios } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/Paginas.jsx';
import '../estilos/carteira.css';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'recebido', nome: 'Nos seus posts' },
  { valor: 'resgate', nome: 'Resgates' },
];
const sinal = (n) => (n < 0 ? '−' : '+');
const classePts = (n) => `extrato__pts ${n < 0 ? 'extrato__pts--saida' : ''}`.trim();
// o que a pessoa fez (curtida, comentário) ou o que um post dela recebeu (recebido: o ícone vem no item)
const ICONE = { curtida: 'coracao', comentario: 'comentario', post: 'link' };
const QUADRO = { curtida: 'icone-quadro--curtir', recebido: 'icone-quadro--ciano' };

// valor null = os pontos de hoje não chegaram: fica só o teto, que é da regra e não da conta
function Limite({ rotulo, valor, max, unidade = comPts, children }) {
  const teto = max ? `até ${unidade(max)}` : 'sem teto';
  return (
    <div className="pilha pilha--p">
      <div className="linha entre">
        <span className="pessoa__nome">{rotulo}</span>
        <span className="pts">{valor === null ? teto : max ? `${formatar(valor)}/${formatar(max)}` : `${formatar(valor)} · sem teto`}</span>
      </div>
      {max > 0 && valor !== null && <Progresso valor={valor} max={max} rotulo={rotulo} />}
      <span className="legenda">{children}</span>
    </div>
  );
}

export default function Carteira() {
  const { saldo, limites } = useNumerosConta();
  const { fase, tentar, falha, reconectando } = useEstadoTela(450, () => servidor.carregarPremios().catch(() => servidor.carregarCarteira()), undefined, ['premios', 'carteira']); // o catálogo traz a carteira junto; se só ele falhar, a carteira abre sem o próximo prêmio
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  // limites de hoje: os pontos de cada papel somam o mesmo "+N hoje" do saldo; o teto é o do backend
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const falta = (v, max) => comPts(Math.max(0, max - v));
  const { pontos: p } = REGRAS;
  const semSaldo = saldo === null; // modo api: a conta ainda não chegou. Sem dado, nem 0 nem barra: ficam só os tetos do dia
  const vazio = fase === 'vazio' || (fase === 'pronto' && EXTRATO.length === 0);
  const semCatalogo = PREMIOS.length === 0; // sem prêmio para ver, a ação principal da tela é ganhar pontos
  const proximo = !semSaldo && PREMIOS.filter((x) => x.pts > saldo && x.selo !== 'Esgotado').sort((a, b) => a.pts - b.pts)[0];
  // o link "Como ganhar pontos" do Placar traz até /carteira#como-ganhar: o bloco Como ganhar pontos ou, com o extrato vazio, a lista de pontos dele
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#como-ganhar') document.getElementById('como-ganhar')?.scrollIntoView?.({ block: 'start' });
  }, [hash, fase]);
  // sem a frase dos tetos do dia: "Limites de hoje", em cima, já diz
  const comoGanhar = (
    <section id="como-ganhar" className="card pilha" aria-labelledby="titulo-como-ganhar">
      <h2 className="rotulo" id="titulo-como-ganhar">
        Como ganhar pontos
      </h2>
      <LinhasAcao itens={tabelaRegras().map((r) => ({ ...r, legenda: r.limite }))} />
      <p className="legenda linha linha--p">
        <Icone nome="placar" classe="ic--p" /> Placar da semana é separado: resgatar não muda a posição.
      </p>
      <Link to="/feed" className={`btn ${semCatalogo && fase === 'pronto' ? 'btn--primario' : 'btn--texto'}`}>
        Ganhar pontos no feed
      </Link>
    </section>
  );

  const deHoje = (n) => (semSaldo ? null : n);
  const limitesDeHoje = (
    <section className="card pilha" aria-labelledby="limites">
      <div className="card__cabeca">
        <h2 className="rotulo" id="limites">
          Limites de hoje
        </h2>
        {!semSaldo && <span className="rotulo rotulo--neutro">{ptsMax ? `+${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `+${comPts(ptsHoje)}`}</span>}
      </div>
      <Limite rotulo="Pontos curtindo e comentando" valor={deHoje(limites.engajador)} max={limites.engajadorMax}>
        Curtir +{p.curtir} · comentar +{p.comentar}
        {!semSaldo && limites.engajadorMax > 0 && ` · ainda dá para ganhar +${falta(limites.engajador, limites.engajadorMax)} hoje`}
      </Limite>
      <Limite rotulo="Pontos dos seus posts" valor={deHoje(limites.criador)} max={limites.criadorMax}>
        Curtida recebida +{p.curtidaRecebida} · comentário recebido +{p.comentarioRecebido}
        {!semSaldo && limites.criadorMax > 0 && ` · ainda dá para receber +${falta(limites.criador, limites.criadorMax)} hoje`}
      </Limite>
      <Limite rotulo="Posts hoje" valor={deHoje(limites.posts)} max={limites.postsMax} unidade={formatar}>
        {p.publicarPost > 0 ? `+${p.publicarPost} cada` : 'Postar não rende ponto: os pontos vêm do que o post recebe'}
      </Limite>
      <p className="legenda linha linha--p">
        <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
      </p>
    </section>
  );

  return (
    <PaginaLista coluna classe="carteira" titulo="Carteira de pontos" antes={<>
        <section className="card card--azul bilhete" aria-labelledby="saldo">
          <div className="pilha pilha--p">
            <h2 className="rotulo rotulo--claro" id="saldo">
              Seu saldo
            </h2>
            <p className="numero numero--g">
              {semSaldo ? <span aria-hidden="true">—</span> : formatar(saldo)}
              {!semSaldo && <small>pts</small>}
            </p>
            <p className="apoio">{!semSaldo ? 'para trocar por prêmios' : fase === 'erro' ? 'Não deu para carregar seu saldo. Seus pontos estão guardados.' : 'Carregando seu saldo.'}</p>
            <div className="linha bilhete__acoes">
              <Botao tipo={vazio || semCatalogo ? 'secundario' : 'primario'} icone="premio" para="/premios">
                Ver prêmios
              </Botao>
              <Botao tipo="secundario" icone="info" para="/como-pontuar">
                Como pontuar
              </Botao>
            </div>
          </div>
          {proximo && (
            <div className="estado__lado">
              <p className="rotulo rotulo--claro">Próximo prêmio</p>
              <p className="subtitulo">{proximo.nome}</p>
              <Progresso valor={saldo} max={proximo.pts} rotulo={`Progresso até ${proximo.nome}: ${formatar(saldo)} de ${formatar(proximo.pts)}`} />
              <p className="apoio">
                {umOuVarios(proximo.pts - saldo, 'Falta', 'Faltam')} {comPts(proximo.pts - saldo)}
              </p>
            </div>
          )}
        </section>
        {limitesDeHoje}
        </>}>
        {vazio ? (
          // o recibo de hoje, por preencher: as ações que pontuam, cada uma com o que vale nas regras
          <Vazio icone="carteira" titulo="Seu extrato está vazio" texto="Curta e comente posts no feed: cada ação que pontuou aparece aqui com os pontos que rendeu." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>}>
            <p className="linha entre rotulo extrato__dia" id="como-ganhar">
              Hoje · {diaCurto(0)} <span className="extrato__pts">0 pts</span>
            </p>
            <LinhasAcao rotulo="Ainda não aconteceu" itens={tabelaRegras().map((r) => ({ ...r, legenda: r.limite }))} />
          </Vazio>
        ) : (
        <section className="card pilha pilha--g recibo" aria-labelledby="extrato">
          <div className="linha entre">
            <h2 className="rotulo" id="extrato">
              Extrato
            </h2>
            <Chips opcoes={FILTROS.filter((f) => f.valor !== 'resgate' || f.valor === filtro || EXTRATO.some((d) => d.itens.some((i) => i.tipo === f.valor)))} valor={filtro} onChange={setFiltro} rotulo="Filtrar extrato" />
          </div>
          {fase === 'carregando' && <Carregando texto="Carregando o extrato" blocos={1} solto />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o extrato" falha={falha} onTentar={tentar} reconectando={reconectando} />}
          {fase === 'pronto' &&
            // o servidor manda só os lançamentos mais recentes: o texto não afirma nada sobre os antigos
            (dias.length === 0 ? (
              <Vazio icone="busca" titulo="Nenhum lançamento recente neste filtro" texto="Há outros lançamentos no seu extrato. Veja todos ou escolha outro filtro." acao={<Botao tipo="secundario" onClick={() => setFiltro('tudo')}>Ver tudo</Botao>} />
            ) : (
              dias.map((d) => (
                <div key={d.dia} className="pilha pilha--p">
                  <div className="linha entre extrato__dia">
                    <h3 className="rotulo">{d.dia}</h3>
                    <span className={classePts(d.total)}>
                      {sinal(d.total)}
                      {comPts(Math.abs(d.total))}
                    </span>
                  </div>
                  <ul className="lista-div">
                    {d.itens.map((i) => (
                      <li key={i.id || i.texto + i.meta} className="extrato__item">
                        <span className={`icone-quadro ${QUADRO[i.tipo] || ''}`.trim()}>
                          <Icone nome={i.icone || ICONE[i.tipo]} />
                        </span>
                        <span className="pilha pilha--junta cresce">
                          <span className="pessoa__nome">{i.texto}</span>
                          <span className="legenda">{i.meta.replaceAll(' · ', ' · ')}</span>
                        </span>
                        {i.pts !== null && (
                          <span className={classePts(i.pts)}>
                            {sinal(i.pts)}
                            {formatar(Math.abs(i.pts))}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ))}
          {fase === 'pronto' && servidor.extratoCortado && <p className="legenda">Aqui estão os lançamentos mais recentes. Os mais antigos também contam no seu saldo.</p>}
        </section>
        )}
        {!vazio && (fase === 'pronto' || EXTRATO.length > 0) && comoGanhar}
</PaginaLista>
  );
}

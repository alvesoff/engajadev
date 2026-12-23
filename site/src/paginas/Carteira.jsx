// Carteira de pontos: o saldo num bilhete de três partes (saldo, hoje, próximo prêmio), o extrato em recibo e os limites ao lado.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Anel, Botao, Chips, Carregando, Erro, Vazio, Progresso, LinhasAcao } from '../componentes/ui.jsx';
import { EXTRATO, PREMIOS, REGRAS, comPts, diaCurto, formatar, formatarCurto, tabelaRegras, umOuVarios } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/Paginas.jsx';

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

// Com poucos lançamentos o extrato fica mais baixo que a lateral: "Como ganhar pontos" desce para baixo dele e as colunas terminam juntas.
const EXTRATO_CURTO = 6;

function Limite({ rotulo, valor, max, children }) {
  return (
    <div className="pilha pilha--p">
      <div className="linha entre">
        <span className="pessoa__nome">{rotulo}</span>
        <span className="pts">{max ? `${formatar(valor)}/${formatar(max)}` : `${formatar(valor)} · sem teto`}</span>
      </div>
      {max > 0 && <Progresso valor={valor} max={max} rotulo={rotulo} />}
      <span className="legenda">{children}</span>
    </div>
  );
}

export default function Carteira() {
  const { saldo, hoje, limites } = useNumerosConta();
  const { fase, tentar, reconectando } = useEstadoTela(450, () => servidor.carregarPremios().catch(() => servidor.carregarCarteira())); // o catálogo traz a carteira junto; se só ele falhar, a carteira abre sem o próximo prêmio
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  // limites de hoje: os pontos de cada papel somam o mesmo "+N hoje" do saldo; o teto é o do backend
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const falta = (v, max) => comPts(Math.max(0, max - v));
  const { pontos: p } = REGRAS;
  const semSaldo = saldo === null; // modo api: a conta ainda não chegou. Sem dado, nem 0 nem limite: a tela diz que não sabe
  const vazio = fase === 'vazio' || (fase === 'pronto' && EXTRATO.length === 0);
  const curto = EXTRATO.reduce((n, d) => n + d.itens.length, 0) <= EXTRATO_CURTO;
  const proximo = !semSaldo && PREMIOS.filter((x) => x.pts > saldo && x.selo !== 'Esgotado').sort((a, b) => a.pts - b.pts)[0];
  // o link "Como ganhar pontos" do Placar no celular traz até /carteira#como-ganhar
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#como-ganhar') document.getElementById('como-ganhar')?.scrollIntoView?.({ block: 'start' });
  }, [hash, fase]);
  // sem a frase dos tetos do dia: "Limites de hoje", ao lado, já diz
  const comoGanhar = (
    <section id="como-ganhar" className="card pilha" aria-labelledby="titulo-como-ganhar">
      <h2 className="rotulo" id="titulo-como-ganhar">
        Como ganhar pontos
      </h2>
      <LinhasAcao itens={tabelaRegras().map((r) => ({ ...r, legenda: r.limite }))} />
      <p className="legenda linha linha--p">
        <Icone nome="placar" classe="ic--p" /> Placar da semana é separado: resgatar não muda a posição.
      </p>
      <Link to="/feed" className="btn btn--texto">
        Ganhar pontos no feed <Icone nome="direita" />
      </Link>
    </section>
  );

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
          {!semSaldo && <section className="card pilha" aria-labelledby="limites">
            <div className="card__cabeca">
              <h2 className="rotulo" id="limites">
                Limites de hoje
              </h2>
              <span className="rotulo rotulo--neutro">{ptsMax ? `+${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `+${comPts(ptsHoje)}`}</span>
            </div>
            <Limite rotulo="Pontos curtindo e comentando" valor={limites.engajador} max={limites.engajadorMax}>
              Curtir +{p.curtir} · comentar +{p.comentar}
              {limites.engajadorMax > 0 && ` · ainda dá para ganhar +${falta(limites.engajador, limites.engajadorMax)} hoje`}
            </Limite>
            <Limite rotulo="Pontos dos seus posts" valor={limites.criador} max={limites.criadorMax}>
              Curtida recebida +{p.curtidaRecebida} · comentário recebido +{p.comentarioRecebido}
              {limites.criadorMax > 0 && ` · ainda dá para receber +${falta(limites.criador, limites.criadorMax)} hoje`}
            </Limite>
            <Limite rotulo="Posts hoje" valor={limites.posts} max={limites.postsMax}>
              {p.publicarPost > 0 ? `+${p.publicarPost} cada` : 'Postar não rende ponto: os pontos vêm do que o post recebe'}
            </Limite>
            <p className="legenda linha linha--p">
              <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
            </p>
          </section>}
          {!vazio && !curto && comoGanhar}
        </>} antes={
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
          </div>
          {!semSaldo && <div className="estado__lado">
            <Anel valor={ptsHoje} max={ptsMax || ptsHoje} rotulo={ptsMax ? `Hoje: +${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `Hoje: +${comPts(ptsHoje)}`}>
              <span className="anel__numero">{hoje > 0 ? `+${formatarCurto(hoje)}` : '0'}</span> <span className="anel__legenda">hoje</span>
            </Anel>
            <p className="apoio">{ptsMax ? (ptsHoje < ptsMax ? `Ainda dá para ganhar ${comPts(ptsMax - ptsHoje)} até a meia-noite.` : 'Você chegou ao limite de hoje. Ele zera à meia-noite.') : 'Sem teto de pontos por dia.'}</p>
          </div>}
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
        }>
        {vazio ? (
          // o recibo de hoje, por preencher: as ações que pontuam, cada uma com o que vale nas regras
          <Vazio icone="carteira" titulo="Seu extrato está vazio" texto="Curta e comente posts no feed: cada ação que pontuou aparece aqui com os pontos que rendeu." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>}>
            <p className="linha entre rotulo extrato__dia">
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
          {fase === 'erro' && <Erro titulo="Não deu para carregar o extrato" onTentar={tentar} reconectando={reconectando} />}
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
        {fase === 'pronto' && !vazio && curto && comoGanhar}
</PaginaLista>
  );
}

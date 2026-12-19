// Carteira de pontos: painel de saldo (saldo, próximo prêmio e quanto ainda dá para ganhar hoje) e, embaixo, o extrato.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Chips, Progresso, Carregando, Erro, Vazio, Pontos, ComoGanhar, PainelSaldo, ParteDoPainel, FaltaParaPremio } from '../componentes/ui.jsx';
import { EXTRATO, REGRAS, formatar, comPts, proximoPremio } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { PaginaLista } from '../componentes/Paginas.jsx';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'post', nome: 'Posts' },
];
const ICONE = { curtida: 'coracao', comentario: 'comentario', post: 'link' };
// espaço que não quebra antes do "·": a hora do extrato nunca começa a linha com o ponto
const SEM_QUEBRA = '\u00a0';

export default function Carteira() {
  const { saldo, hoje, limites } = useNumerosConta();
  const { fase, tentar } = useEstadoTela();
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = fase === 'vazio' ? [] : EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  // limites de hoje com os posts: a soma do card é o mesmo "+N hoje" do saldo
  const ptsHoje = limites.curtidas * REGRAS.pontos.curtir + limites.comentarios * REGRAS.pontos.comentar + limites.posts * REGRAS.pontos.postar;
  const ptsMax = limites.curtidasMax * REGRAS.pontos.curtir + limites.comentariosMax * REGRAS.pontos.comentar + limites.postsMax * REGRAS.pontos.postar;
  const ptsRestam = ptsMax - ptsHoje;
  const proximo = proximoPremio(saldo);
  // as ações que ainda rendem hoje, da que vale mais para a que vale menos: a soma das três fecha com o "+N" do painel
  const aindaRendem = [
    { acao: 'postar', nome: 'Postar um link', icone: 'link', para: '/postar', pts: REGRAS.pontos.postar, resta: limites.postsMax - limites.posts },
    { acao: 'comentar', nome: 'Comentar um post', icone: 'comentario', para: '/feed', pts: REGRAS.pontos.comentar, resta: limites.comentariosMax - limites.comentarios },
    { acao: 'curtir', nome: 'Curtir um post', icone: 'coracao', para: '/feed', pts: REGRAS.pontos.curtir, resta: limites.curtidasMax - limites.curtidas },
  ]
    .filter((a) => a.resta > 0)
    .sort((a, b) => b.pts - a.pts);
  const limitesHoje = [
    { chave: 'curtidas', nome: 'Curtidas hoje', icone: 'coracao', feito: limites.curtidas, max: limites.curtidasMax },
    { chave: 'comentarios', nome: 'Comentários hoje', icone: 'comentario', feito: limites.comentarios, max: limites.comentariosMax },
    { chave: 'posts', nome: 'Posts hoje', icone: 'link', feito: limites.posts, max: limites.postsMax },
  ];

  return (
    <PaginaLista
      titulo="Carteira de pontos"
      apoio="Seu saldo, o que cada ação rendeu e quanto ainda dá para ganhar hoje."
      acoes={
        <Botao tipo="secundario" icone="premio" para="/premios">
          Ver prêmios
        </Botao>
      }
      antes={
        <PainelSaldo saldo={saldo} hoje={hoje}>
          <ParteDoPainel titulo="Próximo prêmio">
            {proximo ? (
              <>
                <p className="subtitulo">{proximo.nome}</p>
                <FaltaParaPremio saldo={saldo} premio={proximo} />
              </>
            ) : (
              <p className="legenda">Seu saldo já cobre todos os prêmios do catálogo.</p>
            )}
          </ParteDoPainel>
          <ParteDoPainel titulo="Hoje ainda dá para ganhar">
            {ptsRestam > 0 ? (
              <>
                <p className="numero painel-saldo__hoje">
                  <span className="ok">+{formatar(ptsRestam)}</span>
                  <small>pts</small>
                </p>
                <ul className="rende-mais" aria-label="Ações que ainda rendem pontos hoje">
                  {aindaRendem.map((a) => (
                    <li key={a.acao}>
                      <Link to={a.para} className="rende-mais__link">
                        <Icone nome={a.icone} />
                        <span className="cresce">
                          {a.nome} <span className="rende-mais__resta">· mais {formatar(a.resta)}</span>
                        </span>
                        <span className="pts ok">+{formatar(a.resta * a.pts)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="legenda">Você já ganhou tudo o que dava hoje. Os limites zeram à meia-noite.</p>
            )}
          </ParteDoPainel>
        </PainelSaldo>
      }
      rotuloLateral="Limites e regras"
      lateral={
        <>
          <section className="card pilha carteira-limites" aria-labelledby="limites">
            <div className="card__cabeca">
              <h2 className="rotulo" id="limites">
                Limites de hoje
              </h2>
              <span className="rotulo rotulo--neutro">+{formatar(ptsHoje)} de +{comPts(ptsMax)}</span>
            </div>
            {limitesHoje.map((l) => (
              <div key={l.chave} className="pilha pilha--p">
                <div className="linha entre">
                  <span className="linha linha--p pessoa__nome">
                    <Icone nome={l.icone} /> {l.nome}
                  </span>
                  <span className="pts">
                    {l.feito}/{l.max}
                  </span>
                </div>
                <Progresso valor={l.feito} max={l.max} rotulo={l.nome} />
              </div>
            ))}
          </section>
          <ComoGanhar>
            <p className="legenda linha linha--p">
              <Icone nome="lua" classe="ic--p" /> Os limites zeram à meia-noite.
            </p>
            <p className="legenda linha linha--p">
              <Icone nome="placar" classe="ic--p" /> Placar da semana é separado: resgatar não muda a posição.
            </p>
          </ComoGanhar>
        </>
      }
    >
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
                  <span className="pts ok">+{comPts(d.total)}</span>
                </div>
                <ul className="lista-div">
                  {d.itens.map((i) => (
                    <li key={i.texto + i.meta} className="extrato__item">
                      <span className={`icone-quadro ${i.tipo === 'curtida' ? 'icone-quadro--curtir' : ''}`}>
                        <Icone nome={ICONE[i.tipo]} />
                      </span>
                      <span className="pilha pilha--junta cresce">
                        <span className="pessoa__nome">{i.texto}</span>
                        <span className="legenda">{i.meta.replaceAll(' · ', `${SEM_QUEBRA}· `)}</span>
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

// Carteira de pontos: o saldo, os limites de hoje num cartão e o extrato, um grupo por dia. No computador, os limites ficam à esquerda e o
// extrato à direita. Quanto vale cada ação fica em Como pontuar.
import { useState, useSyncExternalStore } from 'react';
import { Botao, Carregando, Erro } from '../componentes/ui.jsx';
import { Chips, Progresso } from '../componentes/ui-telas.jsx';
import { AltoDePontos, AvisoDePontos, Leve, Pts } from '../componentes/TelaDePontos.jsx';
import { EXTRATO, PREMIOS, comPts, umOuVarios } from '../dados.js';
import { useEstadoTela, useNumerosConta } from '../estado.jsx';
import { servidor } from '../fonte.js';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import '../estilos/carteira.css';

const FILTROS = [
  { valor: 'tudo', nome: 'Tudo' },
  { valor: 'curtida', nome: 'Curtidas' },
  { valor: 'comentario', nome: 'Comentários' },
  { valor: 'recebido', nome: 'Nos seus posts' },
  { valor: 'resgate', nome: 'Resgates' },
];
const Lance = ({ pts, ...resto }) => <Pts valor={Math.abs(pts)} sinal={pts < 0 ? '−' : '+'} {...resto} />;

// "Hoje · qua, 30 dez" e "sáb, 12 dez" (dados.js) viram "Hoje, 30 de dez." e "Sábado, 12 de dez."
const SEMANA = { dom: 'Domingo', seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sáb: 'Sábado' };
const nomeDoDia = (dia) => dia.replace(/^(?:(Hoje|Ontem) · )?(\S+), (\d+) (\S+)$/, (_, perto, semana, n, mes) => `${perto || SEMANA[semana] || semana}, ${n} de ${mes}.`);

// valor null = os pontos de hoje não chegaram: fica só o teto, que é da regra e não da conta
function Limite({ nome, valor, max }) {
  return (
    <li>
      <div>
        <h3>{nome}</h3>
        <p>{max ? `até ${comPts(max)} por dia` : 'sem teto por dia'}</p>
      </div>
      {valor !== null && <Pts valor={valor} />}
      {max > 0 && valor !== null && <Progresso valor={valor} max={max} rotulo={nome} />}
    </li>
  );
}

// A janela está em três partes? Quem diz é tokens.css (--tres-partes), a mesma medida que arruma a tela.
const aoMudarJanela = (avisar) => {
  window.addEventListener('resize', avisar);
  return () => window.removeEventListener('resize', avisar);
};
const emTresPartes = () => getComputedStyle(document.documentElement).getPropertyValue('--tres-partes').trim() === '1';

export default function Carteira() {
  const { saldo, limites } = useNumerosConta();
  const { fase, tentar, falha, reconectando } = useEstadoTela(450, () => servidor.carregarPremios().catch(() => servidor.carregarCarteira()), undefined, ['premios', 'carteira']); // o catálogo traz a carteira junto; se só ele falhar, a carteira abre sem o próximo prêmio
  const [filtro, setFiltro] = useState('tudo');
  // o total do dia é a soma do que está listado: com o filtro Curtidas, o dia mostra só os pontos das curtidas
  const dias = EXTRATO.map((d) => ({ ...d, itens: d.itens.filter((i) => filtro === 'tudo' || i.tipo === filtro) })).filter((d) => d.itens.length).map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) }));
  const semSaldo = saldo === null; // modo api: a conta ainda não chegou. Sem dado, nem 0 nem barra: ficam só os tetos do dia
  const vazio = fase === 'vazio' || (fase === 'pronto' && EXTRATO.length === 0);
  const ganhar = PREMIOS.length === 0 || vazio; // sem prêmio para ver ou sem ponto nenhum, a ação principal da tela é ganhar pontos
  const espera = fase === 'carregando' && (PREMIOS.length === 0 || EXTRATO.length === 0); // ainda não dá para saber qual é a ação principal: o lugar dos botões fica guardado, para nenhum trocar debaixo do dedo
  const proximo = !semSaldo && PREMIOS.filter((x) => x.pts > saldo && x.selo !== 'Esgotado').sort((a, b) => a.pts - b.pts)[0];
  const deHoje = (n) => (semSaldo ? null : n);
  const naDireita = useSyncExternalStore(aoMudarJanela, emTresPartes) && !vazio; // em três partes os atalhos são a última: vêm depois do extrato também no Tab e no leitor de tela
  const atalhos = (
    <div className={`pontos__acoes ${espera ? 'carteira__espera' : ''}`.trim()}>
      {semSaldo && <p>{fase === 'erro' ? 'Não deu para carregar seu saldo. Seus pontos estão guardados.' : 'Carregando seu saldo.'}</p>}
      {proximo && (
        <p>
          Próximo prêmio: <strong>{proximo.nome}</strong>. {umOuVarios(proximo.pts - saldo, 'Falta', 'Faltam')} <span className="inteiro">{comPts(proximo.pts - saldo)}.</span>
        </p>
      )}
      {ganhar && <Botao para="/feed">Ganhar pontos no feed</Botao>}
      {ganhar ? <Leve para="/premios">Ver prêmios</Leve> : <Botao para="/premios">Ver prêmios</Botao>}
      <Leve para="/como-pontuar">Como pontuar</Leve>
    </div>
  );

  return (
    <PaginaLista
      coluna
      classe={`tela-grande pontos carteira ${vazio ? 'carteira--vazia' : ''}`.trim()}
      antes={
        <>
          <AltoDePontos titulo="Carteira de pontos" saldo={saldo} />
          {!naDireita && atalhos}
        </>
      }
    >
      <div className="pontos__lados">
        <section className="pontos__cartao carteira__limites" aria-labelledby="limites">
          <h2 id="limites">Limites de hoje</h2>
          <ul>
            <Limite nome="Curtindo e comentando" valor={deHoje(limites.engajador)} max={limites.engajadorMax} />
            <Limite nome="Com o que seus posts recebem" valor={deHoje(limites.criador)} max={limites.criadorMax} />
          </ul>
          <p>
            Os limites zeram à <span className="inteiro">meia-noite</span>.
          </p>
        </section>
        <section className="carteira__extrato" aria-labelledby="extrato">
          <div className="carteira__alto">
            <h2 id="extrato">{vazio ? 'Seu extrato está vazio' : 'Extrato'}</h2>
            {!vazio && <Chips opcoes={FILTROS.filter((f) => f.valor !== 'resgate' || f.valor === filtro || EXTRATO.some((d) => d.itens.some((i) => i.tipo === f.valor)))} valor={filtro} onChange={setFiltro} rotulo="Filtrar extrato" />}
          </div>
          {vazio && <p className="pontos__nota">Curta e comente posts no feed: cada ação que pontuou aparece aqui com os pontos que rendeu.</p>}
          {fase === 'carregando' && <Carregando texto="Carregando o extrato" blocos={1} />}
          {fase === 'erro' && <Erro titulo="Não deu para carregar o extrato" falha={falha} onTentar={tentar} reconectando={reconectando} />}
          {/* o servidor manda só os lançamentos mais recentes: o texto não afirma nada sobre os antigos */}
          {fase === 'pronto' && !vazio && dias.length === 0 && (
            <AvisoDePontos nivel="h3" so={false} titulo="Nenhum lançamento recente neste filtro" texto="Há outros lançamentos no seu extrato. Veja todos ou escolha outro filtro.">
              <Botao tipo="secundario" onClick={() => setFiltro('tudo')}>
                Ver tudo
              </Botao>
            </AvisoDePontos>
          )}
          {fase === 'pronto' &&
            dias.map((d) => (
              <div key={d.dia} className="carteira__dia">
                <div>
                  <h3>{nomeDoDia(d.dia)}</h3>
                  <Lance pts={d.total} />
                </div>
                <ul className="pontos__lista">
                  {d.itens.map((i) => (
                    <li key={i.id || i.texto + i.meta}>
                      <div>
                        <p>{i.texto}</p>
                        <p>{i.meta.replaceAll(' · ', ', ')}</p>
                      </div>
                      {i.pts !== null && <Lance pts={i.pts} sem />}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          {fase === 'pronto' && !vazio && servidor.extratoCortado && <p className="pontos__nota">Aqui estão os lançamentos mais recentes. Os mais antigos também contam no seu saldo.</p>}
        </section>
      </div>
      {naDireita && atalhos}
    </PaginaLista>
  );
}

// Como pontuar, na coluna do Feed, um bloco embaixo do outro: quanto vale cada ação, com o teto do dia de cada lado do jogo
// (engajar e receber); o que zera; o que fica; e o seu dia num anel.
import { useLocation } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao } from '../componentes/ui.jsx';
import { Anel, Progresso } from '../componentes/ui-telas.jsx';
import { LinhasDePontos } from '../componentes/ListaDePontos.jsx';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import { REGRAS, formatar, comPts, plural } from '../dados.js';
import { resetSemanal, tabelaRegras } from '../contas-do-jogo.js';
import { useNumerosConta } from '../estado.jsx';

const ENGAJANDO = ['curtir', 'comentar']; // o resto rende para quem postou

function Ganhos({ id, titulo, acoes, aviso, hoje, max }) {
  return (
    <section className="pilha" aria-labelledby={id}>
      <h3 className="rotulo" id={id}>
        {titulo}
      </h3>
      <LinhasDePontos regras={acoes} />
      {aviso && <p className="legenda">{aviso}</p>}
      <div className="pilha pilha--p">
        <p className="linha entre num">
          <span className="legenda">Hoje: {comPts(hoje)}</span>
          <strong>{max ? `até ${comPts(max)} por dia` : 'sem teto no dia'}</strong>
        </p>
        {max > 0 && <Progresso valor={Math.min(hoje, max)} max={max} rotulo={`${titulo}: ${formatar(hoje)} de ${comPts(max)} hoje`} />}
      </div>
    </section>
  );
}

function Destino({ id, titulo, icone, itens }) {
  return (
    <section className="card pilha" aria-labelledby={id}>
      <h2 className="linha subtitulo" id={id}>
        <Icone nome={icone} />
        <span>{titulo}</span>
      </h2>
      <ul className="pilha">
        {itens.map(([nome, texto]) => (
          <li key={nome}>
            <h3 className="rotulo">{nome}</h3>
            <p>{texto}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ComoPontuar() {
  const { limites } = useNumerosConta();
  const doPlacar = useLocation().state?.doPlacar; // volta à tela anterior, que é o Placar na aba em que estava
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const { dia, hora, fuso } = resetSemanal();
  const acoes = tabelaRegras();
  const { cooldownSegundos: espera, postsPorDia } = REGRAS.limites; // 0 = sem espera, sem limite
  const avisoEngajando = `${espera ? `Espere ${plural(espera, 'segundo', 'segundos')} entre uma curtida ou comentário e o próximo. ` : ''}No seu próprio post, curtir e comentar não pontuam.`;
  const avisoRecebendo = postsPorDia ? `Dá para postar até ${plural(postsPorDia, 'link', 'links')} por dia.` : null;
  return (
    <PaginaLista
      coluna
      voltar={doPlacar ? <Voltar>Voltar ao Placar</Voltar> : <Voltar para="/carteira">Voltar à Carteira</Voltar>}
      titulo="Como pontuar"
      apoio="O que rende pontos, quanto e até quando. Os números valem igual para todo mundo."
      rotuloLateral="Seu dia"
      lateral={
        <section className="card pilha pilha--g" aria-labelledby="seu-dia">
          <h2 className="subtitulo" id="seu-dia">
            Seu dia hoje
          </h2>
          <Anel tamanho="g" valor={ptsHoje} max={ptsMax || ptsHoje} rotulo={ptsMax ? `Hoje: +${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `Hoje: +${comPts(ptsHoje)}`}>
            <span className="anel__numero">+{formatar(ptsHoje)}</span>
            {' '}
            <span className="anel__legenda">{ptsMax ? `de ${formatar(ptsMax)} possíveis` : 'hoje'}</span>
          </Anel>
          <div className="linha">
            <Botao tipo="primario" para="/feed">
              Ganhar pontos no feed
            </Botao>
            <Botao tipo="texto" para="/carteira">
              Ver o extrato
            </Botao>
          </div>
        </section>
      }
    >
      <section className="card pilha pilha--g" aria-labelledby="quanto-vale">
        <h2 className="subtitulo" id="quanto-vale">
          Quanto vale cada ação
        </h2>
        <Ganhos id="ganhos-engajando" titulo="Quando você engaja" acoes={acoes.filter((r) => ENGAJANDO.includes(r.acao))} aviso={avisoEngajando} hoje={limites.engajador} max={limites.engajadorMax} />
        <Ganhos id="ganhos-recebendo" titulo="Quando seu post rende" acoes={acoes.filter((r) => !ENGAJANDO.includes(r.acao))} aviso={avisoRecebendo} hoje={limites.criador} max={limites.criadorMax} />
      </section>
      <Destino
        id="o-que-zera"
        titulo="O que zera"
        icone="lua"
        itens={[
          ['Limites do dia', <>Voltam a zero à <span className="inteiro">meia-noite</span> ({fuso}).</>],
          ['Placar da semana', `Zera ${dia} às ${hora} (${fuso}). Começa do zero para todo mundo.`],
        ]}
      />
      <Destino
        id="o-que-fica"
        titulo="O que fica"
        icone="check"
        itens={[
          ['Saldo da carteira', 'Não zera. Resgatar um prêmio tira do saldo e não mexe no placar.'],
          ['Top geral', 'O ranking de sempre: soma tudo desde que você entrou.'],
        ]}
      />
    </PaginaLista>
  );
}

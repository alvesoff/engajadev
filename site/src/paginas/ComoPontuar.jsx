// Como pontuar: quanto vale cada ação, com o teto do dia de cada lado do jogo (engajar e receber), lado a lado no computador; e o que zera e o que fica.
import { useLocation } from 'react-router-dom';
import { Botao } from '../componentes/ui.jsx';
import { AltoDePontos, Leve, Pts } from '../componentes/TelaDePontos.jsx';
import { PaginaLista } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import { REGRAS, comPts, plural } from '../dados.js';
import { resetSemanal, tabelaRegras } from '../contas-do-jogo.js';
import { useNumerosConta } from '../estado.jsx';
import '../estilos/regras.css';

const ENGAJANDO = ['curtir', 'comentar']; // o resto rende para quem postou

function Ganhos({ id, titulo, acoes, aviso, max }) {
  return (
    <section className="pontos__grupo" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      <ul className="pontos__lista">
        {acoes.map((r) => (
          <li key={r.acao}>
            <div>
              <h3 className="pontos__nome">{r.nome}</h3>
              <p>{r.limite.replaceAll(' · ', ', ')}</p>
            </div>
            <Pts valor={r.pts} sinal="+" />
          </li>
        ))}
      </ul>
      <p className="pontos__nota">
        <strong>{max ? `Até ${comPts(max).replace(' ', '\u00a0')} por dia.` : 'Sem teto por dia.'}</strong> {aviso}
      </p>
    </section>
  );
}

function Destino({ id, titulo, itens }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      <ul>
        {itens.map(([nome, texto]) => (
          <li key={nome}>
            <h3>{nome}</h3>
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
  const { dia, hora, fuso } = resetSemanal();
  const acoes = tabelaRegras();
  const { cooldownSegundos: espera, postsPorDia } = REGRAS.limites; // 0 = sem espera, sem limite
  const avisoEngajando = `${espera ? `Espere ${plural(espera, 'segundo', 'segundos')} entre uma curtida ou comentário e o próximo. ` : ''}No seu próprio post, curtir e comentar não pontuam.`;
  const avisoRecebendo = postsPorDia ? `Dá para postar até ${plural(postsPorDia, 'link', 'links')} por dia.` : null;
  return (
    <PaginaLista
      coluna
      classe="tela-grande pontos regras"
      antes={
        <AltoDePontos
          voltar={doPlacar ? <Voltar>Voltar ao Placar</Voltar> : <Voltar para="/carteira">Voltar à Carteira</Voltar>}
          titulo="Como pontuar"
          apoio="O que rende pontos, quanto e até quando. Os números valem igual para todo mundo."
        />
      }
    >
      <div className="pontos__lados">
        <Ganhos id="ganhos-engajando" titulo="Quando você engaja" acoes={acoes.filter((r) => ENGAJANDO.includes(r.acao))} aviso={avisoEngajando} max={limites.engajadorMax} />
        <Ganhos id="ganhos-recebendo" titulo="Quando seu post rende" acoes={acoes.filter((r) => !ENGAJANDO.includes(r.acao))} aviso={avisoRecebendo} max={limites.criadorMax} />
      </div>
      <div className="pontos__acoes">
        <Botao para="/feed">Ganhar pontos no feed</Botao>
        <Leve para="/carteira">Ver o extrato</Leve>
      </div>
      <div className="pontos__cartao regras__destinos">
        <Destino
          id="o-que-zera"
          titulo="O que zera"
          itens={[
            ['Limites do dia', <>Voltam a zero à <span className="inteiro">meia-noite</span> ({fuso}).</>],
            ['Placar da semana', `Zera ${dia} às ${hora} (${fuso}). Começa do zero para todo mundo.`],
          ]}
        />
        <Destino
          id="o-que-fica"
          titulo="O que fica"
          itens={[
            ['Saldo da carteira', 'Não zera. Resgatar um prêmio tira do saldo e não mexe no placar.'],
            ['Placar geral', 'O ranking de sempre: soma tudo desde que você entrou.'],
          ]}
        />
      </div>
    </PaginaLista>
  );
}

// Como pontuar (v3): quanto vale cada ação em adesivos, com a regra ao lado e o teto do dia de cada lado do jogo (engajar e
// receber); o seu dia num anel; e, em dois cartões, o que zera e o que fica.
import Icone from '../componentes/Icone.jsx';
import { Anel, Botao, Progresso } from '../componentes/ui.jsx';
import { PaginaLista, Voltar } from '../componentes/Paginas.jsx';
import { POSTS, EU, resetSemanal, formatar, comPts, diaDoPost, plural, tabelaRegras } from '../dados.js';
import { useEstado, useNumerosConta } from '../estado.jsx';

const CORES = ['--branco', '--av-1', '--av-2', '--av-6']; // as mesmas dos adesivos do Cadastro, na mesma ordem
const ENGAJANDO = ['curtir', 'comentar']; // o resto rende para quem postou

function Ganhos({ id, titulo, acoes, hoje, max }) {
  return (
    <section className="pilha pilha--g" aria-labelledby={id}>
      <h3 className="rotulo" id={id}>
        {titulo}
      </h3>
      <ul className="pilha pilha--g cresce">
        {acoes.map((r, linha) => (
          <li key={r.nome} className="linha-limite">
            <span className="adesivo" style={{ '--cor': `var(${CORES[r.i % CORES.length]})`, rotate: linha % 2 ? '11deg' : undefined }}>
              <b>+{formatar(r.pts)}</b>
              <span>{r.pts === 1 ? 'pt' : 'pts'}</span>
            </span>
            <span className="pilha pilha--junta">
              <span className="subtitulo">{r.nome}</span>
              <span className="legenda">{r.limite}</span>
            </span>
          </li>
        ))}
      </ul>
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

function Destino({ id, titulo, icone, classe, itens }) {
  return (
    <section className={`card pilha destino ${classe}`} aria-labelledby={id}>
      <h2 className="linha" id={id}>
        <Icone nome={icone} classe="ic--g" />
        <span>{titulo}</span>
      </h2>
      <ul className="par">
        {itens.map(([nome, texto]) => (
          <li key={nome}>
            <h3 className="subtitulo">{nome}</h3>
            <p>{texto}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ComoPontuar() {
  const { limites } = useNumerosConta();
  // quantos posts de hoje (dos outros) já têm a curtida e o comentário da pessoa: saiu do alto do Feed
  const { curtidos, comentados } = useEstado();
  const deHoje = POSTS.filter((x) => x.autor !== 'eu' && x.autor !== EU.usuario && diaDoPost(x.quando, x.hora).hoje);
  const engajados = deHoje.filter((x) => curtidos.has(x.id) && comentados.has(x.id)).length;
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const { dia, hora, fuso } = resetSemanal();
  const acoes = tabelaRegras().map((r, i) => ({ ...r, i }));
  return (
    <PaginaLista
      classe="como-pontuar"
      voltar={<Voltar para="/carteira">Voltar à Carteira</Voltar>}
      titulo="Como pontuar"
      apoio="O que rende pontos, quanto e até quando. Os números valem igual para todo mundo."
      rotuloLateral="Seu dia"
      lateral={
        <section className="card pilha pilha--g centro" aria-labelledby="seu-dia">
          <h2 className="rotulo" id="seu-dia">
            Seu dia hoje
          </h2>
          <Anel tamanho="g" valor={ptsHoje} max={ptsMax || ptsHoje} rotulo={ptsMax ? `Hoje: +${formatar(ptsHoje)} de +${comPts(ptsMax)}` : `Hoje: +${comPts(ptsHoje)}`}>
            <span className="anel__numero">+{formatar(ptsHoje)}</span>
            {' '}
            <span className="anel__legenda">{ptsMax ? `de ${formatar(ptsMax)} possíveis` : 'hoje'}</span>
          </Anel>
          {deHoje.length > 0 && (
            <p className="legenda centro">
              Você curtiu e comentou em {formatar(engajados)} de {plural(deHoje.length, 'post', 'posts')} de hoje.
            </p>
          )}
          <div className="pilha pilha--p centro">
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
        <div className="par">
          <Ganhos id="ganhos-engajando" titulo="Quando você engaja" acoes={acoes.filter((r) => ENGAJANDO.includes(r.acao))} hoje={limites.engajador} max={limites.engajadorMax} />
          <Ganhos id="ganhos-recebendo" titulo="Quando seu post rende" acoes={acoes.filter((r) => !ENGAJANDO.includes(r.acao))} hoje={limites.criador} max={limites.criadorMax} />
        </div>
      </section>
      <div className="par">
        <Destino
          id="o-que-zera"
          titulo="O que zera"
          icone="lua"
          classe="destino--zera"
          itens={[
            ['Limites do dia', <>Voltam a zero à <span className="inteiro">meia-noite</span> ({fuso}).</>],
            ['Placar da semana', `Zera ${dia} às ${hora} (${fuso}). Começa do zero para todo mundo.`],
            ['Post Destaque', 'O post da semana com mais curtidas e comentários de outras pessoas fica no alto do Feed, com a estrela.'],
          ]}
        />
        <Destino
          id="o-que-fica"
          titulo="O que fica"
          icone="check"
          classe="destino--fica"
          itens={[
            ['Saldo da carteira', 'Não zera. Resgatar um prêmio tira do saldo e não mexe no placar.'],
            ['Top geral', 'O ranking de sempre: soma tudo desde que você entrou.'],
          ]}
        />
      </div>
    </PaginaLista>
  );
}

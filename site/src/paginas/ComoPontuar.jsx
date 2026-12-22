// Como pontuar (v3): quanto vale cada ação em adesivos, o seu dia num anel e a trilha do que zera e do que fica.
import Icone from '../componentes/Icone.jsx';
import { Adesivos, Anel, Botao } from '../componentes/ui.jsx';
import { PaginaLista, Voltar } from '../componentes/Paginas.jsx';
import { fraseTetos, resetSemanal, formatar, comPts } from '../dados.js';
import { useNumerosConta } from '../estado.jsx';

export default function ComoPontuar() {
  const { limites } = useNumerosConta();
  const ptsHoje = limites.engajador + limites.criador;
  const ptsMax = limites.engajadorMax && limites.criadorMax ? limites.engajadorMax + limites.criadorMax : 0;
  const { dia, hora, fuso } = resetSemanal();
  const trilha = [
    { nome: 'Limites do dia', fica: false, texto: `Zeram à meia-noite (${fuso}). ${fraseTetos()}` },
    { nome: 'Placar da semana', fica: false, texto: `Zera ${dia} às ${hora} (${fuso}). Começa do zero para todo mundo.` },
    { nome: 'Saldo da carteira', fica: true, texto: 'Não zera. Resgatar um prêmio tira do saldo e não mexe no placar.' },
    { nome: 'Top geral', fica: true, texto: 'O ranking de sempre: soma tudo desde que você entrou.' },
  ];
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
          <Botao tipo="primario" para="/feed">
            Ganhar pontos no feed
          </Botao>
          <Botao tipo="texto" para="/carteira">
            Ver o extrato
          </Botao>
        </section>
      }
    >
      <section className="card pilha pilha--g" aria-labelledby="quanto-vale">
        <h2 className="subtitulo" id="quanto-vale">
          Quanto vale cada ação
        </h2>
        <Adesivos classe="adesivos--g" />
        <p className="legenda">{fraseTetos()}</p>
      </section>
      <section className="card pilha pilha--g" aria-labelledby="zera-fica">
        <h2 className="subtitulo" id="zera-fica">
          O que zera e o que fica
        </h2>
        <ol className="trilha-pontos">
          {trilha.map((t) => (
            <li key={t.nome} className={`trilha-pontos__passo ${t.fica ? 'trilha-pontos__passo--fica' : ''}`.trim()}>
              <span className="linha linha--p">
                <span className="pessoa__nome">{t.nome}</span>
                <span className={`selo ${t.fica ? 'selo--pts' : 'selo--info'}`}>
                  <Icone nome={t.fica ? 'check' : 'lua'} classe="ic--p" />
                  {t.fica ? 'fica' : 'zera'}
                </span>
              </span>
              <span className="legenda">{t.texto}</span>
            </li>
          ))}
        </ol>
      </section>
    </PaginaLista>
  );
}

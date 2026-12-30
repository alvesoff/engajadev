// O que Carteira, Prêmios e Como pontuar têm em comum: o alto da tela, o número de pontos, o cartão que diz por que não há lista e o link leve.
import { tabelaRegras } from '../contas-do-jogo.js';
import { formatar, umOuVarios } from '../dados.js';
import { Botao } from './ui.jsx';
import '../estilos/tela-grande.css';
import '../estilos/pontos.css';

// Número de pontos: todos terminam na mesma beirada da direita. sinal = "+" ou "−"; sem = o número sem a unidade, que continua ocupando o lugar dela.
// --l = letras do número, para o comprido diminuir em vez de sair da tela.
export function Pts({ valor, sinal = '', tamanho = '', sem = false }) {
  const numero = valor === null ? '—' : `${sinal}${formatar(valor)}`;
  return (
    <span className={`pontos__pts ${tamanho && `pontos__pts--${tamanho}`}`.trim()} style={{ '--l': numero.length }}>
      <b>{numero}</b> <small>{sem ? '' : umOuVarios(valor, 'pt', 'pts')}</small>
    </span>
  );
}

// voltar = o link de cima; saldo = o número grande à direita (null enquanto a conta não chega; sem ele, só o título e o apoio)
export function AltoDePontos({ voltar, titulo, apoio, saldo }) {
  return (
    <header className="pontos__alto">
      {voltar}
      <h1 className="tela-grande__titulo" id="titulo-da-tela" tabIndex={-1}>
        {titulo}
      </h1>
      {apoio && <p className="pontos__apoio">{apoio}</p>}
      {saldo !== undefined && (
        <p className="pontos__saldo">
          <span>Seu saldo</span> <Pts valor={saldo} tamanho="g" />
        </p>
      )}
    </header>
  );
}

// Por que não há lista: catálogo fechado, filtro sem resultado, nenhum resgate. so = na largura toda da página (os botões vão para a direita).
export function AvisoDePontos({ titulo, texto, nivel: Titulo = 'h2', so = true, children }) {
  return (
    <section className={`pontos__cartao ${so ? 'pontos__cartao--so' : ''}`.trim()}>
      <Titulo className="pontos__frase">{titulo}</Titulo>
      <p>{texto}</p>
      <div className="pontos__botoes">{children}</div>
    </section>
  );
}

// Quanto vale cada ação, com os valores das regras: nos Prêmios sem catálogo, a parte ao lado do aviso a partir de 1168.
// Na Carteira não: a tabela saiu de lá de propósito, porque Como pontuar já diz.
// Abaixo disso ela não existe, nem para o leitor de tela: a tela Como pontuar diz o mesmo.
export function Valores() {
  return (
    <section className="pontos__valores" aria-labelledby="valores">
      <h2 id="valores">Quanto vale cada ação</h2>
      <ul>
        {tabelaRegras().map((r) => (
          <li key={r.acao}>
            {r.nome} <Pts valor={r.pts} sinal="+" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export const Leve = (props) => <Botao tipo="texto" classe="pontos__leve" {...props} />;

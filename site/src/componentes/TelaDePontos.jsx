// O que Carteira, Prêmios e Como pontuar têm em comum: o alto da tela, o número de pontos, o cartão que diz por que não há lista e o link leve.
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

export const Leve = (props) => <Botao tipo="texto" classe="pontos__leve" {...props} />;

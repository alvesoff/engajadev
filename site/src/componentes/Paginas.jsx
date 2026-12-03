// Modelos de página: TODA tela usa um destes quatro arranjos (medidas na /padrao, seção "Modelos de página").
// a) PaginaEntrada  · Login e Cadastro: painel azul com a marca + cartão do formulário.
// b) PaginaLista    · Feed, Placar, Prêmios, Carteira: cabeçalho + conteúdo principal + coluna lateral de cards.
// c) PaginaPassos   · Postar link (e Cadastro 2 e 3, dentro da PaginaEntrada): título + passos + formulário + prévia ao lado.
// d) PaginaConteudo · Detalhe do post, Perfil, Notificações, Admin, /padrao, página não encontrada:
//                     "Voltar" (quando há para onde voltar) + um objeto só.
// Grade fixa: largura máxima 1312 px; margens 16 / 32 / 64 px (celular / a partir de 768 / a partir de 1280);
// 24 px entre blocos no celular e 32 px a partir de 768; coluna lateral de 360 px a partir de 1080;
// entre cards de uma mesma coluna, 24 px. No celular a coluna lateral vem SEMPRE depois do conteúdo principal.
import { useNavigate } from 'react-router-dom';
import Entrada from './Entrada.jsx';
import { Botao, CabecalhoPagina } from './ui.jsx';

export const PaginaEntrada = Entrada;

// "Voltar": sempre botão de texto sem sublinhado, sempre no canto de cima à esquerda, acima do título.
// Com "para", é um link para aquela tela; sem, volta à tela anterior (ou ao feed, se abriu direto).
export function Voltar({ para, children = 'Voltar' }) {
  const navegar = useNavigate();
  if (para) {
    return (
      <Botao tipo="texto" icone="esquerda" classe="btn--texto-sem-linha modelo__voltar" para={para}>
        {children}
      </Botao>
    );
  }
  const ir = () => (window.history.length > 1 ? navegar(-1) : navegar('/feed'));
  return (
    <Botao tipo="texto" icone="esquerda" classe="btn--texto-sem-linha modelo__voltar" onClick={ir}>
      {children}
    </Botao>
  );
}

// Principal + lateral (360 px). Sem lateral, o principal ocupa a largura toda.
// lado="esquerda" só onde a tela aprovada no Penpot pede (Perfil e Prêmios); no celular a lateral vem sempre depois.
function Grade({ lateral, rotuloLateral, lado = 'direita', aoVivo = false, children }) {
  const principal = (
    <div className="modelo__principal" aria-live={aoVivo ? 'polite' : undefined}>
      {children}
    </div>
  );
  if (!lateral) return principal;
  return (
    <div className={`modelo__grade ${lado === 'esquerda' ? 'modelo__grade--esquerda' : ''}`.trim()}>
      {principal}
      <aside className="modelo__lateral" aria-label={rotuloLateral}>
        {lateral}
      </aside>
    </div>
  );
}

function Cabeca({ rotulo, titulo, apoio, acoes }) {
  if (!titulo) return null;
  return <CabecalhoPagina rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} />;
}

// b) Lista com coluna lateral. "topo" = faixa que fica antes do contêiner (a faixa azul do Feed traz o próprio título).
// "barra" = filtros e ações logo abaixo do título, na largura toda.
export function PaginaLista({ topo, rotulo, titulo, apoio, acoes, antes, barra, lateral, rotuloLateral, lado, aoVivo, depois, children }) {
  return (
    <>
      {topo}
      <div className="conteiner pagina modelo modelo--lista">
        <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} />
        {antes}
        {barra}
        <Grade lateral={lateral} rotuloLateral={rotuloLateral} lado={lado} aoVivo={aoVivo}>
          {children}
        </Grade>
      </div>
      {depois}
    </>
  );
}

// c) Formulário em passos: cabeçalho e passos na mesma linha; formulário e prévia lado a lado (metade cada).
// Sem "passos" (tela de concluído), o cabeçalho fica sozinho.
export function PaginaPassos({ rotulo, titulo, apoio, passos, previa, antes, children }) {
  return (
    <div className="conteiner pagina modelo modelo--passos">
      <div className="modelo-passos__cabeca">
        <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} />
        {passos}
      </div>
      {antes}
      <div className="modelo-passos__grade">
        {children}
        <div className="modelo-passos__previa">{previa}</div>
      </div>
    </div>
  );
}

// d) Conteúdo único: "Voltar" + um objeto. estreita = coluna central de 720 px (Notificações, página não encontrada).
export function PaginaConteudo({ voltar, rotulo, titulo, apoio, acoes, antes, lateral, rotuloLateral, lado, estreita = false, depois, children }) {
  return (
    <>
      <div className={`conteiner pagina modelo modelo--conteudo ${estreita ? 'modelo--estreita' : ''}`.trim()}>
        {voltar}
        <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} />
        {antes}
        <Grade lateral={lateral} rotuloLateral={rotuloLateral} lado={lado}>
          {children}
        </Grade>
      </div>
      {depois}
    </>
  );
}

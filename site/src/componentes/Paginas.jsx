// Modelos de página: TODA tela usa um destes arranjos (medidas na /padrao, seção "Modelos de página"); o Feed tem o seu, em dois painéis (Feed.jsx).
// a) PaginaEntrada  · Login e Cadastro: formulário centrado na página branca + vitrine azul da marca (1080+).
// b) PaginaLista    · Placar, Prêmios, Carteira: cabeçalho + conteúdo principal + coluna lateral de cards.
// c) PaginaPassos   · Postar link: Voltar + título; formulário (barra de passos no topo) + prévia ao lado.
// d) PaginaConteudo · Detalhe do post, Perfil, Notificações, Admin, /padrao, Termos, Privacidade, página não encontrada:
//                     "Voltar" (quando há para onde voltar) + um objeto só.
// Grade fixa: largura máxima 1312 px; margens 16 / 32 / 64 px (celular / a partir de 768 / a partir de 1280);
// 24 px entre blocos no celular e 32 px a partir de 768; coluna lateral de 360 px a partir de 1080;
// entre cards de uma mesma coluna, 24 px. No celular a coluna lateral vem SEMPRE depois do conteúdo principal.
// coluna = a tela na coluna central do Feed (Coluna.jsx): um bloco embaixo do outro, com a lateral depois do principal.
import { useNavigate } from 'react-router-dom';
import Entrada from './Entrada.jsx';
import Icone from './Icone.jsx';
import { Coluna } from './Coluna.jsx';
import { Botao, CabecalhoPagina } from './ui.jsx';
import { EU } from '../dados.js';
import { API } from '../fonte.js';

export const PaginaEntrada = Entrada;

// "Voltar": sempre botão de texto sem sublinhado, sempre no canto de cima à esquerda, acima do título.
// Com "para", é um link para aquela tela; sem, volta à tela anterior (se abriu direto, ao feed; sem conta, ao Entrar).
export function Voltar({ para, classe = '', children = 'Voltar' }) {
  const navegar = useNavigate();
  if (para) {
    return (
      <Botao tipo="texto" icone="esquerda" classe={`btn--texto-sem-linha modelo__voltar ${classe}`.trim()} para={para}>
        {children}
      </Botao>
    );
  }
  const ir = () => (window.history.length > 1 ? navegar(-1) : navegar(API && !EU.usuario ? '/entrar' : '/feed'));
  return (
    <Botao tipo="texto" icone="esquerda" classe={`btn--texto-sem-linha modelo__voltar ${classe}`.trim()} onClick={ir}>
      {children}
    </Botao>
  );
}

// Principal + lateral (360 px). Sem lateral, o principal ocupa a largura toda.
// A coluna lateral fica SEMPRE à direita (inclusive Prêmios e Perfil); no celular vem sempre depois.
function Grade({ lateral, rotuloLateral, aoVivo = false, children }) {
  const principal = (
    <div className="modelo__principal" aria-live={aoVivo ? 'polite' : undefined}>
      {children}
    </div>
  );
  if (!lateral) return principal;
  return (
    <div className="modelo__grade">
      {principal}
      <aside className="modelo__lateral" aria-label={rotuloLateral}>
        {lateral}
      </aside>
    </div>
  );
}

// A largura da tela: a coluna central ou, sem ela, a tela toda com as margens do contêiner.
function Caixa({ coluna, classe, children }) {
  const nome = `pagina ${classe}`.replace(/\s+/g, ' ').trim();
  return coluna ? <Coluna classe={nome}>{children}</Coluna> : <div className={`conteiner ${nome}`}>{children}</div>;
}

function Cabeca({ rotulo, titulo, apoio, acoes, idTitulo }) {
  if (!titulo) return null;
  return <CabecalhoPagina rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} idTitulo={idTitulo} />;
}

// b) Lista com coluna lateral. "topo" = faixa que fica antes do contêiner (a faixa azul do Feed traz o próprio título).
// "barra" = filtros e ações logo abaixo do título, na largura toda.
export function PaginaLista({ classe = '', coluna = false, topo, voltar, rotulo, titulo, apoio, acoes, antes, barra, lateral, rotuloLateral, aoVivo, depois, children }) {
  return (
    <>
      {topo}
      <Caixa coluna={coluna} classe={`modelo ${coluna ? '' : 'modelo--lista'} ${classe}`}>
        {voltar}
        <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} />
        {antes}
        {barra}
        <Grade lateral={lateral} rotuloLateral={rotuloLateral} aoVivo={aoVivo}>
          {children}
        </Grade>
      </Caixa>
      {depois}
    </>
  );
}

// Barra de passos: SEMPRE no topo do bloco do formulário, igual em todas as telas de passos (Postar link e Cadastro).
// Abaixo de 480 px: só o passo atual mostra o nome, com "Passo N de T"; os outros ficam só com o número
// (o nome continua para leitor de tela). A partir de 480 px, a barra completa.
// compacta = sempre "Passo N de T" (Cadastro: o card tem 456 px e três nomes não cabem sem quebrar).
export function BarraPassos({ passos, atual, rotulo = 'Passos', compacta = false }) {
  return (
    <ol className={`passos ${compacta ? 'passos--compacta' : ''}`.trim()} aria-label={rotulo}>
      {passos.map((p, i) => (
        <li key={p} className={`passos__item ${i < atual ? 'passos__item--feito' : ''} ${i === atual ? 'passos__item--atual' : ''}`} aria-current={i === atual ? 'step' : undefined}>
          <span className="passos__numero" aria-hidden="true">
            {i < atual ? <Icone nome="check" classe="ic--p" /> : i + 1}
          </span>
          <span className="passos__texto">
            {i === atual && (
              <span className="passos__contagem" aria-hidden="true">
                Passo {i + 1} de {passos.length}
              </span>
            )}
            <span className="passos__nome">{p}</span>
          </span>
          {i < atual && <span className="sr-only">(feito)</span>}
        </li>
      ))}
    </ol>
  );
}

// c) Formulário em passos: "Voltar" (a única saída do fluxo) + título; embaixo, o bloco do formulário
// (com a barra de passos no topo) e a prévia lado a lado, metade cada. Sem "passos" (tela de concluído), o bloco fica sem barra.
export function PaginaPassos({ coluna = false, voltar, rotulo, titulo, apoio, passos, rotuloFormulario, previa, antes, idTitulo, children }) {
  return (
    <Caixa coluna={coluna} classe="modelo modelo--passos">
      {voltar}
      <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} idTitulo={idTitulo} />
      {antes}
      <div className="modelo-passos__grade">
        <section className="card modelo-passos__formulario" aria-label={rotuloFormulario}>
          {passos}
          {children}
        </section>
        <div className="modelo-passos__previa">{previa}</div>
      </div>
    </Caixa>
  );
}

// d) Conteúdo único: "Voltar" + um objeto. estreita = coluna central de 720 px (Minha conta). classe = arranjo próprio da tela (Termos e Privacidade: índice e papel, mais largos no computador).
export function PaginaConteudo({ classe = '', coluna = false, voltar, rotulo, titulo, apoio, acoes, antes, lateral, rotuloLateral, estreita = false, depois, idTitulo, children }) {
  return (
    <>
      <Caixa coluna={coluna} classe={`modelo modelo--conteudo ${estreita ? 'modelo--estreita' : ''} ${classe}`}>
        {voltar}
        <Cabeca rotulo={rotulo} titulo={titulo} apoio={apoio} acoes={acoes} idTitulo={idTitulo} />
        {antes}
        <Grade lateral={lateral} rotuloLateral={rotuloLateral}>
          {children}
        </Grade>
      </Caixa>
      {depois}
    </>
  );
}

// Índice das seções de uma página longa ([id, nome]): só no computador, onde fica preso ao lado do texto (Minha conta, Termos e
// Privacidade). replace: ir a uma seção não entra no histórico, e o Voltar continua saindo da tela.
export function IndicePagina({ rotulo, secoes }) {
  const ir = (e) => {
    e.preventDefault();
    window.location.replace(e.currentTarget.href);
  };
  return (
    <nav className="card indice-pagina oculto-ate-desktop" aria-label={rotulo}>
      <ul>
        {secoes.map(([id, nome]) => (
          <li key={id}>
            <a href={`#${id}`} onClick={ir}>
              {nome}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

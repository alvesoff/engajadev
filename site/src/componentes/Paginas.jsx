// O que a primeira carga leva dos modelos de página: o das telas de entrada (PaginaEntrada, descrito em ModelosDePagina.jsx) e o "Voltar".
// Os outros modelos ficam em ModelosDePagina.jsx, que só as telas de dentro pedem.
import { useNavigate } from 'react-router-dom';
import Entrada from './Entrada.jsx';
import { Botao } from './ui.jsx';
import { EU } from '../dados.js';
import { API } from '../fonte.js';

export const PaginaEntrada = Entrada;

// "Voltar": sempre botão de texto sem seta nem sublinhado, sempre no canto de cima à esquerda, acima do título.
// Com "para", é um link para aquela tela; sem, volta à tela anterior (se abriu direto, ao feed; sem conta, ao Entrar).
export function Voltar({ para, classe = '', children = 'Voltar' }) {
  const navegar = useNavigate();
  if (para) {
    return (
      <Botao tipo="texto" classe={`btn--texto-sem-linha modelo__voltar ${classe}`.trim()} para={para}>
        {children}
      </Botao>
    );
  }
  const ir = () => (window.history.length > 1 ? navegar(-1) : navegar(API && !EU.usuario ? '/entrar' : '/feed'));
  return (
    <Botao tipo="texto" classe={`btn--texto-sem-linha modelo__voltar ${classe}`.trim()} onClick={ir}>
      {children}
    </Botao>
  );
}

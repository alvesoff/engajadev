// O cabeçalho das telas de quem está sem conta: a mesma faixa do Feed, com o nome à esquerda e uma ação no lugar do coração.
import { Marca } from './ui.jsx';

export function TopoPublico({ children }) {
  return (
    <header className="topo topo--publico">
      <div className="topo__barra">
        <Marca icone={false} rotulo="EngajaDev, página inicial" />
        {children}
      </div>
    </header>
  );
}

import { Botao, Vazio } from '../componentes/ui.jsx';
import { PaginaConteudo } from '../componentes/Paginas.jsx';

export default function NaoEncontrada() {
  return (
    <PaginaConteudo estreita>
<Vazio nivel={1} icone="busca" titulo="Essa página não existe" texto="Confira o endereço ou volte para o feed." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
</PaginaConteudo>
  );
}

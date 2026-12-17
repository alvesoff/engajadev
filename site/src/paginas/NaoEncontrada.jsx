import { Botao } from '../componentes/ui.jsx';
import { PaginaConteudo } from '../componentes/Paginas.jsx';

// Como as outras telas: título da tela à esquerda, o texto embaixo e o botão depois; sem card em volta.
export default function NaoEncontrada() {
  return (
    <PaginaConteudo estreita titulo="Essa página não existe" apoio="Confira o endereço ou volte para o feed.">
      <Botao tipo="primario" para="/feed">Ir para o feed</Botao>
    </PaginaConteudo>
  );
}

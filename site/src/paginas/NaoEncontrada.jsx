import { Botao, Vazio } from '../componentes/ui.jsx';

export default function NaoEncontrada() {
  return (
    <div className="conteiner pagina">
      <h1 className="sr-only">Página não encontrada</h1>
      <Vazio icone="busca" titulo="Essa página não existe" texto="Confira o endereço ou volte para o feed." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
    </div>
  );
}

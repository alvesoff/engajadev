import { Botao, Vazio } from '../componentes/ui.jsx';
import { PaginaConteudo, PaginaEntrada, Voltar } from '../componentes/Paginas.jsx';

// semConta (modo api, sem sessão): no arranjo das telas de entrada, com o caminho para entrar. "Voltar" só quando há tela anterior.
export default function NaoEncontrada({ semConta = false }) {
  if (semConta) {
    return (
      <PaginaEntrada>
        <div className="form-entrada">
          <div className="pilha pilha--p">
            <h1 className="titulo">Essa página não existe</h1>
            <p className="apoio">Confira o endereço ou entre na sua conta para ver o feed.</p>
          </div>
          <Botao tipo="primario" bloco para="/entrar">
            Entrar
          </Botao>
          {window.history.length > 1 && <Voltar />}
        </div>
      </PaginaEntrada>
    );
  }
  return (
    <PaginaConteudo estreita>
      <Vazio nivel={1} icone="busca" titulo="Essa página não existe" texto="Confira o endereço ou volte para o feed." acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
    </PaginaConteudo>
  );
}

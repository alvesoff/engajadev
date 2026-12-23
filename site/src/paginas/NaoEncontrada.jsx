import { useLocation } from 'react-router-dom';
import Atalhos, { ATALHOS } from '../componentes/Atalhos.jsx';
import { Botao } from '../componentes/ui.jsx';
import { PaginaConteudo, PaginaEntrada, Voltar } from '../componentes/Paginas.jsx';

// semConta (modo api, sem sessão): no arranjo das telas de entrada, com o caminho para entrar. "Voltar" só quando há tela anterior.
export default function NaoEncontrada({ semConta = false }) {
  const { pathname } = useLocation();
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
    <PaginaConteudo
      titulo="Essa página não existe"
      apoio={<>Você abriu <b>{pathname}</b>. Pode ser um link antigo ou uma letra trocada.</>}
      acoes={
        <>
          <Botao tipo="secundario" icone="placar" para="/placar">Ver placar</Botao>
          <Botao tipo="primario" para="/feed">Ir para o feed</Botao>
        </>
      }
    >
      <Atalhos rotulo="Talvez você procurasse" itens={ATALHOS} />
    </PaginaConteudo>
  );
}

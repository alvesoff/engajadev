// Rede de segurança das telas logadas: se uma tela quebrar ao desenhar, a pessoa vê o aviso com "Voltar" em vez de
// uma página em branco. Recebe o endereço em `chave`: ao mudar, o erro some e a tela nova tenta de novo (sem remontar
// o que já funciona: abrir a gaveta do feed também muda o endereço).
import { Component } from 'react';
import { Botao, Erro } from './ui.jsx';
import { Voltar } from './Paginas.jsx';

// Falha ao baixar o arquivo de uma tela (site atualizado no meio da visita, rede que caiu). O React.lazy guarda a recusa:
// desenhar de novo não baixa outra vez. Por isso, nesse caso, "Tentar de novo" recarrega a página (ato da pessoa, sem laço).
const FALHA_DE_CARGA = /imported module|module script|preload|chunk/i;

export default class Fronteira extends Component {
  state = { quebrou: false, carga: false };

  static getDerivedStateFromError(erro) {
    return { quebrou: true, carga: FALHA_DE_CARGA.test(String(erro?.message)) };
  }

  componentDidUpdate(anterior) {
    if (this.state.quebrou && anterior.chave !== this.props.chave) this.setState({ quebrou: false });
  }

  componentDidCatch(erro) {
    console.error('Tela com erro:', erro);
  }

  tentar = () => (this.state.carga ? (this.props.recarregar || (() => location.reload()))() : this.setState({ quebrou: false }));

  render() {
    if (!this.state.quebrou) return this.props.children;
    // geral: a rede de segurança do app todo (Entrar, Cadastro, Termos e telas fora da moldura): página própria, no padrão,
    // com a saída para o feed. Erro ao baixar o arquivo de uma tela (site atualizado no meio da visita) também cai aqui.
    if (this.props.geral) {
      return (
        <main id="conteudo" className="conteiner pagina modelo modelo--conteudo modelo--estreita" tabIndex={-1}>
          <Erro nivel={1} titulo="Não deu para abrir esta página" texto="Algo deu errado ao mostrar esta tela. Seus pontos estão salvos; tente de novo ou volte para o feed." onTentar={this.tentar} acao={<Botao tipo="primario" para="/feed">Ir para o feed</Botao>} />
        </main>
      );
    }
    return (
      <div className="conteiner pagina modelo modelo--conteudo modelo--estreita">
        <Voltar para="/feed">Voltar</Voltar>
        <Erro nivel={1} titulo="Não deu para abrir esta página" texto="Algo deu errado ao mostrar esta tela. Seus pontos estão salvos; volte e tente de novo." onTentar={this.tentar} />
      </div>
    );
  }
}

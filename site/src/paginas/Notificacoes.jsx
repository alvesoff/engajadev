// O histórico em tela própria: o destino do coração no celular. No computador o coração abre o mesmo conteúdo num painel.
import { Coluna } from '../componentes/Coluna.jsx';
import Historico from '../componentes/Historico.jsx';

export default function Notificacoes() {
  return (
    <Coluna classe="pagina historico-tela">
      <Historico naPagina />
    </Coluna>
  );
}

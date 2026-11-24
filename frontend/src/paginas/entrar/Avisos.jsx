import Icone from '../../componentes/Icone.jsx';

/** Erro geral do formulário (não ligado a um campo). Lido na hora pelo leitor de tela. */
export function AlertaErro({ children }) {
  if (!children) return null;
  return (
    <div className="ent-alerta" role="alert">
      <Icone nome="alerta" tamanho={20} />
      <p>{children}</p>
    </div>
  );
}

/** Indicador de carregamento acessível. */
export function Carregando({ children }) {
  return (
    <div className="ent-carregando" role="status">
      <span className="ent-giro" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

/** Botão de enviar com estado de carregando. */
export function BotaoEnviar({ enviando, rotulo, rotuloEnviando }) {
  return (
    <button type="submit" className="ent-botao" disabled={enviando}>
      {enviando && <span className="ent-giro ent-giro--botao" aria-hidden="true" />}
      {enviando ? rotuloEnviando : rotulo}
    </button>
  );
}

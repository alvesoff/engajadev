/**
 * Um campo do formulário: rótulo, entrada, dica e erro.
 * A entrada vem por `children(aria)`, para o campo de senha reaproveitar o mesmo invólucro.
 */
export function Campo({ nome, rotulo, erro, dica, children }) {
  const idErro = `${nome}-erro`;
  const idDica = `${nome}-dica`;
  const descritoPor = [erro && idErro, dica && idDica].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`ent-campo${erro ? ' ent-campo--erro' : ''}`}>
      <label htmlFor={nome}>{rotulo}</label>
      {children({ id: nome, name: nome, 'aria-invalid': erro ? 'true' : undefined, 'aria-describedby': descritoPor })}
      {erro && (
        <p className="ent-campo-erro" id={idErro}>
          {erro}
        </p>
      )}
      {dica && (
        <p className="ent-campo-dica" id={idDica}>
          {dica}
        </p>
      )}
    </div>
  );
}

/** Campo de texto simples (nome, @usuário, e-mail). */
export function CampoTexto({ nome, rotulo, erro, dica, ...props }) {
  return (
    <Campo nome={nome} rotulo={rotulo} erro={erro} dica={dica}>
      {(aria) => <input className="ent-entrada" required {...aria} {...props} />}
    </Campo>
  );
}

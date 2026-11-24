const OPCOES = [
  { modo: 'entrar', rotulo: 'Entrar' },
  { modo: 'cadastro', rotulo: 'Criar conta' },
];

/** Alterna entre entrar e criar conta. Botões comuns: funcionam com Tab, Enter e espaço. */
export default function EscolhaModo({ modo, aoTrocar }) {
  return (
    <div className="ent-modos" role="group" aria-label="Escolha entre entrar ou criar conta">
      {OPCOES.map((o) => (
        <button
          key={o.modo}
          type="button"
          className="ent-modo"
          aria-pressed={modo === o.modo}
          onClick={() => modo !== o.modo && aoTrocar(o.modo)}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

// O que só as telas de senha e de confirmar e-mail usam: como um link do e-mail terminou.
// Fica fora de Entrada.jsx para não pesar na primeira carga do site.
import { useEffect, useRef } from 'react';
import Icone from './Icone.jsx';
import '../estilos/entrada-por-email.css';

const CORES_RESULTADO = {
  ok: { color: 'var(--sucesso)', '--mancha': 'var(--sucesso-fundo)' },
  aviso: { color: 'var(--aviso)', '--mancha': 'var(--aviso-fundo)' },
};

// Como um link do e-mail terminou: deu certo (ok), venceu (aviso) ou veio incompleto. Um título, uma frase e uma ação só.
// O foco vai para o título, para o leitor de tela contar o que mudou.
export function ResultadoEntrada({ tipo = '', icone, titulo, acao, nivel = 1, children }) {
  const Titulo = `h${nivel}`; // na /padrao, um nível abaixo e sem levar o foco
  const ref = useRef(null);
  useEffect(() => {
    if (nivel === 1) ref.current?.focus();
  }, [nivel]);
  return (
    <section className="form-entrada resultado" aria-labelledby="titulo-resultado">
      <span className="estado__icone">
        <span className="estado__icone--mancha" style={CORES_RESULTADO[tipo]}>
          <Icone nome={icone} classe="ic--g" />
        </span>
      </span>
      <div className="pilha pilha--p">
        <Titulo className="titulo" id="titulo-resultado" tabIndex={-1} ref={ref}>
          {titulo}
        </Titulo>
        <p className="apoio" role={tipo === 'ok' ? 'status' : 'alert'}>
          {children}
        </p>
      </div>
      <div style={{ marginTop: 'var(--e-2)' }}>{acao}</div>
    </section>
  );
}

import { useState } from 'react';
import { Campo } from './Campo.jsx';

/** Campo de senha com botão de mostrar/ocultar e aviso de Caps Lock. */
export default function CampoSenha({ nome = 'senha', rotulo = 'Senha', erro, dica, ...props }) {
  const [visivel, setVisivel] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const conferirCaps = (e) => setCapsLock(Boolean(e.getModifierState?.('CapsLock')));
  const dicas = [dica, capsLock && 'Caps Lock está ativado.'].filter(Boolean).join(' ') || undefined;

  return (
    <Campo nome={nome} rotulo={rotulo} erro={erro} dica={dicas}>
      {(aria) => (
        <div className="ent-senha">
          <input
            className="ent-entrada"
            type={visivel ? 'text' : 'password'}
            required
            onKeyUp={conferirCaps}
            onKeyDown={conferirCaps}
            {...aria}
            {...props}
          />
          <button
            type="button"
            className="ent-ver-senha"
            aria-controls={nome}
            aria-pressed={visivel}
            aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setVisivel((v) => !v)}
          >
            {visivel ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
      )}
    </Campo>
  );
}

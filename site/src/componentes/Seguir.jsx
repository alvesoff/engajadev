// Botão de seguir alguém: no perfil da pessoa (grande) e em cada linha de Seguidores e Seguindo.
// Não aparece para você nem enquanto não se sabe se você segue a pessoa. A largura é a do texto maior nos dois estados: nada pula.
import Icone from './Icone.jsx';
import { Botao } from './ui.jsx';
import { useSeguir } from '../seguir.js';
import '../estilos/seguir.css';

export default function BotaoSeguir({ pessoa, grande = false, redondo = false }) {
  const { seguir, enviando } = useSeguir();
  const sigo = pessoa.sigo;
  if (typeof sigo !== 'boolean') return null;
  return (
    <Botao
      tipo={grande && !sigo ? 'primario' : 'secundario'}
      classe={`btn--seguir ${grande ? 'btn--seguir-g' : ''} ${sigo ? 'btn--seguindo' : ''} ${redondo ? 'btn--seguir-r' : ''}`}
      aria-pressed={sigo}
      aria-busy={enviando.has(pessoa.usuario) || undefined}
      onClick={() => seguir(pessoa.usuario)}
    >
      {redondo && <Icone nome={sigo ? 'seguindo' : 'seguir'} />}
      {redondo ? <span className="sr-only">{sigo ? 'Seguindo' : 'Seguir'}</span> : sigo ? 'Seguindo' : 'Seguir'} <span className="sr-only">{pessoa.nome}</span>
    </Botao>
  );
}

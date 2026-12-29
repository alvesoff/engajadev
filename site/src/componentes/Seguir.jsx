// Botão de seguir alguém: no perfil da pessoa (grande) e em cada linha de Seguidores e Seguindo.
// O texto já diz o estado (Seguir ou Seguindo), então não leva aria-pressed: o leitor de tela diria duas vezes.
// Não aparece para você nem enquanto não se sabe se você segue a pessoa. A largura é a do texto maior nos dois estados: nada pula.
import { Botao } from './ui.jsx';
import { useSeguir } from '../seguir.js';
import { segundoToque } from '../clique-duplo.js';
import '../estilos/seguir.css';

export default function BotaoSeguir({ pessoa, grande = false }) {
  const { seguir, enviando } = useSeguir();
  const sigo = pessoa.sigo;
  if (typeof sigo !== 'boolean') return null;
  return (
    <Botao
      tipo={grande && !sigo ? 'primario' : 'secundario'}
      classe={`btn--seguir ${grande ? 'btn--seguir-g' : ''} ${sigo ? 'btn--seguindo' : ''}`}
      aria-busy={enviando.has(pessoa.usuario) || undefined}
      onClick={(e) => !segundoToque(e) && seguir(pessoa.usuario)}
    >
      {sigo ? 'Seguindo' : 'Seguir'} <span className="sr-only">{pessoa.nome}</span>
    </Botao>
  );
}

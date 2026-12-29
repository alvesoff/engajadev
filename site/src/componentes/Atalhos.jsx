// Lista de telas para seguir caminho (página e perfil não encontrados, notificações sem nada): ícone, nome, uma linha e a seta.
import { useId } from 'react';
import { Link } from 'react-router-dom';
import Icone from './Icone.jsx';
import './icones-das-telas.js';

export const ATALHOS = [
  { para: '/feed', icone: 'feed', nome: 'Feed', legenda: 'Os posts da comunidade para curtir e comentar' },
  { para: '/placar', icone: 'placar', nome: 'Placar', legenda: 'Quem mais pontuou na semana' },
  { para: '/premios', icone: 'premio', nome: 'Prêmios', legenda: 'O que dá para trocar pelos seus pontos' },
  { para: '/carteira', icone: 'carteira', nome: 'Carteira', legenda: 'Seu saldo e de onde veio cada ponto' },
];

// solta: dentro de outra peça (o Vazio), sem cartão próprio e numa coluna só
export default function Atalhos({ rotulo, itens = ATALHOS, solta = false }) {
  const id = useId();
  return (
    <nav className={solta ? 'pilha pilha--p' : 'card pilha'} aria-labelledby={id}>
      <h2 className={solta ? 'rotulo' : 'subtitulo'} id={id}>
        {rotulo}
      </h2>
      <ul className={solta ? 'atalhos lista-notif' : 'atalhos grade-2'}>
        {itens.map((x) => (
          <li key={x.para}>
            <Link to={x.para} className="notif">
              <span className="icone-quadro">
                <Icone nome={x.icone} />
              </span>
              <span className="pilha pilha--junta cresce">
                <span className="pessoa__nome">{x.nome}</span>
                <span className="legenda">{x.legenda}</span>
              </span>
              <Icone nome="direita" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// A barra de baixo da moldura. Arquivo próprio porque a abertura do site (Abertura.jsx) mostra a mesma barra enquanto o
// servidor responde, sem baixar o resto da moldura.
import { Link, NavLink, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { EU } from '../dados.js';

// A barra de baixo, em todas as larguras: só ícones, com Postar no meio. Prêmios abre pela Carteira.
const itensBaixo = () => [
  { para: '/feed', nome: 'Feed', icone: 'app-feed' },
  { para: '/placar', nome: 'Placar', icone: 'app-placar' },
  { para: '/postar', nome: 'Postar', icone: 'app-postar', classe: 'barra-baixo__postar' },
  { para: '/carteira', nome: 'Carteira', icone: 'app-carteira', tambem: ['/premios'] },
  { para: `/u/${EU.usuario}`, nome: 'Perfil', icone: 'app-perfil' },
];

export function BarraBaixo() {
  const { pathname } = useLocation();
  return (
    <nav className="barra-baixo" id="menu" tabIndex={-1} aria-label="Menu principal">
      <ul>
        {itensBaixo().map((i) => (
          <li key={i.para}>
            {i.tambem?.some((r) => pathname.startsWith(r)) ? (
              <Link to={i.para} className={i.classe} aria-current="page">
                <Icone nome={i.icone} cheio />
                <span className="barra-baixo__nome">{i.nome}</span>
              </Link>
            ) : (
              <NavLink to={i.para} className={i.classe}>
                {({ isActive }) => (
                  <>
                    <Icone nome={i.icone} cheio={isActive} />
                    <span className="barra-baixo__nome">{i.nome}</span>
                  </>
                )}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

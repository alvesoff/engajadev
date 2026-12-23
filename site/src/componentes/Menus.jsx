// Menus da moldura: o do topo e a barra de baixo. Arquivo próprio porque a abertura do site (Abertura.jsx) mostra os mesmos
// menus enquanto o servidor responde, sem baixar o resto da moldura.
import { Link, NavLink, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { EU } from '../dados.js';

// Só ícones: o nome de cada item fica para o leitor de tela e, no computador, na dica ao passar o mouse. O item da tela atual tem o
// ícone cheio; os outros, só o contorno.
// 5 itens no menu do topo, com Postar; o perfil abre pelo avatar. No celular a barra troca Prêmios por Perfil e Prêmios abre pela Carteira.
// No desktop largo (1280+) o menu vira a coluna lateral e cada item mostra o ícone.
const itensMenu = [
  { para: '/feed', nome: 'Feed', icone: 'feed' },
  { para: '/postar', nome: 'Postar', icone: 'mais' },
  { para: '/placar', nome: 'Placar', icone: 'placar' },
  { para: '/premios', nome: 'Prêmios', icone: 'premio' },
  { para: '/carteira', nome: 'Carteira', icone: 'carteira' },
];

const itensBaixo = () => [
  { para: '/feed', nome: 'Feed', icone: 'feed' },
  { para: '/placar', nome: 'Placar', icone: 'placar' },
  { para: '/postar', nome: 'Postar', icone: 'mais', classe: 'barra-baixo__postar' },
  { para: '/carteira', nome: 'Carteira', icone: 'carteira', tambem: ['/premios'] },
  { para: `/u/${EU.usuario}`, nome: 'Perfil', icone: 'perfil' },
];

export function MenuTopo() {
  return (
    <nav className="menu" aria-label="Menu principal">
      {itensMenu.map((i) => (
        <NavLink key={i.para} to={i.para} aria-label={i.nome} data-dica={i.nome}>
          {({ isActive }) => <Icone nome={i.icone} cheio={isActive} />}
        </NavLink>
      ))}
    </nav>
  );
}

export function BarraBaixo() {
  const { pathname } = useLocation();
  return (
    <nav className="barra-baixo" aria-label="Menu principal">
      <ul>
        {itensBaixo().map((i) => (
          <li key={i.para}>
            {i.tambem?.some((r) => pathname.startsWith(r)) ? (
              <Link to={i.para} className={i.classe} aria-label={i.nome} aria-current="page">
                <Icone nome={i.icone} cheio />
              </Link>
            ) : (
              <NavLink to={i.para} className={i.classe} aria-label={i.nome}>
                {({ isActive }) => <Icone nome={i.icone} cheio={isActive} />}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

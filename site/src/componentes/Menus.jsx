// Menus da moldura: o do topo e a barra de baixo. Arquivo próprio porque a abertura do site (Abertura.jsx) mostra os mesmos
// menus enquanto o servidor responde, sem baixar o resto da moldura.
import { Link, NavLink, useLocation } from 'react-router-dom';
import Icone from './Icone.jsx';
import { EU } from '../dados.js';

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
        <NavLink key={i.para} to={i.para}>
          <Icone nome={i.icone} />
          {i.nome}
        </NavLink>
      ))}
    </nav>
  );
}

// Feed simples: os mesmos cinco caminhos da barra de baixo, só com ícone. O nome fica para o leitor de tela e na dica do mouse.
// No celular é a barra de baixo; no computador, o menu do topo.
export function MenuIcones({ noTopo = false }) {
  const itens = itensBaixo().map((i) => (
    <NavLink key={i.para} to={i.para} className={i.classe} aria-label={i.nome} title={i.nome}>
      <Icone nome={i.icone} />
    </NavLink>
  ));
  return (
    <nav className={`${noTopo ? 'menu' : 'barra-baixo'} so-icones`} aria-label="Menu principal">
      {noTopo ? itens : <ul>{itens.map((i) => <li key={i.key}>{i}</li>)}</ul>}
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
              <Link to={i.para} className={i.classe} aria-current="page">
                <Icone nome={i.icone} />
                {i.nome}
              </Link>
            ) : (
              <NavLink to={i.para} className={i.classe}>
                <Icone nome={i.icone} />
                {i.nome}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

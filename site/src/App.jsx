import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Moldura from './componentes/Moldura.jsx';
import Entrar from './paginas/Entrar.jsx';
import Cadastro from './paginas/Cadastro.jsx';
import Feed from './paginas/Feed.jsx';
import PostPagina from './paginas/PostPagina.jsx';
import Postar from './paginas/Postar.jsx';
import Perfil from './paginas/Perfil.jsx';
import Rankings from './paginas/Rankings.jsx';
import Notificacoes from './paginas/Notificacoes.jsx';
import Premios from './paginas/Premios.jsx';
import Carteira from './paginas/Carteira.jsx';
import Padrao from './paginas/Padrao.jsx';
import AdminRegras from './paginas/AdminRegras.jsx';
import NaoEncontrada from './paginas/NaoEncontrada.jsx';

const TITULOS = {
  '/entrar': 'Entrar',
  '/cadastro': 'Criar conta',
  '/feed': 'Feed',
  '/postar': 'Postar link',
  '/placar': 'Placar',
  '/notificacoes': 'Notificações',
  '/premios': 'Prêmios',
  '/carteira': 'Carteira de pontos',
  '/padrao': 'Padrão visual',
};

// Ao trocar de tela: volta ao topo e atualiza o título da aba (a gaveta do feed não conta como troca).
function AoNavegar() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/feed/p/')) window.scrollTo(0, 0);
    const base = Object.keys(TITULOS).find((k) => pathname.startsWith(k));
    document.title = base ? `${TITULOS[base]} · EngajaDev` : 'EngajaDev';
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <AoNavegar />
      <Routes>
        <Route path="/" element={<Navigate to="/entrar" replace />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route element={<Moldura />}>
          <Route path="/feed" element={<Feed />} />
          <Route path="/feed/p/:id" element={<Feed />} />
          <Route path="/p/:id" element={<PostPagina />} />
          <Route path="/postar" element={<Postar />} />
          <Route path="/u/:usuario" element={<Perfil />} />
          <Route path="/placar" element={<Rankings />} />
          <Route path="/notificacoes" element={<Notificacoes />} />
        <Route path="/rankings" element={<Navigate to="/placar" replace />} />
          <Route path="/premios" element={<Premios />} />
          <Route path="/carteira" element={<Carteira />} />
          <Route path="/padrao" element={<Padrao />} />
          <Route path="/admin/regras" element={<AdminRegras />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Routes>
    </>
  );
}

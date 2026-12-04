import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Moldura from './componentes/Moldura.jsx';
import { pessoa, post } from './dados.js';
import { DA_ROTA } from './rotas-telas.js';
// Cada tela num arquivo próprio (code splitting): a Login, que é a porta de entrada, vem junto; o resto carrega ao abrir.
import Entrar from './paginas/Entrar.jsx';
const TELAS = {
  Cadastro: () => import('./paginas/Cadastro.jsx'),
  Feed: () => import('./paginas/Feed.jsx'),
  PostPagina: () => import('./paginas/PostPagina.jsx'),
  Postar: () => import('./paginas/Postar.jsx'),
  Perfil: () => import('./paginas/Perfil.jsx'),
  Rankings: () => import('./paginas/Rankings.jsx'),
  Notificacoes: () => import('./paginas/Notificacoes.jsx'),
  Premios: () => import('./paginas/Premios.jsx'),
  Carteira: () => import('./paginas/Carteira.jsx'),
  Padrao: () => import('./paginas/Padrao.jsx'),
  AdminRegras: () => import('./paginas/AdminRegras.jsx'),
  NaoEncontrada: () => import('./paginas/NaoEncontrada.jsx'),
};
const Cadastro = lazy(TELAS.Cadastro);
const Feed = lazy(TELAS.Feed);
const PostPagina = lazy(TELAS.PostPagina);
const Postar = lazy(TELAS.Postar);
const Perfil = lazy(TELAS.Perfil);
const Rankings = lazy(TELAS.Rankings);
const Notificacoes = lazy(TELAS.Notificacoes);
const Premios = lazy(TELAS.Premios);
const Carteira = lazy(TELAS.Carteira);
const Padrao = lazy(TELAS.Padrao);
const AdminRegras = lazy(TELAS.AdminRegras);
const NaoEncontrada = lazy(TELAS.NaoEncontrada);
// Começa a baixar o arquivo da tela do endereço atual assim que o JS de entrada roda, sem esperar o React montar.
const atual = typeof window === 'undefined' ? undefined : DA_ROTA.find(([inicio]) => window.location.pathname.startsWith(inicio));
if (atual) TELAS[atual[1]]();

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

// Título da aba de cada tela: o do post e o nome da pessoa nas telas que mostram um só.
function tituloDaTela(pathname) {
  const idPost = pathname.match(/^\/(?:feed\/)?p\/([^/]+)/)?.[1];
  if (idPost) return post(idPost)?.titulo || 'Post';
  const usuario = pathname.match(/^\/u\/([^/]+)/)?.[1];
  if (usuario) return pessoa(usuario)?.nome || 'Perfil';
  if (pathname.startsWith('/admin/regras')) return 'Regras do jogo';
  const base = Object.keys(TITULOS).find((k) => pathname.startsWith(k));
  return base ? TITULOS[base] : 'Página não encontrada';
}

// Ao trocar de tela: volta ao topo e atualiza o título da aba (a gaveta do feed não conta como troca).
function AoNavegar() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/feed/p/')) window.scrollTo(0, 0);
    document.title = `${tituloDaTela(pathname)} · EngajaDev`;
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <AoNavegar />
      <Suspense fallback={null}>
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
      </Suspense>
    </>
  );
}

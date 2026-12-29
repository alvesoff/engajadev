import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { EU, pessoa, plural, post } from './dados.js';
import './raiz.js'; // antes de tudo que lê o endereço
import { DA_ROTA, SEM_MOLDURA, abreEm } from './rotas-telas.js';
import { aplicarMetadados } from './metadados.js';
import { API, servidor } from './fonte.js';
import { api } from './api.js';
import { useLugarNaLista } from './lugar-na-lista.js';
import './voltar.js'; // antes de o roteador montar
import { Erro, Marca } from './componentes/ui.jsx';
import Fronteira from './componentes/Fronteira.jsx';
import { comEstilos } from './estilos-das-telas.js';
import Abertura from './Abertura.jsx';
// Na entrada fica só o Login (primeira tela). As demais ficam em arquivo próprio: o build pede o arquivo
// da tela do endereço atual no index.html, junto com o JS de entrada (sem cascata), e as outras telas logadas
// (Feed e demais) são baixadas em segundo plano (prefetch) quando o navegador está ocioso.
import Entrar from './paginas/Entrar.jsx';
const carregarMoldura = () => import('./componentes/Moldura.jsx');
const Moldura = lazy(() => comEstilos(carregarMoldura));
const TELAS = {
  Inicio: () => import('./paginas/Inicio.jsx'),
  Feed: () => import('./paginas/Feed.jsx'),
  PostPagina: () => import('./paginas/PostPagina.jsx'),
  Postar: () => import('./paginas/Postar.jsx'),
  Perfil: () => import('./paginas/Perfil.jsx'),
  Rankings: () => import('./paginas/Rankings.jsx'),
  Notificacoes: () => import('./paginas/Notificacoes.jsx'),
  Premios: () => import('./paginas/Premios.jsx'),
  Carteira: () => import('./paginas/Carteira.jsx'),
  Cadastro: () => import('./paginas/Cadastro.jsx'),
  Padrao: () => import('./paginas/Padrao.jsx'),
  AdminRegras: () => import('./paginas/AdminRegras.jsx'),
  AdminResgates: () => import('./paginas/AdminResgates.jsx'),
  AdminDenuncias: () => import('./paginas/AdminDenuncias.jsx'),
  AdminPremios: () => import('./paginas/AdminPremios.jsx'),
  Conta: () => import('./paginas/Conta.jsx'),
  ConfirmarEmail: () => import('./paginas/ConfirmarEmail.jsx'),
  NaoEncontrada: () => import('./paginas/NaoEncontrada.jsx'),
  Legal: () => import('./paginas/Legal.jsx'),
  RecuperarSenha: () => import('./paginas/RecuperarSenha.jsx'),
  ComoPontuar: () => import('./paginas/ComoPontuar.jsx'),
};
const Inicio = lazy(() => comEstilos(TELAS.Inicio));
const Feed = lazy(() => comEstilos(TELAS.Feed));
const PostPagina = lazy(() => comEstilos(TELAS.PostPagina));
const Postar = lazy(() => comEstilos(TELAS.Postar));
const Perfil = lazy(() => comEstilos(TELAS.Perfil));
const Rankings = lazy(() => comEstilos(TELAS.Rankings));
const Notificacoes = lazy(() => comEstilos(TELAS.Notificacoes));
const Premios = lazy(() => comEstilos(TELAS.Premios));
const Carteira = lazy(() => comEstilos(TELAS.Carteira));
const Cadastro = lazy(() => comEstilos(TELAS.Cadastro));
const Padrao = lazy(() => comEstilos(TELAS.Padrao));
const AdminRegras = lazy(() => comEstilos(TELAS.AdminRegras));
const AdminResgates = lazy(() => comEstilos(TELAS.AdminResgates));
const AdminDenuncias = lazy(() => comEstilos(TELAS.AdminDenuncias));
const AdminPremios = lazy(() => comEstilos(TELAS.AdminPremios));
const Conta = lazy(() => comEstilos(TELAS.Conta));
const ConfirmarEmail = lazy(() => comEstilos(TELAS.ConfirmarEmail));
const NaoEncontrada = lazy(() => comEstilos(TELAS.NaoEncontrada));
const Legal = lazy(() => comEstilos(TELAS.Legal));
const RecuperarSenha = lazy(() => comEstilos(TELAS.RecuperarSenha));
const ComoPontuar = lazy(() => comEstilos(TELAS.ComoPontuar));
// Começa a baixar o arquivo da tela separada do endereço atual assim que o JS de entrada roda, sem esperar o React montar.
const atual = typeof window === 'undefined' ? undefined : DA_ROTA.find(([inicio]) => abreEm(inicio, window.location.pathname));
if (atual && TELAS[atual[1]]) TELAS[atual[1]]();
if (atual && !SEM_MOLDURA.includes(atual[0])) carregarMoldura();
// Telas logadas prováveis depois do Feed: baixa em segundo plano quando o navegador está ocioso (nunca disputa com a tela atual).
function baixarTelasLogadas() {
  const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  ocioso(() => {
    carregarMoldura().catch(() => {});
    ['Feed', 'Postar', 'Rankings', 'Perfil', 'Notificacoes', 'PostPagina', 'Premios', 'Carteira'].forEach((n) => TELAS[n]().catch(() => {}));
  });
}

const TITULOS = {
  '/': 'Mostre seu post para outros devs',
  '/admin/regras': 'Regras do jogo',
  '/admin/resgates': 'Atender resgates',
  '/admin/denuncias': 'Denúncias',
  '/admin/premios': 'Cuidar dos prêmios',
  '/entrar': 'Entrar',
  '/cadastro': 'Criar conta',
  '/confirmar-email': 'Confirmar e-mail',
  '/feed': 'Feed',
  '/postar': 'Postar link',
  '/placar': 'Placar',
  '/notificacoes': 'Histórico',
  '/premios': 'Prêmios',
  '/carteira': 'Carteira de pontos',
  '/conta': 'Minha conta',
  '/como-pontuar': 'Como pontuar',
  '/padrao': 'Padrão visual',
  '/termos': 'Termos de uso',
  '/privacidade': 'Política de privacidade',
  '/esqueci-senha': 'Esqueci a senha',
  '/redefinir-senha': 'Criar senha nova',
};

// /u/:usuario/seguidores e /u/:usuario/seguindo: a lista abre por cima do perfil.
const LISTA_DO_PERFIL = /^(\/u\/[^/]+)\/(seguidores|seguindo)\/?$/;

// Título da aba de cada tela: o do post e o nome da pessoa nas telas que mostram um só.
function tituloDaTela(pathname) {
  const idPost = pathname.match(/^\/(?:feed\/)?p\/([^/]+)/)?.[1];
  if (idPost) return post(idPost)?.titulo || 'Post';
  const usuario = pathname.match(/^\/u\/([^/]+)/)?.[1];
  if (usuario) {
    const nome = pessoa(usuario)?.nome || 'Perfil';
    const lista = pathname.match(LISTA_DO_PERFIL)?.[2];
    return lista ? `${lista === 'seguidores' ? 'Seguidores' : 'Seguindo'} · ${nome}` : nome;
  }
  const base = Object.keys(TITULOS).find((k) => abreEm(k, pathname));
  return base ? TITULOS[base] : 'Página não encontrada';
}

// A gaveta do feed e as listas de seguir abrem por cima de uma tela: o endereço muda, a tela não.
const gavetaDoFeed = (p) => p.startsWith('/feed/p/');
const telaDe = (p) => (gavetaDoFeed(p) ? '/feed' : p.match(LISTA_DO_PERFIL)?.[1] || p);
const mesmaTela = (de, para) => telaDe(de) === telaDe(para);

// Ao trocar de tela: abre no alto ou, ao voltar, onde a pessoa estava (lugar-na-lista.js); atualiza o título da aba e anuncia a
// tela nova numa região viva escondida (o leitor de tela não lê a troca do título num SPA). O que abre por cima da tela não conta
// como troca, nem ao abrir nem ao fechar; a carga da página não anuncia. Região própria, e não o avisar(): o aviso apareceria
// na tela a cada troca.
function AoNavegar() {
  const { pathname, key } = useLocation();
  const voltou = useNavigationType() === 'POP';
  const anterior = useRef(null);
  const [anuncio, setAnuncio] = useState('');
  useLugarNaLista({ chave: key, pathname, voltou, mesmaTela });
  useEffect(() => {
    const titulo = tituloDaTela(pathname);
    aplicarMetadados(titulo, pathname);
    const de = anterior.current;
    anterior.current = pathname;
    if (de !== null && !mesmaTela(de, pathname) && !gavetaDoFeed(pathname)) setAnuncio(titulo);
  }, [pathname]);
  return (
    <p className="sr-only" role="status">
      {anuncio}
    </p>
  );
}

// Teclado na tela: no iOS a página não encolhe quando ele abre, então --teclado guarda a altura que ele cobre
// e a folha do post (com a barra de comentar) sobe junto. No Android (interactive-widget=resizes-content) a página
// já encolhe e --teclado fica 0. Com zoom de pinça não mede (a área visível muda sem teclado).
function Teclado() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const raiz = document.documentElement;
    const medir = () => {
      const coberto = vv.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      raiz.style.setProperty('--teclado', `${coberto}px`);
    };
    vv.addEventListener('resize', medir);
    vv.addEventListener('scroll', medir);
    return () => {
      vv.removeEventListener('resize', medir);
      vv.removeEventListener('scroll', medir);
      raiz.style.removeProperty('--teclado');
    };
  }, []);
  return null;
}

const CAMPO_DE_TEXTO = 'input:not([type="checkbox"], [type="radio"]), textarea';
const FIM_DO_TOQUE = 50; // ms: o mousedown, o mouseup e o click de um toque chegam logo depois do touchend

// Com um campo de texto focado, a barra de baixo sai da tela (componentes.css). O toque num botão tira o foco do campo antes de
// o clique chegar: se a barra voltasse nessa hora, ela ficaria embaixo do dedo e o clique se perderia. html.digitando segura a
// barra fora até o toque terminar e, depois dele, enquanto o foco continuar no mesmo formulário (o segundo toque no botão).
// Rolar a página, fechar o teclado ou terminar o envio (dando certo ou errado) também devolvem a barra, sempre com o dedo já fora
// da tela. O envio conta porque o foco fica no botão, e o teclado pode ter fechado antes do toque nele.
function BarraEsperaOToque() {
  useEffect(() => {
    const raiz = document.documentElement;
    let formulario = null;
    let tocando = false;
    let terminou = false; // rolou a página, o teclado fechou ou o envio acabou: não precisa mais esperar o foco sair do formulário
    let enviando = false;
    let tocado = null; // o que o último toque acertou, até o foco sair de lá sem ser por um toque
    let prazo;
    const conferir = () => {
      const foco = document.activeElement;
      // no Safari o botão tocado não recebe o foco: quem fica com ele é algo em volta (o <main>, o <body>)
      const onde = !foco || foco.contains(tocado) ? tocado : foco;
      if (tocando || foco?.matches(CAMPO_DE_TEXTO) || (!terminou && formulario?.contains(onde))) return;
      raiz.classList.remove('digitando');
      envio.disconnect();
    };
    const depois = () => {
      clearTimeout(prazo);
      prazo = setTimeout(conferir, FIM_DO_TOQUE);
    };
    const aoFocar = (e) => {
      if (!e.target.matches?.(CAMPO_DE_TEXTO)) return;
      formulario = e.target.form;
      terminou = false;
      raiz.classList.add('digitando');
      envio.observe(raiz, { subtree: true, childList: true, attributeFilter: ['aria-busy'] });
    };
    const aoDesfocar = () => {
      if (!tocando) tocado = null;
      depois();
    };
    const encostou = (e) => {
      tocando = true;
      tocado = e.target;
    };
    const largou = () => {
      tocando = false;
      depois();
    };
    const terminar = () => {
      if (document.activeElement?.matches(CAMPO_DE_TEXTO)) return;
      terminou = true;
      depois();
    };
    // O botão fica com aria-busy enquanto envia (Botao, em ui.jsx). Um formulário que sai da tela também acabou.
    const envio = new MutationObserver(() => {
      const antes = enviando;
      enviando = Boolean(formulario?.isConnected && formulario.querySelector('[aria-busy="true"]'));
      if (antes && !enviando) terminar();
    });
    const ouvintes = [
      [document, 'focusin', aoFocar],
      [document, 'focusout', aoDesfocar],
      ...['touchstart', 'mousedown'].map((nome) => [document, nome, encostou]),
      ...['touchend', 'touchcancel', 'mouseup', 'dragend'].map((nome) => [document, nome, largou]),
      [document, 'touchmove', terminar],
      [window.visualViewport, 'resize', terminar],
    ];
    ouvintes.forEach(([alvo, nome, fn]) => alvo?.addEventListener(nome, fn, { capture: true, passive: true }));
    return () => {
      clearTimeout(prazo);
      envio.disconnect();
      ouvintes.forEach(([alvo, nome, fn]) => alvo?.removeEventListener(nome, fn, { capture: true }));
      raiz.classList.remove('digitando');
    };
  }, []);
  return null;
}

const PUBLICAS = ['/', '/entrar', '/cadastro', '/termos', '/privacidade'];

// Modo api com o servidor fora do ar na abertura: avisa, mantém a sessão (nada é apagado nem redirecionado) e deixa tentar de novo.
// Não dá para saber se há sessão: o texto serve também a quem nunca entrou. 429 = ele respondeu, mas pediu para esperar.
// 503 = ele está no ar, ainda iniciando ou esperando o banco. Fora o 429, a tela confere de tempos em tempos e recomeça sozinha
// quando ele responde quem está conectado (401 também é resposta: não há ninguém).
const CONFERIR_MS = 5000 * (Number(import.meta.env.VITE_ESCALA_NOVA_TENTATIVA) || 1);
const CONFERIR_RAPIDO = 24; // 2 minutos de 5 em 5 segundos; depois, a cada 30
function ForaDoAr() {
  const { status, dados } = servidor.falhaInicial || {};
  const muitos = status === 429;
  const iniciando = status === 503;
  useEffect(() => {
    if (muitos) return undefined;
    let vivo = true;
    let t;
    const marcar = (n) => {
      t = setTimeout(conferir, n < CONFERIR_RAPIDO ? CONFERIR_MS : CONFERIR_MS * 6, n);
    };
    const voltou = () => vivo && servidor.recomecar(window.location.pathname + window.location.search);
    const conferir = (n) => {
      if (document.hidden) return marcar(n); // ninguém está olhando
      return api('/auth/eu', { quieto: true }).then(voltou, (e) => (e.status === 401 ? voltou() : vivo && marcar(n + 1)));
    };
    marcar(0);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [muitos]);
  const espera = dados?.esperarSegundos ? plural(dados.esperarSegundos, 'segundo', 'segundos') : 'um minuto';
  return (
    <>
      {/* só o nome: sem o servidor, o coração e a barra de baixo não teriam o que abrir */}
      <header className="topo">
        <div className="topo__barra">
          <Marca para="/feed" icone={false} />
        </div>
      </header>
      <main id="conteudo" className="coluna pagina modelo modelo--conteudo" tabIndex={-1}>
        <Erro
          nivel={1}
          titulo={muitos ? 'Muitos pedidos em pouco tempo' : iniciando ? 'O servidor ainda não está pronto' : 'O servidor está fora do ar'}
          texto={
            muitos
              ? `Eles podem ser seus ou de quem usa a mesma rede. Espere ${espera} e tente de novo.`
              : iniciando
                ? 'Isso costuma levar até um minuto. Esta tela abre sozinha quando ele responder. Se você já tinha entrado, isso não encerra a sua sessão.'
                : 'Não deu para falar com o EngajaDev agora. Tente de novo em instantes. Se você já tinha entrado, isso não encerra a sua sessão.'
          }
          onTentar={() => window.location.reload()}
        />
      </main>
    </>
  );
}

// A raiz, Entrar e Cadastro com a sessão aberta vão ao Feed (modo api). Só confere ao abrir a tela: a conta nasce na etapa 2 do
// Cadastro, e quem está nas etapas seguintes continua nele.
function SemSessao({ children }) {
  const [conectada] = useState(() => API && !!EU.usuario);
  return conectada ? <Navigate to="/feed" replace /> : children;
}

export default function App() {
  const { pathname } = useLocation();
  // Também no Login (/entrar): quem entra vai direto para o Feed, que já estará baixado. Na raiz não: quem só está conhecendo o
  // site não baixa as telas de dentro.
  const naRaiz = pathname === '/';
  useEffect(() => {
    if (!naRaiz) baixarTelasLogadas();
  }, [naRaiz]);
  // modo api: o servidor não respondeu na abertura (fonte-api.js). Nas telas logadas avisa e não manda para o login.
  if (servidor.foraDoAr && !PUBLICAS.includes(pathname)) return <ForaDoAr />;
  const semConta = API && !EU.usuario; // sem sessão: a página não encontrada abre fora da moldura (sem menu, saldo nem perfil)
  return (
    <>
      <AoNavegar />
      <Teclado />
      <BarraEsperaOToque />
      <Fronteira geral chave={pathname}>
      <Suspense fallback={<Abertura />}>
      <Routes>
        <Route path="/" element={<SemSessao><Inicio /></SemSessao>} />
        <Route path="/entrar" element={<SemSessao><Entrar /></SemSessao>} />
        <Route path="/cadastro" element={<SemSessao><Cadastro /></SemSessao>} />
        <Route path="/confirmar-email" element={<ConfirmarEmail />} />
        <Route path="/termos" element={<Legal />} />
        <Route path="/privacidade" element={<Legal />} />
        <Route path="/esqueci-senha" element={<RecuperarSenha />} />
        <Route path="/redefinir-senha" element={<RecuperarSenha />} />
        <Route element={<Moldura />}>
          <Route path="/feed" element={<Feed />} />
          <Route path="/feed/p/:id" element={<Feed />} />
          <Route path="/p/:id" element={<PostPagina />} />
          <Route path="/postar" element={<Postar />} />
          <Route path="/u/:usuario" element={<Perfil />} />
          <Route path="/u/:usuario/seguidores" element={<Perfil />} />
          <Route path="/u/:usuario/seguindo" element={<Perfil />} />
          <Route path="/placar" element={<Rankings />} />
          <Route path="/notificacoes" element={<Notificacoes />} />
        <Route path="/rankings" element={<Navigate to="/placar" replace />} />
          <Route path="/premios" element={<Premios />} />
          <Route path="/carteira" element={<Carteira />} />
          <Route path="/conta" element={<Conta />} />
          <Route path="/como-pontuar" element={<ComoPontuar />} />
          <Route path="/padrao" element={<Padrao />} />
          <Route path="/admin" element={<Navigate to="/admin/resgates" replace />} />
          <Route path="/admin/resgates" element={<AdminResgates />} />
          <Route path="/admin/denuncias" element={<AdminDenuncias />} />
          <Route path="/admin/premios" element={<AdminPremios />} />
          <Route path="/admin/regras" element={<AdminRegras />} />
          {!semConta && <Route path="*" element={<NaoEncontrada />} />}
        </Route>
        {semConta && <Route path="*" element={<NaoEncontrada semConta />} />}
      </Routes>
      </Suspense>
      </Fronteira>
    </>
  );
}

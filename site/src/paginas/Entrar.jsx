// Login B (escolhido): marca gigante + placar no azul, card de vidro no meio, chamada à direita.
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PlacarMini } from '../componentes/Entrada.jsx';
import { PaginaEntrada } from '../componentes/Paginas.jsx';
import { Botao, Campo, Alerta } from '../componentes/ui.jsx';
import { API, servidor } from '../fonte.js';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ChamadaEntrada() {
  const itens = ['Um feed com os posts da comunidade', 'Pontos a cada curtida e comentário', 'Placar que zera toda segunda'];
  return (
    <div className="pilha pilha--g">
      <p className="rotulo">Comunidade AceleraDev</p>
      <p className="frase-entrada">
        Seu post de tecnologia, <span className="destaque">lido por quem programa.</span>
      </p>
      <p className="apoio">Divulgue seus posts, engaje nos dos colegas e suba no placar da comunidade.</p>
      <ol className="lista-numerada lista-div">
        {itens.map((t, i) => (
          <li key={t}>
            <span className="mono destaque indice-lista">0{i + 1}</span>
            <span className="subtitulo">{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Entrar() {
  const navegar = useNavigate();
  const excluida = new URLSearchParams(useLocation().search).get('conta') === 'excluida'; // vindo de Minha conta > Excluir minha conta
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);

  const enviar = (e) => {
    e.preventDefault();
    const novos = {};
    if (!EMAIL_OK.test(email)) novos.email = 'Digite um e-mail válido, como voce@exemplo.com.';
    if (senha.length < 8) novos.senha = 'A senha tem pelo menos 8 caracteres.';
    setErros(novos);
    if (Object.keys(novos).length) {
      document.getElementById(novos.email ? 'entrar-email' : 'entrar-senha')?.focus();
      return;
    }
    setEnviando(true);
    setRecusa(null);
    if (!API) {
      setTimeout(() => navegar('/feed'), 600);
      return;
    }
    // modo api: a sessão nasce no servidor (cookie); o site recarrega para buscar o feed e a carteira de quem entrou
    servidor.entrar(email.trim(), senha).then(
      () => servidor.recomecar('/feed'),
      (erro) => {
        setEnviando(false);
        setRecusa(erro.message);
      },
    );
  };

  return (
    <PaginaEntrada
      topoDireita={
        <>
          <span className="apoio esconde-celular">Ainda não tem conta?</span>
          <Botao tipo="escuro" para="/cadastro">
            Criar conta
          </Botao>
        </>
      }
      painel={<PlacarMini />}
      lateral={<ChamadaEntrada />}
    >
      <form className="card card--vidro form-entrada" onSubmit={enviar} noValidate aria-labelledby="titulo-entrar">
        <div className="pilha pilha--p">
          <h1 className="titulo" id="titulo-entrar">
            Entrar
          </h1>
          <p className="apoio">Bom te ver de novo.</p>
        </div>
        <Campo
          id="entrar-email"
          rotulo="E-mail"
          icone="email"
          type="email"
          autoComplete="email"
          placeholder="voce@exemplo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
          required
        />
        <div className="pilha pilha--p">
          <Campo
            id="entrar-senha"
            rotulo="Senha"
            icone="cadeado"
            type={ver ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Sua senha"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            erro={erros.senha}
            required
            acao={
              <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
                {ver ? 'Ocultar' : 'Mostrar'}
              </button>
            }
          />
          <Link to="/esqueci-senha" className="btn btn--texto">
            Esqueci a senha
          </Link>
        </div>
        {excluida && <Alerta tipo="ok">Sua conta foi excluída e seus dados pessoais foram apagados.</Alerta>}
        {recusa && (
          <Alerta tipo="erro">
            {recusa}
          </Alerta>
        )}
        <Botao tipo="primario" bloco type="submit" iconeFim="direita" carregando={enviando}>
          {enviando ? 'Entrando' : 'Entrar'}
        </Botao>
        <p className="legenda centro troca-entrada">
          Ainda não tem conta? <Link to="/cadastro" className="link-toque">Criar conta</Link>
        </p>
      </form>
    </PaginaEntrada>
  );
}

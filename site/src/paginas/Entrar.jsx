// Login: o formulário é o assunto. Marca pequena no topo, placar da semana quieto no pé do painel azul,
// apoio curto à direita. Um só primário na tela (o Entrar do card); o Criar conta do topo é secundário.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PlacarMini } from '../componentes/Entrada.jsx';
import { PaginaEntrada } from '../componentes/Paginas.jsx';
import { Botao, Campo } from '../componentes/ui.jsx';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Apoio ao lado do card: rótulo, frase e um parágrafo. Sem lista numerada: feed, pontos e placar cabem numa frase só.
function ChamadaEntrada() {
  return (
    <div className="pilha">
      <p className="rotulo">Comunidade AceleraDev</p>
      <p className="frase-entrada">
        Seu post de tecnologia, <span className="destaque">lido por quem programa.</span>
      </p>
      <p className="apoio">Poste no feed da comunidade, ganhe pontos a cada curtida e comentário e suba no placar, que zera toda segunda.</p>
    </div>
  );
}

export default function Entrar() {
  const navegar = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);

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
    setTimeout(() => navegar('/feed'), 600);
  };

  return (
    <PaginaEntrada
      marca="a"
      topoDireita={
        <>
          <span className="apoio esconde-celular">Ainda não tem conta?</span>
          <Botao tipo="secundario" para="/cadastro">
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
          <Link to="/entrar" className="btn btn--texto">
            Esqueci a senha
          </Link>
        </div>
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

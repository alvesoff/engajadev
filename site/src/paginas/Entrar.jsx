// Entrar, a primeira tela de quem abre o site sem conta (a raiz e /entrar): o cartão, a frase do site e o pódio da semana.
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MolduraEntrar } from '../componentes/MolduraEntrar.jsx';
import { Botao, Campo, Alerta } from '../componentes/ui.jsx';
import { API, servidor } from '../fonte.js';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Entrar() {
  const navegar = useNavigate();
  const busca = new URLSearchParams(useLocation().search);
  const excluida = busca.get('conta') === 'excluida'; // vindo de Minha conta > Excluir minha conta
  const vencida = busca.get('sessao') === 'vencida'; // a sessão acabou no meio do uso (fonte-api.js)
  const trocando = busca.get('sessao') === 'senha'; // acabou durante a troca da senha, e a resposta se perdeu
  const excluindo = busca.get('sessao') === 'exclusao'; // idem, durante a exclusão da conta: pode ter sido feita ou não
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);

  const enviar = (e) => {
    e.preventDefault();
    if (enviando) return; // clique duplo não entra duas vezes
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
      (rota) => servidor.recomecar(rota || '/feed'),
      (erro) => {
        setEnviando(false);
        setRecusa(erro.message);
      },
    );
  };

  return (
    <MolduraEntrar>
      <form className="entrar__cartao" onSubmit={enviar} noValidate aria-labelledby="titulo-entrar">
        <div className="pilha pilha--p">
          <h1 className="titulo" id="titulo-entrar">
            Entrar
          </h1>
          <p className="apoio">Bom te ver de novo.</p>
        </div>
        {vencida && <Alerta tipo="aviso">Sua sessão terminou. Entre de novo para continuar de onde parou.</Alerta>}
        {trocando && <Alerta tipo="aviso">Sua sessão terminou durante a troca da senha. Entre com a senha nova. Se ela não for aceita, use a de antes.</Alerta>}
        {excluindo && <Alerta tipo="aviso">Sua sessão terminou durante a exclusão da conta. Se a conta foi excluída, você recebe um e-mail de confirmação. Se ele não chegar, entre de novo e repita a exclusão.</Alerta>}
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
        <Botao tipo="turquesa" bloco type="submit" carregando={enviando}>
          {enviando ? 'Entrando' : 'Entrar'}
        </Botao>
      </form>
    </MolduraEntrar>
  );
}

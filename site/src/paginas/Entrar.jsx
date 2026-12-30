// Entrar, a primeira tela de quem abre o site sem conta (a raiz e /entrar): o cartão, a frase do site e o pódio da semana.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MolduraEntrar } from '../componentes/MolduraEntrar.jsx';
import { Botao, Campo, Alerta } from '../componentes/ui.jsx';
import { API, servidor } from '../fonte.js';

// O pulso do botão enquanto entra: a linha apagada e, por cima, o trecho que corre (entrar.css).
const PULSO = 'M2 11h9l4-7 5 14 5-17 4 10h9';
const pulso = (
  <svg className="pulso" width="40" height="22" viewBox="0 0 40 22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={PULSO} opacity=".28" />
    <path d={PULSO} pathLength="100" />
  </svg>
);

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
  const [erros, setErros] = useState({}); // email e senha: a frase; foco: o campo que recebe o foco; avisa: o campo que já estava com o foco
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);

  // o foco vai ao primeiro campo com erro e o leitor de tela lê a frase uma vez: na chegada do foco ou, se ele já estava ali, pelo aviso
  const recusar = (novos) => {
    const foco = novos.email ? 'entrar-email' : 'entrar-senha';
    setErros({ ...novos, foco, avisa: document.activeElement?.id });
  };
  useEffect(() => {
    if (erros.foco) document.getElementById(erros.foco)?.focus();
  }, [erros]);
  // quem corrige não fica com o erro na tela
  const mudar = (campo, guardar) => (e) => {
    guardar(e.target.value);
    if (erros[campo]) setErros({ ...erros, [campo]: '', foco: '' });
  };

  const enviar = (e) => {
    e.preventDefault();
    if (enviando) return; // clique duplo não entra duas vezes
    const novos = {};
    if (!EMAIL_OK.test(email)) novos.email = 'Digite um e-mail válido, como voce@exemplo.com.';
    if (senha.length < 8) novos.senha = 'A senha tem pelo menos 8 caracteres.';
    if (novos.email || novos.senha) return recusar(novos);
    setErros({});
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
        // e-mail ou senha que não batem: a frase fica no campo da senha; o resto (sem conexão, muitas tentativas) não é de um campo
        if (erro.status === 401) recusar({ senha: erro.message });
        else setRecusa(erro.message);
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
          onChange={mudar('email', setEmail)}
          erro={erros.email}
          avisa={erros.avisa === 'entrar-email'}
          readOnly={enviando}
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
            onChange={mudar('senha', setSenha)}
            erro={erros.senha}
            avisa={!erros.email && erros.avisa === 'entrar-senha'}
            readOnly={enviando}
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
        {/* o envio é anunciado aqui, uma vez: o nome do botão fica o mesmo, para o leitor não repetir nem dizer "Entrar" na volta */}
        <p className="sr-only" role="status">
          {enviando && 'Entrando'}
        </p>
        <Botao tipo="turquesa" bloco type="submit" carregando={enviando} giro={pulso} aria-label="Entrar">
          {enviando ? 'Entrando' : 'Entrar'}
        </Botao>
      </form>
    </MolduraEntrar>
  );
}

// Recuperar a senha: /esqueci-senha (pede o link por e-mail) e /redefinir-senha#token=... (cria a senha nova).
// Mesmo arranjo do Entrar: a chamada, o formulário e o pódio. Cada resultado (link mandado, senha criada, link vencido, link
// incompleto) troca o formulário por um título, uma frase e uma ação só.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Chamada, PlacarMini, ResultadoEntrada } from '../componentes/Entrada.jsx';
import { PaginaEntrada } from '../componentes/Paginas.jsx';
import { Botao, Campo, Alerta } from '../componentes/ui.jsx';
import { API, servidor } from '../fonte.js';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ESPERA_EXEMPLO = 600;

/**
 * Token do link do e-mail. Ele vem no #fragmento (que o navegador não manda ao servidor) ou, em links antigos, em
 * ?token. A tela guarda o token e tira ele do endereço logo ao abrir: não fica no histórico nem em quem vê a tela.
 */
function useTokenDoLink() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') || new URLSearchParams(search).get('token') || '');
  useEffect(() => {
    if (search || hash) navigate(pathname, { replace: true });
    // só ao abrir a tela
  }, []);
  return token;
}

function Cartao({ id, titulo, apoio, onSubmit, children }) {
  return (
    <form className="form-entrada" onSubmit={onSubmit} noValidate aria-labelledby={id}>
      <div className="pilha pilha--p">
        <h1 className="titulo" id={id}>
          {titulo}
        </h1>
        <p className="apoio">{apoio}</p>
      </div>
      {children}
      <p className="legenda centro troca-entrada">
        Lembrou a senha? <Link to="/entrar" className="link-toque">Entrar</Link>
      </p>
    </form>
  );
}

const LINK_VENCIDO = 'Este link não vale mais: ele já foi usado ou passou de 1 hora. Peça um novo.'; // o mesmo texto do servidor
const pedirLink = (
  <Botao tipo="primario" bloco para="/esqueci-senha">
    Pedir um link novo
  </Botao>
);

function EsqueciSenha() {
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);
  const [enviado, setEnviado] = useState(null);

  const enviar = (e) => {
    e.preventDefault();
    if (!EMAIL_OK.test(email.trim())) {
      setErro('Digite um e-mail válido, como voce@exemplo.com.');
      document.getElementById('esqueci-email')?.focus();
      return;
    }
    setErro('');
    setRecusa(null);
    setEnviando(true);
    const pedido = API
      ? servidor.esqueciSenha(email.trim())
      : new Promise((ok) => setTimeout(() => ok('Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Confira também o spam.'), ESPERA_EXEMPLO));
    pedido.then(
      (mensagem) => {
        setEnviando(false);
        setEnviado(mensagem);
      },
      (falha) => {
        setEnviando(false);
        setRecusa(falha.message);
      },
    );
  };

  if (enviado) {
    return (
      <ResultadoEntrada
        tipo="ok"
        icone="email"
        titulo="Confira seu e-mail"
        acao={
          <Botao tipo="secundario" bloco onClick={() => setEnviado(null)}>
            Pedir outro link
          </Botao>
        }
      >
        {enviado}
      </ResultadoEntrada>
    );
  }

  return (
    <Cartao id="titulo-esqueci" titulo="Esqueci a senha" apoio="Mandamos um link para criar outra. Ele vale por 1 hora." onSubmit={enviar}>
      <Campo
        id="esqueci-email"
        rotulo="E-mail da conta"
        icone="email"
        type="email"
        autoComplete="email"
        placeholder="voce@exemplo.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        erro={erro}
        required
      />
      {recusa && <Alerta tipo="erro">{recusa}</Alerta>}
      <Botao tipo="primario" bloco type="submit" carregando={enviando}>
        {enviando ? 'Enviando' : 'Mandar o link'}
      </Botao>
    </Cartao>
  );
}

function RedefinirSenha() {
  const token = useTokenDoLink();
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);
  const [fim, setFim] = useState(null); // 'pronto' | texto do link recusado

  const enviar = (e) => {
    e.preventDefault();
    const novos = {};
    if (senha.length < 8) novos.senha = 'A senha precisa ter pelo menos 8 caracteres.';
    else if (senha.length > 128) novos.senha = 'A senha pode ter no máximo 128 caracteres.';
    if (!novos.senha && confirmar !== senha) novos.confirmar = 'As duas senhas não são iguais.';
    setErros(novos);
    if (novos.senha || novos.confirmar) {
      document.getElementById(novos.senha ? 'redefinir-senha' : 'redefinir-confirmar')?.focus();
      return;
    }
    setRecusa(null);
    setEnviando(true);
    const pedido = API
      ? servidor.redefinirSenha(token, senha)
      : new Promise((ok, falhar) => setTimeout(() => (/^(expirado|usado)$/i.test(token) ? falhar(Object.assign(new Error(LINK_VENCIDO), { campo: 'token' })) : ok()), ESPERA_EXEMPLO));
    pedido.then(
      () => {
        setEnviando(false);
        setFim('pronto');
      },
      (falha) => {
        setEnviando(false);
        if (falha.campo === 'token') setFim(falha.message); // link recusado: só outro link resolve
        else setRecusa(falha.message);
      },
    );
  };

  if (!token) {
    return (
      <ResultadoEntrada icone="link" titulo="Link incompleto" acao={pedirLink}>
        Este endereço está sem o código do link. Abra o link direto do <span className="inteiro">e-mail</span> ou peça um novo.
      </ResultadoEntrada>
    );
  }
  if (fim === 'pronto') {
    return (
      <ResultadoEntrada
        tipo="ok"
        icone="check"
        titulo="Senha nova criada"
        acao={
          <Botao tipo="primario" bloco para="/entrar">
            Entrar
          </Botao>
        }
      >
        Entre com ela em todos os aparelhos.
      </ResultadoEntrada>
    );
  }
  if (fim) {
    return (
      <ResultadoEntrada tipo="aviso" icone="relogio" titulo="Link vencido" acao={pedirLink}>
        {fim}
      </ResultadoEntrada>
    );
  }

  return (
    <Cartao id="titulo-redefinir" titulo="Criar senha nova" apoio="Depois de criar, entre com ela em todos os aparelhos." onSubmit={enviar}>
      <Campo
        id="redefinir-senha"
        rotulo="Senha nova"
        icone="cadeado"
        type={ver ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder="8 ou mais"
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
      <Campo
        id="redefinir-confirmar"
        rotulo="Repita a senha nova"
        icone="cadeado"
        type={ver ? 'text' : 'password'}
        autoComplete="new-password"
        value={confirmar}
        onChange={(e) => setConfirmar(e.target.value)}
        erro={erros.confirmar}
        required
      />
      {recusa && <Alerta tipo="erro">{recusa}</Alerta>}
      <Botao tipo="primario" bloco type="submit" carregando={enviando}>
        {enviando ? 'Salvando' : 'Criar senha nova'}
      </Botao>
    </Cartao>
  );
}

export default function RecuperarSenha() {
  const { pathname } = useLocation();
  return (
    <PaginaEntrada
      topoDireita={
        <Botao tipo="escuro" para="/entrar">
          Entrar
        </Botao>
      }
      podio
      painel={<PlacarMini />}
      lateral={
        <Chamada destaque="Mesmo saldo." apoio="Trocar a senha não mexe nos seus pontos nem na sua posição no placar.">
          Senha nova.
        </Chamada>
      }
    >
      {pathname.startsWith('/redefinir-senha') ? <RedefinirSenha /> : <EsqueciSenha />}
    </PaginaEntrada>
  );
}

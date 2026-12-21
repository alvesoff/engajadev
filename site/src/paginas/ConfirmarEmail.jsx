// Confirmação do e-mail novo (/confirmar-email#token=…): abre pelo link enviado ao e-mail novo e confirma na hora.
// O token vem no #fragmento (o navegador não o manda ao servidor do site) ou, em links antigos, em ?token; a tela
// guarda o token e tira ele do endereço logo ao abrir.
// Modo api: POST /auth/confirmar-email. Modo exemplo: simulado em conta-acoes.js (token "expirado" ou "usado" é link vencido).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PaginaEntrada } from '../componentes/Paginas.jsx';
import { Alerta, Botao } from '../componentes/ui.jsx';
import { acoesConta } from '../conta-acoes.js';

// Canto de cima das telas de entrada: quem já confirmou segue para o Entrar.
const topoEntrar = () => (
  <>
    <span className="apoio esconde-celular">Já confirmou?</span>
    <Botao tipo="escuro" para="/entrar">
      Entrar
    </Botao>
  </>
);

const SEM_TOKEN = 'O endereço está incompleto. Abra o link direto do e-mail que enviamos.';

export default function ConfirmarEmail() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') || new URLSearchParams(search).get('token') || '');
  useEffect(() => {
    if (search || hash) navigate(pathname, { replace: true });
    // só ao abrir a tela
  }, []);
  const [fase, setFase] = useState(token ? 'confirmando' : 'erro'); // confirmando | ok | erro
  const [texto, setTexto] = useState(token ? '' : SEM_TOKEN);
  const [email, setEmail] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const pedido = useRef(null);
  const titulo = useRef(null);

  // Confirma assim que a tela abre. Um pedido por link, mesmo com o React rodando o efeito duas vezes em desenvolvimento.
  useEffect(() => {
    if (!token) return;
    const chave = `${token}:${tentativa}`;
    if (pedido.current === chave) return;
    pedido.current = chave;
    setFase('confirmando');
    acoesConta()
      .confirmarEmail({ token })
      .then(
        (r) => {
          setEmail(r.email || '');
          setFase('ok');
        },
        (erro) => {
          setTexto(erro.message);
          setFase('erro');
        },
      );
  }, [token, tentativa]);

  useEffect(() => {
    if (fase !== 'confirmando') titulo.current?.focus();
  }, [fase]);

  return (
    <PaginaEntrada topoDireita={topoEntrar()}>
      <div className="card card--vidro form-entrada" aria-labelledby="titulo-confirmar" aria-busy={fase === 'confirmando'}>
        <div className="pilha pilha--p">
          <h1 className="titulo" id="titulo-confirmar" tabIndex={-1} ref={titulo}>
            {fase === 'ok' ? 'E-mail confirmado' : fase === 'erro' ? 'Não deu para confirmar' : 'Confirmando seu e-mail'}
          </h1>
        </div>
        <div aria-live="polite" className="pilha">
          {fase === 'confirmando' && <p className="apoio">Só um instante.</p>}
          {fase === 'ok' && <Alerta tipo="ok">{email ? `Seu e-mail agora é ${email}. Use ele para entrar.` : 'Seu e-mail novo já vale. Use ele para entrar.'}</Alerta>}
          {fase === 'erro' && <Alerta tipo="erro">{texto}</Alerta>}
        </div>
        {fase === 'ok' && (
          <Botao tipo="primario" bloco para="/entrar" iconeFim="direita">
            Entrar
          </Botao>
        )}
        {fase === 'erro' && token && (
          <Botao tipo="secundario" bloco onClick={() => setTentativa((n) => n + 1)}>
            Tentar de novo
          </Botao>
        )}
        {fase === 'erro' && (
          <p className="legenda">
            Link vencido? Em <Link to="/conta" className="link-toque">Minha conta</Link>, peça a troca do e-mail de novo.
          </p>
        )}
      </div>
    </PaginaEntrada>
  );
}

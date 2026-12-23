// Confirmação do e-mail novo (/confirmar-email#token=…): abre pelo link enviado ao e-mail novo e confirma na hora.
// O token vem no #fragmento (o navegador não o manda ao servidor do site) ou, em links antigos, em ?token; a tela
// guarda o token e tira ele do endereço logo ao abrir.
// Cada resultado tem uma ação só: deu certo (Entrar), link vencido ou incompleto (pedir outro em Minha conta, ou entrar antes se não há sessão) e falha de
// conexão (tentar de novo com o mesmo link).
// Modo api: POST /auth/confirmar-email. Modo exemplo: simulado em conta-acoes.js (token "expirado" ou "usado" é link vencido).
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Chamada, PlacarMini, ResultadoEntrada } from '../componentes/Entrada.jsx';
import { PaginaEntrada } from '../componentes/Paginas.jsx';
import { Botao } from '../componentes/ui.jsx';
import { acoesConta } from '../conta-acoes.js';
import { EU } from '../dados.js';
import { API } from '../fonte.js';

// Canto de cima das telas de entrada: quem já confirmou segue para o Entrar.
const topoEntrar = () => (
  <>
    <span className="apoio esconde-celular">Já confirmou?</span>
    <Botao tipo="escuro" para="/entrar">
      Entrar
    </Botao>
  </>
);

// O link novo sai de Minha conta, que pede sessão: sem ela, vai direto ao Entrar.
const pedirOutro = () => (
  <Botao tipo="primario" bloco para={API && !EU.usuario ? '/entrar' : '/conta'}>
    Pedir outro link
  </Botao>
);

export default function ConfirmarEmail() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') || new URLSearchParams(search).get('token') || '');
  useEffect(() => {
    if (search || hash) navigate(pathname, { replace: true });
    // só ao abrir a tela
  }, []);
  const [fase, setFase] = useState(token ? 'confirmando' : 'incompleto'); // confirmando | ok | vencido | incompleto | falha
  const [texto, setTexto] = useState('');
  const [email, setEmail] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const pedido = useRef(null);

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
          setFase(erro.campo === 'token' ? 'vencido' : 'falha'); // só o link recusado precisa de outro link
        },
      );
  }, [token, tentativa]);

  return (
    <PaginaEntrada
      podio
      topoDireita={topoEntrar()}
      painel={<PlacarMini />}
      lateral={
        <Chamada destaque="Mesma conta." apoio="Seus posts, seus pontos e sua posição no placar continuam com você.">
          E-mail novo.
        </Chamada>
      }
    >
      {fase === 'confirmando' && (
        <section className="form-entrada" aria-labelledby="titulo-confirmar" aria-busy="true">
          <div className="pilha pilha--p">
            <h1 className="titulo" id="titulo-confirmar">
              Confirmando seu e-mail
            </h1>
            <p className="apoio" role="status">
              Só um instante.
            </p>
          </div>
        </section>
      )}
      {fase === 'ok' && (
        <ResultadoEntrada
          tipo="ok"
          icone="check"
          titulo="E-mail confirmado"
          acao={
            <Botao tipo="primario" bloco para="/entrar">
              Entrar
            </Botao>
          }
        >
          {email ? `Seu e-mail agora é ${email}. Use ele para entrar.` : 'Seu e-mail novo já vale. Use ele para entrar.'}
        </ResultadoEntrada>
      )}
      {fase === 'vencido' && (
        <ResultadoEntrada tipo="aviso" icone="relogio" titulo="Link vencido" acao={pedirOutro()}>
          {texto}
        </ResultadoEntrada>
      )}
      {fase === 'incompleto' && (
        <ResultadoEntrada icone="link" titulo="Link incompleto" acao={pedirOutro()}>
          Abra o link direto do <span className="inteiro">e-mail</span> que enviamos. Se ele não abrir, peça outro em Minha conta.
        </ResultadoEntrada>
      )}
      {fase === 'falha' && (
        <ResultadoEntrada
          tipo="aviso"
          icone="recarregar"
          titulo="Não deu para confirmar"
          acao={
            <Botao tipo="primario" bloco onClick={() => setTentativa((n) => n + 1)}>
              Tentar de novo
            </Botao>
          }
        >
          {texto}
        </ResultadoEntrada>
      )}
    </PaginaEntrada>
  );
}

import { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useSessao } from '../sessao.jsx';
import { CAMPOS_VAZIOS, conferir, conferirCampo, corpoDoEnvio } from './entrar/validacao.js';
import { CampoTexto } from './entrar/Campo.jsx';
import CampoSenha from './entrar/CampoSenha.jsx';
import EscolhaModo from './entrar/EscolhaModo.jsx';
import PainelBoasVindas from './entrar/PainelBoasVindas.jsx';
import { AlertaErro, BotaoEnviar, Carregando } from './entrar/Avisos.jsx';
import '../tokens-paleta-9.css';
import './entrar/entrar.css';

const TEXTOS = {
  entrar: {
    titulo: 'Entrar na sua conta',
    subtitulo: 'Use o e-mail e a senha que você cadastrou.',
    botao: 'Entrar',
    enviando: 'Entrando…',
    rota: '/auth/entrar',
  },
  cadastro: {
    titulo: 'Criar sua conta',
    subtitulo: 'Leva menos de um minuto. Você já começa a pontuar.',
    botao: 'Criar conta',
    enviando: 'Criando conta…',
    rota: '/auth/cadastro',
  },
};

/** Moldura da tela: painel de boas-vindas + cartão. */
function Moldura({ children }) {
  return (
    <div className="ent">
      <PainelBoasVindas />
      <section className="ent-cartao" aria-labelledby="ent-titulo">
        {children}
      </section>
    </div>
  );
}

export default function Entrar() {
  const { eu, entrou } = useSessao();
  const navegar = useNavigate();
  const destino = useLocation().state?.de ?? '/';
  const [modo, setModo] = useState('entrar');
  const [campos, setCampos] = useState(CAMPOS_VAZIOS);
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const form = useRef(null);
  const texto = TEXTOS[modo];
  const cadastro = modo === 'cadastro';

  if (eu) return <Navigate to={destino} replace />;
  if (eu === undefined) {
    return (
      <Moldura>
        <h1 id="ent-titulo" className="sr">
          Entrar
        </h1>
        <Carregando>Conferindo se você já está conectado…</Carregando>
      </Moldura>
    );
  }

  function focar(nome) {
    requestAnimationFrame(() => form.current?.elements.namedItem(nome)?.focus());
  }

  function trocarModo(novo) {
    setModo(novo);
    setErros({});
    setErroGeral('');
  }

  function mudar(e) {
    const { name, value } = e.target;
    setCampos((c) => ({ ...c, [name]: value }));
    if (erros[name]) setErros((x) => ({ ...x, [name]: undefined }));
  }

  // Ao sair de um campo já preenchido, avisa logo se ele está errado (campo vazio só é cobrado ao enviar).
  function aoSair(e) {
    const { name, value } = e.target;
    if (!value) return;
    const msg = conferirCampo(name, value, modo);
    setErros((x) => ({ ...x, [name]: msg ?? undefined }));
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErroGeral('');
    const encontrados = conferir(modo, campos);
    setErros(encontrados);
    const primeiro = Object.keys(encontrados)[0];
    if (primeiro) return focar(primeiro);

    setEnviando(true);
    try {
      const u = await api(texto.rota, { metodo: 'POST', corpo: corpoDoEnvio(modo, campos) });
      entrou(u);
      navegar(destino, { replace: true });
    } catch (err) {
      if (err.campo && err.campo in campos) {
        setErros({ [err.campo]: err.message });
        focar(err.campo);
      } else {
        setErroGeral(err.message);
      }
      setEnviando(false);
    }
  }

  const props = (nome) => ({ value: campos[nome], onChange: mudar, onBlur: aoSair, erro: erros[nome] });

  return (
    <Moldura>
      <div className="ent-cabecalho">
        <h1 id="ent-titulo">{texto.titulo}</h1>
        <p className="ent-subtitulo">{texto.subtitulo}</p>
      </div>

      <EscolhaModo modo={modo} aoTrocar={trocarModo} />

      <form ref={form} className="ent-form" onSubmit={enviar} noValidate aria-busy={enviando}>
        {cadastro && (
          <>
            <CampoTexto nome="nome" rotulo="Nome" autoComplete="name" {...props('nome')} />
            <CampoTexto
              nome="usuario"
              rotulo="@usuário"
              dica="De 3 a 20 letras, números ou _. Ex.: ana_dev"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              {...props('usuario')}
            />
          </>
        )}

        <CampoTexto
          nome="email"
          rotulo="E-mail"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck="false"
          {...props('email')}
        />

        <CampoSenha
          dica={cadastro ? 'Pelo menos 8 caracteres.' : undefined}
          autoComplete={cadastro ? 'new-password' : 'current-password'}
          {...props('senha')}
        />

        <AlertaErro>{erroGeral}</AlertaErro>

        <BotaoEnviar enviando={enviando} rotulo={texto.botao} rotuloEnviando={texto.enviando} />
      </form>

      <p className="ent-rodape">
        <Link to="/">Ver o feed sem entrar</Link>
      </p>
    </Moldura>
  );
}

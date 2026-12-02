// Cadastro final: 3 etapas (Sua conta, Seu perfil dev, Primeiro post +10 pts), sem terminal.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Entrada from '../componentes/Entrada.jsx';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Selo, Plataforma, Alerta, Avatar } from '../componentes/ui.jsx';
import { STACKS } from '../dados.js';
import { reconhecerLink } from './Postar.jsx';
import { useEstado } from '../estado.jsx';

const ETAPAS = [
  { nome: 'Sua conta', texto: 'Nome, e-mail e senha. Leva menos de um minuto.' },
  { nome: 'Seu perfil dev', texto: 'Stack, GitHub e uma frase sobre você. Dá para fazer depois.' },
  { nome: 'Primeiro post', texto: 'Compartilhe um link e ganhe +10 pts.' },
];
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Trilha({ atual }) {
  return (
    <ol className="trilha" aria-label="Etapas do cadastro">
      {ETAPAS.map((e, i) => {
        const estado = i < atual ? 'feita' : i === atual ? 'atual' : 'futura';
        return (
          <li key={e.nome} className={`trilha__passo trilha__passo--${estado}`} aria-current={i === atual ? 'step' : undefined}>
            <span className="trilha__numero" aria-hidden="true">
              {estado === 'feita' ? <Icone nome="check" classe="ic--p" /> : i + 1}
            </span>
            <span className="pilha pilha--p">
              <span className="subtitulo">
                {e.nome} {i === atual && <Selo tipo="vidro">agora</Selo>}
                {estado === 'feita' && <span className="sr-only">(feita)</span>}
              </span>
              <span className="legenda">{e.texto}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BarraEtapas({ atual }) {
  return (
    <div className="barra-etapas" aria-hidden="true">
      {ETAPAS.map((e, i) => (
        <span key={e.nome} className={i <= atual ? 'barra-etapas__feita' : ''} />
      ))}
    </div>
  );
}

function EtapaConta({ dados, setDados, avancar }) {
  const [erros, setErros] = useState({});
  const [ver, setVer] = useState(false);
  const req = [
    { nome: '8+ caracteres', ok: dados.senha.length >= 8 },
    { nome: 'uma letra', ok: /[a-zA-Z]/.test(dados.senha) },
    { nome: 'um número', ok: /\d/.test(dados.senha) },
  ];
  const mudar = (campo) => (e) => setDados({ ...dados, [campo]: campo === 'termos' ? e.target.checked : e.target.value });
  const enviar = (e) => {
    e.preventDefault();
    const n = {};
    if (dados.nome.trim().length < 2) n.nome = 'Conte como quer ser chamada ou chamado.';
    if (!EMAIL_OK.test(dados.email)) n.email = 'Digite um e-mail válido, como voce@exemplo.com.';
    if (!req.every((r) => r.ok)) n.senha = 'A senha precisa de 8 caracteres, uma letra e um número.';
    if (dados.confirmar !== dados.senha || !dados.confirmar) n.confirmar = 'As duas senhas precisam ser iguais.';
    if (!dados.termos) n.termos = 'Para criar a conta, aceite os termos.';
    setErros(n);
    const primeiro = Object.keys(n)[0];
    if (primeiro) document.getElementById(`cad-${primeiro}`)?.focus();
    else avancar();
  };
  return (
    <form className="pilha pilha--g" onSubmit={enviar} noValidate>
      <Campo id="cad-nome" rotulo="Nome" icone="perfil" autoComplete="name" placeholder="Ana Souza" value={dados.nome} onChange={mudar('nome')} erro={erros.nome} />
      <Campo id="cad-email" rotulo="E-mail" icone="email" type="email" autoComplete="email" placeholder="ana.souza@email.com" value={dados.email} onChange={mudar('email')} erro={erros.email} />
      <div className="pilha pilha--p">
        <Campo
          id="cad-senha"
          rotulo="Senha"
          icone="cadeado"
          type={ver ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Crie uma senha"
          value={dados.senha}
          onChange={mudar('senha')}
          erro={erros.senha}
          acao={
            <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
              {ver ? 'Ocultar' : 'Mostrar'}
            </button>
          }
        />
        <ul className="requisitos" aria-label="Requisitos da senha">
          {req.map((r) => (
            <li key={r.nome} data-ok={r.ok}>
              <Icone nome={r.ok ? 'check' : 'info'} classe="ic--p" />
              {r.nome}
              <span className="sr-only">{r.ok ? ' (ok)' : ' (falta)'}</span>
            </li>
          ))}
        </ul>
      </div>
      <Campo id="cad-confirmar" rotulo="Confirmar senha" icone="cadeado" type={ver ? 'text' : 'password'} autoComplete="new-password" placeholder="Repita a senha" value={dados.confirmar} onChange={mudar('confirmar')} erro={erros.confirmar} />
      <div className="pilha pilha--p">
        <div className="caixa-marcar">
          <input id="cad-termos" type="checkbox" checked={dados.termos} onChange={mudar('termos')} aria-invalid={erros.termos ? true : undefined} aria-describedby={erros.termos ? 'cad-termos-erro' : undefined} />
          <label htmlFor="cad-termos">
            Li e aceito os <Link to="/cadastro">Termos de uso</Link> e a <Link to="/cadastro">Política de privacidade</Link>.
          </label>
        </div>
        {erros.termos && (
          <p className="campo__ajuda erro-texto" id="cad-termos-erro" role="alert">
            <Icone nome="alerta" classe="ic--p" />
            {erros.termos}
          </p>
        )}
      </div>
      <Botao tipo="primario" bloco type="submit" iconeFim="direita">
        Criar conta
      </Botao>
    </form>
  );
}

function EtapaPerfil({ dados, setDados, avancar, voltar }) {
  const alternar = (s) => setDados({ ...dados, stack: dados.stack.includes(s) ? dados.stack.filter((x) => x !== s) : [...dados.stack, s] });
  const iniciais = dados.nome.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'VC';
  return (
    <form
      className="pilha pilha--g"
      onSubmit={(e) => {
        e.preventDefault();
        avancar();
      }}
    >
      <div className="linha">
        <Avatar pessoa={{ iniciais, eu: true }} tamanho="g" />
        <div className="pilha pilha--p cresce">
          <p className="subtitulo">{dados.nome || 'Seu nome'}</p>
          <p className="legenda">A foto pode vir depois. Até lá, usamos suas iniciais.</p>
        </div>
      </div>
      <fieldset className="grupo">
        <legend className="campo__rotulo">Sua stack</legend>
        <p className="legenda">Escolha até 5. Ajuda a montar o seu feed.</p>
        <div className="linha linha--p">
          {STACKS.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={dados.stack.includes(s)} onClick={() => alternar(s)} disabled={!dados.stack.includes(s) && dados.stack.length >= 5}>
              {s}
            </button>
          ))}
        </div>
      </fieldset>
      <Campo rotulo="Usuário do GitHub" icone="github" placeholder="anasouza-dev" autoComplete="username" value={dados.github} onChange={(e) => setDados({ ...dados, github: e.target.value })} ajuda="Opcional. Aparece no seu perfil público." />
      <Campo rotulo="Uma frase sobre você" multilinha maxLength={140} contador={`${dados.bio.length}/140`} placeholder="Dev back-end, escrevo sobre Node e testes." value={dados.bio} onChange={(e) => setDados({ ...dados, bio: e.target.value })} />
      <div className="acoes-form">
        <Botao tipo="secundario" icone="esquerda" onClick={voltar}>
          Voltar
        </Botao>
        <Botao tipo="primario" type="submit" iconeFim="direita">
          Continuar
        </Botao>
      </div>
      <button type="button" className="btn btn--texto alinha-centro" onClick={avancar}>
        Pular por agora
      </button>
    </form>
  );
}

function EtapaPost({ voltar, concluir }) {
  const [link, setLink] = useState('');
  const [tocado, setTocado] = useState(false);
  const rede = reconhecerLink(link);
  const erro = tocado && link && !rede ? 'Use um link público do LinkedIn, Instagram, Dev.to ou X.' : '';
  return (
    <form
      className="pilha pilha--g"
      onSubmit={(e) => {
        e.preventDefault();
        setTocado(true);
        if (rede) concluir(true);
      }}
      noValidate
    >
      <Alerta tipo="ok" icone="premio">
        Seu primeiro post vale <strong>+10 pts</strong>. Ele entra no feed e já conta para o placar da semana.
      </Alerta>
      <Campo
        rotulo="Link do post"
        icone="link"
        type="url"
        inputMode="url"
        placeholder="https://… cole o link do seu post"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onBlur={() => setTocado(true)}
        erro={erro}
        ok={!!rede}
        ajuda={rede ? `${rede.nome} reconhecido · link público.` : 'Vale post público do LinkedIn, Instagram, Dev.to ou X.'}
      />
      {rede && (
        <div className="card previa-mini">
          <div className="linha entre">
            <span className="rotulo rotulo--neutro">Prévia no feed</span>
            <Plataforma id={rede.id} />
          </div>
          <p className="subtitulo">Seu post vai aparecer assim para a comunidade</p>
          <p className="legenda">O título e a descrição você ajusta depois, em Postar link.</p>
        </div>
      )}
      <div className="acoes-form">
        <Botao tipo="secundario" icone="esquerda" onClick={voltar}>
          Voltar
        </Botao>
        <Botao tipo="primario" type="submit" icone="raio">
          Publicar e ganhar +10
        </Botao>
      </div>
      <button type="button" className="btn btn--texto alinha-centro" onClick={() => concluir(false)}>
        Pular e ir para o feed
      </button>
    </form>
  );
}

export default function Cadastro() {
  const navegar = useNavigate();
  const { postar, avisar } = useEstado();
  const [etapa, setEtapa] = useState(0);
  const [dados, setDados] = useState({ nome: '', email: '', senha: '', confirmar: '', termos: false, stack: [], github: '', bio: '' });
  const titulos = ['Comece a pontuar', 'Mostre o seu lado dev', 'Seu primeiro post'];
  const ir = (n) => {
    setEtapa(n);
    setTimeout(() => document.getElementById('titulo-cadastro')?.focus(), 0);
  };
  const concluir = (publicou) => {
    if (publicou) {
      postar();
      avisar('Post publicado no feed', 10);
    }
    navegar('/feed');
  };
  return (
    <Entrada
      topoDireita={
        <>
          <span className="apoio esconde-celular">Já tem conta?</span>
          <Botao tipo="secundario" para="/entrar">
            Entrar
          </Botao>
        </>
      }
      painel={
        <div className="pilha pilha--g cadastro-painel">
          <Selo tipo="vidro">Novo · placar zera toda segunda</Selo>
          <Trilha atual={etapa} />
        </div>
      }
      lateral={
        <div className="pilha pilha--g">
          <p className="rotulo">Criar conta</p>
          <p className="frase-entrada">
            Crie sua conta. <span className="destaque">Entre no placar.</span>
          </p>
          <p className="apoio">Divulgue seus posts de tecnologia, engaje nos posts dos colegas e ganhe pontos a cada interação.</p>
        </div>
      }
    >
      <section className="card card--vidro form-entrada" aria-labelledby="titulo-cadastro">
        <BarraEtapas atual={etapa} />
        <div className="pilha pilha--p">
          <p className="rotulo">
            Passo {etapa + 1} de 3 · {ETAPAS[etapa].nome}
          </p>
          <h1 className="titulo" id="titulo-cadastro" tabIndex={-1}>
            {titulos[etapa]}
          </h1>
        </div>
        {etapa === 0 && <EtapaConta dados={dados} setDados={setDados} avancar={() => ir(1)} />}
        {etapa === 1 && <EtapaPerfil dados={dados} setDados={setDados} avancar={() => ir(2)} voltar={() => ir(0)} />}
        {etapa === 2 && <EtapaPost voltar={() => ir(1)} concluir={concluir} />}
      </section>
    </Entrada>
  );
}

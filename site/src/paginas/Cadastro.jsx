// Cadastro final: 3 etapas (Sua conta, Seu perfil dev, Primeiro post), sem terminal.
// Modo api: a conta é criada no backend ao fim da etapa 2 (ele pede o @usuario junto com nome, e-mail e senha); a etapa 3
// publica o post de verdade. Cargo, stack e redes não existem no backend: no modo api essas partes não aparecem.
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PaginaEntrada, BarraPassos } from '../componentes/Paginas.jsx';
import Icone from '../componentes/Icone.jsx';
import { Adesivos, Botao, Campo, Selo, Avatar, Chips, AvisoEnvio } from '../componentes/ui.jsx';
import { STACKS, CARGOS, REDES_PERFIL, USUARIOS_EM_USO, REGRAS, EU, comPts, primeiroGrafema } from '../dados.js';
import { reconhecerLink, Previa } from '../componentes/Post.jsx';
import { useEstado, useEnvio } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { esquecerRascunho, useRascunho } from '../sessao.js';

const ETAPAS = [
  { nome: 'Sua conta', texto: 'Nome, e-mail e senha. Leva menos de um minuto.' },
  { nome: 'Seu perfil dev', texto: '@usuario, área, stack e redes. Dá para fazer depois.' },
  { nome: 'Primeiro post', texto: 'Poste o link de um post seu e entre no placar de criador.' },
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
    // sem frase: o que falta já aparece nos requisitos logo abaixo, que ficam em vermelho
    if (!req.every((r) => r.ok)) n.senha = true;
    if (!dados.confirmar) n.confirmar = 'Repita a senha.';
    else if (dados.confirmar !== dados.senha) n.confirmar = 'As duas senhas precisam ser iguais.';
    if (!dados.termos) n.termos = 'Para criar a conta, aceite os termos.';
    setErros(n);
    const primeiro = Object.keys(n)[0];
    if (primeiro) document.getElementById(`cad-${primeiro}`)?.focus();
    else avancar();
  };
  return (
    <form className="pilha pilha--g" onSubmit={enviar} noValidate>
      {/* no computador os campos vêm em pares (nome e e-mail, senha e confirmação), para o formulário não ficar alto como no celular */}
      <div className="form-entrada__par">
      <Campo id="cad-nome" rotulo="Nome" icone="perfil" autoComplete="name" placeholder="Ana Souza" value={dados.nome} onChange={mudar('nome')} erro={erros.nome} />
      <Campo id="cad-email" rotulo="E-mail" icone="email" type="email" autoComplete="email" placeholder="ana.souza@email.com" value={dados.email} onChange={mudar('email')} erro={erros.email} />
      </div>
      <div className="form-entrada__par">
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
          aria-describedby="cad-senha-requisitos"
          acao={
            <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
              {ver ? 'Ocultar' : 'Mostrar'}
            </button>
          }
        />
        <ul className="requisitos" id="cad-senha-requisitos" aria-label="Requisitos da senha">
          {req.map((r) => (
            <li key={r.nome} data-ok={r.ok} data-erro={erros.senha && !r.ok ? true : undefined}>
              <Icone nome={r.ok ? 'check' : 'info'} classe="ic--p" />
              {r.nome}
              <span className="sr-only">{r.ok ? ' (ok)' : ' (falta)'}</span>
            </li>
          ))}
        </ul>
      </div>
      <Campo id="cad-confirmar" rotulo="Confirmar senha" icone="cadeado" type={ver ? 'text' : 'password'} autoComplete="new-password" placeholder="Repita a senha" value={dados.confirmar} onChange={mudar('confirmar')} erro={erros.confirmar} />
      </div>
      <div className="pilha pilha--p">
        <div className="caixa-marcar">
          <label className="caixa-marcar__alvo">
            <input id="cad-termos" type="checkbox" checked={dados.termos} onChange={mudar('termos')} aria-labelledby="cad-termos-texto" aria-invalid={erros.termos ? true : undefined} aria-describedby={erros.termos ? 'cad-termos-erro' : undefined} />
          </label>
          {/* um rótulo só (aria-labelledby): o texto tem links e não fica dentro de um segundo <label>; o alvo de 44 continua no <label> da caixa.
              Os links abrem em outra aba para não perder o que já foi digitado no cadastro. */}
          <p id="cad-termos-texto">
            Li e aceito os <Link to="/termos" target="_blank" rel="noopener" className="link-toque">Termos de uso</Link> e a <Link to="/privacidade" target="_blank" rel="noopener" className="link-toque">Política de privacidade</Link>.
          </p>
        </div>
        {erros.termos && (
          <p className="campo__ajuda erro-texto" id="cad-termos-erro" role="alert">
            <Icone nome="alerta" classe="ic--p" />
            {erros.termos}
          </p>
        )}
      </div>
      <Botao tipo="primario" bloco type="submit" iconeFim="direita">
        {API ? 'Continuar' : 'Criar conta'}
      </Botao>
    </form>
  );
}

// O mesmo @usuario que o backend aceita: 3 a 20 letras, números ou _ (aqui, só minúsculas).
const USUARIO_OK = /^[a-z0-9_]{3,20}$/;

// Aceita só o nome (anasouza) ou o link completo da própria rede (linkedin.com/in/anasouza).
function linkDeRedeOk(rede, valor) {
  const v = valor.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (!v) return true;
  if (/^[a-z0-9._-]{2,40}$/.test(v)) return true;
  return v.startsWith(rede.prefixo) && v.length > rede.prefixo.length;
}

function iniciaisDe(nome) {
  return nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(primeiroGrafema).join('').toUpperCase() || 'VC';
}

function EtapaPerfil({ dados, setDados, avancar, voltar }) {
  const [erros, setErros] = useState({});
  const envio = useEnvio();
  const mudar = (campo) => (e) => setDados({ ...dados, [campo]: e.target.value });
  const mudarRede = (id) => (e) => setDados({ ...dados, redes: { ...dados.redes, [id]: e.target.value } });
  const alternar = (s) => setDados({ ...dados, stack: dados.stack.includes(s) ? dados.stack.filter((x) => x !== s) : [...dados.stack, s] });
  const enviar = (e) => {
    e.preventDefault();
    const n = {};
    const u = dados.usuario.trim().replace(/^@/, '').toLowerCase();
    if (!USUARIO_OK.test(u)) n.usuario = 'Use de 3 a 20 letras minúsculas, números ou _.';
    else if (!API && USUARIOS_EM_USO.includes(u)) n.usuario = `@${u} já está em uso. Tente outro, como @${u}_dev.`;
    if (!API) {
      REDES_PERFIL.forEach((r) => {
        if (!linkDeRedeOk(r, dados.redes[r.id] || '')) n[`rede-${r.id}`] = `Link do ${r.rotulo} inválido. Use ${r.prefixo}seu-usuario ou só o usuário.`;
      });
    }
    setErros(n);
    const primeiro = Object.keys(n)[0];
    if (primeiro) document.getElementById(`cad-${primeiro}`)?.focus();
    else if (!API) avancar();
    else if (!envio.enviando) {
      // modo api: cria a conta agora; @ ou e-mail em uso voltam do servidor e aparecem no campo
      envio.enviar('cadastro', avancar, servidor.cadastrar({ nome: dados.nome.trim(), usuario: u, email: dados.email.trim(), senha: dados.senha, aceitouTermos: dados.termos }));
    }
  };
  const recusa = envio.recusado;
  const erroUsuario = erros.usuario || (recusa?.campo === 'usuario' ? recusa.message : undefined);
  return (
    <form className="pilha pilha--g" onSubmit={enviar} noValidate>
      <div className="linha">
        <Avatar pessoa={{ iniciais: iniciaisDe(dados.nome), eu: true }} tamanho="g" iniciais />
        <div className="pilha pilha--p cresce">
          <p className="subtitulo">{dados.nome || 'Seu nome'}</p>
          <p className="legenda">A foto pode vir depois. Até lá, usamos suas iniciais.</p>
        </div>
      </div>
      <Campo
        id="cad-usuario"
        rotulo="Seu @usuario"
        icone="perfil"
        autoComplete="username"
        placeholder="anasouza"
        value={dados.usuario}
        onChange={mudar('usuario')}
        readOnly={envio.enviando}
        erro={erroUsuario}
        ajuda="Aparece no seu perfil público e nos comentários."
      />
      {API ? (
        <AvisoEnvio envio={recusa?.campo === 'usuario' ? { falhou: false } : envio} falha="Não deu para criar a conta: a conexão falhou. É só tentar de novo." />
      ) : (
        <>
      <fieldset className="grupo">
        <legend className="grupo__titulo">Cargo ou área</legend>
        <Chips rotulo="Cargo ou área" opcoes={CARGOS.map((c) => ({ valor: c, nome: c }))} valor={dados.cargo} onChange={(c) => setDados({ ...dados, cargo: c })} />
      </fieldset>
      <fieldset className="grupo">
        <legend className="grupo__titulo">Sua stack principal</legend>
        <p className="legenda">Escolha até 5. Ajuda a montar o seu feed.</p>
        <div className="chips">
          {STACKS.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={dados.stack.includes(s)} onClick={() => alternar(s)} disabled={!dados.stack.includes(s) && dados.stack.length >= 5}>
              {s}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="grupo">
        <legend className="grupo__titulo">Suas redes (opcional)</legend>
        <div className="grade-redes">
          {REDES_PERFIL.map((r) => (
            <Campo
              key={r.id}
              id={`cad-rede-${r.id}`}
              rotulo={r.rotulo}
              icone="link"
              placeholder={`${r.prefixo}${r.exemplo}`}
              value={dados.redes[r.id] || ''}
              onChange={mudarRede(r.id)}
              erro={erros[`rede-${r.id}`]}
            />
          ))}
        </div>
      </fieldset>
        </>
      )}
      <div className="acoes-form">
        <Botao tipo="texto" icone="esquerda" onClick={voltar} disabled={envio.enviando}>
          Voltar
        </Botao>
        <Botao tipo="primario" type="submit" iconeFim="direita" carregando={envio.enviando}>
          {envio.enviando ? 'Criando a conta' : API ? 'Criar conta' : 'Continuar'}
        </Botao>
      </div>
      {/* modo api: sem o @usuario não há conta, então não dá para pular */}
      {!API && (
        <button type="button" className="btn btn--texto" onClick={avancar}>
          Pular por agora
        </button>
      )}
    </form>
  );
}

function EtapaPost({ dados, voltar, concluir }) {
  // Os mesmos rascunhos do Postar: se a sessão vence aqui, a conta já existe, e é lá que o texto volta.
  const [link, setLink] = useRascunho('postar:link', '', { fica: true });
  const [titulo, setTitulo] = useRascunho('postar:titulo', '', { fica: true });
  const [descricao, setDescricao] = useRascunho('postar:resumo', '', { fica: true });
  const post = { link, titulo, descricao };
  const [erros, setErros] = useState({});
  const envio = useEnvio();
  const rede = reconhecerLink(post.link);
  const mudar = (campo) => (e) => ({ link: setLink, titulo: setTitulo, descricao: setDescricao })[campo](e.target.value);
  const autor = { ...EU, nome: dados.nome || EU.nome, usuario: dados.usuario.replace(/^@/, '') || EU.usuario, iniciais: iniciaisDe(dados.nome || EU.nome) };
  const enviar = (e) => {
    e.preventDefault();
    if (envio.enviando) return;
    const n = {};
    const { tituloMax, descricaoMax } = REGRAS.texto;
    if (!rede) n.link = API ? 'Link inválido. Cole o endereço completo do post.' : 'Link inválido. Use um link público do LinkedIn, Instagram, Dev.to ou X.';
    if (post.titulo.trim().length < 3) n.titulo = 'Dê um título com pelo menos 3 letras.';
    if (post.titulo.length > tituloMax) n.titulo = `O título passou de ${tituloMax} caracteres. Corte ${post.titulo.length - tituloMax}.`;
    if (post.descricao.length > descricaoMax) n.descricao = `A descrição passou de ${descricaoMax} caracteres. Corte ${post.descricao.length - descricaoMax}.`;
    setErros(n);
    const primeiro = Object.keys(n)[0];
    if (primeiro) document.getElementById(`cad-post-${primeiro}`)?.focus();
    // com ?rede=falha o post não sai: link, título e descrição ficam no formulário e o botão vira "Tentar de novo"
    else {
      const espera = API ? servidor.postar({ url: post.link, titulo: post.titulo.trim(), descricao: post.descricao.trim() }) : undefined;
      espera?.then(() => esquecerRascunho('postar:link', 'postar:titulo', 'postar:resumo'), () => {});
      envio.enviar('cadastro-postar', () => concluir(true), espera);
    }
  };
  const ganho = REGRAS.pontos.publicarPost;
  const erroLink = erros.link || (envio.recusado?.campo === 'url' ? envio.recusado.message : undefined);
  return (
    <form className="pilha pilha--g" onSubmit={enviar} noValidate>
      {/* como no Postar: quem posta ganha com o que o post recebe (publicar rende REGRAS.pontos.publicarPost, 0 no padrão) */}
      <p className="legenda">
        Poste o link de um post seu e entre no placar de criador: cada comentário que ele receber vale +{comPts(REGRAS.pontos.comentarioRecebido)} e cada curtida, +{comPts(REGRAS.pontos.curtidaRecebida)}.
      </p>
      <Campo
        id="cad-post-link"
        rotulo="Link do post"
        icone="link"
        type="url"
        inputMode="url"
        placeholder="Cole o link do post"
        value={post.link}
        onChange={mudar('link')}
        readOnly={envio.enviando}
        erro={erroLink}
        ok={!!rede}
        ajuda={rede ? `${rede.nome} reconhecido · link público.` : API ? 'Cole o link público do seu post (LinkedIn, Instagram, Dev.to, X, YouTube, Medium, GitHub, TabNews ou blog).' : 'Cole o link público de um post do LinkedIn, Instagram, Dev.to ou X.'}
      />
      <Campo id="cad-post-titulo" rotulo="Título" placeholder="Título do seu post" value={post.titulo} onChange={mudar('titulo')} readOnly={envio.enviando} erro={erros.titulo} contador={`${post.titulo.length}/${REGRAS.texto.tituloMax}`} maxLength={REGRAS.texto.tituloMax} />
      <Campo
        id="cad-post-descricao"
        rotulo="Descrição curta"
        multilinha
        placeholder="Em uma ou duas frases, o que a pessoa vai aprender."
        value={post.descricao}
        onChange={mudar('descricao')}
        readOnly={envio.enviando}
        erro={erros.descricao}
        contador={`${post.descricao.length}/${REGRAS.texto.descricaoMax}`}
        maxLength={REGRAS.texto.descricaoMax}
      />
      <div className="pilha pilha--p">
        <span className="rotulo rotulo--neutro">Prévia no feed</span>
        <Previa rede={rede} titulo={post.titulo} resumo={post.descricao} autor={autor} />
      </div>
      <AvisoEnvio envio={envio.recusado?.campo === 'url' ? { falhou: false } : envio} falha="Não deu para publicar: a conexão falhou. O link, o título e a descrição continuam aqui; é só tentar de novo." />
      <div className="acoes-form">
        {/* modo api: a conta já foi criada na etapa 2; voltar não a desfaz */}
        {!API && (
        <Botao tipo="texto" icone="esquerda" onClick={voltar} disabled={envio.enviando}>
          Voltar
        </Botao>
        )}
        <Botao tipo="primario" type="submit" icone={envio.falhou ? 'recarregar' : 'raio'} carregando={envio.enviando}>
          {envio.enviando ? 'Publicando' : envio.falhou ? 'Tentar de novo' : ganho > 0 ? `Publicar e ganhar +${ganho}` : 'Publicar'}
        </Botao>
      </div>
      <button type="button" className="btn btn--texto" onClick={() => concluir(false)} disabled={envio.enviando}>
        Pular e ir para o feed
      </button>
    </form>
  );
}
export default function Cadastro() {
  const navegar = useNavigate();
  const { postar, avisar } = useEstado();
  const [busca] = useSearchParams();
  const pedida = Number(busca.get('etapa')) - 1;
  const [etapa, setEtapa] = useState(pedida >= 0 && pedida <= 2 ? pedida : 0);
  const [dados, setDados] = useState({ nome: '', email: '', senha: '', confirmar: '', termos: false, usuario: '', cargo: '', stack: [], redes: {} });
  const titulos = ['Comece a pontuar', 'Conte o que você faz', 'Seu primeiro post'];
  const ir = (n) => {
    setEtapa(n);
    setTimeout(() => document.getElementById('titulo-cadastro')?.focus(), 0);
  };
  const concluir = (publicou) => {
    // modo api: a conta nova entra no site do zero (o feed e a carteira carregam com a sessão dela)
    if (API) {
      servidor.recomecar('/feed');
      return;
    }
    if (publicou) {
      postar();
      avisar('Post publicado no feed', REGRAS.pontos.publicarPost || null);
    }
    navegar('/feed');
  };
  return (
    <PaginaEntrada
      topoDireita={
        <>
          <span className="apoio esconde-celular">Já tem conta?</span>
          <Botao tipo="escuro" para="/entrar">
            Entrar
          </Botao>
        </>
      }
      painel={
        <div className="pilha pilha--g cadastro-painel">
          <Selo tipo="vidro">O placar zera toda segunda</Selo>
          <Trilha atual={etapa} />
        </div>
      }
      lateral={
        <div className="pilha pilha--g">
          <p className="frase-entrada">
            Crie sua conta. <span className="destaque">Entre no placar.</span>
          </p>
          <Adesivos />
        </div>
      }
    >
      <section className="form-entrada" aria-labelledby="titulo-cadastro">
        <BarraPassos passos={ETAPAS.map((e) => e.nome)} atual={etapa} rotulo="Passos do cadastro" compacta />
        <div className="pilha pilha--p">
          <h1 className="titulo" id="titulo-cadastro" tabIndex={-1}>
            {titulos[etapa]}
          </h1>
        </div>
        {etapa === 0 && <EtapaConta dados={dados} setDados={setDados} avancar={() => ir(1)} />}
        {etapa === 1 && <EtapaPerfil dados={dados} setDados={setDados} avancar={() => ir(2)} voltar={() => ir(0)} />}
        {etapa === 2 && <EtapaPost dados={dados} voltar={() => ir(1)} concluir={concluir} />}
        <p className="legenda centro troca-entrada">
          Já tem conta? <Link to="/entrar" className="link-toque">Entrar</Link>
        </p>
      </section>
    </PaginaEntrada>
  );
}

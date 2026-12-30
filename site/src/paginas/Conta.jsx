// Minha conta: nome e bio, e-mail, troca de senha, aparelhos conectados, cópia dos dados e excluir a conta (só no modo api).
// E-mail e senha ficam em uma linha cada; os campos só abrem em "Trocar". Modo api: PUT /auth/perfil, PUT /auth/senha,
// GET /auth/sessoes e POST /auth/sair-dos-outros. Modo exemplo: as mesmas ações simuladas aqui, sem servidor.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alerta, Botao, Campo, Carregando, Erro } from '../componentes/ui.jsx';
import { Modal } from '../componentes/ui-telas.jsx';
import { PaginaConteudo } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import MenuConta from '../componentes/MenuConta.jsx';
import FotoDePerfil from '../componentes/FotoDePerfil.jsx';
import { EU, plural, iniciaisDe } from '../dados.js';
import { API, servidor } from '../fonte.js';
import { acoesConta } from '../conta-acoes.js';
import { semPartir } from '../sem-partir.jsx';
import { esquecerRascunho, useRascunho } from '../sessao.js';
import '../estilos/conta.css';

const NOME_MIN = 2;
const NOME_MAX = 60;
const BIO_MAX = 160;
const SENHA_MIN = 8;
const SENHA_MAX = 128;

const iniciais = (nome) => iniciaisDe(nome) || '?';

// Modo exemplo: o que o backend faria, só na memória da página.
let outrosSimulados = 2;
const simulado = {
  salvarPerfil: async ({ nome, bio }) => Object.assign(EU, { nome, bio, iniciais: iniciais(nome) }),
  trocarSenha: async () => {
    const encerradas = outrosSimulados;
    outrosSimulados = 0;
    return { encerradas };
  },
  aparelhos: async () => ({ outras: outrosSimulados }),
  sairDosOutros: async () => {
    const encerradas = outrosSimulados;
    outrosSimulados = 0;
    return { encerradas };
  },
  baixarCopia: async () => {
    const { nome, usuario, bio, email } = EU;
    return { blob: new Blob([JSON.stringify({ perfil: { nome, usuario, bio }, email }, null, 2)], { type: 'application/json' }) };
  },
};
const acoes = () => (API ? servidor : simulado);

const aparelhos = (n) => plural(n, 'aparelho', 'aparelhos');

// Chamada que mostra "enviando" no botão e devolve o erro do servidor (com a mensagem em português) sem derrubar a tela.
function useAcao() {
  const [enviando, setEnviando] = useState(false);
  const vivo = useRef(true);
  const emVoo = useRef(false); // trava síncrona: dois cliques ou dois Enter no mesmo instante saem como um envio só
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const executar = useCallback(async (fazer) => {
    if (emVoo.current) return { ok: false, ignorado: true };
    emVoo.current = true;
    setEnviando(true);
    try {
      return { ok: true, valor: await fazer() };
    } catch (erro) {
      return { ok: false, erro };
    } finally {
      emVoo.current = false;
      if (vivo.current) setEnviando(false);
    }
  }, []);
  return { enviando, executar };
}

// Regiões vivas sempre presentes (o leitor de tela só anuncia o que muda dentro delas): avisos e sucessos em "status", erros em "alert".
function Resultado({ resultado }) {
  const erro = resultado?.tipo === 'erro';
  return (
    <>
      <div role="status">{resultado && !erro && <Alerta tipo={resultado.tipo} papel={false}>{resultado.texto}</Alerta>}</div>
      <div role="alert">{erro && <Alerta tipo="erro" papel={false}>{resultado.texto}</Alerta>}</div>
    </>
  );
}

// Cabeça de uma seção: título, legenda e situação de agora, com a ação dela à direita (no celular, embaixo).
function Cabeca({ id, titulo, legenda, situacao, acao }) {
  return (
    <div className="linha entre">
      <div className="pilha pilha--p lista-admin__texto">
        <h2 className="rotulo" id={id}>
          {titulo}
        </h2>
        <p className="legenda">{legenda}</p>
        {situacao && (
          <p className="legenda">
            <strong>{situacao}</strong>
          </p>
        )}
      </div>
      {acao}
    </div>
  );
}

// Abre e fecha os campos de uma troca (e-mail ou senha). Ao abrir, o foco vai para o primeiro campo; ao fechar, `limpar` apaga o que foi digitado.
function useTroca({ primeiroCampo, rotulo, fechar, enviando, limpar }) {
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    const campo = document.getElementById(primeiroCampo);
    campo?.focus({ preventScroll: true });
    // a página rola só o que falta para o formulário, até o botão, ficar acima da barra de baixo (scroll-padding, em base.css)
    campo?.form.scrollIntoView?.({ block: 'nearest' });
  }, [aberta, primeiroCampo]);
  const alternar = () => {
    if (enviando) return;
    if (aberta) limpar();
    setAberta(!aberta);
  };
  const botao = (
    <Botao tipo={aberta ? 'texto' : 'secundario'} onClick={alternar} aria-disabled={enviando || undefined}>
      {aberta ? (
        <>
          Fechar <span className="sr-only">{fechar}</span>
        </>
      ) : (
        rotulo
      )}
    </Botao>
  );
  return { aberta, botao };
}

function CartaoPerfil() {
  const [nome, setNome] = useRascunho('conta:nome', EU.nome || '', { fica: true });
  const [bio, setBio] = useRascunho('conta:bio', EU.bio || '', { fica: true });
  const [erros, setErros] = useState({});
  const [resultado, setResultado] = useState(null); // { tipo: 'ok' | 'erro', texto }
  const { enviando, executar } = useAcao();

  const salvar = async (e) => {
    e.preventDefault();
    const nomeLimpo = nome.trim();
    const bioLimpa = bio.trim().replace(/\s+/g, ' ');
    const novos = {};
    if (!nomeLimpo) novos.nome = 'Informe seu nome.';
    else if (nomeLimpo.length < NOME_MIN || nomeLimpo.length > NOME_MAX) novos.nome = `O nome deve ter de ${NOME_MIN} a ${NOME_MAX} caracteres.`;
    if (bioLimpa.length > BIO_MAX) novos.bio = `A bio pode ter até ${BIO_MAX} caracteres.`;
    setErros(novos);
    setResultado(null);
    if (Object.keys(novos).length) {
      document.getElementById(novos.nome ? 'conta-nome' : 'conta-bio')?.focus();
      return;
    }
    const r = await executar(() => acoes().salvarPerfil({ nome: nomeLimpo, bio: bioLimpa }));
    if (r.ignorado) return;
    if (r.ok) {
      // o servidor ainda limpa o texto (espaços repetidos, caracteres invisíveis): os campos mostram o que ficou guardado
      setNome(r.valor?.nome ?? nomeLimpo);
      setBio(r.valor?.bio ?? bioLimpa);
      esquecerRascunho('conta:nome', 'conta:bio');
      setResultado({ tipo: 'ok', texto: 'Perfil salvo. Seu nome e sua bio já aparecem assim para a comunidade.' });
      return;
    }
    const { campo, message } = r.erro;
    if (campo === 'nome' || campo === 'bio') {
      setErros({ [campo]: message });
      document.getElementById(`conta-${campo}`)?.focus();
    } else setResultado({ tipo: 'erro', texto: message });
  };

  return (
    <section className="card" aria-labelledby="conta-perfil">
      <form className="conta" onSubmit={salvar} noValidate>
        <div className="pilha pilha--g">
          <Cabeca id="conta-perfil" titulo="Perfil" legenda="Como a comunidade vê você. O @usuário não muda." />
          <FotoDePerfil />
        </div>
        <div className="pilha pilha--g">
          <Campo
            id="conta-nome"
            rotulo="Nome"
            icone="perfil"
            autoComplete="name"
            maxLength={NOME_MAX}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            erro={erros.nome}
            required
          />
          <Campo
            id="conta-bio"
            rotulo="Bio"
            multilinha
            rows={3}
            maxLength={BIO_MAX}
            contador={`${bio.length}/${BIO_MAX}`}
            ajuda="Uma frase sobre você. Aparece no seu perfil."
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            erro={erros.bio}
          />
          <Resultado resultado={resultado} />
          <div className="linha">
            <Botao tipo="primario" type="submit" carregando={enviando} aria-disabled={enviando || undefined}>
              {enviando ? 'Salvando' : 'Salvar perfil'}
            </Botao>
          </div>
        </div>
      </form>
    </section>
  );
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mudar o e-mail: pede a senha atual; o e-mail só muda depois que a pessoa abre o link enviado ao e-mail novo.
function CartaoEmail() {
  const [emailNovo, setEmailNovo] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [resultado, setResultado] = useState(null);
  const [pendente, setPendente] = useState(EU.emailPendente || null);
  const { enviando, executar } = useAcao();
  const trava = useRef(false);
  const ids = { emailNovo: 'conta-email-novo', senhaAtual: 'conta-email-senha' };
  const cancelando = useAcao();
  const [naoCancelou, setNaoCancelou] = useState('');
  const { aberta, botao } = useTroca({
    primeiroCampo: ids.emailNovo,
    rotulo: 'Trocar e-mail',
    fechar: 'a troca de e-mail',
    enviando,
    limpar: () => {
      setEmailNovo('');
      setSenha('');
      setVer(false);
      setErros({});
      setResultado(null);
    },
  });

  // Cancelar a troca pendente: o link mandado ao e-mail novo deixa de valer (se não foi você que pediu).
  const cancelar = async () => {
    setNaoCancelou('');
    const r = await cancelando.executar(() => acoesConta().cancelarTrocaEmail());
    if (r.ignorado) return; // o segundo clique: quem responde é o primeiro
    if (r.ok) {
      setPendente(null);
      setResultado({ tipo: 'ok', texto: 'Troca cancelada. O link enviado ao e-mail novo não vale mais.' });
    } else setNaoCancelou(r.erro.message); // a troca continua pendente, com o botão para tentar de novo
  };

  const trocar = async (e) => {
    e.preventDefault();
    if (trava.current) return;
    const limpo = emailNovo.trim();
    const novos = {};
    if (!EMAIL_OK.test(limpo)) novos.emailNovo = 'Digite um e-mail válido, como voce@exemplo.com.';
    else if (EU.email && limpo.toLowerCase() === EU.email.toLowerCase()) novos.emailNovo = 'Este já é o seu e-mail.';
    if (!senha) novos.senhaAtual = 'Digite sua senha atual.';
    setErros(novos);
    setResultado(null);
    const primeiro = ['emailNovo', 'senhaAtual'].find((c) => novos[c]);
    if (primeiro) {
      document.getElementById(ids[primeiro])?.focus();
      return;
    }
    trava.current = true;
    const r = await executar(() => acoesConta().mudarEmail({ senhaAtual: senha, emailNovo: limpo }));
    trava.current = false;
    if (r.ok) {
      setSenha('');
      setEmailNovo('');
      setPendente(r.valor.emailNovo);
      setResultado({ tipo: 'ok', texto: `Enviamos um link para ${r.valor.emailNovo}. Seu e-mail só muda depois que você abrir o link.` });
      return;
    }
    const { campo, message, status } = r.erro;
    if (campo && ids[campo]) {
      setErros({ [campo]: message });
      document.getElementById(ids[campo])?.focus();
    } else if (campo === 'email') {
      setErros({ emailNovo: message });
      document.getElementById(ids.emailNovo)?.focus();
    } else setResultado({ tipo: status === 429 ? 'aviso' : 'erro', texto: message });
  };

  return (
    <section className="pilha pilha--g" aria-labelledby="conta-email">
      <Cabeca
        id="conta-email"
        titulo="E-mail"
        legenda={
          <>
            Você entra com <strong>{EU.email || 'o e-mail da conta'}</strong>. Para trocar, enviamos um link ao <span className="inteiro">e-mail novo</span>.
          </>
        }
        acao={botao}
      />
      {pendente && !resultado && (
        <Alerta tipo="info">
          <div className="linha entre">
            <p className="lista-admin__texto">
              Falta confirmar {pendente}. Abra o link que enviamos para esse <span className="inteiro">e-mail</span>; até lá, vale o atual.
            </p>
            <Botao tipo="secundario" onClick={cancelar} carregando={cancelando.enviando} aria-disabled={cancelando.enviando || undefined}>
              {cancelando.enviando ? 'Cancelando' : 'Cancelar troca'}
            </Botao>
          </div>
        </Alerta>
      )}
      {pendente && !resultado && naoCancelou && <Alerta tipo="erro">{naoCancelou}</Alerta>}
      {!aberta && resultado && <Alerta tipo={resultado.tipo}>{semPartir(resultado.texto)}</Alerta>}
      {aberta && (
        <form className="pilha pilha--g" onSubmit={trocar} noValidate>
          <div className="grade-2">
            <Campo
              id={ids.emailNovo}
              rotulo="E-mail novo"
              icone="email"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              value={emailNovo}
              onChange={(e) => setEmailNovo(e.target.value)}
              erro={erros.emailNovo}
              required
            />
            <Campo
              id={ids.senhaAtual}
              rotulo="Sua senha"
              icone="cadeado"
              type={ver ? 'text' : 'password'}
              autoComplete="current-password"
              ajuda={<>Pedimos a senha para ninguém trocar o seu <span className="inteiro">e-mail</span> por você.</>}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              erro={erros.senhaAtual}
              required
              acao={
                <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
                  {ver ? 'Ocultar' : 'Mostrar'}
                </button>
              }
            />
          </div>
          {resultado && <Alerta tipo={resultado.tipo}>{semPartir(resultado.texto)}</Alerta>}
          <div className="linha">
            <Botao tipo="secundario" type="submit" carregando={enviando} aria-disabled={enviando || undefined}>
              {enviando ? 'Enviando' : 'Enviar link ao e-mail novo'}
            </Botao>
          </div>
        </form>
      )}
    </section>
  );
}

function CartaoSenha({ aoTrocar }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ver, setVer] = useState(false);
  const [erros, setErros] = useState({});
  const [resultado, setResultado] = useState(null);
  const { enviando, executar } = useAcao();
  const [bloqueado, setBloqueado] = useState(false); // 429: o botão fica desligado até o fim da espera
  const esperaRef = useRef(null);
  useEffect(() => () => clearTimeout(esperaRef.current), []);
  const ids = { senhaAtual: 'conta-senha-atual', senhaNova: 'conta-senha-nova', repetir: 'conta-senha-repetir' };
  const { aberta, botao } = useTroca({
    primeiroCampo: ids.senhaAtual,
    rotulo: 'Trocar senha',
    fechar: 'a troca de senha',
    enviando,
    limpar: () => {
      setAtual('');
      setNova('');
      setRepetir('');
      setVer(false);
      setErros({});
      if (!bloqueado) setResultado(null); // durante a espera do 429, o motivo continua à vista
    },
  });

  const trocar = async (e) => {
    e.preventDefault();
    const novos = {};
    if (!atual) novos.senhaAtual = 'Informe sua senha atual.';
    if (!nova) novos.senhaNova = 'Crie uma senha.';
    else if (nova.length < SENHA_MIN) novos.senhaNova = `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
    else if (nova.length > SENHA_MAX) novos.senhaNova = `A senha pode ter no máximo ${SENHA_MAX} caracteres.`;
    else if (nova === atual) novos.senhaNova = 'A nova senha precisa ser diferente da atual.';
    if (nova && !novos.senhaNova && repetir !== nova) novos.repetir = 'As duas senhas novas precisam ser iguais.';
    setErros(novos);
    setResultado(null);
    const primeiro = ['senhaAtual', 'senhaNova', 'repetir'].find((c) => novos[c]);
    if (primeiro) {
      document.getElementById(ids[primeiro])?.focus();
      return;
    }
    const r = await executar(() => acoes().trocarSenha({ senhaAtual: atual, senhaNova: nova }));
    if (r.ignorado) return;
    if (r.ok) {
      setAtual('');
      setNova('');
      setRepetir('');
      const { encerradas } = r.valor;
      setResultado({
        tipo: 'ok',
        texto: encerradas > 0 ? `Senha trocada. ${aparelhos(encerradas)} ${encerradas === 1 ? 'foi desconectado' : 'foram desconectados'}.` : 'Senha trocada.',
      });
      aoTrocar();
      return;
    }
    const { campo, message, status, dados } = r.erro;
    if (status === 401) {
      setResultado({ tipo: 'erro', texto: message });
    } else if (campo && ids[campo]) {
      setErros({ [campo]: message });
      document.getElementById(ids[campo])?.focus();
    } else if (status === 429) {
      // o bloqueio (15 min) vale só para trocar a senha: a pessoa continua conectada
      const segundos = Number(dados?.esperarSegundos);
      let quando = '';
      if (segundos > 0) {
        const hora = new Date(Date.now() + segundos * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        quando = ` Dá para tentar de novo às ${hora}.`;
        setBloqueado(true);
        esperaRef.current = setTimeout(() => setBloqueado(false), segundos * 1000);
      }
      setResultado({ tipo: 'aviso', texto: `${message}${quando} Sua sessão continua ativa: só a troca de senha fica bloqueada por esse tempo.` });
    } else setResultado({ tipo: 'erro', texto: message });
  };

  const alternar = (
    <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar senhas' : 'Mostrar senhas'} aria-controls={Object.values(ids).join(' ')}>
      {ver ? 'Ocultar' : 'Mostrar'}
    </button>
  );
  const tipo = ver ? 'text' : 'password';

  return (
    <section className="pilha pilha--g" aria-labelledby="conta-senha">
      <Cabeca id="conta-senha" titulo="Senha" legenda="Ao trocar, os outros aparelhos saem da conta. Este continua conectado." acao={botao} />
      {aberta && (
        <form className="pilha pilha--g" onSubmit={trocar} noValidate>
          <div className="grade-2">
            <Campo
              id={ids.senhaAtual}
              rotulo="Senha atual"
              icone="cadeado"
              type={tipo}
              autoComplete="current-password"
              value={atual}
              onChange={(e) => setAtual(e.target.value)}
              erro={erros.senhaAtual}
              required
              acao={alternar}
            />
          </div>
          <div className="grade-2">
            <Campo
              id={ids.senhaNova}
              rotulo="Senha nova"
              icone="cadeado"
              type={tipo}
              autoComplete="new-password"
              ajuda={`Pelo menos ${SENHA_MIN} caracteres.`}
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              erro={erros.senhaNova}
              required
            />
            <Campo
              id={ids.repetir}
              rotulo="Repita a senha nova"
              icone="cadeado"
              type={tipo}
              autoComplete="new-password"
              value={repetir}
              onChange={(e) => setRepetir(e.target.value)}
              erro={erros.repetir}
              required
            />
          </div>
          <div className="linha">
            <Botao tipo="secundario" type="submit" carregando={enviando} disabled={enviando || bloqueado}>
              {enviando ? 'Trocando' : 'Trocar senha'}
            </Botao>
          </div>
        </form>
      )}
      <Resultado resultado={resultado} />
    </section>
  );
}

function CartaoAparelhos({ versao }) {
  const [fase, setFase] = useState('carregando'); // carregando | pronto | erro
  const [outras, setOutras] = useState(0);
  const [falha, setFalha] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const { enviando, executar } = useAcao();

  useEffect(() => {
    let vivo = true;
    setFase('carregando');
    acoes()
      .aparelhos()
      .then(
        (r) => {
          if (!vivo) return;
          setOutras(r.outras);
          setFase('pronto');
        },
        (e) => {
          if (!vivo) return;
          setFalha(e);
          setFase('erro');
        },
      );
    return () => {
      vivo = false;
    };
  }, [tentativa, versao]);

  const sair = async () => {
    setResultado(null);
    const r = await executar(() => acoes().sairDosOutros());
    if (r.ignorado) return;
    if (r.ok) {
      setOutras(0);
      const n = r.valor.encerradas;
      setResultado({ tipo: 'ok', texto: n > 0 ? `${aparelhos(n)} ${n === 1 ? 'foi desconectado' : 'foram desconectados'}.` : 'Não havia outros aparelhos conectados.' });
    } else setResultado({ tipo: 'erro', texto: r.erro.message });
  };

  return (
    <section className="pilha pilha--g" aria-labelledby="conta-aparelhos">
      <Cabeca
        id="conta-aparelhos"
        titulo="Aparelhos conectados"
        legenda="Se você entrou em um computador ou celular que não é seu, saia dele por aqui."
        situacao={fase === 'pronto' && (outras > 0 ? `${aparelhos(outras)} ${outras === 1 ? 'conectado' : 'conectados'} além deste.` : 'Só este aparelho está conectado.')}
        acao={
          fase === 'pronto' && (
            <Botao tipo="secundario" onClick={sair} disabled={outras === 0 || enviando} carregando={enviando}>
              {enviando ? 'Saindo' : 'Sair dos outros aparelhos'}
            </Botao>
          )
        }
      />
      {fase === 'carregando' && <Carregando texto="Buscando os aparelhos" blocos={1} solto />}
      {fase === 'erro' && <Erro titulo="Não deu para ver os aparelhos" falha={falha} texto="Tente de novo." onTentar={() => setTentativa((n) => n + 1)} nivel={3} />}
      {fase === 'pronto' && (
        <Resultado resultado={resultado} />
      )}
    </section>
  );
}

// Entrega o arquivo ao navegador, que salva em Downloads (ou pergunta onde). O endereço temporário só pode sair depois de o download começar.
function salvarArquivo({ blob, nome = 'engajadev-meus-dados.json' }) {
  const endereco = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = endereco;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

// Cópia dos próprios dados: um arquivo JSON, depois de confirmar a senha.
function CartaoCopia() {
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState('');
  const [resultado, setResultado] = useState(null);
  const { enviando, executar } = useAcao();
  const campo = 'conta-copia-senha';
  const { aberta, botao } = useTroca({
    primeiroCampo: campo,
    rotulo: 'Baixar cópia',
    fechar: 'a cópia dos dados',
    enviando,
    limpar: () => {
      setSenha('');
      setVer(false);
      setErro('');
      setResultado(null);
    },
  });

  const baixar = async (e) => {
    e.preventDefault();
    setResultado(null);
    setErro(senha ? '' : 'Digite sua senha.');
    if (!senha) {
      document.getElementById(campo)?.focus();
      return;
    }
    const r = await executar(async () => salvarArquivo(await acoes().baixarCopia({ senha })));
    if (r.ignorado) return;
    if (r.ok) {
      setSenha('');
      setResultado({ tipo: 'ok', texto: 'Cópia baixada. O arquivo tem dados pessoais: guarde em um lugar seguro.' });
    } else if (r.erro.campo === 'senha') {
      setErro(r.erro.message);
      document.getElementById(campo)?.focus();
    } else setResultado({ tipo: r.erro.status === 429 ? 'aviso' : 'erro', texto: r.erro.message });
  };

  return (
    <section className="pilha pilha--g" aria-labelledby="conta-copia">
      <Cabeca id="conta-copia" titulo="Seus dados" legenda="Baixe um arquivo com o que o site guarda sobre você: perfil, posts, comentários, pontos e mais." acao={botao} />
      {aberta && (
        <form className="pilha pilha--g" onSubmit={baixar} noValidate>
          <div className="grade-2">
            <Campo
              id={campo}
              rotulo="Sua senha"
              icone="cadeado"
              type={ver ? 'text' : 'password'}
              autoComplete="current-password"
              ajuda="Pedimos a senha para ninguém baixar os seus dados por você."
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              erro={erro}
              required
              acao={
                <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
                  {ver ? 'Ocultar' : 'Mostrar'}
                </button>
              }
            />
          </div>
          <Resultado resultado={resultado} />
          <div className="linha">
            <Botao tipo="secundario" type="submit" carregando={enviando} aria-disabled={enviando || undefined}>
              {enviando ? 'Preparando' : 'Baixar arquivo'}
            </Botao>
          </div>
        </form>
      )}
    </section>
  );
}

// Excluir a conta (só no modo api): abre uma confirmação com a senha. Direito da pessoa: apaga os dados pessoais e derruba todas as sessões.
function CartaoExcluir() {
  const [aberto, setAberto] = useState(false);
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState('');
  const [resultado, setResultado] = useState(null); // o que não é da senha (sem conexão, espera, recusa): aviso da janela
  const [bloqueado, setBloqueado] = useState(false); // 429: o botão fica desligado até o fim da espera
  const esperaRef = useRef(null);
  const { enviando, executar } = useAcao();
  useEffect(() => () => clearTimeout(esperaRef.current), []);
  // o botão ficou desligado durante o envio e perdeu o foco: na falha ele volta, pronto para repetir
  useEffect(() => {
    if (resultado?.tipo === 'erro') document.getElementById('conta-excluir-confirmar')?.focus();
  }, [resultado]);

  const fechar = () => {
    if (enviando) return;
    setAberto(false);
    setSenha('');
    setErro('');
    if (!bloqueado) setResultado(null);
    setVer(false);
  };

  const excluir = async (e) => {
    e.preventDefault();
    if (!senha) {
      setErro('Digite sua senha para confirmar.');
      document.getElementById('conta-excluir-senha')?.focus();
      return;
    }
    setErro('');
    setResultado(null);
    const r = await executar(() => servidor.excluirConta({ senha }));
    if (r.ignorado || r.ok) return; // ok: a página recarrega em /entrar
    const { message, status, campo, dados } = r.erro;
    if (campo === 'senha') {
      setErro(message);
      document.getElementById('conta-excluir-senha')?.focus();
      return;
    }
    if (status === 429) {
      const segundos = Number(dados?.esperarSegundos);
      if (segundos > 0) {
        setBloqueado(true);
        esperaRef.current = setTimeout(() => {
          setBloqueado(false);
          setResultado(null);
        }, segundos * 1000);
      }
    }
    setResultado({ tipo: status === 429 ? 'aviso' : 'erro', texto: message });
  };

  return (
    <section className="card conta__excluir" aria-labelledby="conta-excluir">
      <Cabeca
        id="conta-excluir"
        titulo="Excluir conta"
        legenda="Apaga seu nome, @usuário, e-mail, foto, bio, comentários, curtidas e pontos, e tira seus posts do ar. Não dá para desfazer."
        acao={
          <Botao tipo="secundario" onClick={() => setAberto(true)} aria-haspopup="dialog">
            Excluir minha conta
          </Botao>
        }
      />
      {aberto && (
        <Modal titulo="Excluir sua conta?" onFechar={fechar}>
          <form className="pilha pilha--g" onSubmit={excluir} noValidate>
            <p className="apoio">Isto não pode ser desfeito. Ao confirmar:</p>
            <ul className="pilha pilha--p apoio">
              <li>seu nome, @usuário, e-mail, foto, bio e senha são apagados, e você sai de todos os aparelhos;</li>
              <li>seus posts saem do ar e seus comentários e curtidas são apagados;</li>
              <li>o link de cada post fica guardado, só para ninguém postar o mesmo link de novo;</li>
              <li>seus pontos e sua carteira são zerados, e prêmios pendentes são cancelados;</li>
              <li>os pontos que outras pessoas ganharam com você continuam com elas.</li>
            </ul>
            <Campo
              id="conta-excluir-senha"
              rotulo="Confirme com sua senha"
              icone="cadeado"
              type={ver ? 'text' : 'password'}
              autoComplete="current-password"
              ajuda="Pedimos a senha para ninguém excluir a sua conta por você."
              data-foco-inicial
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              erro={erro}
              required
              acao={
                <button type="button" className="campo__acao" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
                  {ver ? 'Ocultar' : 'Mostrar'}
                </button>
              }
            />
            <Resultado resultado={resultado} />
            <div className="acoes-form">
              <Botao tipo="texto" onClick={fechar} disabled={enviando}>
                Cancelar
              </Botao>
              <Botao id="conta-excluir-confirmar" tipo="perigo" type="submit" carregando={enviando} disabled={enviando || bloqueado}>
                {enviando ? 'Excluindo' : 'Excluir minha conta'}
              </Botao>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

export default function Conta() {
  // a troca de senha desconecta os outros aparelhos: o cartão de aparelhos busca o número de novo
  const [versao, setVersao] = useState(0);
  return (
    <PaginaConteudo coluna classe="minha-conta" titulo="Minha conta" idTitulo="titulo-conta" voltar={<Voltar />}>
      <div className="conta">
        <div className="pilha pilha--g">
          <CartaoPerfil />
          {/* um cartão só; na tela larga, o acesso e os dados viram duas partes (conta.css) */}
          <div className="card conta__acesso">
            <ul className="lista-div lista-admin" aria-label="Entrada e segurança">
              <li>
                <CartaoEmail />
              </li>
              <li>
                <CartaoSenha aoTrocar={() => setVersao((v) => v + 1)} />
              </li>
              <li>
                <CartaoAparelhos versao={versao} />
              </li>
            </ul>
            <div className="conta__dados">
              <CartaoCopia />
            </div>
          </div>
          {API && <CartaoExcluir />}
        </div>
      </div>
      <MenuConta naConta />
    </PaginaConteudo>
  );
}

// Postar link em 2 passos (decisão 7 da Gabriela): Colar e Conferir e publicar, com a prévia ao lado.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Alerta, Vazio, AvisoEnvio } from '../componentes/ui.jsx';
import { PLATAFORMAS, EU, REGRAS, LIMITE_TITULO, LIMITE_DESCRICAO, plural } from '../dados.js';
import { useEstado, useEnvio, esperaRede, REDE_NORMAL } from '../estado.jsx';
import { PaginaPassos, BarraPassos, Voltar } from '../componentes/Paginas.jsx';
import { LinhaPost } from '../componentes/Post.jsx';

export function reconhecerLink(texto) {
  const t = (texto || '').trim().toLowerCase();
  if (!/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}\/\S+/.test(t)) return null;
  const host = t.replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (host.startsWith('linkedin.com/')) return { id: 'linkedin', ...PLATAFORMAS.linkedin };
  if (host.startsWith('instagram.com/')) return { id: 'instagram', ...PLATAFORMAS.instagram };
  if (host.startsWith('dev.to/')) return { id: 'devto', ...PLATAFORMAS.devto };
  if (host.startsWith('x.com/') || host.startsWith('twitter.com/')) return { id: 'x', ...PLATAFORMAS.x };
  return null;
}

const PASSOS = ['Colar', 'Conferir e publicar'];
const EXEMPLO = 'https://www.linkedin.com/posts/anasouza_filas-node-7a2f';

export function Previa({ rede, titulo, resumo, carregando, autor = EU, textoVazio = 'Cole o link de um post público para ver como ele vai ficar.' }) {
  if (carregando) {
    return (
      <div className="card previa" role="status">
        <span className="sr-only">Carregando a prévia…</span>
        <div className="pilha" aria-hidden="true">
          <div className="linha">
            <span className="esqueleto avatar" />
            <div className="esqueleto esqueleto--linha cresce" />
          </div>
          <div className="esqueleto esqueleto--titulo" />
          <div className="esqueleto esqueleto--linha" />
        </div>
      </div>
    );
  }
  if (!rede) {
    return <Vazio icone="olho" titulo="O card aparece aqui" texto={textoVazio} />;
  }
  // A prévia é a própria linha do feed (Layout 1 · Lista densa), sem nada clicável.
  const post = { id: 'previa', plataforma: rede.id, quando: 'agora', titulo: titulo || 'Título do seu post', resumo: resumo || 'A descrição curta aparece aqui.' };
  return (
    <div className="card lista-feed previa" role="group" aria-label="Prévia do post no feed">
      <LinhaPost post={post} autor={{ ...autor, eu: true }} previa />
    </div>
  );
}

export default function Postar() {
  const { limites, postsConta, postar, avisar } = useEstado();
  const [params] = useSearchParams();
  const forcado = params.get('estado'); // ?estado=limite, ?estado=cooldown, ?estado=conferir e ?estado=primeiro abrem esses estados (vistoria e auditoria)
  const conferir = forcado === 'conferir';
  const [passo, setPasso] = useState(conferir ? 1 : 0);
  const [link, setLink] = useState(conferir ? EXEMPLO : '');
  const [tocado, setTocado] = useState(false);
  const [carregandoPrevia, setCarregandoPrevia] = useState(false);
  const [titulo, setTitulo] = useState(conferir ? 'Filas no Node sem dor de cabeça' : '');
  const [resumo, setResumo] = useState(conferir ? 'BullMQ, tentativas com espera crescente e o que monitorar em produção.' : '');
  const envio = useEnvio();
  const publicando = envio.enviando;
  const [feito, setFeito] = useState(false);
  // Espera entre posts (REGRAS.cooldown.postMin): começa ao publicar; "Postar outro" mostra quanto falta.
  const [espera, setEspera] = useState(forcado === 'cooldown' ? REGRAS.cooldown.postMin - 3 : 0);
  const rede = reconhecerLink(link);
  const erroLink = tocado && link && !rede ? 'Esse link não é de um post público do LinkedIn, Instagram, Dev.to ou X.' : '';
  // Bônus do 1º post da conta: só aparece (e só entra) para quem ainda não postou (decisão da Gabriela).
  // ?estado=primeiro simula a conta nova: 0 posts na conta e 0 hoje; o que se publica aqui soma por cima.
  const contaNova = forcado === 'primeiro';
  const [inicio] = useState(() => ({ conta: postsConta, hoje: limites.posts }));
  const feitosAqui = postsConta - inicio.conta;
  const primeiroPost = (contaNova ? 0 : inicio.conta) + feitosAqui === 0;
  const ganho = REGRAS.pontos.postar + (primeiroPost ? REGRAS.pontos.primeiroPost : 0);
  const [ganhoFeito, setGanhoFeito] = useState(ganho); // o aviso de publicado mostra o que entrou (+20 no 1º), mesmo com o bônus já usado
  // Um dado só para o aviso de limite, o card "Limite de hoje" e o aviso de publicado.
  const postados = forcado === 'limite' ? limites.postsMax : (contaNova ? 0 : inicio.hoje) + feitosAqui;
  const hoje = { ...limites, posts: postados };
  const restam = limites.postsMax - postados;
  const erroTitulo = passo === 1 && tocado && !titulo.trim() ? 'Dê um título ao post.' : '';

  const preencher = (valor) => {
    setLink(valor);
    setTocado(true);
    if (reconhecerLink(valor)) {
      setCarregandoPrevia(true);
      setTimeout(() => {
        setCarregandoPrevia(false);
        setTitulo((v) => v || 'Filas no Node sem dor de cabeça');
        setResumo((v) => v || 'BullMQ, tentativas com espera crescente e o que monitorar em produção.');
      }, 700);
    }
  };

  const colar = async () => {
    try {
      const texto = await navigator.clipboard.readText();
      preencher(reconhecerLink(texto) ? texto : EXEMPLO);
    } catch {
      preencher(EXEMPLO);
    }
  };

  const publicar = () => {
    setTocado(true);
    if (!titulo.trim() || publicando) return;
    // sem ?rede=, a publicação leva REDE_NORMAL ms; com falha, link, título e descrição ficam como estão
    envio.enviar(
      'postar',
      () => {
        setFeito(true);
        setEspera(REGRAS.cooldown.postMin);
        setGanhoFeito(ganho);
        postar(primeiroPost);
        avisar('Post publicado no feed', ganho);
      },
      esperaRede('postar') || new Promise((ok) => setTimeout(ok, REDE_NORMAL)),
    );
  };

  const continuar = () => {
    setTocado(true);
    if (rede && !carregandoPrevia) {
      setTocado(false);
      setPasso(1);
    }
  };

  const recomecar = () => {
    setFeito(false);
    setPasso(0);
    setLink('');
    setTitulo('');
    setResumo('');
    setTocado(false);
  };

  // Decisão 7 da Gabriela: 2 passos. Colar = só o link (e a prévia carregando ao lado);
  // Conferir e publicar = título, descrição, prévia do card e o Publicar.
  const cabecalhos = [
    // as redes aceitas ficam só na ajuda do campo; o +10 fica só no card "Você ganha" e no botão Publicar
    { titulo: 'Cole o link do seu post', apoio: 'A prévia carrega assim que o link é reconhecido.' },
    { titulo: 'Confira e publique', apoio: 'Ajuste o título e a descrição como vão aparecer no feed.' },
  ];

  if (feito) {
    return (
      <PaginaPassos rotulo="Post publicado" titulo="Seu post está no feed" apoio="Agora é com a comunidade: cada curtida e comentário no seu post conta para o placar de criador." previa={<Previa rede={rede} titulo={titulo} resumo={resumo} />} rotuloFormulario="Post publicado">
          <div className="pilha pilha--g">
            <Alerta tipo="ok">
              <strong>+{ganhoFeito} pts</strong> entraram na sua carteira. Você postou {postados} de {limites.postsMax} hoje.
            </Alerta>
            <div className="linha">
              <Botao tipo="primario" para="/feed" iconeFim="direita">
                Ver no feed
              </Botao>
              <Botao tipo="secundario" onClick={recomecar}>
                Postar outro
              </Botao>
            </div>
          </div>
      </PaginaPassos>
    );
  }

  const bloqueio =
    restam <= 0 ? (
      <Alerta tipo="aviso">Você já postou {limites.postsMax} links hoje. O limite volta à meia-noite.</Alerta>
    ) : espera > 0 ? (
      <Alerta tipo="aviso">
        Espere {plural(espera, 'minuto', 'minutos')} para postar de novo.
      </Alerta>
    ) : null;

  return (
    <PaginaPassos
      rotulo="Postar link"
      titulo={cabecalhos[passo].titulo}
      apoio={cabecalhos[passo].apoio}
      voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}
      passos={<BarraPassos passos={PASSOS} atual={passo} rotulo="Passos para postar" />}
      rotuloFormulario="Dados do post"
      previa={
        <PreviaLateral
          rede={rede}
          titulo={titulo}
          resumo={resumo}
          carregando={carregandoPrevia}
          limites={hoje}
          primeiroPost={primeiroPost}
          ganho={ganho}
          textoVazio={restam <= 0 ? 'Depois da meia-noite, cole o link de um post público para ver como ele vai ficar.' : espera > 0 ? 'Quando a espera acabar, cole o link de um post público para ver como ele vai ficar.' : undefined}
        />
      }
    >
        {passo === 0 ? (
          <>
            {bloqueio}
            <Campo
              rotulo="Link do post"
              icone="link"
              type="url"
              inputMode="url"
              placeholder="Cole o link do post"
              value={link}
              disabled={!!bloqueio}
              onChange={(e) => preencher(e.target.value)}
              onBlur={() => setTocado(true)}
              erro={erroLink}
              ok={!!rede}
              ajuda={
                bloqueio ? undefined /* travado: o aviso acima já diz quando libera */
                  : rede ? `${rede.nome} reconhecido · link público. ${carregandoPrevia ? 'Buscando a prévia…' : 'Prévia pronta.'}` : 'Cole o link público de um post do LinkedIn, Instagram, Dev.to ou X.'
              }
              acao={
                !bloqueio && (
                  <button type="button" className="campo__acao" onClick={colar}>
                    Colar
                  </button>
                )
              }
            />
            <div className="acoes-form">
              <Botao tipo="primario" iconeFim="direita" onClick={continuar} disabled={!!bloqueio || !rede || carregandoPrevia}>
                {carregandoPrevia ? 'Buscando a prévia' : 'Continuar'}
              </Botao>
            </div>
          </>
        ) : (
          <>
            <p className="legenda linha-link-post">
              <span className="linha-link-post__rede">
                <Icone nome="link" classe="ic--p" /> {rede?.nome}
              </span>
              <span className="linha-link-post__url" title={link.replace(/^https?:\/\//, '')}>
                {link.replace(/^https?:\/\//, '')}
              </span>
            </p>
            <Campo rotulo="Título" contador={`${titulo.length}/${LIMITE_TITULO}`} maxLength={LIMITE_TITULO} placeholder="Título do seu post" value={titulo} onChange={(e) => setTitulo(e.target.value)} erro={erroTitulo} readOnly={publicando} />
            <Campo rotulo="Descrição curta" multilinha contador={`${resumo.length}/${LIMITE_DESCRICAO}`} maxLength={LIMITE_DESCRICAO} placeholder="Em uma ou duas frases, o que a pessoa vai aprender." value={resumo} onChange={(e) => setResumo(e.target.value)} readOnly={publicando} />
            <AvisoEnvio envio={envio} falha="Não deu para publicar: a conexão falhou. O link, o título e a descrição continuam aqui; é só tentar de novo." />
            <div className="acoes-form">
              <Botao tipo="texto" icone="esquerda" onClick={() => setPasso(0)} disabled={publicando}>
                Passo anterior
              </Botao>
              <Botao tipo="primario" icone={envio.falhou ? 'recarregar' : 'raio'} onClick={publicar} carregando={publicando}>
                {publicando ? 'Publicando' : envio.falhou ? 'Tentar de novo' : `Publicar e ganhar +${ganho}`}
              </Botao>
            </div>
          </>
        )}
    </PaginaPassos>
  );
}

// Coluna da prévia do Postar: o card como vai para o feed, o que você ganha, o limite de hoje e as regras.
function PreviaLateral({ rede, titulo, resumo, carregando, limites, textoVazio, primeiroPost, ganho }) {
  return (
        <>
          <h2 className="rotulo">Prévia no feed</h2> {/* sem "é assim que a comunidade vai ver": repetia o rótulo */}
          <Previa rede={rede} titulo={titulo} resumo={resumo} carregando={carregando} textoVazio={textoVazio} />
          <div className="grade-2">
            <div className="card pilha pilha--p">
              <h3 className="rotulo">Você ganha</h3>
              <p className="numero ok">
                +{ganho}<small>pts</small>
              </p>
              {primeiroPost ? (
                <p className="legenda">
                  no 1º post da conta: +{REGRAS.pontos.postar} do post e +{REGRAS.pontos.primeiroPost} de bônus
                </p>
              ) : (
                <p className="legenda">por link publicado</p>
              )}
            </div>
            <div className="card pilha pilha--p">
              <h3 className="rotulo">Limite de hoje</h3>
              <p className="subtitulo">
                Você postou {limites.posts} de {limites.postsMax}
              </p>
              <div className="segmentos" aria-hidden="true">
                {Array.from({ length: limites.postsMax }, (_, i) => (
                  <span key={i} className={i < limites.posts ? 'segmentos__cheio' : ''} />
                ))}
              </div>
              {/* a espera entre posts só faz sentido depois do primeiro do dia */}
              {limites.posts > 0 && <p className="legenda">Espera de {REGRAS.cooldown.postMin} min entre um post e outro.</p>}
            </div>
          </div>
        </>
  );
}

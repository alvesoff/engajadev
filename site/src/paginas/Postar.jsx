// Postar link em 2 passos: Colar e Conferir e publicar, com a prévia ao lado.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Alerta, Vazio, AvisoEnvio } from '../componentes/ui.jsx';
import { REGRAS, comPts, umOuVarios } from '../dados.js';
import { useEstado, useEnvio, esperaRede, REDE_NORMAL } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaPassos, BarraPassos, Voltar } from '../componentes/Paginas.jsx';
import { reconhecerLink, Previa } from '../componentes/Post.jsx';
import { mesmoTexto } from '../componentes/PreviaDoLink.jsx';
import { useBuscaPrevia, entregaTitulo } from '../previa.js';
import '../estilos/escuro/tokens.css';

const PASSOS = ['Colar', 'Conferir e publicar'];
const EXEMPLO = 'https://www.linkedin.com/posts/anasouza_filas-node-7a2f';
const semEsquema = (url) => url.trim().replace(/^https?:\/\//i, '');
// Texto da página do link numa linha só, no tamanho do campo, sem cortar palavra no meio.
const caber = (texto, max) => {
  const t = (texto || '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max);
};

export default function Postar() {
  const { limites, postar, avisar } = useEstado();
  const [params] = useSearchParams();
  const forcado = params.get('estado'); // ?estado=limite e ?estado=conferir abrem esses estados (vistoria e auditoria)
  const conferir = forcado === 'conferir';
  const [passo, setPasso] = useState(conferir ? 1 : 0);
  const [link, setLink] = useState(conferir ? EXEMPLO : '');
  const [tocado, setTocado] = useState(false);
  const [titulo, setTitulo] = useState(conferir ? 'Filas no Node sem dor de cabeça' : '');
  const [resumo, setResumo] = useState(conferir ? 'BullMQ, tentativas com espera crescente e o que monitorar em produção.' : '');
  const envio = useEnvio();
  const publicando = envio.enviando;
  const saiu = useRef(false); // dois cliques no mesmo instante: o segundo chega antes de o botão travar
  const [feito, setFeito] = useState(false);
  const reconhecida = reconhecerLink(link);
  const rede = reconhecida && { ...reconhecida, nome: reconhecida.nomeLongo || reconhecida.nome }; // site comum: "Blog ou site", como no filtro do Feed
  // Trocar de passo, publicar e "Postar outro" tiram da tela o botão que tinha o foco: o foco vai ao h1 (#titulo-postar),
  // que o leitor de tela lê. O efeito roda depois que a tela nova já está montada.
  const [focoNoTitulo, setFocoNoTitulo] = useState(0);
  useEffect(() => {
    if (focoNoTitulo) document.getElementById('titulo-postar')?.focus();
  }, [focoNoTitulo]);
  const focarTitulo = () => setFocoNoTitulo((n) => n + 1);
  const erroLink = tocado && link && !rede ? (API ? 'Esse link não parece válido. Cole o endereço completo do post.' : 'Esse link não é de um post público do LinkedIn, Instagram, Dev.to ou X.') : '';
  // Publicar rende REGRAS.pontos.publicarPost (0 no padrão do backend): os pontos de quem posta vêm do que o post recebe.
  const ganho = REGRAS.pontos.publicarPost;
  // Um dado só para o aviso de limite, a faixa com o "Limite de hoje" e o aviso de publicado.
  const postados = forcado === 'limite' ? limites.postsMax : limites.posts;
  const hoje = { ...limites, posts: postados };
  const restam = limites.postsMax - postados;
  // títulos de 3 caracteres ou mais, como no backend
  const erroTitulo = passo === 1 && tocado && titulo.trim().length < 3 ? (titulo.trim() ? 'O título precisa de pelo menos 3 caracteres.' : 'Dê um título ao post.') : '';

  // O que a página do link preencheu. Só entra em campo vazio, e sai se o link mudar; o que a pessoa escreveu nunca é trocado.
  const daPagina = useRef({});
  const busca = useBuscaPrevia((previa, daRede) => {
    if (!entregaTitulo(daRede)) return;
    const veio = { titulo: caber(previa.titulo, REGRAS.texto.tituloMax), resumo: caber(previa.descricao, REGRAS.texto.descricaoMax) };
    daPagina.current = veio;
    setTitulo((v) => (v.trim() ? v : veio.titulo));
    setResumo((v) => (v.trim() ? v : veio.resumo));
  });
  const preencher = (colado) => {
    // modo api: o texto que o aplicativo manda junto do link sai do campo, e fica só o link
    // (só quando há mesmo texto junto: em quem digita, o campo não muda sozinho)
    const comTexto = API && (/\s/.test(colado.trim()) || /^(?!https?:\/\/).+https?:\/\//i.test(colado.trim()));
    const achado = comTexto ? servidor.acharLink(colado) : colado;
    const valor = reconhecerLink(achado) ? achado : colado;
    setLink(valor);
    setTocado(true);
    if (valor.trim() === link.trim()) return;
    const antes = daPagina.current;
    daPagina.current = {};
    setTitulo((v) => (v === antes.titulo ? '' : v));
    setResumo((v) => (v === antes.resumo ? '' : v));
    busca.buscar(valor.trim(), reconhecerLink(valor));
  };
  const reconhecido = rede && `${rede.nome} reconhecido`;
  const ajudaLink = !rede
    ? API ? 'Cole o link público do seu post (LinkedIn, Instagram, Dev.to, X, YouTube, Medium, GitHub, TabNews ou blog).' : 'Cole o link público de um post do LinkedIn, Instagram, Dev.to ou X.'
    : /^(www\.)?lnkd\.in\//i.test(semEsquema(link))
      ? `${reconhecido}, com link encurtado. Se puder, cole o link completo do post; assim também dá para publicar.`
      : `${reconhecido} · link público. ${busca.buscando ? 'Buscando a prévia…' : busca.previa?.titulo ? 'Prévia pronta.' : 'No próximo passo, você escreve o título.'}`;
  // sempre uma frase embaixo do título: o formulário não muda de altura quando a busca termina
  const ajudaTitulo = !entregaTitulo(rede)
    ? `O ${rede?.nome} não entrega o título pelo link: escreva o seu aqui.`
    : busca.buscando
      ? 'Buscando o título na página do link. Você já pode escrever o seu.'
      : busca.previa?.titulo && mesmoTexto(titulo, busca.previa.titulo)
        ? 'Veio da página do link. Mude se quiser.'
        : 'Escreva como o post vai aparecer no feed.';

  const colar = async () => {
    try {
      const texto = await navigator.clipboard.readText();
      // modo api: cola o que estiver na área de transferência (nunca o link de exemplo)
      if (API) preencher(texto.trim());
      else preencher(reconhecerLink(texto) ? texto : EXEMPLO);
    } catch {
      if (!API) preencher(EXEMPLO);
    }
  };

  const publicar = () => {
    setTocado(true);
    if (titulo.trim().length < 3 || publicando || saiu.current) return;
    busca.parar(); // o que está nos campos é o que vai: uma prévia atrasada não muda mais nada
    // sem ?rede=, a publicação leva REDE_NORMAL ms; com falha (ou link repetido, no modo api), link, título e descrição
    // ficam como estão
    const espera = API ? servidor.postar({ url: link, titulo: titulo.trim(), descricao: resumo.trim() }) : esperaRede('postar') || new Promise((ok) => setTimeout(ok, REDE_NORMAL));
    saiu.current = true;
    const terminou = () => { saiu.current = false; };
    espera.then(terminou, terminou);
    envio.enviar(
      'postar',
      () => {
        setFeito(true);
        focarTitulo();
        postar();
        avisar('Post publicado no feed', ganho || null);
      },
      espera,
    );
  };

  const continuar = () => {
    setTocado(true);
    if (rede) {
      setTocado(false);
      setPasso(1);
      focarTitulo();
    }
  };

  const recomecar = () => {
    setFeito(false);
    setPasso(0);
    setLink('');
    setTitulo('');
    setResumo('');
    setTocado(false);
    busca.buscar('');
    focarTitulo();
  };

  // Fluxo em 2 passos. Colar = só o link (e a prévia carregando ao lado);
  // Conferir e publicar = título, descrição, prévia do card e o Publicar.
  // O cabeçalho é só o título, para o formulário e a prévia subirem: o menu já diz "Postar", as redes aceitas ficam na
  // ajuda do campo e os pontos, na faixa "Você ganha".
  const titulos = ['Cole o link do seu post', 'Confira e publique'];

  if (feito) {
    return (
      <PaginaPassos idTitulo="titulo-postar" titulo="Seu post está no feed" apoio="Agora é com a comunidade: cada curtida e comentário no seu post conta para o placar de criador." previa={<Previa rede={rede} url={semEsquema(link)} previa={busca.previa} titulo={titulo} resumo={resumo} />} rotuloFormulario="Post publicado">
          <div className="pilha pilha--g">
            <Alerta tipo="ok">
              {ganho > 0 && (
                <>
                  <strong>+{comPts(ganho)}</strong> entraram na sua carteira.{' '}
                </>
              )}
              Você postou {postados} de {limites.postsMax} hoje.
            </Alerta>
            <div className="linha">
              <Botao tipo="primario" para="/feed">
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
    restam <= 0 ? <Alerta tipo="aviso">Você já postou os {limites.postsMax} links de hoje. O limite zera à meia-noite.</Alerta> : null;

  return (
    <PaginaPassos
      idTitulo="titulo-postar"
      titulo={titulos[passo]}
      voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}
      passos={<BarraPassos passos={PASSOS} atual={passo} rotulo="Passos para postar" />}
      rotuloFormulario="Dados do post"
      previa={
        <PreviaLateral
          rede={rede}
          url={semEsquema(link)}
          previa={busca.previa}
          titulo={titulo}
          resumo={resumo}
          carregando={busca.buscando && !titulo}
          limites={hoje}
          textoVazio={restam <= 0 ? 'Depois da meia-noite, cole o link de um post público para ver como ele vai ficar.' : 'O título e a descrição do seu post entram aqui.'}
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
              // O campo de link apaga as quebras de linha e emenda o texto no link: aqui o texto ainda está inteiro.
              onPaste={(e) => {
                const texto = e.clipboardData?.getData('text') || '';
                if (!API || !/\s/.test(texto.trim()) || !reconhecerLink(texto)) return;
                e.preventDefault();
                preencher(texto);
              }}
              erro={erroLink}
              ok={!!rede}
              ajuda={bloqueio ? undefined /* travado: o aviso acima já diz quando libera */ : ajudaLink}
              acao={
                !bloqueio && (
                  <button type="button" className="campo__acao" onClick={colar}>
                    Colar
                  </button>
                )
              }
            />
            {/* a região fica sempre na tela e só o texto muda: o leitor anuncia quando a prévia fica pronta */}
            <p className="sr-only" role="status">
              {rede && !busca.buscando && !bloqueio ? `${busca.previa ? 'Prévia pronta' : 'Link reconhecido'}. Pode conferir o post.` : ''}
            </p>
            <div className="acoes-form">
              <Botao tipo="primario" iconeFim="direita" onClick={continuar} disabled={!!bloqueio || !rede}>
                Conferir o post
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
            <Campo rotulo="Título" contador={`${titulo.length}/${REGRAS.texto.tituloMax}`} maxLength={REGRAS.texto.tituloMax} placeholder="Título do seu post" value={titulo} onChange={(e) => setTitulo(e.target.value)} erro={erroTitulo} ajuda={ajudaTitulo} readOnly={publicando} />
            <Campo rotulo="Descrição curta" multilinha contador={`${resumo.length}/${REGRAS.texto.descricaoMax}`} maxLength={REGRAS.texto.descricaoMax} placeholder="Em uma ou duas frases, o que a pessoa vai aprender." value={resumo} onChange={(e) => setResumo(e.target.value)} readOnly={publicando} />
            <AvisoEnvio envio={envio} falha="Não deu para publicar: a conexão falhou. O link, o título e a descrição continuam aqui; é só tentar de novo." />
            <div className="acoes-form">
              <Botao tipo="texto" icone="esquerda" onClick={() => { setPasso(0); focarTitulo(); }} disabled={publicando}>
                Passo anterior
              </Botao>
              <Botao tipo="primario" icone={envio.falhou ? 'recarregar' : 'raio'} onClick={publicar} carregando={publicando}>
                {publicando ? 'Publicando' : envio.falhou ? 'Tentar de novo' : ganho > 0 ? `Publicar e ganhar +${ganho}` : 'Publicar'}
              </Botao>
            </div>
          </>
        )}
    </PaginaPassos>
  );
}

// Coluna da prévia do Postar: o card como vai para o feed, o que você ganha, o limite de hoje e as regras.
// Pontos de quem posta (regras do backend): o que o post recebe de curtidas e comentários, até o teto diário de criador.
function PreviaLateral({ rede, url, previa, titulo, resumo, carregando, limites, textoVazio }) {
  const { pontos: p, limites: l } = REGRAS;
  return (
        <>
          <h2 className="rotulo">Prévia no feed</h2> {/* sem "é assim que a comunidade vai ver": repetia o rótulo */}
          <Previa rede={rede} url={url} previa={previa} titulo={titulo} resumo={resumo} carregando={carregando} textoVazio={textoVazio} forma />
          {/* uma faixa só: o que o post rende e quantos ainda cabem hoje */}
          <div className="card faixa-postar">
            <div className="pilha pilha--p">
              <h3 className="rotulo">Você ganha</h3>
              <div className="faixa-postar__ganhos">
                <p className="legenda">
                  <span className="numero ok">+{p.comentarioRecebido}<small>{umOuVarios(p.comentarioRecebido, 'pt', 'pts')}</small></span> por comentário
                </p>
                <p className="legenda">
                  <span className="numero ok">+{p.curtidaRecebida}<small>{umOuVarios(p.curtidaRecebida, 'pt', 'pts')}</small></span> por curtida
                </p>
              </div>
              <p className="legenda">
                {p.publicarPost > 0 && `Postar vale +${comPts(p.publicarPost)}. `}
                Conta o que seu post recebe{l.pontosDiariosCriador > 0 && `, até ${comPts(l.pontosDiariosCriador)} por dia`}.
              </p>
            </div>
            <div className="pilha pilha--p">
              <h3 className="rotulo">Limite de hoje</h3>
              <p className="subtitulo">
                Você postou {limites.posts} de {limites.postsMax}
              </p>
              <div className="segmentos" aria-hidden="true">
                {Array.from({ length: limites.postsMax }, (_, i) => (
                  <span key={i} className={i < limites.posts ? 'segmentos__cheio' : ''} />
                ))}
              </div>
            </div>
          </div>
        </>
  );
}

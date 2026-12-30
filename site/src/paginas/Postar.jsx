// Postar link em 2 passos: Colar e Conferir e publicar, com a prévia embaixo, na coluna do Feed.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Alerta } from '../componentes/ui.jsx';
import { Vazio, AvisoEnvio } from '../componentes/ui-telas.jsx';
import { REGRAS, comPts, umOuVarios, post as acharPost } from '../dados.js';
import { esquecerRascunho, useRascunho } from '../sessao.js';
import { juntarPrevia, usePreviaDoLink } from '../previa-do-link.js';
import { useVoltarFecha } from '../voltar.js';
import { useEstado, useEnvio, esperaRede, REDE_NORMAL } from '../estado.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaPassos, BarraPassos } from '../componentes/ModelosDePagina.jsx';
import { Voltar } from '../componentes/Paginas.jsx';
import { reconhecerLink } from '../componentes/Post.jsx';
import PostPrevia from '../componentes/PostPrevia.jsx';
import '../estilos/postar.css';

const PASSOS = ['Colar', 'Conferir e publicar'];
const EXEMPLO = 'https://www.linkedin.com/posts/anasouza_filas-node-7a2f';

export default function Postar() {
  // Os dois botões do passo 2 vêm no código na ordem em que aparecem, que é a que o Tab e o leitor de tela seguem: um embaixo do
  // outro (no celular, pelo CSS), o principal vem primeiro; lado a lado, o Voltar.
  const [empilhados, setEmpilhados] = useState(false);
  const refAcoes = useCallback((caixa) => {
    const medir = () => setEmpilhados(getComputedStyle(caixa).getPropertyValue('flex-direction') === 'column');
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, []);
  const { limites, postar, avisar, sincronizar } = useEstado();
  const [params] = useSearchParams();
  const forcado = params.get('estado'); // ?estado=limite e ?estado=conferir abrem esses estados (vistoria e auditoria)
  const conferir = forcado === 'conferir';
  const [feito, setFeito] = useState(false);
  // modo api: o link já era de um post desta pessoa, com o mesmo título e outra descrição. Nada mudou no post: a tela diz isso
  // e deixa editar. editando = o formulário está salvando esse post, não publicando.
  const [jaPublicado, setJaPublicado] = useState(null);
  const [editando, setEditando] = useState(false);
  // o que já foi publicado não é rascunho; a edição dele só volta se a sessão vencer, para não abrir depois como um post novo
  const rascunho = (campo) => (feito ? null : `postar:${campo}`);
  const guardar = { fica: !editando };
  const [passo, setPasso] = useRascunho(rascunho('passo'), conferir ? 1 : 0, guardar);
  const [link, setLink] = useRascunho(rascunho('link'), conferir ? EXEMPLO : '', guardar);
  const [tocado, setTocado] = useState(false);
  const [titulo, setTitulo] = useRascunho(rascunho('titulo'), conferir ? 'Filas no Node sem dor de cabeça' : '', guardar);
  const [resumo, setResumo] = useRascunho(rascunho('resumo'), conferir ? 'BullMQ, tentativas com espera crescente e o que monitorar em produção.' : '', guardar);
  // o que a prévia do link pôs nos campos (texto em JSON, guardado com o rascunho): trocar o link só troca o que ainda está assim
  const [veio, setVeio] = useRascunho(rascunho('veio'), '', guardar);
  const [pedirTitulo, setPedirTitulo] = useState(false); // a prévia terminou sem título, e a pessoa ainda não tinha escrito um
  const digitando = useRef(false);
  const querSeguir = useRef(false); // Enter com a busca no meio: o passo 2 abre quando ela termina
  const envio = useEnvio();
  const publicando = envio.enviando;
  // Recusa que não muda repetindo (link repetido, título inválido, limite do dia): sem "Tentar de novo", que só vale para
  // conexão, erro do servidor e pedido rápido demais.
  const { status, dados } = envio.recusado || {};
  const tentarDeNovo = envio.falhou && (!status || status >= 500 || (status === 429 && dados?.motivo !== 'limite_posts'));
  const saiu = useRef(false); // dois cliques no mesmo instante: o segundo chega antes de o botão travar
  const [publicado, setPublicado] = useState(null); // modo api: o id do post que saiu, para o cartão ser o que está no Feed
  const reconhecida = reconhecerLink(link);
  const rede = reconhecida && { ...reconhecida, nome: reconhecida.nomeLongo || reconhecida.nome }; // site comum: "Blog ou site", como no filtro do Feed
  const buscaLink = rede && !feito && !editando && limites.posts < limites.postsMax && forcado !== 'limite' ? link : null;
  const { fase, dados: previa, recomecar: recomecarPrevia } = usePreviaDoLink(buscaLink, rede?.id, {
    digitando,
    aoChegar: (doLink, chegou) => {
      // no passo 2 os campos já são da pessoa: a prévia que chega ali (página recarregada) só muda a capa
      const novo = passo === 0 ? juntarPrevia({ titulo, resumo, veio: veio ? JSON.parse(veio) : {} }, doLink, chegou, REGRAS.texto) : null;
      if (novo) {
        setTitulo(novo.titulo);
        setResumo(novo.resumo);
        setVeio(JSON.stringify(novo.veio));
      }
      setPedirTitulo(!chegou?.titulo && !(novo || { titulo }).titulo);
      if (querSeguir.current) irAoPasso2();
    },
  });
  const carregandoPrevia = !!buscaLink && fase === 'buscando';
  // o post como a pessoa escreveu até aqui, na forma dos posts do Feed, com o que a rede informou do link
  const rascunhado = rede && { previa: API ? previa : null, id: 'previa', autor: 'eu', plataforma: rede.id, url: link, quando: 'agora', titulo: titulo || 'Título do seu post', resumo };
  // Trocar de passo, publicar e "Postar outro" tiram da tela o botão que tinha o foco: o foco vai ao h1 (#titulo-postar),
  // que o leitor de tela lê. O efeito roda depois que a tela nova já está montada.
  const [focoNoTitulo, setFocoNoTitulo] = useState(0);
  useEffect(() => {
    if (focoNoTitulo) document.getElementById('titulo-postar')?.focus();
  }, [focoNoTitulo]);
  const focarTitulo = () => setFocoNoTitulo((n) => n + 1);
  const irAoPasso2 = () => {
    querSeguir.current = false;
    setTocado(false);
    setPasso(1);
    focarTitulo();
  };
  const erroLink = tocado && link && !rede ? (API ? 'Esse link não parece válido. Cole o endereço completo do post.' : 'Esse link não é de um post público. Cole o endereço completo do post.') : '';
  // Publicar rende REGRAS.pontos.publicarPost (0 no padrão do backend): os pontos de quem posta vêm do que o post recebe.
  const ganho = REGRAS.pontos.publicarPost;
  // Um dado só para o aviso de limite, a faixa com o "Limite de hoje" e o aviso de publicado.
  const postados = forcado === 'limite' ? limites.postsMax : limites.posts;
  const hoje = { ...limites, posts: postados };
  const restam = limites.postsMax - postados;
  // títulos de 3 caracteres ou mais, como no backend
  const erroTitulo = passo === 1 && tocado && titulo.trim().length < 3 ? (titulo.trim() ? 'O título precisa de pelo menos 3 caracteres.' : 'Dê um título ao post.') : '';

  const preencher = (colado) => {
    // modo api: o texto que o aplicativo manda junto do link sai do campo, e fica só o link
    // (só quando há mesmo texto junto: em quem digita, o campo não muda sozinho)
    const comTexto = API && (/\s/.test(colado.trim()) || /^(?!https?:\/\/).+https?:\/\//i.test(colado.trim()));
    const achado = comTexto ? servidor.acharLink(colado) : colado;
    const valor = reconhecerLink(achado) ? achado : colado;
    if (valor !== link) envio.limpar(); // a recusa era do link anterior
    querSeguir.current = false;
    digitando.current = Math.abs(valor.length - link.length) <= 1;
    setLink(valor);
    setTocado(true);
  };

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
    if (publicando || saiu.current) return;
    if (titulo.trim().length < 3) {
      document.getElementById('postar-titulo')?.focus();
      return;
    }
    // sem ?rede=, a publicação leva REDE_NORMAL ms; com falha (ou link repetido, no modo api), link, título e descrição
    // ficam como estão
    const textos = { titulo: titulo.trim(), descricao: resumo.trim() };
    const espera = editando ? servidor.editarPost(jaPublicado.id, textos) : API ? servidor.postar({ url: link, ...textos }) : esperaRede('postar') || new Promise((ok) => setTimeout(ok, REDE_NORMAL));
    saiu.current = true;
    const terminou = () => { saiu.current = false; };
    espera.then(terminou, terminou);
    if (API && !editando) espera.then(() => esquecerRascunho('postar:passo', 'postar:link', 'postar:titulo', 'postar:resumo', 'postar:veio'), () => {});
    envio.enviar(
      'postar',
      (r) => {
        setFeito(true);
        setPublicado((API && (editando ? jaPublicado.id : r?.post?.id)) || null);
        focarTitulo();
        if (editando) {
          setJaPublicado(null);
          avisar('Post atualizado');
          return;
        }
        if (r?.repetido && r.post.resumo !== textos.descricao) {
          setJaPublicado(r.post);
          sincronizar();
          return;
        }
        postar();
        avisar('Post publicado no feed', ganho || null);
      },
      espera,
    );
  };

  const continuar = () => {
    setTocado(true);
    if (rede && carregandoPrevia) querSeguir.current = true;
    else if (rede) irAoPasso2();
  };

  const noEnter = (acao) => (e) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    acao();
  };

  const editar = () => {
    setEditando(true);
    setFeito(false);
    focarTitulo();
  };

  const cancelarEdicao = () => {
    envio.limpar();
    setEditando(false);
    setFeito(true);
    focarTitulo();
  };
  const passoAnterior = () => {
    setPasso(0);
    focarTitulo();
  };
  // O voltar do aparelho faz o mesmo que o botão da esquerda; com a publicação a caminho, espera por ela, como ele.
  useVoltarFecha(passo === 1 && !feito, () => !publicando && (editando ? cancelarEdicao() : passoAnterior()));

  const recomecar = () => {
    setFeito(false);
    setJaPublicado(null);
    setEditando(false);
    setPasso(0);
    setLink('');
    setTitulo('');
    setResumo('');
    setVeio('');
    recomecarPrevia();
    setTocado(false);
    focarTitulo();
  };

  // Fluxo em 2 passos. Colar = só o link (e a prévia carregando embaixo);
  // Conferir e publicar = título, descrição, prévia do card e o Publicar.
  // O cabeçalho é só o título, para o formulário e a prévia subirem: o menu já diz "Postar", as redes aceitas ficam na
  // ajuda do campo e os pontos, na faixa "Você ganha".
  const titulos = ['Cole o link do seu post', 'Confira e publique'];

  if (feito && jaPublicado) {
    return (
      <PaginaPassos coluna idTitulo="titulo-postar" titulo="Esse post já estava publicado" apoio="Você já tinha postado esse link com esse título. Nada foi publicado de novo." previa={<PostPrevia post={jaPublicado} />} rotuloFormulario="Post já publicado">
        <div className="pilha pilha--g">
          <Alerta tipo="aviso" icone="info">
            {jaPublicado.resumo ? 'O post continua com a descrição de antes.' : 'O post continua sem descrição.'} Para trocar pela que você escreveu agora, edite o post.
          </Alerta>
          <div className="linha">
            <Botao tipo="primario" onClick={editar}>
              Editar o post
            </Botao>
            <Botao tipo="secundario" para={`/feed/p/${jaPublicado.id}`}>
              Ver no feed
            </Botao>
          </div>
        </div>
      </PaginaPassos>
    );
  }

  if (feito) {
    return (
      <PaginaPassos coluna idTitulo="titulo-postar" titulo={editando ? 'Post atualizado' : 'Seu post está no feed'} apoio="Agora é com a comunidade: cada curtida e comentário no seu post conta para o placar de criador." previa={<PostPrevia post={(publicado && acharPost(publicado)) || rascunhado} />} rotuloFormulario="Post publicado">
          <div className="pilha pilha--g">
            <Alerta tipo="ok">
              {editando && 'O feed já mostra o título e a descrição novos. '}
              {ganho > 0 && !editando && (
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

  // "Prévia pronta" só com o que a rede informou; sem título, a frase diz quem o escreve
  const sobreAPrevia = carregandoPrevia ? '' : fase === 'pronta' ? 'Prévia pronta.' : pedirTitulo ? `${fase === 'falhou' ? 'A prévia não veio. ' : ''}Escreva o título no próximo passo.` : '';
  const ajudaTitulo = pedirTitulo && !editando ? `${fase === 'falhou' ? 'Não deu para buscar o título.' : 'Este link não traz o título.'} Escreva o do seu post.` : undefined;

  const botaoVoltar = editando ? (
    <Botao key="voltar" tipo="texto" onClick={cancelarEdicao} disabled={publicando}>
      Cancelar
    </Botao>
  ) : (
    <Botao key="voltar" tipo="texto" onClick={passoAnterior} disabled={publicando}>
      Passo anterior
    </Botao>
  );
  const botaoPublicar = (
    <Botao key="publicar" tipo="primario" icone={tentarDeNovo ? 'recarregar' : editando ? 'check' : 'raio'} onClick={publicar} carregando={publicando}>
      {publicando ? (editando ? 'Salvando' : 'Publicando') : tentarDeNovo ? 'Tentar de novo' : editando ? 'Salvar alterações' : ganho > 0 ? `Publicar e ganhar +${ganho}` : 'Publicar'}
    </Botao>
  );

  return (
    <PaginaPassos
      coluna
      idTitulo="titulo-postar"
      titulo={editando ? 'Edite o seu post' : titulos[passo]}
      voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}
      passos={!editando && <BarraPassos passos={PASSOS} atual={passo} rotulo="Passos para postar" />}
      rotuloFormulario="Dados do post"
      previa={
        <PreviaLateral
          post={rascunhado}
          carregando={carregandoPrevia}
          imagemDepois={API && passo === 1 && !editando && fase === 'pronta' && servidor.imagemDepois(rede?.id)}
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
              onKeyDown={noEnter(continuar)}
              // O campo de link apaga as quebras de linha e emenda o texto no link: aqui o texto ainda está inteiro.
              onPaste={(e) => {
                const texto = e.clipboardData?.getData('text') || '';
                if (!API || !/\s/.test(texto.trim()) || !reconhecerLink(texto)) return;
                e.preventDefault();
                preencher(texto);
              }}
              erro={erroLink}
              ok={!!rede}
              ajuda={
                bloqueio ? undefined /* travado: o aviso acima já diz quando libera */
                  : rede ? `${rede.nome} reconhecido · link público.${sobreAPrevia && ` ${sobreAPrevia}`}` : 'Cole o link público do seu post: LinkedIn, Instagram, YouTube, GitHub ou outra rede.'
              }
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
              {rede && !carregandoPrevia && !bloqueio ? [sobreAPrevia, 'Pode conferir o post.'].filter(Boolean).join(' ') : ''}
            </p>
            <div className="acoes-form">
              <Botao tipo="primario" onClick={continuar} disabled={!!bloqueio || !rede || carregandoPrevia}>
                {carregandoPrevia ? 'Buscando a prévia' : 'Conferir o post'}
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
            <Campo id="postar-titulo" rotulo="Título" contador={`${titulo.length}/${REGRAS.texto.tituloMax}`} maxLength={REGRAS.texto.tituloMax} placeholder="Título do seu post" value={titulo} onChange={(e) => setTitulo(e.target.value)} onKeyDown={noEnter(publicar)} erro={erroTitulo} ajuda={ajudaTitulo} readOnly={publicando} />
            <Campo rotulo="Descrição curta" multilinha contador={`${resumo.length}/${REGRAS.texto.descricaoMax}`} maxLength={REGRAS.texto.descricaoMax} placeholder="Em uma ou duas frases, o que a pessoa vai aprender." value={resumo} onChange={(e) => setResumo(e.target.value)} readOnly={publicando} />
            <AvisoEnvio envio={envio} falha={editando ? 'Não deu para salvar: a conexão falhou. O título e a descrição continuam aqui; é só tentar de novo.' : 'Não deu para publicar: a conexão falhou. O link, o título e a descrição continuam aqui; é só tentar de novo.'} />
            <div className="acoes-form" ref={refAcoes}>
              {empilhados ? [botaoPublicar, botaoVoltar] : [botaoVoltar, botaoPublicar]}
            </div>
          </>
        )}
    </PaginaPassos>
  );
}

// Embaixo do formulário: o post como vai para o feed, o que você ganha, o limite de hoje e as regras.
// Pontos de quem posta (regras do backend): o que o post recebe de curtidas e comentários, até o teto diário de criador.
function PreviaLateral({ post, carregando, imagemDepois, limites, textoVazio }) {
  const { pontos: p, limites: l } = REGRAS;
  return (
        <>
          <div className="postar__previa">
            <h2 className="rotulo">Prévia no feed</h2> {/* sem "é assim que a comunidade vai ver": repetia o rótulo */}
            {imagemDepois && <p className="legenda">Se o link tiver imagem, ela entra depois de publicar.</p>}
            <PostPrevia post={post} buscando={carregando} textoVazio={textoVazio} />
          </div>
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
            {/* no limite, o aviso do formulário já diz quantos foram */}
            {limites.posts < limites.postsMax && (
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
            )}
          </div>
        </>
  );
}

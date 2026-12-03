// Postar link: visual do layout 1 + fluxo em passos do layout 2 (Colar, Conferir, Publicar) com prévia ao lado.
import { useState } from 'react';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Alerta, Vazio } from '../componentes/ui.jsx';
import { PLATAFORMAS, EU, REGRAS, TABELA_REGRAS, LIMITE_TITULO, LIMITE_DESCRICAO } from '../dados.js';
import { useEstado } from '../estado.jsx';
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

const PASSOS = ['Colar', 'Conferir', 'Publicar'];
const EXEMPLO = 'https://www.linkedin.com/posts/anasouza_filas-node-7a2f';

export function Previa({ rede, titulo, resumo, carregando, autor = EU }) {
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
    return <Vazio icone="olho" titulo="A prévia do card aparece aqui" texto="Cole um link público para ver como ele fica no feed." />;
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
  const { limites, postar, avisar } = useEstado();
  const [passo, setPasso] = useState(0);
  const [link, setLink] = useState('');
  const [tocado, setTocado] = useState(false);
  const [carregandoPrevia, setCarregandoPrevia] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [resumo, setResumo] = useState('');
  const [publicando, setPublicando] = useState(false);
  const [feito, setFeito] = useState(false);
  const rede = reconhecerLink(link);
  const erroLink = tocado && link && !rede ? 'Esse link não é de um post público do LinkedIn, Instagram, Dev.to ou X.' : '';
  const restam = limites.postsMax - limites.posts;

  const preencher = (valor) => {
    setLink(valor);
    setTocado(true);
    if (reconhecerLink(valor)) {
      setCarregandoPrevia(true);
      setTimeout(() => {
        setCarregandoPrevia(false);
        setTitulo((t) => t || 'Filas no Node sem dor de cabeça');
        setResumo((r) => r || 'BullMQ, tentativas com espera crescente e o que monitorar em produção.');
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
    setPublicando(true);
    setTimeout(() => {
      setPublicando(false);
      setFeito(true);
      postar();
      avisar('Post publicado no feed', REGRAS.pontos.postar);
    }, 900);
  };

  const continuar = () => {
    setTocado(true);
    if (passo === 0 && rede && !carregandoPrevia) setPasso(1);
    else if (passo === 1 && titulo.trim()) setPasso(2);
  };

  const cabecalhos = [
    { titulo: 'Cole o link do seu post', apoio: 'Vale post público do LinkedIn, Instagram, Dev.to ou X. A prévia mostra como o post fica no feed.' },
    { titulo: 'Confira como vai aparecer', apoio: 'Ajuste o título e a descrição. A prévia mostra como o post vai aparecer no feed.' },
    { titulo: 'Tudo pronto para publicar', apoio: `Seu post entra no feed e você ganha +${REGRAS.pontos.postar} pts na hora.` },
  ];

  if (feito) {
    return (
      <PaginaPassos rotulo="Post publicado" titulo="Seu post está no feed" apoio="Agora é com a comunidade: cada curtida e comentário no seu post conta para o placar de criador." previa={<Previa rede={rede} titulo={titulo} resumo={resumo} />} rotuloFormulario="Post publicado">
          <div className="pilha pilha--g">
            <Alerta tipo="ok">
              <strong>+{REGRAS.pontos.postar} pts</strong> entraram na sua carteira. Você postou {limites.posts} de {limites.postsMax} hoje.
            </Alerta>
            <div className="linha">
              <Botao tipo="primario" para="/feed" iconeFim="direita">
                Ver no feed
              </Botao>
              <Botao
                tipo="secundario"
                onClick={() => {
                  setFeito(false);
                  setPasso(0);
                  setLink('');
                  setTitulo('');
                  setResumo('');
                  setTocado(false);
                }}
              >
                Postar outro
              </Botao>
            </div>
          </div>
      </PaginaPassos>
    );
  }

  return (
    <PaginaPassos
      rotulo="Postar link"
      titulo={cabecalhos[passo].titulo}
      apoio={cabecalhos[passo].apoio}
      voltar={<Voltar para="/feed">Voltar ao feed</Voltar>}
      passos={<BarraPassos passos={PASSOS} atual={passo} rotulo="Passos para postar" />}
      rotuloFormulario="Dados do post"
      previa={<PreviaLateral rede={rede} titulo={titulo} resumo={resumo} carregando={carregandoPrevia} limites={limites} />}
    >
        <>
          {restam <= 0 ? (
            <Alerta tipo="aviso">Você já postou {limites.postsMax} links hoje. O limite volta à meia-noite.</Alerta>
          ) : (
            <>
              <Campo
                rotulo="Link do post"
                icone="link"
                type="url"
                inputMode="url"
                placeholder="Cole o link do post"
                value={link}
                readOnly={passo > 0}
                onChange={(e) => preencher(e.target.value)}
                onBlur={() => setTocado(true)}
                erro={erroLink}
                ok={!!rede}
                ajuda={rede ? `${rede.nome} reconhecido · link público. ${carregandoPrevia ? 'Buscando a prévia…' : 'Prévia pronta.'}` : 'Cole o link público de um post do LinkedIn, Instagram, Dev.to ou X.'}
                acao={
                  passo === 0 && (
                    <button type="button" className="campo__acao" onClick={colar}>
                      Colar
                    </button>
                  )
                }
              />
              <Campo rotulo="Título" contador={`${titulo.length}/${LIMITE_TITULO}`} maxLength={LIMITE_TITULO} placeholder="Preenchido ao colar o link" value={titulo} onChange={(e) => setTitulo(e.target.value)} disabled={passo === 0} erro={passo === 1 && tocado && !titulo.trim() ? 'Dê um título ao post.' : ''} />
              <Campo rotulo="Descrição curta" multilinha contador={`${resumo.length}/${LIMITE_DESCRICAO}`} maxLength={LIMITE_DESCRICAO} placeholder="Preenchido ao colar o link" value={resumo} onChange={(e) => setResumo(e.target.value)} disabled={passo === 0} />
              {passo === 2 && (
                <Alerta tipo="info">
                  Ao publicar, o post fica visível para toda a comunidade. Você pode editar o título e a descrição depois.
                </Alerta>
              )}
              <div className="acoes-form">
                {passo > 0 && (
                  <Botao tipo="texto" icone="esquerda" onClick={() => setPasso(passo - 1)}>
                    Passo anterior
                  </Botao>
                )}
                {passo < 2 ? (
                  <Botao tipo="primario" iconeFim="direita" onClick={continuar} disabled={passo === 0 && (!rede || carregandoPrevia)}>
                    Continuar
                  </Botao>
                ) : (
                  <Botao tipo="primario" icone="raio" onClick={publicar} carregando={publicando}>
                    {publicando ? 'Publicando' : `Publicar e ganhar +${REGRAS.pontos.postar}`}
                  </Botao>
                )}
              </div>
            </>
          )}
        </>
    </PaginaPassos>
  );
}

// Coluna da prévia do Postar: o card como vai para o feed, o que você ganha, o limite de hoje e as regras.
function PreviaLateral({ rede, titulo, resumo, carregando, limites }) {
  return (
        <>
          <div className="linha entre">
            <h2 className="rotulo">Prévia no feed</h2>
            <span className="rotulo rotulo--neutro">é assim que a comunidade vai ver</span>
          </div>
          <Previa rede={rede} titulo={titulo} resumo={resumo} carregando={carregando} />
          <div className="grade-2">
            <div className="card pilha pilha--p">
              <h3 className="rotulo">Você ganha</h3>
              <p className="numero ok">
                +{REGRAS.pontos.postar}<small>pts</small>
              </p>
              <p className="legenda">por link publicado · {TABELA_REGRAS.find((r) => r.acao === 'postar').limite}</p>
              <p className="legenda">Bônus de +{REGRAS.pontos.primeiroPost} só no 1º post da conta.</p>
            </div>
            <div className="card pilha pilha--p">
              <h3 className="rotulo">Limite de hoje</h3>
              <p className="subtitulo">
                Você postou {limites.posts} de {limites.postsMax} hoje
              </p>
              <div className="segmentos" aria-hidden="true">
                {Array.from({ length: limites.postsMax }, (_, i) => (
                  <span key={i} className={i < limites.posts ? 'segmentos__cheio' : ''} />
                ))}
              </div>
              <p className="legenda">Espera de 10 min entre um post e outro.</p>
            </div>
          </div>
          <div className="pilha pilha--p">
            <h3 className="rotulo rotulo--neutro">Antes de publicar</h3>
            <ul className="lista-checagem">
              <li>
                <Icone nome="link" classe="ic--p" /> Um link por post
              </li>
              <li>
                <Icone nome="olho" classe="ic--p" /> Só links públicos
              </li>
              <li>
                <Icone nome="check" classe="ic--p" /> LinkedIn, Instagram, Dev.to ou X
              </li>
            </ul>
          </div>
        </>
  );
}

// Postar link: visual do layout 1 + fluxo em passos do layout 2 (Colar, Conferir, Publicar) com prévia ao lado.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../componentes/Icone.jsx';
import { Botao, Campo, Plataforma, Alerta, Selo, Avatar, Vazio } from '../componentes/ui.jsx';
import { PLATAFORMAS, EU } from '../dados.js';
import { useEstado } from '../estado.jsx';
import { PaginaPassos } from '../componentes/Paginas.jsx';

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

function Passos({ atual }) {
  return (
    <ol className="passos" aria-label="Passos para postar">
      {PASSOS.map((p, i) => (
        <li key={p} className={`passos__item ${i < atual ? 'passos__item--feito' : ''} ${i === atual ? 'passos__item--atual' : ''}`} aria-current={i === atual ? 'step' : undefined}>
          <span className="passos__numero" aria-hidden="true">
            {i < atual ? <Icone nome="check" classe="ic--p" /> : i + 1}
          </span>
          <span>{p}</span>
          {i < atual && <span className="sr-only">(feito)</span>}
        </li>
      ))}
    </ol>
  );
}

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
  return (
    <article className="card previa" aria-label="Prévia do post no feed">
      <div className="linha entre">
        <span className="pessoa">
          <Avatar pessoa={{ ...autor, eu: true }} />
          <span className="pilha pilha--junta">
            <span className="pessoa__nome nome-pessoa" title={autor.nome}>
              {autor.nome}
            </span>
            <span className="pessoa__meta">@{autor.usuario} · agora</span>
          </span>
        </span>
        <Plataforma id={rede.id} />
      </div>
      <h3 className="subtitulo">{titulo || 'Título do seu post'}</h3>
      <p className="legenda">{resumo || 'A descrição curta aparece aqui.'}</p>
      <div className="linha entre card-post__pe">
        <span className="linha linha--p">
          <span className="acao-pts" aria-hidden="true">
            <Icone nome="coracao" /> 0 <span className="selo selo--pts">+1</span>
          </span>
          <span className="acao-pts" aria-hidden="true">
            <Icone nome="comentario" /> 0 <span className="selo selo--pts">+3</span>
          </span>
        </span>
        <span className="btn btn--texto">
          Abrir post <Icone nome="externo" />
        </span>
      </div>
    </article>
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
      avisar('Post publicado no feed', 10);
    }, 900);
  };

  const continuar = () => {
    setTocado(true);
    if (passo === 0 && rede && !carregandoPrevia) setPasso(1);
    else if (passo === 1 && titulo.trim()) setPasso(2);
  };

  const cabecalhos = [
    { titulo: 'Cole o link do seu post', apoio: 'Vale post público do LinkedIn, Instagram, Dev.to ou X. A prévia aparece ao lado.' },
    { titulo: 'Confira como vai aparecer', apoio: 'Ajuste o título e a descrição. Ao lado, o card exato que vai para o feed.' },
    { titulo: 'Tudo pronto para publicar', apoio: 'Seu post entra no feed e você ganha +10 pts na hora.' },
  ];

  if (feito) {
    return (
      <PaginaPassos rotulo="Post publicado" titulo="Seu post está no feed" apoio="Agora é com a comunidade: cada curtida e comentário no seu post conta para o placar de criador." previa={<Previa rede={rede} titulo={titulo} resumo={resumo} />}>
          <div className="pilha pilha--g">
            <Alerta tipo="ok">
              <strong>+10 pts</strong> entraram na sua carteira. Você postou {limites.posts} de {limites.postsMax} hoje.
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
      rotulo={`Passo ${passo + 1} de 3 · ${PASSOS[passo]}`}
      titulo={cabecalhos[passo].titulo}
      apoio={cabecalhos[passo].apoio}
      passos={<Passos atual={passo} />}
      previa={<PreviaLateral rede={rede} titulo={titulo} resumo={resumo} carregando={carregandoPrevia} limites={limites} />}
    >
        <section className="card pilha pilha--g" aria-label="Dados do post">
          {restam <= 0 ? (
            <Alerta tipo="aviso">Você já postou {limites.postsMax} links hoje. O limite volta à meia-noite.</Alerta>
          ) : (
            <>
              <Campo
                rotulo="Link do post"
                icone="link"
                type="url"
                inputMode="url"
                placeholder="https://… cole o link do seu post"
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
              <Campo rotulo="Título" contador={`${titulo.length}/80`} maxLength={80} placeholder="Preenchido ao colar o link" value={titulo} onChange={(e) => setTitulo(e.target.value)} disabled={passo === 0} erro={passo === 1 && tocado && !titulo.trim() ? 'Dê um título ao post.' : ''} />
              <Campo rotulo="Descrição curta" multilinha contador={`${resumo.length}/140`} maxLength={140} placeholder="Preenchido ao colar o link" value={resumo} onChange={(e) => setResumo(e.target.value)} disabled={passo === 0} />
              {passo === 2 && (
                <Alerta tipo="info">
                  Ao publicar, o post fica visível para toda a comunidade. Você pode editar o título e a descrição depois.
                </Alerta>
              )}
              <div className="acoes-form">
                {passo === 0 ? (
                  <Botao tipo="texto" para="/feed">
                    Cancelar
                  </Botao>
                ) : (
                  <Botao tipo="texto" icone="esquerda" onClick={() => setPasso(passo - 1)}>
                    Voltar
                  </Botao>
                )}
                {passo < 2 ? (
                  <Botao tipo="primario" iconeFim="direita" onClick={continuar} disabled={passo === 0 && (!rede || carregandoPrevia)}>
                    Continuar
                  </Botao>
                ) : (
                  <Botao tipo="primario" icone="raio" onClick={publicar} carregando={publicando}>
                    {publicando ? 'Publicando' : 'Publicar e ganhar +10'}
                  </Botao>
                )}
              </div>
            </>
          )}
        </section>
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
                +10<small>pts</small>
              </p>
              <p className="legenda">por post publicado</p>
              <Selo tipo="pts" icone="premio">
                +20 no 1º post do dia
              </Selo>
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
            <Link to="/feed" className="btn btn--texto">
              Voltar ao feed
            </Link>
          </div>
        </>
  );
}

// Blocos do post: card do feed, conteúdo do detalhe (usado na gaveta e na página inteira) e comentários.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icone from './Icone.jsx';
import { Pessoa, Plataforma, AcaoCurtir, AcaoComentar, Botao, Avatar, Pontos, Vazio, Campo } from './ui.jsx';
import { pessoa, COMENTARIOS, PLATAFORMAS, EU } from '../dados.js';
import { useEstado } from '../estado.jsx';

export function CardPost({ post, espera }) {
  const { curtidos, totais, curtir } = useEstado();
  const navegar = useNavigate();
  const autor = pessoa(post.autor);
  const t = totais[post.id];
  return (
    <article className="card card-post" aria-labelledby={`post-${post.id}`}>
      <div className="card-post__topo">
        <span className="linha linha--p">
          <Plataforma id={post.plataforma} />
          <span className="rotulo rotulo--neutro">{post.quando}</span>
        </span>
        <span className="selo selo--pts">
          <Icone nome="raio" classe="ic--p" /> vale até +4 pts
        </span>
      </div>
      <h3 className="subtitulo" id={`post-${post.id}`}>
        <Link className="card-post__link" to={`/feed/p/${post.id}`}>
          {post.titulo}
        </Link>
      </h3>
      <p className="legenda card-post__resumo">{post.resumo}</p>
      <Pessoa pessoa={autor} meta={`@${autor.usuario}`} tamanho="p" />
      <div className="linha entre card-post__pe">
        <span className="linha linha--p">
          <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} onClick={() => curtir(post.id)} espera={espera} />
          <AcaoComentar total={t.comentarios} onClick={() => navegar(`/feed/p/${post.id}`, { state: { comentar: true } })} />
        </span>
        <a className="btn btn--texto" href={`https://${post.url}`} target="_blank" rel="noreferrer">
          Abrir post <Icone nome="externo" />
          <span className="sr-only">(abre em nova aba)</span>
        </a>
      </div>
    </article>
  );
}

export function LinkOriginal({ post }) {
  const p = PLATAFORMAS[post.plataforma];
  return (
    <div className="link-original">
      <span className={`plataforma__logo link-original__logo ${p.classe}`} aria-hidden="true">
        {p.sigla}
      </span>
      <div className="pilha pilha--p cresce">
        <span className="rotulo rotulo--neutro">{p.dominio} · link original</span>
        <span className="link-original__url">{post.url}</span>
      </div>
      <a className="btn btn--secundario" href={`https://${post.url}`} target="_blank" rel="noreferrer">
        <Icone nome="externo" /> Abrir no {p.nome}
        <span className="sr-only">(abre em nova aba)</span>
      </a>
    </div>
  );
}

export function Comentarios({ post, focar }) {
  const { comentar, limites } = useEstado();
  const [lista, setLista] = useState(() => (COMENTARIOS[post.id] || []).map((c) => ({ ...c, p: pessoa(c.autor) })));
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const enviar = (e) => {
    e.preventDefault();
    if (texto.trim().length < 10) {
      setErro('Escreva pelo menos 10 caracteres: um comentário útil vale mais.');
      return;
    }
    if (comentar(post.id)) {
      setLista((l) => [{ p: { ...EU, eu: true }, quando: 'agora', texto: texto.trim() }, ...l]);
      setTexto('');
      setErro('');
    }
  };
  return (
    <section className="pilha pilha--g" aria-labelledby={`coment-${post.id}`}>
      <div className="linha">
        <h2 className="rotulo" id={`coment-${post.id}`}>
          Comentários
        </h2>
        <span className="rotulo rotulo--neutro">{lista.length} · mais recentes primeiro</span>
      </div>
      <form className="card comentar" onSubmit={enviar} noValidate>
        <Campo
          rotulo={`Comentar no post de ${pessoa(post.autor).nome.split(' ')[0]}`}
          multilinha
          maxLength={280}
          placeholder="Uma dúvida, uma dica ou o que funcionou para você."
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          erro={erro}
          autoFocus={focar}
        />
        <div className="linha entre">
          <span className="rotulo rotulo--neutro">
            +3 pts por comentário · {limites.comentarios} de {limites.comentariosMax} hoje
          </span>
          <Botao tipo="primario" type="submit" icone="comentario">
            Comentar
          </Botao>
        </div>
      </form>
      {lista.length === 0 ? (
        <Vazio icone="comentario" titulo="Ninguém comentou ainda" texto="Seja a primeira pessoa: um comentário útil vale +3 pts para você." />
      ) : (
        <ul className="lista-div comentarios">
          {lista.map((c, i) => (
            <li key={i} className="comentario">
              <Avatar pessoa={c.p} />
              <div className="pilha pilha--p cresce">
                <div className="linha entre">
                  <span className="linha linha--p">
                    <span className="pessoa__nome">{c.p.eu ? 'Você' : c.p.nome}</span>
                    <span className="pessoa__meta">{c.quando}</span>
                  </span>
                  <Pontos valor={3} />
                </div>
                <p>{c.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CabecaPost({ post, comoTitulo = 'h2', idTitulo }) {
  const { curtidos, totais, curtir } = useEstado();
  const autor = pessoa(post.autor);
  const t = totais[post.id];
  const Titulo = comoTitulo;
  const focarComentario = () => document.querySelector('.comentar textarea')?.focus();
  return (
    <div className="pilha pilha--g">
      <div className="linha entre">
        <Pessoa pessoa={autor} meta={`@${autor.usuario} · ${post.quando}`} />
        <Plataforma id={post.plataforma} />
      </div>
      <div className="pilha pilha--p">
        <Titulo className="titulo" id={idTitulo}>
          {post.titulo}
        </Titulo>
        <p className="apoio">{post.resumo}</p>
      </div>
      <LinkOriginal post={post} />
      <div className="linha entre">
        <span className="linha linha--p">
          <AcaoCurtir total={t.curtidas} curtido={curtidos.has(post.id)} onClick={() => curtir(post.id)} />
          <AcaoComentar total={t.comentarios} onClick={focarComentario} />
        </span>
        <span className="rotulo rotulo--neutro">
          {t.curtidas + t.comentarios * 3} pts gerados · comentar vale 3×
        </span>
      </div>
    </div>
  );
}

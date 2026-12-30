// A capa do post no Feed: o link inteiro num quadro, que abre o endereço original. Pela ordem: a imagem do link; sem ela, a
// foto de quem publicou em azul; sem foto boa, os arquivos do GitHub ou um pedaço do texto. Nada é inventado: o que o servidor
// não trouxe (LinkedIn e Instagram não são lidos) sai do que a pessoa escreveu.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from './ui.jsx';
import { PLATAFORMAS, formatar, pessoa, plural } from '../dados.js';

const FOLHA = 'M6.5 3.8h8l4 4v12.4h-12ZM9.5 11h6M9.5 14h6M9.5 17h3.5';
const TRACOS = {
  linkedin: 'M5.9 7.5h12.2a2.4 2.4 0 0 1 2.4 2.4v7.2a2.4 2.4 0 0 1-2.4 2.4H5.9a2.4 2.4 0 0 1-2.4-2.4V9.9a2.4 2.4 0 0 1 2.4-2.4ZM8.8 7.5V6.2A1.7 1.7 0 0 1 10.5 4.5h3a1.7 1.7 0 0 1 1.7 1.7v1.3M3.5 12.6h17',
  github: 'M4.7 5.8a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0M4.7 18.2a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0M14.7 8.3a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0M7 8.1v7.8M17 10.6c0 3.3-3.4 3.9-7.3 4.6-1.5.3-2.5.8-2.7 1.5',
  youtube: 'M6.6 5.5h10.8a3.6 3.6 0 0 1 3.6 3.6v5.8a3.6 3.6 0 0 1-3.6 3.6H6.6A3.6 3.6 0 0 1 3 14.9V9.1a3.6 3.6 0 0 1 3.6-3.6ZM10.3 9.2v5.6l4.8-2.8Z',
  devto: 'M8.2 7 3.5 12l4.7 5M15.8 7l4.7 5-4.7 5M13.4 5l-2.8 14',
  instagram: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M16.8 7.2h.01',
  x: 'M5 4.5 19 19.5M18.5 4.5 5.5 19.5',
  pasta: 'M3.5 7a2 2 0 0 1 2-2h3.7l2 2.3h7.3a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z',
  arquivo: 'M6.5 3.8h7.5l4 4v12.4H6.5ZM14 3.8v4h4',
};
export function IconeOrigem({ nome }) {
  return (
    <svg className="ic ic--app origem" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRACOS[nome] || FOLHA} />
    </svg>
  );
}

// A etiqueta de uma rede: o mesmo ícone do Feed e o nome.
export function Plataforma({ id }) {
  return (
    <span className="plataforma">
      <IconeOrigem nome={id} />
      {PLATAFORMAS[id].nome}
    </span>
  );
}

export const siteDoPost = (post) => post.previa?.site || String(post.url || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();
// De onde é o post, como no Feed: a rede ou, em blog e site ("outra"), o endereço dele.
export const redeDoPost = (post) => (post.plataforma === 'outra' ? siteDoPost(post) : PLATAFORMAS[post.plataforma]?.nome || siteDoPost(post));

// O quadriculado atrás do repositório: sempre o mesmo desenho, em quatro caminhos (um por força).
const FORCAS = [0.05, 0.1, 0.16, 0.36];
const QUADROS = FORCAS.map(() => '');
for (let i = 0, n = 7; i < 22 * 23; i += 1) {
  n = (n * 1103 + 12345) % 65536;
  const sorte = n % 100;
  QUADROS[sorte < 48 ? 0 : sorte < 70 ? 1 : sorte < 95 ? 2 : 3] += `M${(i % 22) * 13 + 2.5} ${Math.floor(i / 22) * 13}h5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-5a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5Z`;
}

const LONGO = 60; // daqui em diante o título usa a largura toda no celular e desce um tamanho
const LARGURA_BOA = 640; // menor que isso (logo ou ícone do site) ficaria borrada na capa

const duracaoEm = (s) => {
  const [h, m, seg] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, String(s % 60).padStart(2, '0')];
  return h ? `${h}:${String(m).padStart(2, '0')}:${seg}` : `${m}:${seg}`;
};

// O que a capa mostra e o que sobra para embaixo dela: a mesma frase nunca aparece duas vezes.
export function partesDoPost(post, falhou) {
  const p = post.previa || {};
  const autor = typeof post.autor === 'object' ? post.autor : pessoa(post.autor); // na prévia do Cadastro vem a própria pessoa
  const repo = p.repositorio;
  const imagem = !repo && p.imagem && !falhou.has(p.imagem) && !(p.imagemLargura < LARGURA_BOA) ? p.imagem : null;
  if (imagem) return { autor, imagem, tituloEmbaixo: post.titulo };
  const retrato = autor.fotoGrande && !falhou.has(autor.fotoGrande) ? autor.fotoGrande : null;
  const titulo = repo?.nome || p.titulo || post.titulo;
  const dados = repo && [repo.linguagem, plural(repo.estrelas, 'estrela', 'estrelas'), plural(repo.forks, 'fork', 'forks')].filter(Boolean).join(', ');
  const longo = titulo.length > LONGO;
  return {
    autor,
    retrato,
    repo,
    titulo,
    longo,
    corpo: dados || (retrato && !longo ? p.descricao : null),
    trecho: retrato || repo ? null : p.descricao || post.resumo || null,
    arquivos: retrato || !repo?.arquivos?.length ? null : repo.arquivos,
    tituloEmbaixo: titulo === post.titulo ? null : post.titulo,
  };
}

// O azul do retrato: a foto fica sem cor e cada tom de cinza vira um azul, do quase preto ao claro. A curva escurece o meio-tom, para
// a luz ficar no rosto e o fundo se perder no marinho. Um filtro só, desenhado uma vez na página (feed.css o chama pelo id).
const CURVA = [
  '.016 .016 .019 .025 .036 .073 .135 .237 .379 .572 .807 .878 .878',
  '.039 .040 .046 .059 .082 .141 .225 .338 .481 .658 .866 .937 .937',
  '.094 .096 .105 .128 .167 .258 .383 .508 .657 .801 .954 1 1',
];
export const AzulDoRetrato = () => (
  <svg className="sr-only" aria-hidden="true" focusable="false">
    <filter id="azul-do-retrato" colorInterpolationFilters="sRGB">
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncR type="table" tableValues={CURVA[0]} />
        <feFuncG type="table" tableValues={CURVA[1]} />
        <feFuncB type="table" tableValues={CURVA[2]} />
      </feComponentTransfer>
    </filter>
  </svg>
);

// exemplo: o post da página inicial. Não é de ninguém nem abre link; no lugar do nome, diz "Exemplo".
// parada = a mesma capa sem abrir nada (a prévia do Postar).
export function Capa({ post, partes, onFalha, primeira = false, exemplo = false, parada = false }) {
  const { autor, imagem, retrato, repo, titulo, longo, corpo, trecho, arquivos } = partes;
  const lado = trecho || arquivos;
  const classes = ['capa', imagem ? 'capa--imagem' : longo && 'capa--longo', exemplo && 'capa--azul', !imagem && !retrato && 'capa--sem-foto', lado && 'capa--com-folha', !imagem && !retrato && !lado && 'capa--so-texto'].filter(Boolean).join(' ');
  const [dono, projeto] = repo ? repo.nome.split('/') : [];
  const rede = redeDoPost(post);
  const [Quem, Abrir] = parada ? ['span', 'span'] : [Link, 'a'];
  const irAoPerfil = parada || exemplo ? {} : { to: `/u/${autor.usuario}` };
  const abrirLink = parada ? {} : { href: `https://${post.url}`, target: '_blank', rel: 'noreferrer', 'aria-label': `Abrir em outra aba, ${post.plataforma === 'outra' ? 'em' : 'no'} ${rede}: ${titulo || post.titulo}` };
  return (
    <div className={classes}>
      {imagem && <img className="capa__imagem" src={imagem} alt="" loading={primeira ? 'eager' : 'lazy'} fetchPriority={primeira ? 'high' : undefined} onError={() => onFalha?.(imagem)} />}
      {repo && !imagem && (
        <svg className="capa__quadros" viewBox="0 0 286 299" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
          {QUADROS.map((d, i) => (
            <path key={FORCAS[i]} d={d} opacity={FORCAS[i]} />
          ))}
        </svg>
      )}
      {retrato && (
        <span className="capa__rosto">
          <img src={retrato} alt="" loading={primeira ? 'eager' : 'lazy'} fetchPriority={primeira ? 'high' : undefined} onError={() => onFalha(retrato)} />
        </span>
      )}
      {lado && (
        <span className="capa__folha" aria-hidden="true">
          {arquivos
            ? arquivos.map((a) => (
                <span key={a.nome} className="capa__arquivo">
                  <IconeOrigem nome={a.pasta ? 'pasta' : 'arquivo'} />
                  {a.nome}
                </span>
              ))
            : trecho}
        </span>
      )}
      {exemplo ? (
        <p className="capa__quem">
          <span>
            <b>Exemplo</b>
            <span className="capa__onde">
              <IconeOrigem nome={post.plataforma} />
              <span>{rede}</span>
            </span>
          </span>
        </p>
      ) : (
        <>
          {/* o nome leva ao perfil; o resto do quadro abre o link original */}
          <Quem className="capa__quem" {...irAoPerfil}>
            {!retrato && <Avatar pessoa={autor} />}
            <span>
              <b>{autor.eu ? 'Você' : autor.nome}</b>
              <span className="capa__onde">
                <IconeOrigem nome={post.plataforma} />
                <span>
                  {rede}, {post.quando}
                </span>
              </span>
            </span>
          </Quem>
          <Abrir className="capa__link" {...abrirLink}>
            {!imagem && (
              <span className="capa__texto">
                <span className="capa__site">{siteDoPost(post)}</span>
                <strong>
                  {projeto ? (
                    <>
                      {dono}/<br />
                      {projeto}
                    </>
                  ) : (
                    titulo
                  )}
                </strong>
                {corpo && <span className="capa__corpo">{corpo}</span>}
              </span>
            )}
          </Abrir>
        </>
      )}
      {imagem && post.previa.duracao > 0 && <span className="capa__duracao">{duracaoEm(post.previa.duracao)}</span>}
    </div>
  );
}

const falhas = new Set(); // imagem que não abriu: a capa troca para a próxima opção e não tenta de novo ao rolar
export function useFalhas() {
  const [, redesenhar] = useState(0);
  return [
    falhas,
    (src) => {
      falhas.add(src);
      redesenhar((n) => n + 1);
    },
  ];
}

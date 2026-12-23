// Prévia do link de um post: cartão claro com a sigla da rede na cor dela, o domínio e, se vier, o título (children). LinkedIn,
// Instagram e X não entregam título nem imagem a quem busca: o cartão com a sigla é o caso comum, e não a falta de algo.
// Quando a página do link tem imagem, ela entra no lugar da sigla; se não abrir, volta a sigla.
// O clique abre o original em outra aba. Um título que é link (o que abre o post) continua levando ao post.
import { useState } from 'react';
import Icone from './Icone.jsx';
import { PLATAFORMAS } from '../dados.js';

const falharam = new Set(); // imagens que não abriram nesta visita: a prévia já volta sem elas

// O domínio sai do endereço do post, e não do que a página diz de si: é para onde o clique leva.
export function dominioDe(url) {
  try {
    return new URL(`https://${String(url).replace(/^https?:\/\//i, '')}`).hostname.replace(/^www\./, '');
  } catch {
    return String(url || '');
  }
}

// Mesmo texto, sem contar maiúsculas, espaços e o corte no limite de caracteres (o título do post pode ser o começo do da página).
const base = (t) => String(t || '').toLowerCase().replace(/[\s.…]+/g, ' ').trim();
export function mesmoTexto(a, b) {
  const [curto, longo] = [base(a), base(b)].sort((x, y) => x.length - y.length);
  return curto === longo || (curto.length >= 20 && longo.startsWith(curto));
}

// post: { url, titulo, resumo, plataforma, previa }. children = o título, quando ele não está na tela fora do cartão.
// menor = a sigla ou a imagem ao lado do texto. aberto = o post está aberto, com o título e a descrição logo acima: o cartão não
// repete nenhum dos dois, diz "Abrir no LinkedIn" e, sem imagem, é sempre o menor. semLink = só a sigla ou a imagem, o domínio e o
// children: no cartão do feed e no destaque aberto quem abre o original é um botão à parte.
export default function PreviaDoLink({ post, menor = false, aberto = false, semLink = false, children }) {
  const [, refazer] = useState(0);
  const { titulo, descricao, imagem } = post.previa || {};
  const rede = PLATAFORMAS[post.plataforma];
  const dominio = dominioDe(post.url);
  const outra = post.plataforma === 'outra'; // site sem sigla aqui: a primeira letra do domínio
  const sigla = outra ? dominio[0]?.toUpperCase() : rede.sigla;
  const comImagem = !!imagem?.url && !falharam.has(imagem.url);
  const outroTitulo = !semLink && titulo && !mesmoTexto(titulo, post.titulo);
  const outraDescricao = !semLink && descricao && !(aberto && mesmoTexto(descricao, post.resumo));
  return (
    <div className={['previa-link', (menor || (aberto && !comImagem)) && 'previa-link--menor', aberto && 'previa-link--aberto'].filter(Boolean).join(' ')}>
      {comImagem ? (
        <img
          className="previa-link__imagem"
          loading="lazy"
          decoding="async"
          width={imagem.largura || undefined}
          height={imagem.altura || undefined}
          src={imagem.url}
          alt={semLink ? '' : `Imagem da página “${titulo || post.titulo}”`}
          draggable={semLink ? false : undefined}
          onError={() => {
            falharam.add(imagem.url);
            refazer((n) => n + 1);
          }}
        />
      ) : (
        <span className={`plataforma__logo previa-link__sigla ${rede.classe}`.trim()} aria-hidden="true">
          {sigla}
        </span>
      )}
      {(children || outroTitulo || outraDescricao) && (
        <div className="previa-link__texto">
          {children}
          {outroTitulo && <p className="previa-link__titulo">{titulo}</p>}
          {outraDescricao && <p className="previa-link__descricao">{descricao}</p>}
        </div>
      )}
      {semLink ? (
        <p className="previa-link__original">
          <span className="previa-link__dominio">{dominio}</span>
        </p>
      ) : (
        <a className="previa-link__original" href={`https://${post.url}`} target="_blank" rel="noreferrer" title={post.url}>
          {comImagem && (
            <span className={`plataforma__logo ${rede.classe}`.trim()} aria-hidden="true">
              {sigla}
            </span>
          )}
          <span className="previa-link__dominio">{dominio}</span>
          <span className="previa-link__acao">
            <span className={aberto ? undefined : 'sr-only'}>
              {outra ? 'Abrir o link' : `Abrir no ${rede.nome}`}
              <span className="sr-only">
                : {post.titulo} (abre em nova aba)
              </span>
            </span>
            <Icone nome="externo" />
          </span>
        </a>
      )}
    </div>
  );
}

// Prévia do link de um post: uma capa com a cor e a sigla da rede, o título (children) e, no pé, o domínio com o caminho para o
// original. LinkedIn, Instagram e X não entregam título nem imagem a quem busca: esta capa é o caso comum, e não a falta de algo.
// Quando a página do link tem imagem, ela entra no alto; se não abrir, volta a capa.
// O clique na prévia abre o original em outra aba. O título, quando está aqui dentro, continua sendo o link que abre o post.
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

// post: { url, titulo, resumo, plataforma, previa }. aberto = o post está aberto, com o título e a descrição logo acima: a prévia
// não repete nenhum dos dois e diz "Abrir no LinkedIn" (na fila, só o ícone aparece; o texto fica para o leitor de tela).
// faixa = o tamanho menor, do cartão do feed: clara, sem link e sem título (quem abre o original é o botão embaixo, e o título vem no
// texto do cartão). Sem imagem é uma faixa baixa com a sigla na cor da rede; com imagem, ela aparece inteira.
export default function PreviaDoLink({ post, aberto = false, faixa = false, children }) {
  const [, refazer] = useState(0);
  const { titulo, descricao, imagem } = post.previa || {};
  const rede = PLATAFORMAS[post.plataforma];
  const dominio = dominioDe(post.url);
  const outra = post.plataforma === 'outra'; // site sem sigla aqui: a primeira letra do domínio
  const sigla = outra ? dominio[0]?.toUpperCase() : rede.sigla;
  const comImagem = !!imagem?.url && !falharam.has(imagem.url);
  const semImagem = () => {
    falharam.add(imagem.url);
    refazer((n) => n + 1);
  };
  if (faixa) {
    return (
      <div className={`previa-faixa ${comImagem ? 'previa-faixa--imagem' : ''}`.trim()}>
        {comImagem ? (
          <img className="previa-link__imagem" loading="lazy" decoding="async" draggable={false} width={imagem.largura || undefined} height={imagem.altura || undefined} src={imagem.url} alt="" onError={semImagem} />
        ) : (
          <span className={`plataforma__logo ${rede.classe} previa-faixa__sigla`} aria-hidden="true">
            {sigla}
          </span>
        )}
        <span className="previa-faixa__dominio">{dominio}</span>
      </div>
    );
  }
  const outroTitulo = titulo && !mesmoTexto(titulo, post.titulo);
  const outraDescricao = descricao && !(aberto && mesmoTexto(descricao, post.resumo));
  return (
    <div className={`previa-link ${comImagem ? 'previa-link--imagem' : ''}`.trim()}>
      {comImagem ? (
        <img
          className="previa-link__imagem"
          loading="lazy"
          decoding="async"
          width={imagem.largura || undefined}
          height={imagem.altura || undefined}
          src={imagem.url}
          alt={`Imagem da página “${titulo || post.titulo}”`}
          onError={semImagem}
        />
      ) : (
        <span className="previa-link__sigla" aria-hidden="true">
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
      <a className="previa-link__original" href={`https://${post.url}`} target="_blank" rel="noreferrer" title={post.url}>
        <span className={`plataforma__logo ${rede.classe}`} aria-hidden="true">
          {sigla}
        </span>
        <span className="previa-link__dominio">{dominio}</span>
        <span className={aberto ? 'previa-link__acao' : 'sr-only'}>{outra ? 'Abrir o link' : `Abrir no ${rede.nome}`}</span>
        <span className="sr-only">
          : {post.titulo} (abre em nova aba)
        </span>
        <Icone nome="externo" />
      </a>
    </div>
  );
}

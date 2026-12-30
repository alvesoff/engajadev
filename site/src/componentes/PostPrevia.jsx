// O post como vai aparecer no Feed (Postar e passo 3 do Cadastro): a mesma capa e o mesmo pé, sem nada para tocar. Sem link ainda, ou buscando, é a forma
// dele: quem posta já é certo; o título e a linha ficam em barras, paradas ou pulsando.
import Icone from './Icone.jsx';
import { Avatar } from './ui.jsx';
import { AzulDoRetrato, Capa, partesDoPost, useFalhas } from './Capa.jsx';
import { PeDoPost } from './PostDoFeed.jsx';
import { pessoa } from '../dados.js';
import '../estilos/post-previa.css';

export default function PostPrevia({ post, buscando = false, textoVazio }) {
  const [falhou, aoFalhar] = useFalhas();
  if (buscando || !post) {
    const eu = pessoa('eu');
    return (
      <div className="post post--previa" role={buscando ? 'status' : undefined}>
        {buscando && <span className="sr-only">Carregando a prévia…</span>}
        <div className={['capa previa__forma', !eu.fotoGrande && 'capa--sem-foto', !buscando && 'previa__forma--parada'].filter(Boolean).join(' ')} aria-hidden="true">
          <span className="capa__quem">
            <Avatar pessoa={eu} />
            <b>Você</b>
          </span>
          <span className="capa__link">
            <span className="previa__barras">
              <span className="esqueleto esqueleto--linha" />
              <span className="esqueleto esqueleto--titulo" />
            </span>
          </span>
        </div>
        {!buscando && (
          <div className="post__pe">
            <div className="post__texto">
              <p className="post__linha">{textoVazio}</p>
            </div>
          </div>
        )}
      </div>
    );
  }
  const partes = partesDoPost(post, falhou);
  return (
    <div className="post post--previa" role="group" aria-label="Prévia do post no feed">
      <AzulDoRetrato />
      <Capa post={post} partes={partes} onFalha={aoFalhar} primeira parada />
      <PeDoPost
        parado
        post={post}
        partes={partes}
        curtidas={post.curtidas || 0}
        curtir={
          <span className="post__acao">
            <Icone nome="app-curtir" />
          </span>
        }
        comentar={
          <span className="post__acao">
            <Icone nome="app-comentar" />
          </span>
        }
      />
    </div>
  );
}

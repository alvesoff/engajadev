// O destaque aberto por cima do Feed, no endereço /feed/destaque/:destaque. Só a navegação: quem desenha a camada é a tela, com
// useCamada (ui.jsx) ou a Gaveta, que já cuidam do foco, do Tab, do Esc e de devolver o foco a quem abriu.
import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { post as acharPost } from './dados.js';

// pronto = os posts do Feed já chegaram. aberto = o post, ou undefined. linkPara(post) = as propriedades do <Link> que o abre.
export function useDestaqueAberto(pronto) {
  const { destaque: id } = useParams();
  const { search, state } = useLocation();
  const navegar = useNavigate();
  const saindo = useRef(false);
  useEffect(() => {
    saindo.current = false;
  }, [id]);
  // Aberto pelo Feed, fechar é voltar, como o botão do celular: o histórico não guarda um destaque já fechado. Aberto pelo
  // endereço não há Feed atrás: ele entra no lugar. Dois Esc seguidos fecham uma vez só, em vez de sair também do Feed.
  const fechar = useCallback(() => {
    if (saindo.current) return;
    saindo.current = true;
    if (state?.doFeed) navegar(-1);
    else navegar({ pathname: '/feed', search }, { replace: true });
  }, [navegar, search, state]);
  const linkPara = (post) => ({ to: { pathname: `/feed/destaque/${post.id}`, search }, state: { doFeed: true } });
  return { aberto: pronto && id ? acharPost(id) : undefined, fechar, linkPara };
}

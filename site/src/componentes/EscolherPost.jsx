// Prêmio de destaque: a pessoa escolhe qual dos próprios posts vai para o topo do feed (resgatar(), em backend/src/premios.js, exige postId).
// Valem os posts dela que não foram removidos e que ainda não estão em destaque; o que já está aparece desligado, com o prazo.
import { useCallback, useEffect, useState } from 'react';
import { Alerta, Carregando, Erro } from './ui.jsx';
import { API, servidor } from '../fonte.js';
import { EU, POSTS, formatar } from '../dados.js';

const pedePost = (premio) => premio?.tipo === 'Destaques';
// "24 de dez., 12:27"
export const ateQuando = (ms) => new Date(ms).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const doExemplo = async () => {
  const posts = POSTS.filter((p) => p.autor === EU.usuario).map(({ id, titulo }) => ({ id, titulo, destaqueAte: null }));
  return { posts, total: posts.length };
};

// Estado da escolha dentro da confirmação do resgate. Para os outros prêmios não busca nada e está sempre pronta.
export function useEscolhaDePost(premio) {
  const precisa = pedePost(premio);
  const [dados, setDados] = useState(null); // { posts, total }
  const [falhou, setFalhou] = useState(false);
  const [marcado, setPost] = useState(null);
  const post = precisa ? marcado : null; // a marca de um destaque cancelado ou concluído não acompanha o próximo prêmio
  const [faltou, setFaltou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!precisa) return undefined;
    let vivo = true;
    setDados(null);
    setFalhou(false);
    setPost(null);
    setFaltou(false);
    (API ? servidor.meusPosts() : doExemplo()).then(
      (r) => {
        if (!vivo) return;
        const livres = r.posts.filter((p) => !p.destaqueAte);
        setDados(r);
        if (livres.length === 1) setPost(livres[0]); // só um vale: já vem marcado
      },
      (e) => vivo && setFalhou(e),
    );
    return () => {
      vivo = false;
    };
  }, [precisa, premio?.id, tentativa]);
  const escolher = useCallback((p) => {
    setPost(p);
    setFaltou(false);
  }, []);
  // confere antes de enviar; sem escolha, mostra a frase e leva o foco à lista
  const conferir = () => {
    if (!precisa || post) return true;
    setFaltou(true);
    document.querySelector('input[name="post-destaque"]:not(:disabled)')?.focus();
    return false;
  };
  const semOpcao = precisa && !!dados && dados.posts.every((p) => p.destaqueAte);
  return { precisa, dados, falhou, post, faltou, escolher, conferir, semOpcao, pronta: !precisa || (!!dados && !semOpcao), tentar: () => setTentativa((n) => n + 1) };
}

export default function EscolherPost({ escolha, onMudar, desligado }) {
  const { dados, falhou, post, faltou, escolher, semOpcao, tentar } = escolha;
  if (falhou) return <Erro titulo="Não deu para carregar seus posts" falha={falhou} onTentar={tentar} nivel={3} />;
  if (!dados) return <Carregando texto="Carregando seus posts" blocos={1} solto />;
  if (semOpcao) {
    return (
      <Alerta tipo="info">
        {dados.posts.length === 0
          ? 'Este prêmio coloca um post seu no topo do feed, e você ainda não postou nenhum. Poste um link e volte aqui: seus pontos ficam guardados.'
          : 'Seus posts já estão em destaque. Poste outro link ou espere o prazo acabar: seus pontos ficam guardados.'}
      </Alerta>
    );
  }
  return (
    <fieldset className="grupo" aria-describedby={faltou ? 'post-destaque-erro' : undefined}>
      <legend className="pessoa__nome">Qual post vai ficar em destaque?</legend>
      {dados.posts.length > 1 && (
        <p className="legenda">
          Seus {formatar(dados.posts.length)} posts{dados.total > dados.posts.length ? ' mais recentes' : ''}, do mais novo ao mais antigo.
        </p>
      )}
      <div className="escolher-post">
        {dados.posts.map((p) => (
          <label key={p.id} className="caixa-marcar opcao">
            <input
              type="radio"
              name="post-destaque"
              value={p.id}
              checked={post?.id === p.id}
              disabled={desligado || !!p.destaqueAte}
              onChange={() => {
                escolher(p);
                onMudar?.();
              }}
            />
            <span>
              {p.titulo}
              {p.destaqueAte && <span className="legenda"> · já em destaque até {ateQuando(p.destaqueAte)}</span>}
            </span>
          </label>
        ))}
      </div>
      {faltou && (
        <p className="campo__ajuda erro-texto" id="post-destaque-erro" role="alert">
          Escolha qual dos seus posts vai ficar em destaque.
        </p>
      )}
    </fieldset>
  );
}

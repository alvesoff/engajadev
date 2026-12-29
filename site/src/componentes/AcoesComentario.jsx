// Ações de um comentário, no pé do balão: "Apagar" no seu e, mais discreto e à direita, "Denunciar" no dos outros.
// A confirmação de remover também é a da fila de denúncias do admin.
import { createPortal } from 'react-dom';
import { Botao } from './ui.jsx';
import { Confirmar } from './ui-telas.jsx';
import { Denunciar } from './AcoesPost.jsx';
import { useEstado } from '../estado.jsx';
import { useRascunho } from '../sessao.js';
import { apagarComentario, chaveComentario, denunciados, denunciar } from '../post-acoes.js';

const TRECHO_MAX = 200;
export const trecho = (texto) => (texto.length > TRECHO_MAX ? `${texto.slice(0, TRECHO_MAX).trimEnd()}…` : texto);

// O que acontece com os pontos: quem comentou mantém os seus ao apagar; pela moderação, perde os que ganhou com o comentário.
// pontuou = ele rendeu pontos. Sem isso (curto, no próprio post, além do limite), não há o que dizer sobre pontos.
export function RemoverComentario({ postId, id, texto, meu = false, pontuou = false, nomeAutor, onFechar, onFeito, onMudou }) {
  const sobreOsPontos = meu
    ? ' Os pontos que ele rendeu ficam, e comentar de novo neste post não soma outra vez.'
    : ` ${nomeAutor} perde os pontos que ganhou com ele; quem postou mantém os seus.`;
  return (
    <Confirmar
      titulo={meu ? 'Apagar seu comentário?' : 'Remover este comentário?'}
      tipo="perigo"
      rotulo={meu ? 'Apagar comentário' : 'Remover comentário'}
      fazendo={meu ? 'Apagando' : 'Removendo'}
      acao={() => apagarComentario(postId, id)}
      onFeito={onFeito}
      onMudou={onMudou}
      onFechar={onFechar}
    >
      <p className="apoio">“{trecho(texto)}”</p>
      <p className="legenda">Ele sai do post para todo mundo e não tem volta.{pontuou && sobreOsPontos}</p>
    </Confirmar>
  );
}

// onSaiu(jaTinhaSaido): tira o balão da lista; jaTinhaSaido = apagado antes em outro lugar (o servidor respondeu 404).
export function AcoesComentario({ post, comentario, onSaiu }) {
  const { avisar } = useEstado();
  const { p: autor, id } = comentario;
  const chave = chaveComentario(id);
  const [aberto, setAberto] = useRascunho(`${chave}:janela`, null); // 'apagar' | 'denunciar'
  const denunciado = denunciados.has(chave);
  const fechar = () => setAberto(null);
  const saiu = (jaTinhaSaido, texto, extra) => {
    fechar();
    avisar(texto, null, extra);
    onSaiu(jaTinhaSaido);
  };
  return (
    <>
      {autor.eu ? (
        <Botao tipo="texto" classe="btn--texto-sem-linha comentario__responder" icone="lixeira" aria-label="Apagar seu comentário" onClick={() => setAberto('apagar')}>
          Apagar
        </Botao>
      ) : (
        <Botao
          tipo="texto"
          classe="btn--texto-sem-linha comentario__responder comentario__denunciar"
          aria-label={`${denunciado ? 'Denunciado:' : 'Denunciar'} o comentário de ${autor.nome}`}
          aria-disabled={denunciado || undefined}
          onClick={() => !denunciado && setAberto('denunciar')}
        >
          {denunciado ? 'Denunciado' : 'Denunciar'}
        </Botao>
      )}
      {/* no fim do body: fora do balão e por cima da gaveta do post */}
      {aberto &&
        createPortal(
          <div className="sobre-tudo">
            {aberto === 'apagar' ? (
              <RemoverComentario
                postId={post.id}
                id={id}
                texto={comentario.texto}
                meu
                pontuou={comentario.pontuou}
                onFechar={fechar}
                onFeito={() => saiu(false, 'Comentário apagado')}
                onMudou={(e) => saiu(true, e.message, { erro: true })}
              />
            ) : (
              <Denunciar
                de="comentario"
                chave={chave}
                acao={(corpo) => denunciar(post.id, corpo, id)}
                onJaDenunciou={() => denunciados.add(chave)}
                onFechar={fechar}
                onFeito={() => {
                  fechar();
                  avisar('Denúncia enviada. Obrigado por avisar!');
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

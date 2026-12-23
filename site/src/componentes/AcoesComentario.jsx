// Ações de um comentário, no pé do balão: "Apagar" no seu.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Botao, Confirmar } from './ui.jsx';
import { useEstado } from '../estado.jsx';
import { apagarComentario } from '../post-acoes.js';

const TRECHO_MAX = 200;
export const trecho = (texto) => (texto.length > TRECHO_MAX ? `${texto.slice(0, TRECHO_MAX).trimEnd()}…` : texto);

// emPostMeu: comentar no próprio post não rende pontos, então não há o que explicar sobre eles.
// onSaiu(jaTinhaSaido): tira o balão da lista; jaTinhaSaido = apagado antes em outro lugar (o servidor respondeu 404).
export function AcoesComentario({ post, comentario, emPostMeu, onSaiu }) {
  const { avisar } = useEstado();
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  const saiu = (jaTinhaSaido, texto, extra) => {
    fechar();
    avisar(texto, null, extra);
    onSaiu(jaTinhaSaido);
  };
  return (
    <>
      {comentario.p.eu && (
        <Botao tipo="texto" classe="btn--texto-sem-linha comentario__responder" icone="lixeira" aria-label="Apagar seu comentário" onClick={() => setAberto(true)}>
          Apagar
        </Botao>
      )}
      {/* no fim do body: fora do balão e por cima da gaveta do post */}
      {aberto &&
        createPortal(
          <div className="sobre-tudo">
            <Confirmar
              titulo="Apagar seu comentário?"
              tipo="perigo"
              rotulo="Apagar comentário"
              fazendo="Apagando"
              acao={() => apagarComentario(post.id, comentario.id)}
              onFeito={() => saiu(false, 'Comentário apagado')}
              onMudou={(e) => saiu(true, e.message, { erro: true })}
              onFechar={fechar}
            >
              <p className="apoio">“{trecho(comentario.texto)}”</p>
              <p className="legenda">
                Ele sai do post para todo mundo e não tem volta.
                {!emPostMeu && ' Os pontos que ele rendeu ficam, e comentar de novo neste post não soma outra vez.'}
              </p>
            </Confirmar>
          </div>,
          document.body,
        )}
    </>
  );
}

// "Denunciar" no perfil de outra pessoa. O resto da moderação de perfil fica na fila de denúncias do Admin.
import { createPortal } from 'react-dom';
import { Botao } from './ui.jsx';
import { Denunciar } from './AcoesPost.jsx';
import { useEstado } from '../estado.jsx';
import { useRascunho } from '../sessao.js';
import { chavePerfil, denunciados, denunciarPerfil } from '../post-acoes.js';

export function DenunciarPerfil({ usuario }) {
  const { avisar } = useEstado();
  const chave = chavePerfil(usuario);
  const [aberto, setAberto] = useRascunho(`${chave}:janela`, false);
  const denunciado = denunciados.has(chave);
  const fechar = () => setAberto(false);
  return (
    <>
      <Botao tipo="texto" classe="btn--texto-sem-linha" icone="bandeira" aria-disabled={denunciado || undefined} onClick={() => !denunciado && setAberto(true)}>
        {denunciado ? 'Denunciado' : 'Denunciar'}
      </Botao>
      {/* no fim do body: fora da capa marinha */}
      {aberto &&
        createPortal(
          <div className="sobre-tudo">
            <Denunciar
              de="perfil"
              chave={chave}
              acao={(corpo) => denunciarPerfil(usuario, corpo)}
              onJaDenunciou={() => denunciados.add(chave)}
              onFechar={fechar}
              onFeito={() => {
                fechar();
                avisar('Denúncia enviada. Obrigado por avisar!');
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

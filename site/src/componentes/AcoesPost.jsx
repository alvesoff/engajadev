// Moderação no post: "Denunciar" (nos posts dos outros) e "Remover post" (quem administra ou quem postou).
// Aparece no detalhe, na gaveta, no painel de leitura do feed e, só a confirmação de remover, na fila de denúncias do admin.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Botao, BotaoIcone, Campo, Carregando, Confirmar, Erro, Modal, AvisoEnvio } from './ui.jsx';
import { EU, pessoa } from '../dados.js';
import { useEnvio, useEstado } from '../estado.jsx';
import { denunciados, denunciar, motivosDenuncia, podeRemover, removerPost } from '../post-acoes.js';

const DETALHE_MAX = 300;
const DETALHE_MIN = 5; // só no motivo "outro"

function Denunciar({ post, onFechar, onFeito }) {
  const envio = useEnvio();
  const [motivos, setMotivos] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [erros, setErros] = useState({});
  const buscar = () => {
    setFalhou(false);
    motivosDenuncia().then(setMotivos, () => setFalhou(true));
  };
  useEffect(buscar, []);
  const outro = motivo === 'outro';
  const enviar = (e) => {
    e.preventDefault();
    if (envio.enviando) return;
    const texto = detalhe.trim();
    const novos = {
      ...(motivo ? {} : { motivo: 'Escolha o motivo da denúncia.' }),
      ...(outro && texto.length < DETALHE_MIN ? { detalhe: 'Conte em poucas palavras qual é o problema.' } : {}),
    };
    setErros(novos);
    if (Object.keys(novos).length) return;
    envio.enviar(`denunciar:${post.id}`, onFeito, denunciar(post.id, { motivo, detalhe: texto }));
  };
  const jaDenunciou = envio.recusado?.status === 409;
  const fechar = () => {
    if (envio.enviando) return;
    if (jaDenunciou) denunciados.add(post.id);
    onFechar();
  };
  return (
    <Modal titulo="Denunciar este post" onFechar={fechar}>
      {falhou ? (
        <Erro titulo="Não deu para carregar os motivos" onTentar={buscar} />
      ) : !motivos ? (
        <Carregando texto="Carregando os motivos" blocos={1} solto />
      ) : (
        <form className="pilha" onSubmit={enviar} noValidate>
          <p className="legenda">Quem administra confere e decide. Quem postou não fica sabendo que foi você.</p>
          <fieldset className="grupo" aria-describedby={erros.motivo ? 'denuncia-erro' : undefined}>
            <legend className="pessoa__nome">Qual é o problema?</legend>
            {Object.entries(motivos).map(([chave, nome]) => (
              <label key={chave} className="caixa-marcar opcao">
                <input
                  type="radio"
                  name="motivo"
                  value={chave}
                  checked={motivo === chave}
                  onChange={() => {
                    setMotivo(chave);
                    setErros({});
                  }}
                />
                {nome}
              </label>
            ))}
            {erros.motivo && (
              <p className="campo__ajuda erro-texto" id="denuncia-erro" role="alert">
                {erros.motivo}
              </p>
            )}
          </fieldset>
          <Campo
            id="denuncia-detalhe"
            rotulo={outro ? 'O que aconteceu' : 'Detalhe (se quiser)'}
            multilinha
            rows={2}
            maxLength={DETALHE_MAX}
            contador={`${detalhe.length}/${DETALHE_MAX}`}
            value={detalhe}
            onChange={(e) => {
              setDetalhe(e.target.value);
              setErros({});
            }}
            erro={erros.detalhe}
          />
          <AvisoEnvio envio={envio} falha="Não deu para enviar: a conexão falhou. É só tentar de novo." />
          <div className="acoes-form">
            <Botao tipo="texto" onClick={fechar} disabled={envio.enviando}>
              {jaDenunciou ? 'Fechar' : 'Cancelar'}
            </Botao>
            {!jaDenunciou && (
              <Botao tipo="primario" type="submit" carregando={envio.enviando}>
                {envio.enviando ? 'Enviando' : 'Enviar denúncia'}
              </Botao>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

// Confirmação de remover. Quem postou mantém os pontos; pela moderação, quem postou perde os que ganhou com o post.
export function RemoverPost({ post, meu = false, nomeAutor, onFechar, onFeito, onMudou }) {
  return (
    <Confirmar
      titulo="Remover este post?"
      tipo="perigo"
      rotulo="Remover post"
      fazendo="Removendo"
      acao={() => removerPost(post.id)}
      onFeito={onFeito}
      onMudou={onMudou}
      onFechar={onFechar}
    >
      <p className="pessoa__nome">{post.titulo}</p>
      <p className="legenda">
        {meu
          ? 'O post sai do feed para todo mundo. Os pontos que você ganhou com ele continuam seus.'
          : `O post sai do feed para todo mundo e ${nomeAutor} perde os pontos que ganhou com ele. Quem curtiu ou comentou mantém os seus.`}{' '}
        Não tem volta, e o mesmo link não pode ser postado de novo.
      </p>
    </Confirmar>
  );
}

// Botão de três pontos e o painel que abre dele. Fecha ao escolher, ao tocar fora, com Esc e quando o foco sai.
function MenuTresPontos({ nome, children }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => !caixa.current?.contains(e.target) && setAberto(false);
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);
  const sair = (e) => {
    if (e.key !== 'Escape' || !aberto) return;
    setAberto(false);
    caixa.current.querySelector('button').focus();
  };
  return (
    <div className="menu-post" ref={caixa} onKeyDown={sair} onBlur={(e) => e.relatedTarget && !caixa.current.contains(e.relatedTarget) && setAberto(false)}>
      <BotaoIcone icone="pontos" rotulo={nome} aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={() => setAberto(!aberto)} />
      {aberto && (
        <div
          className="menu-post__painel"
          id={id}
          onClick={() => {
            caixa.current.querySelector('button').focus(); // ao fechar a janela que abriu daqui, o foco volta para os três pontos
            setAberto(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

// emMenu = atrás dos três pontos (cartão do feed): os mesmos botões num painel pequeno, depois dos children.
export function AcoesPost({ post, emMenu = false, children }) {
  const { avisar } = useEstado();
  const navegar = useNavigate();
  const [aberto, setAberto] = useState(null);
  const meu = post.autor === 'eu' || post.autor === EU.usuario;
  const denunciado = denunciados.has(post.id);
  const fechar = () => setAberto(null);
  const saiu = (texto, extra) => {
    fechar();
    avisar(texto, null, extra);
    navegar('/feed');
  };
  const botoes = (
    <>
      {!meu && (
        <Botao tipo="texto" classe="btn--texto-sem-linha" icone="bandeira" aria-disabled={denunciado || undefined} onClick={() => !denunciado && setAberto('denunciar')}>
          {denunciado ? 'Denunciado' : 'Denunciar'}
        </Botao>
      )}
      {podeRemover(meu) && (
        <Botao tipo="texto" classe="btn--texto-sem-linha" icone="lixeira" onClick={() => setAberto('remover')}>
          Remover post
        </Botao>
      )}
    </>
  );
  return (
    <>
      {emMenu ? <MenuTresPontos nome={`Mais opções do post de ${pessoa(post.autor)?.nome}`}>{children}{botoes}</MenuTresPontos> : botoes}
      {/* no fim do body: fora do cartão marinho e por cima da gaveta do post */}
      {aberto &&
        createPortal(
          <div className="sobre-tudo">
            {aberto === 'denunciar' ? (
              <Denunciar
                post={post}
                onFechar={fechar}
                onFeito={() => {
                  fechar();
                  avisar('Denúncia enviada. Obrigado por avisar!');
                }}
              />
            ) : (
              <RemoverPost post={post} meu={meu} nomeAutor={pessoa(post.autor)?.nome} onFechar={fechar} onFeito={() => saiu('Post removido')} onMudou={(e) => saiu(e.message, { erro: true })} />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

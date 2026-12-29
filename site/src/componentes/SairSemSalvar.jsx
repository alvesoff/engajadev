// Rascunho não salvo: sair da tela (link, voltar do navegador) ou fechar a gaveta pede confirmação antes de perder o que a
// pessoa escreveu. Fechar a aba e recarregar usam a pergunta do próprio navegador, que não aceita texto nosso.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { servidor } from '../fonte.js';
import { guardarVoltar } from '../voltar.js';
import { Botao } from './ui.jsx';
import { Modal } from './ui-telas.jsx';

// mudou = há algo para perder. confirmar(acao) roda acao na hora ou, com rascunho, depois do "sim"; devolve false quando
// perguntou. dialogo = a pergunta, para a tela desenhar.
export function useSairSemSalvar(mudou, { titulo, texto, sair }) {
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const [pendente, setPendente] = useState(null); // { acao }: o que fazer se a pessoa confirmar
  const liberado = useRef(false); // a pessoa confirmou: a saída passa sem perguntar de novo
  const confirmar = useCallback(
    (acao) => {
      if (mudou) setPendente({ acao });
      else acao();
      return !mudou;
    },
    [mudou],
  );

  useEffect(() => {
    if (!mudou) return undefined;
    liberado.current = false;
    // servidor.recomecando: o próprio site recarrega (a sessão venceu) e já guardou o que estava escrito
    const fecharAba = (e) => !servidor.recomecando && e.preventDefault();
    // Na captura, antes de o link navegar. Confirmado, o mesmo link é tocado de novo: o que mais ele faz (Sair) acontece junto.
    const tocar = (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link || liberado.current || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((link.target && link.target !== '_self') || link.getAttribute('href').startsWith('#')) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || url.pathname === pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setPendente({
        acao: () => {
          liberado.current = true;
          if (link.isConnected) link.click();
          else navegar(url.pathname + url.search + url.hash);
        },
      });
    };
    // Voltar e avançar: quando o evento chega, o endereço já mudou. Volta para cá antes de o roteador ver (ele guarda em idx a
    // posição de cada página no histórico) e refaz o caminho se a pessoa confirmar.
    const aqui = window.history.state?.idx ?? 0;
    let desfazendo = false;
    const voltar = (e) => {
      if (desfazendo) {
        desfazendo = false;
        e.stopImmediatePropagation();
        return;
      }
      const passos = (e.state?.idx ?? aqui - 1) - aqui;
      if (liberado.current || !passos || window.location.pathname === pathname) return;
      e.stopImmediatePropagation();
      desfazendo = true;
      window.history.go(-passos);
      setPendente({
        acao: () => {
          liberado.current = true;
          window.history.go(passos);
        },
      });
    };
    window.addEventListener('beforeunload', fecharAba);
    document.addEventListener('click', tocar, true);
    const soltarVoltar = guardarVoltar(voltar);
    return () => {
      window.removeEventListener('beforeunload', fecharAba);
      document.removeEventListener('click', tocar, true);
      soltarVoltar();
    };
  }, [mudou, pathname, navegar]);

  const ficar = () => setPendente(null);
  const dialogo =
    pendente &&
    createPortal(
      <div className="sobre-tudo">
        <Modal titulo={titulo} onFechar={ficar}>
          <div className="pilha">
            <p className="legenda">{texto}</p>
            <div className="acoes-form">
              <Botao tipo="texto" onClick={ficar}>
                Continuar editando
              </Botao>
              <Botao
                tipo="perigo"
                onClick={() => {
                  ficar();
                  pendente.acao();
                }}
              >
                {sair}
              </Botao>
            </div>
          </div>
        </Modal>
      </div>,
      document.body,
    );
  return { confirmar, dialogo };
}

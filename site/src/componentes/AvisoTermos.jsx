// Aviso no topo das telas logadas quando os Termos de uso e a Política de privacidade mudaram depois do aceite da
// pessoa (eu.termos.pendente no /auth/eu). Arquivo próprio, carregado só quando há aceite pendente.
// Aceitar manda a versão que a tela leu (GET /api/termos); se o texto mudou no meio do caminho, o servidor responde
// 409 com a versão nova e a pessoa lê de novo.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alerta, Botao } from './ui.jsx';
import { EU } from '../dados.js';
import { servidor } from '../fonte.js';

export default function AvisoTermos() {
  const [versao, setVersao] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);
  const [aceito, setAceito] = useState(false);

  useEffect(() => {
    let vivo = true;
    servidor.versaoTermos().then(
      (v) => vivo && setVersao(v),
      (e) => vivo && setRecusa(e.message),
    );
    return () => {
      vivo = false;
    };
  }, []);

  const aceitar = () => {
    if (!versao || enviando) return;
    setEnviando(true);
    setRecusa(null);
    servidor.aceitarTermos(versao).then(
      () => {
        EU.termosPendente = false;
        setEnviando(false);
        setAceito(true);
      },
      (e) => {
        setEnviando(false);
        setRecusa(e.message);
        if (e.dados?.versao) setVersao(e.dados.versao);
      },
    );
  };

  if (aceito) {
    return (
      <div className="conteiner aviso-termos">
        <Alerta tipo="ok">Pronto! Você aceitou os termos em vigor.</Alerta>
      </div>
    );
  }
  return (
    <section className="conteiner aviso-termos" aria-label="Termos atualizados">
      <Alerta tipo="aviso">
        <div className="pilha pilha--p">
          <p>
            Os <Link to="/termos" className="link-toque">Termos de uso</Link> e a{' '}
            <Link to="/privacidade" className="link-toque">Política de privacidade</Link> mudaram. Leia e aceite para continuar de acordo com eles.
          </p>
          {recusa && <p>{recusa}</p>}
          <div className="linha">
            <Botao tipo="primario" onClick={aceitar} carregando={enviando} aria-disabled={!versao || enviando || undefined}>
              {enviando ? 'Enviando' : 'Li e aceito'}
            </Botao>
          </div>
        </div>
      </Alerta>
    </section>
  );
}

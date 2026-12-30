// Aviso no topo das telas logadas quando os Termos de uso e a Política de privacidade mudaram depois do aceite da
// pessoa (eu.termos.pendente no /auth/eu). Arquivo próprio, carregado só quando há aceite pendente.
// Aceitar manda a versão que a tela leu (GET /api/termos). Se ela ainda não veio, o toque busca outra vez e só aceita se for a do texto
// que este site traz; se for outra, o aviso conta e espera um novo toque (o segundo de um clique duplo não vale: não deu tempo de ler
// o aviso). Se o texto mudou no meio do caminho, o servidor responde 409 com a versão nova, e vale o mesmo.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alerta, Botao } from './ui.jsx';
import { segundoToque } from '../clique-duplo.js';
import { EU } from '../dados.js';
import { servidor } from '../fonte.js';
import { TERMOS_ATUALIZADOS } from '../textos-legais.js';

// '2026-12-18' vira '18 de dezembro de 2026', como a data no pé dos Termos.
const dataDe = (versao) => new Date(`${versao}T00:00Z`).toLocaleDateString('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const ehADoTexto = (versao) => dataDe(versao) === TERMOS_ATUALIZADOS;

export default function AvisoTermos() {
  const [versao, setVersao] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState(null);
  const [aceito, setAceito] = useState(false);

  const pedido = useRef(null); // a busca em andamento: o toque no meio dela espera a mesma
  const buscar = () => {
    pedido.current ??= servidor.versaoTermos().finally(() => (pedido.current = null));
    return pedido.current;
  };
  const chegou = (v) => {
    setVersao(v);
    setRecusa(ehADoTexto(v) ? null : `Os termos têm uma versão nova, de ${dataDe(v)}. Abra, leia e toque em “Li e aceito”.`);
  };

  useEffect(() => {
    let vivo = true;
    buscar().then(
      (v) => vivo && chegou(v),
      (e) => vivo && setRecusa(e.message),
    );
    return () => {
      vivo = false;
    };
  }, []);

  const aceitar = async () => {
    if (enviando) return;
    setEnviando(true);
    setRecusa(null);
    try {
      let lida = versao;
      if (!lida) {
        lida = await buscar();
        chegou(lida);
        if (!ehADoTexto(lida)) return; // a pessoa ainda não teve como ler esta: precisa de outro toque
      }
      await servidor.aceitarTermos(lida);
      EU.termosPendente = false;
      setAceito(true);
    } catch (e) {
      setRecusa(e.message);
      if (e.dados?.versao) setVersao(e.dados.versao);
    } finally {
      setEnviando(false);
    }
  };
  // Versão que não é a do texto deste site: o link abre a página do zero, para vir o texto novo.
  const doZero = !!versao && !ehADoTexto(versao);

  if (aceito) {
    return (
      <div className="coluna aviso-termos">
        <Alerta tipo="ok">Pronto! Você aceitou os termos em vigor.</Alerta>
      </div>
    );
  }
  return (
    <section className="coluna aviso-termos" aria-label="Termos atualizados">
      <Alerta tipo="aviso">
        <div className="pilha pilha--p">
          <p>
            Os <Link to="/termos" reloadDocument={doZero} className="link-toque">Termos de uso</Link> e a{' '}
            <Link to="/privacidade" reloadDocument={doZero} className="link-toque">Política de privacidade</Link> mudaram. Leia e aceite para continuar de acordo com eles.
          </p>
          {recusa && <p>{recusa}</p>}
          <div className="linha">
            <Botao tipo="primario" onClick={(e) => !segundoToque(e) && aceitar()} carregando={enviando} aria-disabled={enviando || undefined}>
              {enviando ? 'Enviando' : 'Li e aceito'}
            </Botao>
          </div>
        </div>
      </Alerta>
    </section>
  );
}

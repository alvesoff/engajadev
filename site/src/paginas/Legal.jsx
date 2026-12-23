// Termos de uso e Política de privacidade: telas públicas (abrem sem conta), ligadas pelo Cadastro e pelos rodapés.
// O texto das duas páginas, os pontos em aberto e a data ficam em ../textos-legais.js: edite lá, não aqui.
// TEXTO PROVISÓRIO: o aviso abaixo só sai depois da revisão jurídica e dos pontos em aberto preenchidos
// (docs/lancamento.md, passo 6).
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alerta, Erro, Marca } from '../componentes/ui.jsx';
import { API, servidor } from '../fonte.js';
import { PaginaConteudo, Voltar } from '../componentes/Paginas.jsx';
import { ATUALIZADO, PRIVACIDADE, TERMOS } from '../textos-legais.js';

// Termos no modo api: a versão em vigor vem do servidor (GET /api/termos). O texto da página não depende dela e fica
// sempre na tela; se a conexão falhar, o aviso de erro traz "Tentar de novo".
function VersaoEmVigor() {
  const [versao, setVersao] = useState(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setErro(false);
    servidor.versaoTermos().then(
      (v) => vivo && setVersao(v),
      () => vivo && setErro(true),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa]);
  if (erro) return <Erro titulo="Não deu para ver a versão em vigor" texto="A conexão falhou. O texto abaixo continua valendo; tente de novo para conferir a versão." onTentar={() => setTentativa((n) => n + 1)} />;
  return versao ? <p className="legenda">Versão em vigor: {versao}</p> : null;
}

function Documento({ titulo, apoio, secoes, outro, versao = false }) {
  return (
    <>
      <a className="pular-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topo">
        <div className="conteiner topo__barra">
          <Marca para="/entrar" />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <PaginaConteudo estreita voltar={<Voltar />} titulo={titulo} apoio={apoio}>
          <article className="card pilha pilha--g">
            <Alerta tipo="aviso">Texto provisório. A versão final ainda vai ser revisada antes de o cadastro abrir para todo mundo.</Alerta>
            {versao && <VersaoEmVigor />}
            {secoes.map(([subtitulo, paragrafos]) => (
              <section key={subtitulo} className="pilha pilha--p">
                <h2 className="subtitulo">{subtitulo}</h2>
                {paragrafos.map((p) =>
                  Array.isArray(p) ? (
                    <ul key={p[0]} className="lista-texto">
                      {p.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p key={p}>{p}</p>
                  ),
                )}
              </section>
            ))}
            <p className="legenda">
              Atualizado em {ATUALIZADO}. Veja também a <Link to={outro.para} className="link-toque">{outro.nome}</Link>.
            </p>
          </article>
        </PaginaConteudo>
      </main>
      <footer className="rodape">
        <div className="conteiner">
          <span>Iniciativa independente · comunidade AceleraDev</span>
        </div>
      </footer>
    </>
  );
}

// Um arquivo para as duas telas: o endereço diz qual documento mostrar.
export default function Legal() {
  const privacidade = useLocation().pathname.startsWith('/privacidade');
  return privacidade ? (
    <Documento
      titulo="Política de privacidade"
      apoio="Quais dados o EngajaDev guarda, o que fica público e como pedir para apagar."
      secoes={PRIVACIDADE}
      outro={{ para: '/termos', nome: 'Termos de uso' }}
    />
  ) : (
    <Documento
      titulo="Termos de uso"
      apoio="As regras para usar o EngajaDev."
      secoes={TERMOS}
      versao={API}
      outro={{ para: '/privacidade', nome: 'Política de privacidade' }}
    />
  );
}

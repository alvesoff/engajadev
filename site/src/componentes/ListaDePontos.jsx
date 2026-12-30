// "Como você ganha pontos": quanto vale cada ação e o teto do dia, na coluna do Feed. Usada por quem ainda não tem conta (página
// inicial e Cadastro). Nenhum número é escrito aqui: saem das regras (dados.js e, no modo api, o servidor).
import { useEffect, useState } from 'react';
import { formatar } from '../dados.js';
import { fraseTetos, tabelaRegras } from '../contas-do-jogo.js';
import { servidor } from '../fonte.js';
import '../estilos/feed.css';
import '../estilos/lista-de-pontos.css';

// As regras de agora, sem segurar a tela: se o servidor demorar ou falhar, valem as que vêm com o site.
function useRegras() {
  const [, redesenhar] = useState(0);
  useEffect(() => {
    let vivo = true;
    servidor.carregarRegras?.().then(
      () => vivo && redesenhar((n) => n + 1),
      () => {},
    );
    return () => {
      vivo = false;
    };
  }, []);
  return tabelaRegras();
}

/** Uma linha por ação: o nome, o limite e quanto vale. A tela Como pontuar usa só as linhas, em dois grupos. */
export const LinhasDePontos = ({ regras }) => (
  <ul className="linhas-pontos">
    {regras.map((r) => (
      <li key={r.acao}>
        <span>
          <b>{r.nome}</b>
          <span className="lista-pontos__limite">{r.limite}</span>
        </span>
        <strong>
          {formatar(r.pts)} <span>{r.pts === 1 ? 'ponto' : 'pontos'}</span>
        </strong>
      </li>
    ))}
  </ul>
);

/** children: o que vem logo embaixo da lista, no mesmo bloco (na página inicial, Criar conta e Entrar). */
export function ListaDePontos({ children }) {
  const regras = useRegras();
  return (
    <section className="post" aria-labelledby="titulo-pontos">
      <div className="post__texto lista-pontos">
        <h2 id="titulo-pontos">Como você ganha pontos</h2>
        <LinhasDePontos regras={regras} />
        <p className="lista-pontos__limite">{fraseTetos()}</p>
        {children}
      </div>
    </section>
  );
}

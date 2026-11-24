import Icone from '../../componentes/Icone.jsx';

const BENEFICIOS = [
  'Divulgue seus posts do LinkedIn, Dev.to, YouTube e mais.',
  'Ganhe pontos apoiando os posts dos colegas.',
  'Troque os pontos por prêmios da comunidade.',
];

/** Apresentação do EngajaDev ao lado (computador) ou acima (celular) do formulário. */
export default function PainelBoasVindas() {
  return (
    <header className="ent-painel">
      <p className="ent-marca">
        <span className="ent-marca-icone" aria-hidden="true">
          E
        </span>
        EngajaDev
      </p>
      <p className="ent-slogan">Seu post de tecnologia merece ser visto.</p>
      <p className="ent-resumo">
        A comunidade AceleraDev divulga os próprios posts e apoia os posts dos colegas. Entre para fazer parte.
      </p>
      <ul className="ent-beneficios">
        {BENEFICIOS.map((b) => (
          <li key={b}>
            <Icone nome="check" tamanho={18} />
            {b}
          </li>
        ))}
      </ul>
    </header>
  );
}

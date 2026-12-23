// O Feed enquanto os posts (ou o arquivo da tela) chegam: a fileira de destaques e dois cartões na mesma forma, para nada pular de lugar.
// Arquivo próprio porque a abertura do site (Abertura.jsx) mostra a mesma forma antes de baixar a tela.
export default function FeedCarregando() {
  return (
    <div aria-hidden="true">
      <div className="destaques destaques--vaga">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="esqueleto avatar avatar--g" />
        ))}
      </div>
      <div className="feed-simples__lista">
        {[0, 1].map((i) => (
          <div key={i} className="cartao-post">
            <div className="cartao-post__topo">
              <span className="esqueleto avatar" />
              <span className="esqueleto esqueleto--linha esqueleto--curta" />
            </div>
            <div className="esqueleto cartao-post__vaga" />
            <div className="cartao-post__acoes" />
            <div className="cartao-post__texto">
              <span className="esqueleto esqueleto--linha esqueleto--curta" />
              <span className="esqueleto esqueleto--linha" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

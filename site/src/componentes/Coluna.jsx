// A coluna central: a largura, a margem e o começo da coluna do Feed. Toda tela de dentro usa esta, para o conteúdo ficar no mesmo
// lugar em todas. Numa tela com título, use pelos modelos de ModelosDePagina.jsx: <PaginaLista coluna>, <PaginaConteudo coluna>, <PaginaPassos coluna>.
export function Coluna({ classe = '', children }) {
  return <div className={`coluna ${classe}`.trim()}>{children}</div>;
}

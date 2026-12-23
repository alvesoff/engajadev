// O voltar e o avançar do navegador, antes do roteador. O navegador chama os ouvintes de popstate na ordem em que nasceram:
// este nasce com o site (App.jsx importa o arquivo antes de o roteador montar) e pode segurar o evento, para uma tela
// perguntar antes de sair (componentes/SairSemSalvar.jsx).
let guarda = null;
if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => guarda?.(e));

/** fn recebe cada popstate antes do roteador. Uma tela por vez; devolve a função que para de guardar. */
export function guardarVoltar(fn) {
  guarda = fn;
  return () => {
    if (guarda === fn) guarda = null;
  };
}

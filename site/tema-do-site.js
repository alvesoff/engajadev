// Tema do site: o EngajaDev tem só o modo escuro. Este é o único interruptor.
// Para religar o claro, troque 'escuro' por 'claro' na linha abaixo e publique. As cores dos dois ficam em src/estilos/tokens.css.
export const TEMA = 'escuro';

// O que o navegador precisa saber antes do CSS e do React: vai escrito no index.html e no manifest, no lugar dos marcadores.
// esquema: cor da página em branco, das barras de rolagem e dos campos; barra: a barra do navegador no celular;
// fundo: a tela de abertura do site instalado.
export const TEMAS = {
  escuro: { esquema: 'dark', barra: '#0a1a33', fundo: '#071226' },
  claro: { esquema: 'light', barra: '#123c7a', fundo: '#f3f6fa' },
};

export const comTema = (texto, tema = TEMA) =>
  texto.replaceAll('__TEMA__', tema).replaceAll('__TEMA_ESQUEMA__', TEMAS[tema].esquema).replaceAll('__TEMA_BARRA__', TEMAS[tema].barra).replaceAll('__TEMA_FUNDO__', TEMAS[tema].fundo);

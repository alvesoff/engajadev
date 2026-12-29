// Os ícones que só as telas de dentro desenham. Quem usa um deles importa este arquivo (as telas já o trazem por ui-telas.jsx).
import { CAMINHOS, FORMAS } from './Icone.jsx';

Object.assign(CAMINHOS, {
  feed: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  placar: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0',
  premio: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-3-5-3.5-5-1.2C7 7 9 7 12 7zm0 0c1.5-3 5-3.5 5-1.2C17 7 15 7 12 7z',
  carteira: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm0 0 2-3h11v3M17 14h.01',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  coracao: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  comentario: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  externo: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  responder: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3',
  enviar: 'M21 3 3 10.5l7 2.5 2.5 7zM10 13l11-10',
  direita: 'M5 12h14M13 6l6 6-6 6',
  fechar: 'M6 6l12 12M18 6 6 18',
  expandir: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  raio: 'M13 2 4 14h7l-1 8 9-12h-7z',
  compartilhar: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  coroa: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  caneca: 'M5 8h11v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M11 3v2M14 3v2',
  camiseta: 'M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  adesivo: 'M6 4h12a2 2 0 0 1 2 2v8l-6 6H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM20 14h-4a2 2 0 0 0-2 2v4M9 9.5h.01M15 9.5h.01', // adesivo com a ponta descolando (não um documento)
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  livro: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h8',
  moletom: 'M7 3h10l4 5-3 2v11H6V10L3 8zM9 3a3 3 0 0 0 6 0M10 14h4',
  historico: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 8v4l3 2',
  sair: 'M10 4H5v16h5M9 12h12M17 8l4 4-4 4',
  grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  atividade: 'M3 12h4l3-8 4 16 3-8h4',
  bandeira: 'M5 21V4M5 4h13l-3 4.5 3 4.5H5',
  lixeira: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  lua: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
});

Object.assign(FORMAS, {
  'app-comentar': ['M6.4 4.2h11.2a3 3 0 0 1 3 3v6.9a3 3 0 0 1-3 3h-6L7 20.6v-3.5h-.6a3 3 0 0 1-3-3V7.2a3 3 0 0 1 3-3ZM8.2 9.1h7.6M8.2 12.4h4.6'],
  'app-seguir': ['M6.1 8.2a3.7 3.7 0 1 0 7.4 0 3.7 3.7 0 1 0-7.4 0M3 19.6c.6-3.5 3.1-5.4 6.8-5.4 1.6 0 3 .4 4.1 1.1M18.2 13.7v6.4M15 16.9h6.4'],
  'app-seguindo': ['M6.1 8.2a3.7 3.7 0 1 0 7.4 0 3.7 3.7 0 1 0-7.4 0M3 19.6c.6-3.5 3.1-5.4 6.8-5.4 1.6 0 3 .4 4.1 1.1M15.2 17.2l2.2 2.2 4-4.5'],
});

// Ícones de traço (24 × 24), sempre decorativos: o texto ao lado ou o aria-label do botão dá o sentido.
import { useContext } from 'react';
import { Preto, PRETOS } from './icones-pretos.js';

const CAMINHOS = {
  feed: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  placar: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0',
  premio: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-3-5-3.5-5-1.2C7 7 9 7 12 7zm0 0c1.5-3 5-3.5 5-1.2C17 7 15 7 12 7z',
  carteira: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm0 0 2-3h11v3M17 14h.01',
  menu: 'M4 7h16M4 12h16M4 17h16',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  sino: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  coracao: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  comentario: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  externo: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  responder: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3',
  enviar: 'M21 3 3 10.5l7 2.5 2.5 7zM10 13l11-10',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  direita: 'M5 12h14M13 6l6 6-6 6',
  esquerda: 'M19 12H5M11 6l-6 6 6 6',
  fechar: 'M6 6l12 12M18 6 6 18',
  expandir: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  check: 'M5 12.5 10 17 19 7',
  relogio: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v5l3 2',
  raio: 'M13 2 4 14h7l-1 8 9-12h-7z',
  cadeado: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  email: 'M3 5h18v14H3zM3 6l9 7 9-7',
  compartilhar: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  coroa: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  calendario: 'M4 6h16v15H4zM4 10h16M9 3v4M15 3v4',
  sobe: 'M12 19V5M6 11l6-6 6 6',
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  caneca: 'M5 8h11v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M11 3v2M14 3v2',
  camiseta: 'M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  adesivo: 'M6 4h12a2 2 0 0 1 2 2v8l-6 6H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM20 14h-4a2 2 0 0 0-2 2v4M9 9.5h.01M15 9.5h.01', // adesivo com a ponta descolando (não um documento)
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  livro: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h8',
  moletom: 'M7 3h10l4 5-3 2v11H6V10L3 8zM9 3a3 3 0 0 0 6 0M10 14h4',
  alerta: 'M12 3 2 21h20zM12 10v5M12 18h.01',
  recarregar: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  historico: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 8v4l3 2',
  sair: 'M10 4H5v16h5M9 12h12M17 8l4 4-4 4',
  grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  atividade: 'M3 12h4l3-8 4 16 3-8h4',
  bandeira: 'M5 21V4M5 4h13l-3 4.5 3 4.5H5',
  lixeira: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  lua: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
};

export default function Icone({ nome, classe = '', cheio = false }) {
  const preto = useContext(Preto) && PRETOS[nome];
  if (preto) {
    return (
      <svg className={`ic ic--preto ${preto[1] ? 'ic--troca' : ''} ${classe}`} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">
        {preto.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  }
  return (
    <svg
      className={`ic ${classe}`}
      viewBox="0 0 24 24"
      fill={cheio ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={CAMINHOS[nome] || CAMINHOS.info} />
    </svg>
  );
}

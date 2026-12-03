// Ícones de traço (24 × 24), sempre decorativos: o texto ao lado ou o aria-label do botão dá o sentido.
const CAMINHOS = {
  feed: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  placar: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0',
  premio: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-3-5-3.5-5-1.2C7 7 9 7 12 7zm0 0c1.5-3 5-3.5 5-1.2C17 7 15 7 12 7z',
  carteira: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm0 0 2-3h11v3M17 14h.01',
  mais: 'M12 5v14M5 12h14',
  sino: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  coracao: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  comentario: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  externo: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  responder: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3',
  enviar: 'M21 3 3 10.5l7 2.5 2.5 7zM10 13l11-10',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  direita: 'M5 12h14M13 6l6 6-6 6',
  baixo: 'M6 9l6 6 6-6',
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
  colar: 'M9 4h6v3H9zM9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3',
  compartilhar: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  coroa: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  megafone: 'M3 10v4h3l7 4V6L6 10zM17 9a4 4 0 0 1 0 6',
  calendario: 'M4 6h16v15H4zM4 10h16M9 3v4M15 3v4',
  sobe: 'M12 19V5M6 11l6-6 6 6',
  desce: 'M12 5v14M6 13l6 6 6-6',
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  caneca: 'M5 8h11v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M11 3v2M14 3v2',
  camiseta: 'M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  adesivo: 'M5 4h10l4 4v12H5zM15 4v4h4',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  livro: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h8',
  moletom: 'M7 3h10l4 5-3 2v11H6V10L3 8zM9 3a3 3 0 0 0 6 0M10 14h4',
  alerta: 'M12 3 2 21h20zM12 10v5M12 18h.01',
  recarregar: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  historico: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 8v4l3 2',
  grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  atividade: 'M3 12h4l3-8 4 16 3-8h4',
  medalha: 'M8 3h8l-2 6h-4zM12 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12z',
  github: 'M9 19c-4 1.3-4-2-6-2.5M15 21v-3.5a3 3 0 0 0-.9-2.3c3-.3 6-1.4 6-6.5a5 5 0 0 0-1.4-3.5 4.6 4.6 0 0 0-.1-3.5s-1.1-.3-3.6 1.4a12.3 12.3 0 0 0-6.4 0C6.1 1.4 5 1.7 5 1.7a4.6 4.6 0 0 0-.1 3.5A5 5 0 0 0 3.5 8.7c0 5 3 6.2 6 6.5a3 3 0 0 0-.9 2.3V21',
  foto: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  regras: 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h4',
  lua: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  sair: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  paleta: 'M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1 3.7A1.5 1.5 0 0 1 12 21zM7.5 11h.01M10 7h.01M15 7h.01',
};

export default function Icone({ nome, classe = '', cheio = false }) {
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

// Ícones de traço (24 × 24), sempre decorativos: o texto ao lado ou o aria-label do botão dá o sentido.

// Aqui ficam só os desenhos que a primeira tela usa, porque este arquivo baixa em toda visita. Os outros estão em
// icones-das-telas.js e entram nestas listas quando uma tela de dentro baixa. Nome que não existe vira o "info": o teste
// primeira-carga confere que nenhum falta.
export const CAMINHOS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  esquerda: 'M19 12H5M11 6l-6 6 6 6',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  check: 'M5 12.5 10 17 19 7',
  relogio: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v5l3 2',
  cadeado: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  email: 'M3 5h18v14H3zM3 6l9 7 9-7',
  alerta: 'M12 3 2 21h20zM12 10v5M12 18h.01',
  recarregar: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};

// Ícones do cabeçalho, da barra de baixo e das ações do post: traço de 1,9 com pontas redondas. O segundo desenho é o detalhe de
// dentro. cheio = a casa do Feed aberto e o coração curtido ou aberto; os outros só mudam de cor.
export const FORMAS = {
  'app-feed': ['M4 10.6 12 4l8 6.6v7.2a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 17.8Z', 'M9.3 15.3h5.4'],
  'app-placar': ['M7.5 4.2h9v5.3a4.5 4.5 0 0 1-9 0ZM7.5 5.8H4.3c0 3 1.2 4.7 3.5 5M16.5 5.8h3.2c0 3-1.2 4.7-3.5 5M12 14v3.3M8.3 20h7.4c0-1.6-1.1-2.7-2.6-2.7h-2.2c-1.5 0-2.6 1.1-2.6 2.7Z'],
  'app-postar': ['M12 5.3v13.4M5.3 12h13.4'],
  'app-carteira': ['M17.8 7.7V6.3a1.9 1.9 0 0 0-2.3-1.8L5.6 6.3a2.3 2.3 0 0 0-1.9 2.3v8.5a2.5 2.5 0 0 0 2.5 2.5h11.6a2.5 2.5 0 0 0 2.5-2.5v-6.9a2.5 2.5 0 0 0-2.5-2.5H5.5M20.3 11.7h-4.1a2 2 0 0 0 0 4h4.1'],
  'app-perfil': ['M8.1 8.2a3.9 3.9 0 1 0 7.8 0 3.9 3.9 0 1 0-7.8 0M4.5 20c.7-3.8 3.5-5.9 7.5-5.9s6.8 2.1 7.5 5.9'],
  'app-curtir': ['M12 20.3C8.2 17.4 3.3 13.9 3.3 9.1c0-2.7 2.1-4.7 4.6-4.7 1.8 0 3.2.9 4.1 2.5.9-1.6 2.3-2.5 4.1-2.5 2.5 0 4.6 2 4.6 4.7 0 4.8-4.9 8.3-8.7 11.2Z'],
  'app-comentar': ['M6.4 4.2h11.2a3 3 0 0 1 3 3v6.9a3 3 0 0 1-3 3h-6L7 20.6v-3.5h-.6a3 3 0 0 1-3-3V7.2a3 3 0 0 1 3-3ZM8.2 9.1h7.6M8.2 12.4h4.6'],
};

export default function Icone({ nome, classe = '', cheio = false }) {
  const forma = FORMAS[nome];
  if (forma) {
    return (
      <svg className={`ic ic--app ${cheio ? 'ic--cheio' : ''} ${classe}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={forma[0]} />
        {forma[1] && <path className="ic__detalhe" d={forma[1]} />}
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

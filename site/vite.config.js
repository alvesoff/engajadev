import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { DA_ROTA } from './src/rotas-telas.js';

// Site de demonstração das telas escolhidas: tudo com dados de exemplo locais, sem backend.
const porta = Number(process.env.SITE_PORT) || 5410;

// Cada tela é um arquivo próprio (code splitting). No build, o index.html ganha um script curto que pede o arquivo
// da tela do endereço atual (e os que ela importa) junto com o JS de entrada, em vez de esperar a entrada rodar.
function pedirTelaAtual() {
  return {
    name: 'pedir-tela-atual',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        const porPagina = {};
        for (const parte of Object.values(bundle)) {
          const nome = parte.type === 'chunk' && parte.isDynamicEntry && parte.facadeModuleId?.replace(/\\/g, '/').match(/\/src\/paginas\/(\w+)\.jsx$/)?.[1];
          if (nome) porPagina[nome] = [parte.fileName, ...parte.imports.filter((f) => !bundle[f]?.isEntry)].map((f) => `/${f}`);
        }
        const mapa = Object.fromEntries(DA_ROTA.filter(([, pagina]) => porPagina[pagina]).map(([inicio, pagina]) => [inicio, porPagina[pagina]]));
        const script = `<script>(function(){var m=${JSON.stringify(mapa)},p=location.pathname;for(var k in m)if(k==='/'?p===k:p.indexOf(k)===0){m[k].forEach(function(h){var l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l)});break}})()</script>`;
        return html.replace('</head>', `    ${script}\n  </head>`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), pedirTelaAtual()],
  server: { port: porta, strictPort: true },
  preview: { port: porta, strictPort: true },
  test: {
    environment: 'jsdom',
    css: false,
    setupFiles: ['./src/testes/preparar.jsx'],
  },
});

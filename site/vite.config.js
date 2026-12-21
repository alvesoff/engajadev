import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { DA_ROTA, SEM_MOLDURA } from './src/rotas-telas.js';

// Modo exemplo (padrão): dados de exemplo locais, sem backend. Modo api (VITE_FONTE=api, npm run dev:api / build:api):
// as telas conversam com o backend em /api, que o servidor do Vite repassa para ENGAJADEV_API.
const porta = Number(process.env.SITE_PORT) || 5410;
const backend = process.env.ENGAJADEV_API || 'http://localhost:4400';
const proxy = { '/api': { target: backend, changeOrigin: false } };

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
          const nome = parte.type === 'chunk' && parte.isDynamicEntry && parte.facadeModuleId?.replace(/\\/g, '/').match(/\/src\/(?:paginas|componentes)\/(\w+)\.jsx$/)?.[1];
          if (nome) porPagina[nome] = [parte.fileName, ...parte.imports.filter((f) => !bundle[f]?.isEntry)].map((f) => `/${f}`);
        }
        // As telas dentro da moldura pedem também o arquivo dela (e o que ela importa), todos de uma vez.
        const arquivos = (inicio, pagina) => [...new Set([...porPagina[pagina], ...(SEM_MOLDURA.includes(inicio) || !porPagina.Moldura ? [] : porPagina.Moldura)])];
        const mapa = Object.fromEntries(DA_ROTA.filter(([, pagina]) => porPagina[pagina]).map(([inicio, pagina]) => [inicio, arquivos(inicio, pagina)]));
        // Arquivo próprio (e não script dentro do HTML): a política de segurança do site (vercel.json) não aceita script inline.
        const codigo = `(function(){var m=${JSON.stringify(mapa)},p=location.pathname;for(var k in m)if(p.indexOf(k)===0){m[k].forEach(function(h){var l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l)});break}})()`;
        const referencia = this.emitFile({ type: 'asset', name: 'pedir-tela.js', source: codigo });
        const nome = this.getFileName(referencia);
        return html.replace('</head>', `    <script async src="/${nome}"></script>\n  </head>`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), pedirTelaAtual()],
  server: { port: porta, strictPort: true, proxy },
  preview: { port: porta, strictPort: true, proxy },
  test: {
    environment: 'jsdom',
    css: false,
    setupFiles: ['./src/testes/preparar.jsx'],
  },
});

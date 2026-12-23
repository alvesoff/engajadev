import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { MARCADOR, contatoPublico, enderecoPublico } from './endereco-do-site.js';
import { comTema } from './tema-do-site.js';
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
        // Modo api: toda tela, até a raiz (/ vai para o Login, que está no arquivo de entrada), espera fonte-api.js (sessão e dados)
        // antes de desenhar. Pedido no próprio HTML, ele baixa junto com a entrada, e não só depois que a entrada roda.
        const api = Object.values(bundle).find((parte) => parte.type === 'chunk' && parte.isDynamicEntry && /\/src\/fonte-api\.js$/.test(parte.facadeModuleId?.replace(/\\/g, '/') || ''));
        const preCarga = api ? [api.fileName, ...api.imports.filter((f) => !bundle[f]?.isEntry)].map((f) => `    <link rel="modulepreload" href="/${f}" />\n`).join('') : '';
        return html.replace('</head>', `${preCarga}    <script async src="/${nome}"></script>\n  </head>`);
      },
    },
  };
}

// Endereço público do site (endereco-do-site.js) e tema (tema-do-site.js): entram no lugar dos marcadores no index.html, no
// robots.txt, no sitemap.xml e no manifest.
const ARQUIVOS_COM_ENDERECO = { '/robots.txt': 'text/plain; charset=utf-8', '/sitemap.xml': 'application/xml; charset=utf-8', '/manifest.webmanifest': 'application/manifest+json; charset=utf-8' };

function enderecoDoSite(siteUrl) {
  const comEndereco = (texto) => comTema(texto.split(MARCADOR).join(siteUrl));
  let saida = 'dist';
  return {
    name: 'endereco-do-site',
    configResolved: (config) => (saida = config.build.outDir),
    // Antes de o Vite ler o HTML: com o marcador, ele trataria a imagem de compartilhamento como arquivo do projeto.
    transformIndexHtml: { order: 'pre', handler: comEndereco },
    // Desenvolvimento e preview: robots.txt e sitemap.xml saem com o endereço configurado.
    configureServer: (servidor) => void servidor.middlewares.use(servirComEndereco(servidor.config.publicDir, comEndereco)),
    configurePreviewServer: (servidor) => void servidor.middlewares.use(servirComEndereco(servidor.config.build.outDir, comEndereco)),
    // Build: depois de o Vite copiar public/ para dist/, troca os marcadores nesses arquivos.
    closeBundle() {
      if (this.environment?.mode === 'dev') return;
      for (const nome of Object.keys(ARQUIVOS_COM_ENDERECO)) {
        const arquivo = path.resolve(saida, nome.slice(1));
        if (fs.existsSync(arquivo)) fs.writeFileSync(arquivo, comEndereco(fs.readFileSync(arquivo, 'utf8')));
      }
    },
  };
}

function servirComEndereco(pasta, comEndereco) {
  return (pedido, resposta, proximo) => {
    const nome = (pedido.url || '').split('?')[0];
    const arquivo = path.resolve(pasta, nome.slice(1));
    if (!ARQUIVOS_COM_ENDERECO[nome] || !fs.existsSync(arquivo)) return proximo();
    resposta.setHeader('content-type', ARQUIVOS_COM_ENDERECO[nome]);
    resposta.end(comEndereco(fs.readFileSync(arquivo, 'utf8')));
  };
}

export default defineConfig(({ command, mode }) => {
  // Com VITE_SITE_URL ou VITE_CONTATO_EMAIL inválida, o build para aqui, antes de gerar qualquer arquivo.
  const siteUrl = enderecoPublico(process.env, { command, mode, porta });
  return {
    // Só os testes no navegador usam: cada ambiente com o próprio cache (e2e/ambiente.mjs). Sem ela, vale a pasta padrão do Vite.
    cacheDir: process.env.VITE_CACHE_DIR || undefined,
    plugins: [react(), pedirTelaAtual(), enderecoDoSite(siteUrl)],
    define: { [MARCADOR]: JSON.stringify(siteUrl), __CONTATO_EMAIL__: JSON.stringify(contatoPublico(process.env)) },
    server: { port: porta, strictPort: true, proxy },
    preview: { port: porta, strictPort: true, proxy },
    test: {
      environment: 'jsdom',
      css: false,
      setupFiles: ['./src/testes/preparar.jsx'],
    },
  };
});

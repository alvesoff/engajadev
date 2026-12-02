import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Site de demonstração das telas escolhidas: tudo com dados de exemplo locais, sem backend.
const porta = Number(process.env.SITE_PORT) || 5410;

export default defineConfig({
  plugins: [react()],
  server: { port: porta, strictPort: true },
  preview: { port: porta, strictPort: true },
  test: {
    environment: 'jsdom',
    css: false,
    setupFiles: ['./src/testes/preparar.js'],
  },
});

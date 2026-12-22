// De onde vêm os dados: 'exemplo' (padrão: dados.js, sem backend) ou 'api' (VITE_FONTE=api: o backend do EngajaDev em /api).
// No build, o Vite troca import.meta.env.VITE_FONTE pelo valor fixo: fonte-api.js só entra no pacote como arquivo à parte.
export const API = import.meta.env.VITE_FONTE === 'api';

// Ações no servidor. Ficam vazias no modo exemplo; no modo api, fonte-api.js (carregado só nele) preenche antes da 1ª tela.
export const servidor = {};

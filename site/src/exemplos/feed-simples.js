// Os seis posts de exemplo do Feed simples, iguais na versão A e na versão B, nesta ordem (do mais novo para o mais antigo).
// Só no modo exemplo. previa segue o contrato da busca do link: { titulo, descricao, imagem: { url, largura, altura } | null, site }.
import capaPipeline from './pipeline-node.svg';

export const FEED_SIMPLES = [
  { id: 'build-monorepo', autor: 'biaramos', plataforma: 'linkedin', quando: 'há 2 h', titulo: 'Como cortei 40% do tempo de build do monorepo', resumo: 'Cache remoto, builds incrementais e um pipeline enxuto, com os erros do caminho. Em três semanas o build caiu de 14 para 8 minutos.', url: 'linkedin.com/posts/biaramos/build-monorepo', curtidas: 48, comentarios: 12, previa: { titulo: 'Como cortei 40% do tempo de build do monorepo', descricao: 'Cache remoto, builds incrementais e um pipeline enxuto, com os erros do caminho.', imagem: null, site: 'LinkedIn' } },
  { id: 'indices-postgres', autor: 'julianaprado', plataforma: 'youtube', quando: 'há 3 h', titulo: 'Índices no PostgreSQL: quando ajudam e quando atrapalham', resumo: 'Vinte minutos com EXPLAIN na tela, do índice simples ao parcial.', url: 'youtube.com/watch?v=indices-postgres', curtidas: 36, comentarios: 9, previa: { titulo: 'Índices no PostgreSQL: quando ajudam e quando atrapalham', descricao: 'Vinte minutos com EXPLAIN na tela, do índice simples ao parcial.', imagem: null, site: 'YouTube' } },
  { id: 'testes-contrato-node', autor: 'caiomendes', plataforma: 'devto', quando: 'há 5 h', titulo: 'Testes de contrato na prática com Node: um provedor, dois consumidores e o que mudou no nosso deploy de sexta-feira', resumo: 'Pact, um provedor e dois consumidores: o que mudou no nosso deploy.', url: 'dev.to/caiomendes/testes-de-contrato', curtidas: 29, comentarios: 9, previa: { titulo: 'Testes de contrato na prática com Node: um provedor, dois consumidores e o que mudou no nosso deploy de sexta-feira', descricao: 'Pact, um provedor e dois consumidores: o que mudou no nosso deploy.', imagem: null, site: 'DEV Community' } },
  { id: 'atalhos-vscode', autor: 'liatorres', plataforma: 'instagram', quando: 'há 8 h', titulo: '7 atalhos do VS Code que uso todo dia', resumo: '', url: 'instagram.com/p/atalhos-vscode', curtidas: 41, comentarios: 7, previa: { titulo: '7 atalhos do VS Code que uso todo dia', descricao: null, imagem: null, site: 'Instagram' } },
  { id: 'pipeline-node', autor: 'pedrocosta', plataforma: 'github', quando: 'ontem', hora: '19:20', titulo: 'Modelo de pipeline para projetos Node no GitHub Actions', resumo: 'Lint, testes e deploy em três etapas, prontas para copiar.', url: 'github.com/pedrocosta/pipeline-node', curtidas: 22, comentarios: 6, previa: { titulo: 'pedrocosta/pipeline-node', descricao: 'Lint, testes e deploy em três etapas, prontas para copiar.', imagem: { url: capaPipeline, largura: 1200, altura: 630 }, site: 'GitHub' } },
  { id: 'um-ano-open-source', autor: 'dudaalves', plataforma: 'outra', quando: 'há 2 dias', hora: '09:30', titulo: 'O que aprendi mantendo um projeto open source por um ano', resumo: 'Issues, limites e como pedir ajuda antes de cansar.', url: 'blog.dudaalves.dev/um-ano-de-open-source', curtidas: 27, comentarios: 8, previa: { titulo: 'O que aprendi mantendo um projeto open source por um ano', descricao: 'Issues, limites e como pedir ajuda antes de cansar.', imagem: null, site: 'Blog da Duda' } },
];

// Redes que o backend já reconhece (fonte-api.js) e que faltavam no modo exemplo.
export const REDES_SIMPLES = {
  youtube: { nome: 'YouTube', sigla: 'YT', classe: 'plataforma__logo--rosa' },
  github: { nome: 'GitHub', sigla: 'GH', classe: 'plataforma__logo--escuro' },
  outra: { nome: 'Link', sigla: '↗', classe: 'plataforma__logo--escuro' },
};

// Dados de exemplo do Feed: o que a prévia do link e a foto de perfil trazem do servidor. As imagens são desenhos neutros
// gerados aqui (nenhuma foto de gente). No build do modo api nada deste arquivo entra no pacote: quem garante é o /* @__PURE__ */
// (diz ao empacotador que a chamada pode sair se ninguém usa o resultado), e o orçamento de tamanho confere.
const svg = (caixa, miolo) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${caixa}">${miolo}</svg>`)}`;

// Busto de teste: rosto liso, sem traços. tom = quanto o fundo é claro; cabelo = a forma do cabelo.
const CABELOS = {
  longo: 'M190 250c-20-150 60-210 130-210s150 60 130 210c-8 90 20 190 30 290H160c10-100 40-200 30-290Z',
  curto: 'M206 236c-26-130 46-186 114-186s140 56 114 186c-20-60-60-84-114-84s-94 24-114 84Z',
};
const retratoDeTeste = (cabelo, tom = 46) =>
  svg(
    '640 640',
    `<defs><radialGradient id="f" cx=".62" cy=".3" r=".9"><stop offset="0" stop-color="hsl(215 8% ${tom + 18}%)"/><stop offset="1" stop-color="hsl(215 10% ${tom - 24}%)"/></radialGradient><linearGradient id="p" x1="0" x2="1"><stop offset="0" stop-color="hsl(24 22% 42%)"/><stop offset=".55" stop-color="hsl(24 26% 72%)"/><stop offset="1" stop-color="hsl(24 24% 58%)"/></linearGradient><linearGradient id="r" x1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(215 8% 30%)"/><stop offset="1" stop-color="hsl(215 8% 74%)"/></linearGradient></defs><rect width="640" height="640" fill="url(#f)"/>${cabelo === 'longo' ? `<path d="${CABELOS.longo}" fill="hsl(20 12% 14%)"/>` : ''}<path d="M80 640c10-120 90-168 176-180h128c86 12 166 60 176 180Z" fill="url(#r)"/><path d="M266 380h108v96c-30 34-78 34-108 0Z" fill="hsl(24 22% 48%)"/><path d="M218 240c0-90 46-134 102-134s102 44 102 134c0 110-52 186-102 186s-102-76-102-186Z" fill="url(#p)"/>${cabelo === 'curto' ? `<path d="${CABELOS.curto}" fill="hsl(20 12% 14%)"/>` : '<path d="M214 240c0-110 60-140 106-140 60 0 110 40 106 140-30-40-60-84-120-88-40 20-70 40-92 88Z" fill="hsl(20 12% 14%)"/>'}`,
  );

// Imagens de teste para os links com capa: uma sala com projeção e uma mesa.
const SALA = /* @__PURE__ */ svg(
  '1200 676',
  '<defs><linearGradient id="a" y2="1"><stop offset="0" stop-color="hsl(160 6% 62%)"/><stop offset="1" stop-color="hsl(160 10% 24%)"/></linearGradient></defs><rect width="1200" height="676" fill="url(#a)"/><path d="M0 420h1200v256H0Z" fill="hsl(160 26% 18%)"/><rect x="430" y="90" width="340" height="200" rx="6" fill="hsl(40 20% 90%)"/><path d="M470 250l70-90 60 60 50-40 80 70Z" fill="hsl(20 30% 60%)"/><g fill="hsl(210 12% 14%)"><circle cx="850" cy="250" r="26"/><path d="M815 420v-90a35 35 0 0 1 70 0v90Z"/><circle cx="150" cy="430" r="58"/><path d="M50 676V560a100 80 0 0 1 200 0v116Z"/><circle cx="400" cy="470" r="50"/><path d="M315 676V590a85 70 0 0 1 170 0v86Z"/><circle cx="690" cy="460" r="52"/><path d="M600 676v-94a90 72 0 0 1 180 0v94Z"/><circle cx="1010" cy="440" r="56"/><path d="M915 676V566a95 76 0 0 1 190 0v110Z"/></g>',
);
const MESA = /* @__PURE__ */ svg(
  '1200 676',
  '<defs><linearGradient id="a" x2="1"><stop offset="0" stop-color="hsl(220 12% 10%)"/><stop offset="1" stop-color="hsl(215 14% 26%)"/></linearGradient></defs><rect width="1200" height="676" fill="url(#a)"/><path d="M0 470h1200v206H0Z" fill="hsl(22 18% 16%)"/><path d="M300 260h330l40 220H340Z" fill="hsl(210 8% 78%)"/><path d="M316 274h300l34 190H350Z" fill="hsl(215 24% 34%)"/><path d="M330 480h370l50 40H350Z" fill="hsl(210 8% 60%)"/><path d="M820 330h90l-14 150h-62Z" fill="hsl(28 24% 40%)"/><g stroke="hsl(80 20% 40%)" stroke-width="10" fill="none"><path d="M864 330c-10-90-60-130-110-150M866 330c0-110 20-170 60-210M868 330c20-80 70-110 130-120"/></g>',
);

const FOTO_BIA = /* @__PURE__ */ retratoDeTeste('longo', 40);
const FOTO_RAFA = /* @__PURE__ */ retratoDeTeste('curto', 56);
const FOTO_CAIO = /* @__PURE__ */ retratoDeTeste('curto', 74);
const FOTO_LIA = /* @__PURE__ */ retratoDeTeste('longo', 60);
// fotoGrande só existe quando a foto tem 320 px ou mais: a de Caio e a de Lia são pequenas.
export const FOTOS = {
  biaramos: { foto: FOTO_BIA, fotoGrande: FOTO_BIA },
  rafanunes: { foto: FOTO_RAFA, fotoGrande: FOTO_RAFA },
  caiomendes: { foto: FOTO_CAIO, fotoGrande: null },
  liatorres: { foto: FOTO_LIA, fotoGrande: null },
};

// Os mesmos campos da API, com null no que o link não informa.
const previa = (site, dados) => ({ site, titulo: null, descricao: null, imagem: null, imagemLargura: null, imagemAltura: null, duracao: null, repositorio: null, ...dados });
const comImagem = (imagem) => ({ imagem, imagemLargura: 1200, imagemAltura: 676 });
const PREVIAS = /* @__PURE__ */ (() => ({
  'filas-sem-misterio': previa('youtube.com', { titulo: 'Filas sem mistério', ...comImagem(SALA) }),
  'fila-postgres': previa('github.com', { titulo: 'rafanunes/fila-postgres', descricao: 'Fila de tarefas em cima do Postgres, sem Redis.', repositorio: { nome: 'rafanunes/fila-postgres', linguagem: 'Go', estrelas: 312, forks: 18, arquivos: [{ nome: 'fila', pasta: true }, { nome: 'testes', pasta: true }, { nome: 'go.mod', pasta: false }] } }),
  'notas-cli': previa('github.com', { titulo: 'marcosvieira/notas-cli', repositorio: { nome: 'marcosvieira/notas-cli', linguagem: 'Rust', estrelas: 94, forks: 6, arquivos: [{ nome: 'src', pasta: true }, { nome: 'testes', pasta: true }, { nome: 'exemplos', pasta: true }, { nome: 'Cargo.toml', pasta: false }, { nome: 'LICENSE', pasta: false }, { nome: 'README.md', pasta: false }] } }),
  monolito: previa('tabnews.com.br', { titulo: 'Por que voltamos para um monolito depois de dois anos de microsserviços num time de seis pessoas, e quanto isso economizou por mês', descricao: 'Eram onze serviços para seis pessoas. Cada mudança passava por três repositórios, e metade do nosso tempo ia para manter o que ligava um serviço ao outro. Juntamos tudo em quatro semanas.' }),
  'testes-contrato-node': previa('dev.to', { titulo: 'Testes de contrato com Pact e Node: guia completo', ...comImagem(MESA) }),
  'filas-sem-dor': previa('dev.to', { titulo: 'Filas no Node sem dor de cabeça', descricao: 'Toda fila parece simples até a primeira tarefa falhar no meio. Neste texto eu mostro como configurar as tentativas com espera crescente, o que fazer com a tarefa que nunca dá certo e quais números olhar em produção.' }),
}))();
const SITES = { linkedin: 'linkedin.com', instagram: 'instagram.com', devto: 'dev.to', x: 'x.com' };
export const comPrevia = (p) => ({ ...p, previa: PREVIAS[p.id] || previa(SITES[p.plataforma] || p.url.split('/')[0]) });

// O histórico de exemplo, no formato de GET /api/historico já traduzido (fonte-api.js): quem seguiu, os seus posts e os avisos.
export function historicoDeExemplo({ comentarios, posts, avisos }) {
  const dos = (id, n) => comentarios[id].slice(0, n).map((c, i) => ({ id: `${id}-${i}`, quem: c.autor, texto: c.texto, quando: c.quando.replace(/^há /, '') }));
  return {
    seguidores: [
      { quem: 'julianaprado', quando: 'há 1 h' },
      { quem: 'rafanunes', quando: 'ontem' },
      { quem: 'biaramos', quando: 'há 2 dias' },
      { quem: 'caiomendes', quando: 'há 5 dias' },
    ],
    posts: [
      { post: posts.find((p) => p.id === 'filas-sem-dor'), curtidas: { total: 19, quem: ['dudaalves', 'liatorres', 'caiomendes'], quando: '3 h' }, comentarios: dos('filas-sem-dor', 2) },
      { post: posts.find((p) => p.id === 'revisar-pr'), curtidas: { total: 24, quem: ['theolima', 'biaramos', 'rafanunes'], quando: '2 dias' }, comentarios: dos('revisar-pr', 1) },
    ],
    avisos: avisos.filter((n) => n.tipo === 'premio'),
  };
}

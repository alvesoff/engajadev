// Dados de exemplo, todos fictícios e locais (o site não fala com backend).

export const EU = {
  usuario: 'anasouza',
  nome: 'Ana Souza',
  iniciais: 'AS',
  cor: 'voce',
  saldo: 980,
  lugar: 3,
  semana: 312,
  criadorSemana: 214,
  hoje: 20,
  cidade: 'Belo Horizonte, MG',
  desde: 'out. 2026',
  bio: 'Dev back-end. Escrevo sobre Node, filas e testes que não quebram a cada refatoração.',
  stack: ['Node.js', 'TypeScript', 'PostgreSQL'],
  github: 'anasouza-dev',
  posts: 9,
  pontosTotais: 4310,
  topGeral: 5,
  conquistas: 4,
  limites: { curtidas: 8, curtidasMax: 20, comentarios: 4, comentariosMax: 10, posts: 2, postsMax: 5 },
};

export const PESSOAS = {
  biaramos: { usuario: 'biaramos', nome: 'Bia Ramos', iniciais: 'BR', cor: 1, cidade: 'Recife, PE', desde: 'mar. 2026', bio: 'Dev front-end. Escrevo sobre monorepos, performance e React, sempre com os erros do caminho.', posts: 38, pontos: 12480, topGeral: 1, conquistas: 6, engajador: { lugar: 1, pts: 342 }, criador: { lugar: 2, pts: 884 } },
  caiomendes: { usuario: 'caiomendes', artigo: 'o', nome: 'Caio Mendes', iniciais: 'CM', cor: 2, cidade: 'Porto Alegre, RS', desde: 'abr. 2026', bio: 'Engenheiro de qualidade. Testes, CI e café coado.', posts: 21, pontos: 9310, topGeral: 2, conquistas: 5, engajador: { lugar: 2, pts: 330 }, criador: { lugar: 4, pts: 610 } },
  dudaalves: { usuario: 'dudaalves', nome: 'Duda Alves', iniciais: 'DA', cor: 4, cidade: 'Salvador, BA', desde: 'mai. 2026', bio: 'Open source nas horas vagas, back-end no resto do tempo.', posts: 17, pontos: 7020, topGeral: 6, conquistas: 4, engajador: { lugar: 4, pts: 296 }, criador: { lugar: 1, pts: 920 } },
  theolima: { usuario: 'theolima', artigo: 'o', nome: 'Theo Lima', iniciais: 'TL', cor: 3, cidade: 'Curitiba, PR', desde: 'jun. 2026', bio: 'Estudando algoritmos todo dia, um pouco por vez.', posts: 12, pontos: 5480, topGeral: 8, conquistas: 3, engajador: { lugar: 5, pts: 281 }, criador: { lugar: 6, pts: 402 } },
  rafanunes: { usuario: 'rafanunes', artigo: 'o', nome: 'Rafa Nunes', iniciais: 'RN', cor: 2, cidade: 'Fortaleza, CE', desde: 'jun. 2026', bio: 'Acessibilidade e formulários que não dão raiva.', posts: 15, pontos: 6150, topGeral: 7, conquistas: 4, engajador: { lugar: 6, pts: 264 }, criador: { lugar: 3, pts: 701 } },
  liatorres: { usuario: 'liatorres', nome: 'Lia Torres', iniciais: 'LT', cor: 3, cidade: 'São Paulo, SP', desde: 'jul. 2026', bio: 'VS Code, atalhos e produtividade sem frescura.', posts: 11, pontos: 4870, topGeral: 9, conquistas: 3, engajador: { lugar: 7, pts: 247 }, criador: { lugar: 5, pts: 455 } },
  marcosvieira: { usuario: 'marcosvieira', artigo: 'o', nome: 'Marcos Vieira', iniciais: 'MV', cor: 5, cidade: 'Goiânia, GO', desde: 'ago. 2026', bio: 'Mobile com Flutter e Kotlin.', posts: 7, pontos: 3020, topGeral: 11, conquistas: 2, engajador: { lugar: 8, pts: 233 }, criador: { lugar: 8, pts: 310 } },
  julianaprado: { usuario: 'julianaprado', nome: 'Juliana Prado', iniciais: 'JP', cor: 6, cidade: 'Florianópolis, SC', desde: 'set. 2026', bio: 'Dados, SQL e dashboards honestos.', posts: 6, pontos: 2650, topGeral: 12, conquistas: 2, engajador: { lugar: 9, pts: 219 }, criador: { lugar: 7, pts: 344 } },
  pedrocosta: { usuario: 'pedrocosta', artigo: 'o', nome: 'Pedro Costa', iniciais: 'PC', cor: 4, cidade: 'Manaus, AM', desde: 'set. 2026', bio: 'DevOps aprendendo em público.', posts: 4, pontos: 1980, topGeral: 14, conquistas: 1, engajador: { lugar: 10, pts: 204 }, criador: { lugar: 9, pts: 260 } },
};

export const PLATAFORMAS = {
  linkedin: { nome: 'LinkedIn', sigla: 'in', classe: '', dominio: 'linkedin.com' },
  instagram: { nome: 'Instagram', sigla: 'IG', classe: 'plataforma__logo--rosa', dominio: 'instagram.com' },
  devto: { nome: 'Dev.to', sigla: 'DEV', classe: 'plataforma__logo--escuro', dominio: 'dev.to' },
  x: { nome: 'X', sigla: 'X', classe: 'plataforma__logo--escuro', dominio: 'x.com' },
};

export const POSTS = [
  { id: 'build-monorepo', autor: 'biaramos', plataforma: 'linkedin', quando: 'há 2 h', titulo: 'Como cortei 40% do tempo de build do monorepo', resumo: 'Cache remoto, builds incrementais e um pipeline enxuto, com os erros do caminho. Em três semanas o build caiu de 14 para 8 minutos.', url: 'linkedin.com/posts/biaramos/build-monorepo', curtidas: 48, comentarios: 12 },
  { id: 'open-source-sem-medo', autor: 'dudaalves', plataforma: 'linkedin', quando: 'ontem', titulo: 'Primeira contribuição open source, sem medo', resumo: 'Como escolher uma issue, falar com quem mantém o projeto e ter o PR aceito.', url: 'linkedin.com/posts/dudaalves/open-source', curtidas: 33, comentarios: 15 },
  { id: 'atalhos-vscode', autor: 'liatorres', plataforma: 'instagram', quando: 'há 8 h', titulo: '7 atalhos do VS Code que uso todo dia', resumo: 'Do multicursor ao terminal dividido: os atalhos que mais me pouparam tempo.', url: 'instagram.com/p/atalhos-vscode', curtidas: 77, comentarios: 18 },
  { id: 'testes-contrato-node', autor: 'caiomendes', plataforma: 'devto', quando: 'há 5 h', titulo: 'Testes de contrato na prática com Node', resumo: 'Pact, um provedor e dois consumidores: o que mudou no nosso deploy.', url: 'dev.to/caiomendes/testes-de-contrato', curtidas: 29, comentarios: 9 },
  { id: 'formularios-acessiveis', autor: 'rafanunes', plataforma: 'linkedin', quando: 'há 5 h', titulo: 'Acessibilidade em formulários: o básico que falta', resumo: 'Rótulos, foco visível e mensagens de erro que ajudam de verdade.', url: 'linkedin.com/posts/rafanunes/formularios', curtidas: 41, comentarios: 11 },
  { id: 'estudos-algoritmos', autor: 'theolima', plataforma: 'x', quando: 'há 6 h', titulo: 'Como organizo meus estudos de algoritmos', resumo: 'Uma rotina curta por dia rende mais que maratonas no fim de semana.', url: 'x.com/theolima/status/1862', curtidas: 22, comentarios: 6 },
  { id: 'filas-sem-dor', autor: 'anasouza', plataforma: 'devto', quando: 'há 1 dia', titulo: 'Filas no Node sem dor de cabeça', resumo: 'BullMQ, tentativas com espera crescente e o que monitorar em produção.', url: 'dev.to/anasouza/filas-sem-dor', curtidas: 19, comentarios: 4 },
  { id: 'turborepo-ou-nx', autor: 'biaramos', plataforma: 'linkedin', quando: 'há 3 dias', titulo: 'Turborepo ou Nx? O que aprendi migrando dois times', resumo: 'Os critérios que usamos, o que deu errado na primeira tentativa e o que faríamos diferente.', url: 'linkedin.com/posts/biaramos/turborepo-nx', curtidas: 61, comentarios: 19 },
  { id: 'testes-afetados-ci', autor: 'biaramos', plataforma: 'devto', quando: 'há 1 semana', titulo: 'Rode só os testes afetados no CI', resumo: 'Um passo a passo para cortar a fila de testes sem perder a confiança no merge.', url: 'dev.to/biaramos/testes-afetados', curtidas: 37, comentarios: 9 },
  { id: 'sql-dashboards', autor: 'julianaprado', plataforma: 'linkedin', quando: 'há 2 dias', titulo: 'SQL que não mente: dashboards honestos', resumo: 'Três consultas que pareciam certas e contavam outra história.', url: 'linkedin.com/posts/julianaprado/sql', curtidas: 26, comentarios: 7 },
];

export const COMENTARIOS = {
  'build-monorepo': [
    { autor: 'rafanunes', quando: 'há 5 min', texto: 'Passei pelo mesmo erro de cache invalidado a cada commit. O seu passo a passo resolveu aqui.' },
    { autor: 'theolima', quando: 'há 18 min', texto: 'Quanto do ganho veio do cache e quanto veio de enxugar o pipeline? Daria um ótimo segundo post.' },
    { autor: 'caiomendes', quando: 'há 40 min', texto: 'Vou testar o cache remoto no nosso CI amanhã. Valeu por mostrar os números.' },
  ],
};

export const RANKING = {
  semana: {
    engajador: ['biaramos', 'caiomendes', 'eu', 'dudaalves', 'theolima', 'rafanunes', 'liatorres', 'marcosvieira', 'julianaprado', 'pedrocosta'],
    criador: ['dudaalves', 'biaramos', 'rafanunes', 'caiomendes', 'liatorres', 'theolima', 'julianaprado', 'marcosvieira', 'pedrocosta', 'eu'],
  },
};

// Pontos da semana por placar: lidos de PESSOAS e EU (fonte única; nenhum número repetido à mão).
const pontosDe = (tipo, meus) => ({ ...Object.fromEntries(Object.values(PESSOAS).map((p) => [p.usuario, p[tipo].pts])), eu: meus });
export const PONTOS_SEMANA = { engajador: pontosDe('engajador', EU.semana), criador: pontosDe('criador', EU.criadorSemana) };

export const VARIACAO = { biaramos: 0, caiomendes: 1, eu: 2, dudaalves: -1, theolima: -2, rafanunes: 1, liatorres: 0, marcosvieira: 1, julianaprado: -1, pedrocosta: 0 };
export const ACOES_SEMANA = { biaramos: [132, 70], caiomendes: [126, 68], eu: [105, 69], dudaalves: [101, 65], theolima: [110, 57], rafanunes: [96, 56], liatorres: [88, 53], marcosvieira: [83, 50], julianaprado: [81, 46], pedrocosta: [78, 42] };

export const PREMIOS = [
  { id: 'caneca', tipo: 'Brindes', nome: 'Caneca EngajaDev', descricao: 'Cerâmica de 350 ml com o pulso da marca.', pts: 650, icone: 'caneca', selo: 'Poucas unidades' },
  { id: 'camiseta', tipo: 'Brindes', nome: 'Camiseta EngajaDev', descricao: 'Algodão, do P ao GG, com a marca no peito.', pts: 1200, icone: 'camiseta' },
  { id: 'adesivos', tipo: 'Brindes', nome: 'Kit de adesivos', descricao: 'Oito adesivos de vinil para o notebook.', pts: 300, icone: 'adesivo' },
  { id: 'mentoria', tipo: 'Experiências', nome: 'Mentoria de 30 min', descricao: 'Conversa com uma dev sênior da comunidade.', pts: 900, icone: 'video' },
  { id: 'destaque', tipo: 'Destaques', nome: 'Post em destaque por 24 h', descricao: 'Seu post fixado no topo do feed por um dia.', pts: 500, icone: 'raio' },
  { id: 'curso', tipo: 'Cursos', nome: 'Curso de testes automatizados', descricao: 'Acesso de um ano a um curso parceiro, com certificado.', pts: 1100, icone: 'livro' },
  { id: 'portfolio', tipo: 'Experiências', nome: 'Revisão de portfólio', descricao: 'Uma pessoa da comunidade revisa seu GitHub e currículo.', pts: 800, icone: 'perfil' },
  { id: 'moletom', tipo: 'Brindes', nome: 'Moletom EngajaDev', descricao: 'Moletom com capuz, azul-marinho, com bordado.', pts: 2400, icone: 'moletom' },
];

export const RESGATES = [
  { premio: 'caneca', pts: 650, status: 'Em separação' },
  { premio: 'mentoria', pts: 900, status: 'Agendada' },
];

// "Agora" dos dados de exemplo: UM dia e hora só para o site todo (Carteira, Placar, notificações).
// Domingo à tarde: o Placar da semana zera à meia-noite, na virada para segunda (REGRAS.reset).
export const AGORA = new Date(2026, 11, 6, 14, 27, 52);
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const diasAtras = (n) => new Date(AGORA.getFullYear(), AGORA.getMonth(), AGORA.getDate() - n);
// "dom, 6 dez" (n dias atrás)
export const diaCurto = (n = 0) => {
  const d = diasAtras(n);
  return `${DIAS_CURTOS[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]}`;
};
// "domingo" (n dias atrás)
export const diaDaSemana = (n = 0) => DIAS_LONGOS[diasAtras(n).getDay()];
// Segundos até o próximo reset semanal (dia e hora de REGRAS.reset).
export function segundosAteReset() {
  const alvo = DIAS_LONGOS.indexOf(REGRAS.reset.semanalDia);
  const [h, m] = REGRAS.reset.semanalHora.split(':').map(Number);
  const fim = new Date(AGORA);
  fim.setHours(h, m, 0, 0);
  let dias = (alvo - AGORA.getDay() + 7) % 7;
  if (dias === 0 && fim <= AGORA) dias = 7;
  fim.setDate(fim.getDate() + dias);
  return Math.round((fim - AGORA) / 1000);
}
// "Hoje, domingo · zera à meia-noite (Brasília)" ou "Hoje, terça · zera segunda às 00:00 (Brasília)"
export function fraseReset() {
  const { semanalDia, semanalHora, fuso } = REGRAS.reset;
  const amanha = DIAS_LONGOS[(AGORA.getDay() + 1) % 7];
  const quando = amanha === semanalDia && semanalHora === '00:00' ? 'zera à meia-noite' : `zera ${semanalDia} às ${semanalHora}`;
  return `Hoje, ${diaDaSemana()} · ${quando} (${fuso})`;
}

export const EXTRATO = [
  { dia: `Hoje · ${diaCurto(0)}`, total: 20, itens: [
    { tipo: 'comentario', texto: 'Comentou em “Como cortei 40% do tempo de build do monorepo”', meta: 'Post de Bia Ramos · 14:32', pts: 3 },
    { tipo: 'curtida', texto: 'Curtiu “Como cortei 40% do tempo de build do monorepo”', meta: 'Post de Bia Ramos · 14:30', pts: 1 },
    { tipo: 'post', texto: 'Publicou “Filas no Node sem dor de cabeça”', meta: 'Dev.to · 09:12', pts: 10 },
    { tipo: 'comentario', texto: 'Comentou em “Primeira contribuição open source, sem medo”', meta: 'Post de Duda Alves · 08:48', pts: 3 },
    { tipo: 'comentario', texto: 'Comentou em “Testes de contrato na prática com Node”', meta: 'Post de Caio Mendes · 08:20', pts: 3 },
  ] },
  { dia: `Ontem · ${diaCurto(1)}`, total: 28, itens: [
    { tipo: 'comentario', texto: 'Comentou em “Feature flags sem dívida técnica”', meta: 'Post de Theo Lima · 18:20', pts: 3 },
    { tipo: 'curtida', texto: 'Curtiu “SQL que não mente: dashboards honestos”', meta: 'Post de Juliana Prado · 17:02', pts: 1 },
    { tipo: 'post', texto: 'Publicou “Como revisar PR sem travar o time”', meta: 'LinkedIn · 10:15', pts: 10 },
  ] },
];

export const CONQUISTAS = [
  { nome: 'Primeiro link', icone: 'link', feita: true },
  { nome: 'Comentarista', icone: 'comentario', feita: true },
  { nome: '10 conversas', icone: 'atividade', feita: true },
  { nome: 'Top 10 da semana', icone: 'placar', feita: true },
  { nome: '100 curtidas', icone: 'coracao', feita: true },
  { nome: 'Pódio', icone: 'coroa', feita: true },
  { nome: '50 posts', icone: 'grade', feita: false },
  { nome: 'Mentora', icone: 'video', feita: false },
  { nome: '1 ano de casa', icone: 'calendario', feita: false },
];

export const STACKS = ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'Go', 'PostgreSQL', 'Docker', 'Flutter', 'Kotlin', 'AWS'];

export function pessoa(usuario) {
  if (usuario === 'eu' || usuario === EU.usuario) return { ...EU, eu: true };
  return PESSOAS[usuario];
}

export function post(id) {
  return POSTS.find((p) => p.id === id);
}

export const formatar = (n) => n.toLocaleString('pt-BR');
// Singular e plural num lugar só: toda frase com número passa por aqui (1 comentário, 2 comentários, 1.234 pts).
export const umOuVarios = (n, um, varios) => (Math.abs(n) === 1 ? um : varios);
export const plural = (n, um, varios) => `${formatar(n)} ${umOuVarios(n, um, varios)}`;
// Todo número de pontos passa por aqui: 1.234.567 pts, 1 pt.
export const comPts = (n) => plural(n, 'pt', 'pts');
// Quantos comentários (+3 cada) cobrem os pontos que faltam.
export const bastamComentarios = (faltaPts) => {
  const c = REGRAS.pontos.comentar;
  const n = Math.ceil(faltaPts / c);
  return n === 1 ? `Basta 1 comentário (+${c}).` : `Bastam ${plural(n, 'comentário', 'comentários')} (+${c} cada).`;
};
// Número curto para o topo no celular: 980, 12 mil, 1,2 mi.
export const formatarCurto = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : n >= 1e4 ? `${Math.floor(n / 1e3)} mil` : formatar(n));

// Notificações (sino). tipo: comentario | curtida | pontos | placar | premio. grupo: Hoje | Ontem | Antes.
export const NOTIFICACOES = [
  { id: 'n1', tipo: 'comentario', quem: 'biaramos', texto: 'comentou no seu post “Filas no Node sem dor de cabeça”', quando: 'há 5 min', grupo: 'Hoje', lida: false, para: '/p/filas-sem-dor' },
  { id: 'n2', tipo: 'comentario', quem: 'caiomendes', texto: 'comentou no seu post “Filas no Node sem dor de cabeça”', quando: 'há 20 min', grupo: 'Hoje', lida: false, para: '/p/filas-sem-dor' },
  { id: 'n3', tipo: 'placar', quem: null, texto: 'Você subiu 2 posições e está em 3º no Placar da semana', quando: 'há 2 h', grupo: 'Hoje', lida: false, para: '/placar' },
  { id: 'n4', tipo: 'curtida', quem: 'dudaalves', texto: 'curtiu seu post “Filas no Node sem dor de cabeça”', quando: 'há 3 h', grupo: 'Hoje', lida: true, para: '/p/filas-sem-dor' },
  { id: 'n5', tipo: 'pontos', quem: null, texto: 'Você ganhou +28 pts com curtidas e comentários', quando: 'ontem, 21:40', grupo: 'Ontem', lida: true, para: '/carteira' },
  { id: 'n6', tipo: 'premio', quem: null, texto: 'Prêmio liberado: o Kit de adesivos já cabe no seu saldo', quando: 'ontem, 18:02', grupo: 'Ontem', lida: true, para: '/premios' },
  { id: 'n7', tipo: 'curtida', quem: 'theolima', texto: 'curtiu seu post “Filas no Node sem dor de cabeça”', quando: `${diaCurto(2).split(',')[0]}, 10:15`, grupo: 'Antes', lida: true, para: '/p/filas-sem-dor' },
];

// Regras do jogo: fonte única dos valores de pontos, limites, cooldown, Top geral e prazos de reset.
// O Admin de regras (provisório) edita uma cópia local destes valores; as telas leem daqui.
export const REGRAS = {
  pontos: { curtir: 1, comentar: 3, postar: 10, primeiroPost: 10 },
  limites: { curtidas: 20, comentarios: 10, posts: 5 },
  cooldown: { comentarioSeg: 30, postMin: 10 },
  topGeral: { minimoPts: 500, minimoPosts: 3 },
  post: { titulo: 80, descricao: 140 }, // tamanho máximo dos campos do post: o MESMO no Postar e no Cadastro
  reset: { diario: '00:00', semanalDia: 'segunda', semanalHora: '00:00', fuso: 'Brasília' },
};

// Decisão 5 da Gabriela: UMA tabela de regras de pontos. Todo texto de pontos do site (Cadastro, Postar, Feed,
// Admin, Carteira) sai daqui; nada de número de ponto escrito à mão. Bônus só no 1º post da conta (não existe bônus diário).
export const TABELA_REGRAS = [
  { acao: 'curtir', icone: 'coracao', nome: 'Curtir um post', pts: REGRAS.pontos.curtir, limite: `até ${REGRAS.limites.curtidas} por dia` },
  { acao: 'comentar', icone: 'comentario', nome: 'Comentar um post', pts: REGRAS.pontos.comentar, limite: `até ${REGRAS.limites.comentarios} por dia` },
  { acao: 'postar', icone: 'link', nome: 'Postar um link', pts: REGRAS.pontos.postar, limite: `até ${REGRAS.limites.posts} por dia` },
  { acao: 'bonus', icone: 'raio', nome: 'Bônus do 1º post', pts: REGRAS.pontos.primeiroPost, limite: 'só no 1º post da conta' },
];
// O 1º post da conta rende o post mais o bônus (10 + 10 = 20).
export const PONTOS_PRIMEIRO_POST = REGRAS.pontos.postar + REGRAS.pontos.primeiroPost;

// Limites aceitos pelo Admin (validação).
export const FAIXAS_REGRAS = {
  pontos: { min: 0, max: 50 },
  limites: { min: 1, max: 100 },
  comentarioSeg: { min: 0, max: 600 },
  postMin: { min: 0, max: 240 },
  minimoPts: { min: 0, max: 100000 },
  minimoPosts: { min: 0, max: 100 },
  titulo: { min: 20, max: 200 },
  descricao: { min: 40, max: 500 },
};

export const DIAS_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

// Cadastro · etapa 2 (Seu perfil dev)
export const CARGOS = ['Front-end', 'Back-end', 'Full stack', 'Mobile', 'Dados', 'DevOps', 'QA', 'Estudante'];
export const REDES_PERFIL = [
  { id: 'linkedin', rotulo: 'LinkedIn', prefixo: 'linkedin.com/in/', exemplo: 'anasouza' },
  { id: 'instagram', rotulo: 'Instagram', prefixo: 'instagram.com/', exemplo: 'anasouza' },
  { id: 'devto', rotulo: 'Dev.to', prefixo: 'dev.to/', exemplo: 'anasouza' },
  { id: 'x', rotulo: 'X', prefixo: 'x.com/', exemplo: 'anasouza' },
];
// @usuario que já existem (o cadastro avisa "já em uso").
export const USUARIOS_EM_USO = [...Object.keys(PESSOAS), 'admin', 'engajadev'];
// Campos do post: um limite só, lido pelo Postar, pelo Cadastro (etapa 3) e pelo Admin.
export const LIMITE_TITULO = REGRAS.post.titulo;
export const LIMITE_DESCRICAO = REGRAS.post.descricao;
// Os máximos do dia da Ana saem das regras (um número só).
Object.assign(EU.limites, { curtidasMax: REGRAS.limites.curtidas, comentariosMax: REGRAS.limites.comentarios, postsMax: REGRAS.limites.posts });

// Modo de textos longos (auditoria de estouro): com ?longos no endereço, os exemplos viram textos bem maiores,
// em português e em inglês (nome de 40+ letras, título de 120, mensagem de 200, 1.234.567 pts, link sem espaço).
export const TEXTOS_LONGOS = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('longos');
export const ERRO_LONGO =
  'Não foi possível carregar as informações agora porque a conexão com o servidor demorou mais do que o esperado; seus pontos continuam salvos e nada foi perdido. Tente de novo em alguns instantes, por favor.';
if (TEXTOS_LONGOS) {
  const TITULO_PT = 'Como reduzimos pela metade o tempo de build do nosso monorepo com cache remoto, builds incrementais e um pipeline enxuto';
  const TITULO_EN = 'Understanding internationalization-ready accessibility patterns for enterprise-grade TypeScript component libraries today';
  const RESUMO = 'A walkthrough of everything that went wrong: misconfigured caches, flaky integration tests, unexpectedly-long dependency-resolution times, and what finally worked. Também em português, com os erros do caminho.';
  Object.assign(PESSOAS.biaramos, { nome: 'Maria Eduarda Albuquerque Vasconcelos Ramos', pontos: 1234567 });
  Object.assign(PESSOAS.caiomendes, { nome: 'Christopher Alexander Montgomery-Wellington' });
  Object.assign(PESSOAS.dudaalves, { nome: 'Maria Luiza Bittencourt de Alcântara Alves' });
  Object.assign(EU, { nome: 'Ana Carolina de Souza Figueiredo Albuquerque', saldo: 1234567, semana: 1234567, hoje: 12345 });
  PESSOAS.biaramos.engajador.pts = 1234567;
  POSTS.forEach((p, i) => Object.assign(p, { titulo: i % 2 ? TITULO_EN : TITULO_PT, resumo: RESUMO, url: `${p.url}/${'internationalization-accessibility-'.repeat(3)}${i}`, curtidas: 123456, comentarios: 98765 }));
  PREMIOS.forEach((p) => Object.assign(p, { nome: `${p.nome} edição especial de colecionador internacional`, descricao: RESUMO, pts: 1234567 }));
  // o título do post vai dentro das aspas (no lugar do título curto); a do sistema já é um texto fechado do app
  NOTIFICACOES.forEach((n) => n.texto.includes('“') && Object.assign(n, { texto: n.texto.replace(/“.*”/, `“${TITULO_EN}”`) }));
  CONQUISTAS.forEach((c) => Object.assign(c, { nome: `${c.nome} internacionalização` }));
  EXTRATO.forEach((d) => d.itens.forEach((it) => Object.assign(it, { texto: `${it.texto} · ${TITULO_PT}` })));
  Object.values(COMENTARIOS).forEach((l) => l.forEach((c) => Object.assign(c, { texto: `${c.texto} ${RESUMO}` })));
  Object.assign(PONTOS_SEMANA.engajador, pontosDe('engajador', EU.semana));
}

// O placar sempre em ordem de pontos (maior primeiro); empate mantém a ordem anterior.
// A posição de cada um sai dessa ordem (um número só em todas as telas).
for (const tipo of ['engajador', 'criador']) {
  RANKING.semana[tipo].sort((a, b) => PONTOS_SEMANA[tipo][b] - PONTOS_SEMANA[tipo][a]);
  RANKING.semana[tipo].forEach((u, i) => {
    if (u === 'eu') {
      if (tipo === 'engajador') EU.lugar = i + 1;
    } else if (PESSOAS[u]) PESSOAS[u][tipo].lugar = i + 1;
  });
}

// Top da semana (Feed e Login): as pessoas e você, em ordem de pontos.
export function placarDaSemana(meus) {
  const todos = [...Object.values(PESSOAS).map((p) => ({ p, pts: p.engajador.pts })), { p: { ...EU, eu: true, nome: 'Você' }, pts: meus }];
  return todos.sort((a, b) => b.pts - a.pts);
}

// O que falta para passar quem está logo acima (nunca "faltam 0"): empate pede 1 pt; quem lidera mostra a vantagem.
export function frasePlacar(lista) {
  const i = lista.findIndex((l) => l.p.eu);
  const primeiroNome = (l) => l.p.nome.split(' ')[0];
  if (i === 0) {
    const segundo = lista[1];
    if (!segundo) return { texto: 'Você lidera a semana', valor: 1, max: 1 };
    const vantagem = lista[0].pts - segundo.pts;
    return vantagem === 0
      ? { texto: `Empate com ${primeiroNome(segundo)} no 1º lugar · ${comPts(1)} para ficar na frente`, valor: lista[0].pts, max: lista[0].pts + 1 }
      : { texto: `Você lidera · ${comPts(vantagem)} à frente do 2º lugar`, valor: 1, max: 1 };
  }
  const acima = lista[i - 1];
  const falta = acima.pts - lista[i].pts + 1;
  const empate = acima.pts === lista[i].pts;
  return {
    texto: empate ? `Empate com ${primeiroNome(acima)} no ${i}º lugar · ${comPts(falta)} para passar` : `Faltam ${comPts(falta)} para passar ${primeiroNome(acima)} (${i}º lugar)`,
    valor: lista[i].pts,
    max: acima.pts + 1,
  };
}

// Feed em lista (Layout 1 · Lista densa): idade do post em minutos, a partir do texto ("há 2 h", "ontem", "há 3 dias"),
// contada do mesmo AGORA dos exemplos. Texto que não dá para ler vai para o fim da lista.
export function idadeMin(quando) {
  const t = String(quando).toLowerCase();
  if (t === 'agora') return 0;
  if (t === 'ontem') return 24 * 60;
  const m = t.match(/há ([0-9]+) (min|h|dia|dias|semana|semanas)\b/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return { min: 1, h: 60, dia: 1440, dias: 1440, semana: 10080, semanas: 10080 }[m[2]] * Number(m[1]);
}

const NOMES_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const doisDigitos = (n) => String(n).padStart(2, '0');

// Dia do post para o grupo da lista: "Hoje · domingo, 6 de dezembro", "Ontem · sábado, 5 de dezembro" ou "Quinta-feira, 3 de dezembro".
export function diaDoPost(quando) {
  const momento = new Date(AGORA.getTime() - idadeMin(quando) * 60000);
  const dia = new Date(momento.getFullYear(), momento.getMonth(), momento.getDate());
  const hoje = new Date(AGORA.getFullYear(), AGORA.getMonth(), AGORA.getDate());
  const atras = Math.round((hoje - dia) / 86400000);
  const data = `${NOMES_DIA[dia.getDay()]}, ${dia.getDate()} de ${MESES_LONGOS[dia.getMonth()]}`;
  const nome = atras === 0 ? `Hoje · ${data}` : atras === 1 ? `Ontem · ${data}` : data.charAt(0).toUpperCase() + data.slice(1);
  // hora na linha do post: hoje fica "há 2 h"; dias anteriores mostram a hora ("21:40"), porque o dia já está no grupo
  const hora = atras === 0 ? quando : `${doisDigitos(momento.getHours())}:${doisDigitos(momento.getMinutes())}`;
  return { chave: `${dia.getFullYear()}-${dia.getMonth()}-${dia.getDate()}`, nome, hoje: atras === 0, hora };
}

// Agrupa posts (já em ordem do mais novo para o mais antigo) por dia, na ordem em que aparecem.
export function agruparPorDia(posts) {
  const grupos = [];
  for (const p of posts) {
    const d = diaDoPost(p.quando);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === d.chave) ultimo.posts.push(p);
    else grupos.push({ ...d, posts: [p] });
  }
  return grupos;
}

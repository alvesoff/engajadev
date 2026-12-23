// Dados de exemplo, todos fictícios e locais. No modo api (VITE_FONTE=api), fonte-api.js troca o conteúdo destas
// estruturas pelo que o backend devolve antes da primeira tela; as telas leem daqui do mesmo jeito.
// No build do modo api os dados de exemplo nem entram no pacote (SEM_EXEMPLO é uma constante do build): as estruturas
// nascem vazias e o fonte-api.js as preenche. Cada estrutura de exemplo fica na ponta do ternário, que o build descarta.
const SEM_EXEMPLO = import.meta.env.VITE_FONTE === 'api';
import { FOTOS, comPrevia } from './exemplo-retrato.js';

export const EU = SEM_EXEMPLO ? { usuario: '', nome: '', iniciais: '', cor: 'voce', saldo: 0, semana: 0, criadorSemana: 0, hoje: 0, posts: 0, limites: { engajador: 0, criador: 0, posts: 0 } } : {
  usuario: 'anasouza',
  nome: 'Ana Souza',
  email: 'ana.souza@email.com',
  iniciais: 'AS',
  cor: 'voce',
  saldo: 980,
  lugar: 3,
  semana: 312,
  criadorSemana: 214,
  hoje: 15,
  cidade: 'Belo Horizonte, MG',
  desde: 'out. 2026',
  bio: 'Dev back-end. Escrevo sobre Node, filas e testes que não quebram a cada refatoração.',
  stack: ['Node.js', 'TypeScript', 'PostgreSQL'],
  posts: 9,
  // pontosTotais (saldo + o que já resgatou), topGeral e conquistas saem dos outros dados (fim do arquivo).
  // Hoje, o mesmo do extrato: 10 pts engajando (1 curtida e 3 comentários), 5 pts recebidos no post dela e 1 post publicado.
  // Os tetos (engajadorMax, criadorMax, postsMax) saem das regras, no fim do arquivo.
  limites: { engajador: 10, criador: 5, posts: 1 },
};

export const PESSOAS = SEM_EXEMPLO ? {} : {
  biaramos: { usuario: 'biaramos', nome: 'Bia Ramos', iniciais: 'BR', cor: 1, cidade: 'Recife, PE', desde: 'mar. 2026', bio: 'Dev front-end. Escrevo sobre monorepos, performance e React, sempre com os erros do caminho.', posts: 38, pontos: 12480, engajador: { lugar: 1, pts: 342 }, criador: { lugar: 2, pts: 884 } },
  caiomendes: { usuario: 'caiomendes', nome: 'Caio Mendes', iniciais: 'CM', cor: 2, cidade: 'Porto Alegre, RS', desde: 'abr. 2026', bio: 'Engenheiro de qualidade. Testes, CI e café coado.', posts: 21, pontos: 9310, engajador: { lugar: 2, pts: 330 }, criador: { lugar: 4, pts: 610 } },
  dudaalves: { usuario: 'dudaalves', nome: 'Duda Alves', iniciais: 'DA', cor: 4, cidade: 'Salvador, BA', desde: 'mai. 2026', bio: 'Open source nas horas vagas, back-end no resto do tempo.', posts: 17, pontos: 7020, engajador: { lugar: 4, pts: 296 }, criador: { lugar: 1, pts: 920 } },
  theolima: { usuario: 'theolima', nome: 'Theo Lima', iniciais: 'TL', cor: 3, cidade: 'Curitiba, PR', desde: 'jun. 2026', bio: 'Estudando algoritmos todo dia, um pouco por vez.', posts: 12, pontos: 5480, engajador: { lugar: 5, pts: 281 }, criador: { lugar: 6, pts: 402 } },
  rafanunes: { usuario: 'rafanunes', nome: 'Rafa Nunes', iniciais: 'RN', cor: 2, cidade: 'Fortaleza, CE', desde: 'jun. 2026', bio: 'Acessibilidade e formulários que não dão raiva.', posts: 15, pontos: 6150, engajador: { lugar: 6, pts: 264 }, criador: { lugar: 3, pts: 701 } },
  liatorres: { usuario: 'liatorres', nome: 'Lia Torres', iniciais: 'LT', cor: 3, cidade: 'São Paulo, SP', desde: 'jul. 2026', bio: 'VS Code, atalhos e produtividade sem frescura.', posts: 11, pontos: 4870, engajador: { lugar: 7, pts: 247 }, criador: { lugar: 5, pts: 455 } },
  marcosvieira: { usuario: 'marcosvieira', nome: 'Marcos Vieira', iniciais: 'MV', cor: 5, cidade: 'Goiânia, GO', desde: 'ago. 2026', bio: 'Mobile com Flutter e Kotlin.', posts: 7, pontos: 3020, engajador: { lugar: 8, pts: 233 }, criador: { lugar: 8, pts: 310 } },
  julianaprado: { usuario: 'julianaprado', nome: 'Juliana Prado', iniciais: 'JP', cor: 6, cidade: 'Florianópolis, SC', desde: 'set. 2026', bio: 'Dados, SQL e dashboards honestos.', posts: 6, pontos: 2650, engajador: { lugar: 9, pts: 219 }, criador: { lugar: 7, pts: 344 } },
  pedrocosta: { usuario: 'pedrocosta', nome: 'Pedro Costa', iniciais: 'PC', cor: 4, cidade: 'Manaus, AM', desde: 'set. 2026', bio: 'DevOps aprendendo em público.', posts: 4, pontos: 1980, engajador: { lugar: 10, pts: 204 }, criador: { lugar: 9, pts: 260 } },
};

export const PLATAFORMAS = {
  linkedin: { nome: 'LinkedIn', sigla: 'in', classe: '' },
  instagram: { nome: 'Instagram', sigla: 'IG', classe: 'plataforma__logo--rosa' },
  devto: { nome: 'Dev.to', sigla: 'DEV', classe: 'plataforma__logo--escuro' },
  x: { nome: 'X', sigla: 'X', classe: 'plataforma__logo--escuro' },
  ...(SEM_EXEMPLO ? {} : { youtube: { nome: 'YouTube', sigla: 'YT', classe: '' }, github: { nome: 'GitHub', sigla: 'GH', classe: 'plataforma__logo--escuro' }, tabnews: { nome: 'TabNews', sigla: 'TN', classe: 'plataforma__logo--escuro' } }),
};
if (!SEM_EXEMPLO) for (const [usuario, fotos] of Object.entries(FOTOS)) Object.assign(PESSOAS[usuario], fotos);

export const POSTS = SEM_EXEMPLO ? [] : [
  { id: 'build-monorepo', autor: 'biaramos', plataforma: 'linkedin', quando: 'há 2 h', titulo: 'Como cortei 40% do tempo de build do monorepo', resumo: 'Cache remoto, builds incrementais e um pipeline enxuto, com os erros do caminho. Em três semanas o build caiu de 14 para 8 minutos.', url: 'linkedin.com/posts/biaramos/build-monorepo', curtidas: 48, comentarios: 12 },
  { id: 'open-source-sem-medo', autor: 'dudaalves', plataforma: 'linkedin', quando: 'ontem', hora: '11:40', titulo: 'Primeira contribuição open source, sem medo', resumo: 'Como escolher uma issue, falar com quem mantém o projeto e ter o PR aceito.', url: 'linkedin.com/posts/dudaalves/open-source', curtidas: 33, comentarios: 15 },
  { id: 'atalhos-vscode', autor: 'liatorres', plataforma: 'instagram', quando: 'há 8 h', titulo: '7 atalhos do VS Code que uso todo dia', resumo: 'Do multicursor ao terminal dividido: os atalhos que mais me pouparam tempo.', url: 'instagram.com/p/atalhos-vscode', curtidas: 77, comentarios: 18 },
  { id: 'testes-contrato-node', autor: 'caiomendes', plataforma: 'devto', quando: 'há 5 h', titulo: 'Testes de contrato na prática com Node', resumo: 'Pact, um provedor e dois consumidores: o que mudou no nosso deploy.', url: 'dev.to/caiomendes/testes-de-contrato', curtidas: 29, comentarios: 9 },
  { id: 'formularios-acessiveis', autor: 'rafanunes', plataforma: 'linkedin', quando: 'há 5 h', titulo: 'Acessibilidade em formulários: o básico que falta', resumo: 'Rótulos, foco visível e mensagens de erro que ajudam de verdade.', url: 'linkedin.com/posts/rafanunes/formularios', curtidas: 41, comentarios: 11 },
  { id: 'estudos-algoritmos', autor: 'theolima', plataforma: 'x', quando: 'há 6 h', titulo: 'Como organizo meus estudos de algoritmos', resumo: 'Uma rotina curta por dia rende mais que maratonas no fim de semana.', url: 'x.com/theolima/status/1862', curtidas: 22, comentarios: 6 },
  { id: 'filas-sem-dor', autor: 'anasouza', plataforma: 'devto', quando: 'há 5 h', titulo: 'Filas no Node sem dor de cabeça', resumo: 'BullMQ, tentativas com espera crescente e o que monitorar em produção.', url: 'dev.to/anasouza/filas-sem-dor', curtidas: 19, comentarios: 4 },
  { id: 'turborepo-ou-nx', autor: 'biaramos', plataforma: 'linkedin', quando: 'há 3 dias', hora: '19:05', titulo: 'Turborepo ou Nx? O que aprendi migrando dois times', resumo: 'Os critérios que usamos, o que deu errado na primeira tentativa e o que faríamos diferente.', url: 'linkedin.com/posts/biaramos/turborepo-nx', curtidas: 61, comentarios: 19 },
  { id: 'testes-afetados-ci', autor: 'biaramos', plataforma: 'devto', quando: 'há 1 semana', hora: '08:30', titulo: 'Rode só os testes afetados no CI', resumo: 'Um passo a passo para cortar a fila de testes sem perder a confiança no merge.', url: 'dev.to/biaramos/testes-afetados', curtidas: 37, comentarios: 9 },
  { id: 'revisar-pr', autor: 'anasouza', plataforma: 'linkedin', quando: 'há 2 dias', hora: '09:05', titulo: 'Como revisar PR sem travar o time', resumo: 'Revisão em blocos pequenos, combinados claros e o que deixar para o linter.', url: 'linkedin.com/posts/anasouza/revisar-pr', curtidas: 24, comentarios: 5 },
  { id: 'sql-dashboards', autor: 'julianaprado', plataforma: 'linkedin', quando: 'há 2 dias', hora: '16:20', titulo: 'SQL que não mente: dashboards honestos', resumo: 'Três consultas que pareciam certas e contavam outra história.', url: 'linkedin.com/posts/julianaprado/sql', curtidas: 26, comentarios: 7 },
  { id: 'filas-sem-misterio', autor: 'caiomendes', plataforma: 'youtube', quando: 'há 9 h', titulo: 'Filas sem mistério', resumo: 'Minha palestra no meetup do Recife.', url: 'youtube.com/watch?v=filas', curtidas: 32, comentarios: 8 },
  { id: 'fila-postgres', autor: 'rafanunes', plataforma: 'github', quando: 'há 10 h', titulo: 'Uma fila de tarefas sem Redis', resumo: 'Nasceu num projeto pequeno.', url: 'github.com/rafanunes/fila-postgres', curtidas: 26, comentarios: 6 },
  { id: 'notas-cli', autor: 'marcosvieira', plataforma: 'github', quando: 'há 11 h', titulo: 'Notas direto no terminal', resumo: 'Tudo em arquivos de texto.', url: 'github.com/marcosvieira/notas-cli', curtidas: 17, comentarios: 3 },
  { id: 'monolito', autor: 'theolima', plataforma: 'tabnews', quando: 'há 12 h', titulo: 'Voltamos para o monolito', resumo: 'Com as contas de antes e depois.', url: 'tabnews.com.br/theolima/monolito', curtidas: 38, comentarios: 10 },
].map(comPrevia);

export const COMENTARIOS = SEM_EXEMPLO ? {} : {
  'build-monorepo': [
    { autor: 'rafanunes', quando: 'há 5 min', texto: 'Passei pelo mesmo erro de cache invalidado a cada commit. O seu passo a passo resolveu aqui.' },
    { autor: 'theolima', quando: 'há 18 min', texto: 'Quanto do ganho veio do cache e quanto veio de enxugar o pipeline? Daria um ótimo segundo post.' },
    { autor: 'caiomendes', quando: 'há 40 min', texto: 'Vou testar o cache remoto no nosso CI amanhã. Valeu por mostrar os números.' },
  ],
  // Os comentários da Ana ('eu') são os mesmos do extrato da Carteira (mesmo post, mesmo horário).
  'open-source-sem-medo': [
    { autor: 'eu', quando: 'há 5 h', texto: 'A parte de conversar com quem mantém o projeto antes do PR mudou tudo para mim.' },
    { autor: 'pedrocosta', quando: 'ontem, 20:10', texto: 'Separei uma issue com a etiqueta good first issue para tentar esta semana.' },
    { autor: 'liatorres', quando: 'ontem, 14:02', texto: 'Faltou só dizer quanto tempo levou até o PR ser aceito. Fiquei curiosa.' },
  ],
  'atalhos-vscode': [
    { autor: 'marcosvieira', quando: 'há 1 h', texto: 'O multicursor com Ctrl+D eu não conhecia. Já está no meu dia a dia.' },
    { autor: 'julianaprado', quando: 'há 3 h', texto: 'Terminal dividido salvou minha tarde de ontem.' },
    { autor: 'caiomendes', quando: 'há 6 h', texto: 'Tem como mostrar o atalho de renomear símbolo também?' },
  ],
  'testes-contrato-node': [
    { autor: 'biaramos', quando: 'há 2 h', texto: 'Vocês rodam o Pact no CI de cada consumidor ou num pipeline à parte?' },
    { autor: 'eu', quando: 'há 3 h', texto: 'Usamos algo parecido com filas: o contrato pegou uma mudança de campo antes do deploy.' },
    { autor: 'dudaalves', quando: 'há 4 h', texto: 'Ótimo exemplo com dois consumidores. Fica bem mais claro.' },
  ],
  'formularios-acessiveis': [
    { autor: 'eu', quando: 'há 37 min', texto: 'A dica da mensagem de erro ligada ao campo resolveu um bug antigo nosso.' },
    { autor: 'liatorres', quando: 'há 2 h', texto: 'Foco visível é o que mais vejo faltar. Obrigada por insistir nisso.' },
    { autor: 'pedrocosta', quando: 'há 4 h', texto: 'Salvei para mostrar no time de produto.' },
  ],
  'estudos-algoritmos': [
    { autor: 'julianaprado', quando: 'há 1 h', texto: 'Rotina curta funciona mesmo. Comecei com 20 minutos por dia.' },
    { autor: 'marcosvieira', quando: 'há 5 h', texto: 'Qual lista de exercícios você segue?' },
  ],
  'filas-sem-dor': [
    { autor: 'biaramos', quando: 'há 5 min', texto: 'A parte das tentativas com espera crescente me poupou um incidente. Valeu!' },
    { autor: 'caiomendes', quando: 'há 20 min', texto: 'Como você testa os jobs que falham? Daria um bom próximo post.' },
    { autor: 'julianaprado', quando: 'há 1 h', texto: 'O que monitorar em produção foi a melhor parte.' },
  ],
  'turborepo-ou-nx': [
    { autor: 'eu', quando: 'ontem, 18:20', texto: 'A comparação de cache entre os dois foi o que eu precisava para decidir.' },
    { autor: 'rafanunes', quando: 'sex, 09:40', texto: 'Migramos para o Nx no ano passado e passamos pelos mesmos erros.' },
    { autor: 'caiomendes', quando: 'qui, 21:12', texto: 'O que faria diferente na primeira tentativa?' },
  ],
  'testes-afetados-ci': [
    { autor: 'eu', quando: 'ontem, 21:10', texto: 'Apliquei no nosso monorepo e a fila caiu pela metade.' },
    { autor: 'theolima', quando: 'qua, 19:30', texto: 'Funciona com testes de integração também?' },
  ],
  'revisar-pr': [
    { autor: 'caiomendes', quando: 'sex, 11:30', texto: 'PR pequeno e combinado claro: assino embaixo.' },
    { autor: 'rafanunes', quando: 'sex, 10:02', texto: 'Vou propor a parte do linter na próxima retro.' },
  ],
  'sql-dashboards': [
    { autor: 'theolima', quando: 'sex, 18:44', texto: 'A segunda consulta me pegou. Vou revisar os nossos painéis.' },
    { autor: 'biaramos', quando: 'sex, 17:10', texto: 'Dashboard honesto devia ser regra. Ótimo post.' },
  ],
};

export const RANKING = {
  pontuaram: 1284, // quantas pessoas pontuaram na semana (o placar mostra só o topo); no modo api, o tamanho da lista
  semana: {
    engajador: SEM_EXEMPLO ? [] : ['biaramos', 'caiomendes', 'eu', 'dudaalves', 'theolima', 'rafanunes', 'liatorres', 'marcosvieira', 'julianaprado', 'pedrocosta'],
    criador: SEM_EXEMPLO ? [] : ['dudaalves', 'biaramos', 'rafanunes', 'caiomendes', 'liatorres', 'theolima', 'julianaprado', 'marcosvieira', 'pedrocosta', 'eu'],
  },
};

// Pontos da semana por placar: lidos de PESSOAS e EU (fonte única; nenhum número repetido à mão).
const pontosDe = (tipo, meus) => ({ ...Object.fromEntries(Object.values(PESSOAS).map((p) => [p.usuario, p[tipo].pts])), eu: meus });
export const PONTOS_SEMANA = { engajador: pontosDe('engajador', EU.semana), criador: pontosDe('criador', EU.criadorSemana) };

export const VARIACAO = SEM_EXEMPLO ? {} : { biaramos: 0, caiomendes: 1, eu: 2, dudaalves: -1, theolima: -2, rafanunes: 1, liatorres: 0, marcosvieira: 1, julianaprado: -1, pedrocosta: 0 };
export const ACOES_SEMANA = SEM_EXEMPLO ? {} : { biaramos: [132, 70], caiomendes: [126, 68], eu: [105, 69], dudaalves: [101, 65], theolima: [110, 57], rafanunes: [96, 56], liatorres: [88, 53], marcosvieira: [83, 50], julianaprado: [81, 46], pedrocosta: [78, 42] };

export const PREMIOS = SEM_EXEMPLO ? [] : [
  { id: 'caneca', tipo: 'Brindes', nome: 'Caneca EngajaDev', descricao: 'Cerâmica de 350 ml com o pulso da marca.', pts: 650, icone: 'caneca', selo: 'Poucas unidades' },
  { id: 'camiseta', tipo: 'Brindes', nome: 'Camiseta EngajaDev', descricao: 'Algodão, do P ao GG, com a marca no peito.', pts: 1200, icone: 'camiseta' },
  { id: 'adesivos', tipo: 'Brindes', nome: 'Kit de adesivos', descricao: 'Oito adesivos de vinil para o notebook.', pts: 300, icone: 'adesivo' },
  { id: 'mentoria', tipo: 'Experiências', nome: 'Mentoria de 30 min', descricao: 'Conversa com uma dev sênior da comunidade.', pts: 900, icone: 'video' },
  { id: 'destaque', tipo: 'Destaques', nome: 'Post em destaque por 24 h', descricao: 'Seu post fixado no topo do feed por um dia.', pts: 500, icone: 'raio' },
  { id: 'curso', tipo: 'Cursos', nome: 'Curso de testes automatizados', descricao: 'Acesso de um ano a um curso parceiro, com certificado.', pts: 1100, icone: 'livro' },
  { id: 'portfolio', tipo: 'Experiências', nome: 'Revisão de portfólio', descricao: 'Uma pessoa da comunidade revisa seu GitHub e currículo.', pts: 800, icone: 'perfil' },
  { id: 'moletom', tipo: 'Brindes', nome: 'Moletom EngajaDev', descricao: 'Moletom com capuz, azul-marinho, com bordado.', pts: 2400, icone: 'moletom' },
];

export const RESGATES = SEM_EXEMPLO ? [] : [
  { premio: 'caneca', pts: 650, status: 'Em separação' },
  { premio: 'mentoria', pts: 900, status: 'Agendada' },
];

// "Agora" dos dados de exemplo: UM dia e hora só para o site todo (Carteira, Placar, notificações).
// Domingo à tarde: o Placar da semana zera à meia-noite, na virada para segunda (REGRAS.periodo).
// No modo api, fonte-api.js acerta este relógio para a hora de agora.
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
// A hora no fuso das regras (o do servidor), para ler com getUTC*: o placar vira na mesma hora para todo mundo, esteja o
// aparelho no fuso que for. Os dados de exemplo são escritos no horário de quem vê, e ficam nele.
const noFusoDasRegras = (ms) => new Date(ms + (SEM_EXEMPLO ? REGRAS.periodo.fusoHorarioMinutos : -AGORA.getTimezoneOffset()) * 60000);
const hojeNasRegras = () => noFusoDasRegras(AGORA.getTime()).getUTCDay();
// Segundos até o próximo reset semanal (dia e hora de REGRAS.periodo), contados de "agora" (ms).
export function segundosAteReset(agora = AGORA.getTime()) {
  const l = noFusoDasRegras(agora);
  const dias = (REGRAS.periodo.inicioSemanaDia - l.getUTCDay() + 7) % 7;
  const falta = Math.round((Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() + dias, REGRAS.periodo.inicioSemanaHora) - l) / 1000);
  return falta > 0 ? falta : falta + 7 * 86400;
}
// "Hoje, domingo · zera à meia-noite (Brasília)" ou "Hoje, terça · zera segunda às 00:00 (Brasília)"
// Quanto falta, a partir dos minutos: "9h 32min"; de 24 h em diante, dias e horas: "4 dias e 13h".
export function tempoQueFalta(minutos) {
  const h = Math.floor(minutos / 60);
  if (h < 24) return `${h}h ${String(minutos % 60).padStart(2, '0')}min`;
  return plural(Math.floor(h / 24), 'dia', 'dias') + (h % 24 ? ` e ${h % 24}h` : '');
}
export function fraseReset() {
  const { dia, hora, fuso } = resetSemanal();
  const amanha = DIAS_LONGOS[(hojeNasRegras() + 1) % 7];
  const quando = amanha === dia && hora === '00:00' ? 'zera à meia-noite' : `zera ${dia} às ${hora}`;
  return `Hoje, ${DIAS_LONGOS[hojeNasRegras()]} · ${quando} (${fuso})`;
}

export const EXTRATO = SEM_EXEMPLO ? [] : [
  // Hoje = EU.limites (10 pts engajando, 5 recebidos) e EU.hoje; horários antes do AGORA (14:27).
  // Publicar não rende ponto (REGRAS.pontos.publicarPost = 0): o post de hoje não entra no extrato; os pontos dele vêm
  // das curtidas e comentários recebidos (os mesmos das notificações do sino).
  { dia: `Hoje · ${diaCurto(0)}`, itens: [
    { tipo: 'recebido', icone: 'comentario', post: 'filas-sem-dor', texto: 'Bia Ramos comentou em “Filas no Node sem dor de cabeça”', meta: 'Comentário recebido · 14:22', pts: 2 },
    { tipo: 'recebido', icone: 'comentario', post: 'filas-sem-dor', texto: 'Caio Mendes comentou em “Filas no Node sem dor de cabeça”', meta: 'Comentário recebido · 14:07', pts: 2 },
    { tipo: 'comentario', post: 'formularios-acessiveis', texto: 'Comentou em “Acessibilidade em formulários: o básico que falta”', meta: 'Post de Rafa Nunes · 13:50', pts: 3 },
    { tipo: 'curtida', post: 'atalhos-vscode', texto: 'Curtiu “7 atalhos do VS Code que uso todo dia”', meta: 'Post de Lia Torres · 13:41', pts: 1 },
    { tipo: 'recebido', icone: 'coracao', post: 'filas-sem-dor', texto: 'Duda Alves curtiu “Filas no Node sem dor de cabeça”', meta: 'Curtida recebida · 11:27', pts: 1 },
    { tipo: 'comentario', post: 'testes-contrato-node', texto: 'Comentou em “Testes de contrato na prática com Node”', meta: 'Post de Caio Mendes · 11:05', pts: 3 },
    { tipo: 'comentario', post: 'open-source-sem-medo', texto: 'Comentou em “Primeira contribuição open source, sem medo”', meta: 'Post de Duda Alves · 08:48', pts: 3 },
  ] },
  { dia: `Ontem · ${diaCurto(1)}`, itens: [
    { tipo: 'comentario', post: 'testes-afetados-ci', texto: 'Comentou em “Rode só os testes afetados no CI”', meta: 'Post de Bia Ramos · 21:10', pts: 3 },
    { tipo: 'comentario', post: 'turborepo-ou-nx', texto: 'Comentou em “Turborepo ou Nx? O que aprendi migrando dois times”', meta: 'Post de Bia Ramos · 18:20', pts: 3 },
    { tipo: 'curtida', post: 'sql-dashboards', texto: 'Curtiu “SQL que não mente: dashboards honestos”', meta: 'Post de Juliana Prado · 17:02', pts: 1 },
    { tipo: 'curtida', post: 'open-source-sem-medo', texto: 'Curtiu “Primeira contribuição open source, sem medo”', meta: 'Post de Duda Alves · 16:45', pts: 1 },
  ] },
].map((d) => ({ ...d, total: d.itens.reduce((s, i) => s + i.pts, 0) })); // total do dia = soma dos itens (nunca escrito à mão)

const CONQUISTAS = [
  { nome: 'Primeiro link', icone: 'link' },
  { nome: 'Comentarista', icone: 'comentario' },
  { nome: '10 conversas', icone: 'atividade' },
  { nome: 'Top 10 da semana', icone: 'placar' },
  { nome: '100 curtidas', icone: 'coracao' },
  { nome: 'Pódio', icone: 'coroa' },
  { nome: '50 posts', icone: 'grade' },
  { nome: 'Mentora', icone: 'video' },
  { nome: '1 ano de casa', icone: 'calendario' },
];

export const STACKS = ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'Go', 'PostgreSQL', 'Docker', 'Flutter', 'Kotlin', 'AWS'];

export function pessoa(usuario) {
  if (usuario === 'eu' || usuario === EU.usuario) return { ...EU, eu: true };
  if (PESSOAS[usuario] || !usuario) return PESSOAS[usuario];
  // endereço digitado com outras maiúsculas (/u/AnaDev): o @ é o mesmo, como no servidor
  const igual = (u) => u.toLowerCase() === usuario.toLowerCase();
  if (igual(EU.usuario)) return { ...EU, eu: true };
  return PESSOAS[Object.keys(PESSOAS).find(igual)];
}

export function post(id) {
  return POSTS.find((p) => p.id === id);
}

export const formatar = (n) => n.toLocaleString('pt-BR');
// Primeira letra de uma palavra sem partir caractere composto: emoji, letra com acento solto e bandeira contam como um só.
const segmentador = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }) : null;
export const primeiroGrafema = (texto) => {
  const t = String(texto || '');
  if (!t) return '';
  if (segmentador) return segmentador.segment(t)[Symbol.iterator]().next().value?.segment ?? '';
  return String.fromCodePoint(t.codePointAt(0));
};
// Iniciais do avatar: a primeira letra do primeiro nome e a do último (ou só a do primeiro, se há uma palavra).
export const iniciaisDe = (nome) => {
  const todas = String(nome || '').trim().split(/\s+/).filter(Boolean);
  // palavras sem nenhuma letra (emoji, símbolo) não viram inicial; se só houver essas, vale a lista toda
  const comLetra = todas.filter((w) => /\p{L}/u.test(w));
  const partes = comLetra.length ? comLetra : todas;
  if (!partes.length) return '';
  return (primeiroGrafema(partes[0]) + (partes.length > 1 ? primeiroGrafema(partes.at(-1)) : '')).toUpperCase();
};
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

// Notificações (sino). tipo: comentario | curtida | seguidor | pontos | placar | premio. grupo: Hoje | Ontem | Antes.
export const NOTIFICACOES = SEM_EXEMPLO ? [] : [
  { id: 'n1', tipo: 'comentario', quem: 'biaramos', texto: 'comentou no seu post “Filas no Node sem dor de cabeça”', quando: 'há 5 min', grupo: 'Hoje', lida: false, para: '/p/filas-sem-dor' },
  { id: 'n2', tipo: 'comentario', quem: 'caiomendes', texto: 'comentou no seu post “Filas no Node sem dor de cabeça”', quando: 'há 20 min', grupo: 'Hoje', lida: false, para: '/p/filas-sem-dor' },
  { id: 'n3', tipo: 'placar', quem: null, texto: 'Você subiu 2 posições e está em 3º no placar da semana', quando: 'há 2 h', grupo: 'Hoje', lida: false, para: '/placar' },
  { id: 'n4', tipo: 'curtida', quem: 'dudaalves', texto: 'curtiu seu post “Filas no Node sem dor de cabeça”', quando: 'há 3 h', grupo: 'Hoje', lida: true, para: '/p/filas-sem-dor' },
  { id: 'n5', tipo: 'pontos', quem: null, texto: `Você ganhou +${EXTRATO[1].total} pts com curtidas e comentários`, quando: 'ontem, 21:40', grupo: 'Ontem', lida: true, para: '/carteira' },
  { id: 'n8', tipo: 'seguidor', quem: 'julianaprado', texto: 'começou a seguir você', quando: 'ontem, 19:15', grupo: 'Ontem', lida: true, para: '/u/julianaprado' },
  { id: 'n6', tipo: 'premio', quem: null, texto: 'O Kit de adesivos já cabe no seu saldo', quando: 'ontem, 18:02', grupo: 'Ontem', lida: true, para: '/premios' },
  { id: 'n7', tipo: 'curtida', quem: 'theolima', texto: 'curtiu seu post “Como revisar PR sem travar o time”', quando: `${diaCurto(2).split(',')[0]}, 10:15`, grupo: 'Antes', lida: true, para: '/p/revisar-pr' },
];

// Regras do jogo: os MESMOS nomes e valores do backend (config/regras.json e GET /api/regras). Fonte única dos pontos,
// limites, espera entre ações, Top geral, textos e reset; no modo api, fonte-api.js troca os valores pelos do servidor.
export const REGRAS = {
  pontos: { curtir: 1, comentar: 3, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: {
    pontosDiariosEngajador: 30, // teto de pontos por dia curtindo e comentando (0 = sem teto)
    pontosDiariosCriador: 60, // teto de pontos por dia recebendo curtidas e comentários (0 = sem teto)
    cooldownSegundos: 10, // espera entre duas curtidas ou comentários da mesma pessoa
    comentarioMinCaracteres: 20, // comentário mais curto é publicado, mas não pontua
    comentariosPontuadosPorPost: 1, // quantos comentários da mesma pessoa no mesmo post pontuam (0 = todos)
    postsPorDia: 5,
    cadastrosPorIpHora: 10,
    denunciasPorDia: 10,
  },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 }, // segunda 0h, horário de Brasília
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};

// Reset da semana em texto: { dia: 'segunda', hora: '00:00', fuso: 'Brasília' }. O dia zera à meia-noite.
export function resetSemanal() {
  const { inicioSemanaDia, inicioSemanaHora, fusoHorarioMinutos: f } = REGRAS.periodo;
  const fuso = f === -180 ? 'Brasília' : `UTC${f < 0 ? '−' : '+'}${Math.abs(f) / 60}`;
  return { dia: DIAS_LONGOS[inicioSemanaDia], hora: `${String(inicioSemanaHora).padStart(2, '0')}:00`, fuso };
}

// UMA tabela de regras de pontos ("Como ganhar pontos" da Carteira e do Placar), lida na hora de mostrar (no modo api as
// regras chegam do servidor depois que este arquivo carrega). Nada de número de ponto escrito à mão; sem bônus de post.
export function tabelaRegras() {
  const { pontos: p, limites: l } = REGRAS;
  const porPost = l.comentariosPontuadosPorPost;
  const linhas = [
    { acao: 'curtir', icone: 'coracao', nome: 'Curtir um post', pts: p.curtir, limite: 'pontua uma vez por post' },
    { acao: 'comentar', icone: 'comentario', nome: 'Comentar um post', pts: p.comentar, limite: `com ${l.comentarioMinCaracteres}+ caracteres${porPost ? ` · ${plural(porPost, 'comentário pontua', 'comentários pontuam')} por post` : ''}` },
    { acao: 'curtidaRecebida', icone: 'coracao', nome: 'Receber uma curtida', pts: p.curtidaRecebida, limite: 'num post seu' },
    { acao: 'comentarioRecebido', icone: 'comentario', nome: 'Receber um comentário', pts: p.comentarioRecebido, limite: 'num post seu' },
  ];
  if (p.publicarPost > 0) linhas.push({ acao: 'publicar', icone: 'link', nome: 'Postar um link', pts: p.publicarPost, limite: l.postsPorDia ? `até ${l.postsPorDia} por dia` : 'sem limite por dia' });
  return linhas;
}
// "Até 30 pts por dia engajando e 60 pts recebendo." (os tetos diários do backend; 0 = sem teto)
export function fraseTetos() {
  const { pontosDiariosEngajador: e, pontosDiariosCriador: c } = REGRAS.limites;
  const parte = (n, onde) => (n ? `${comPts(n)} por dia ${onde}` : `sem teto ${onde}`);
  return `Até ${parte(e, 'curtindo e comentando')} e ${parte(c, 'com o que seus posts recebem')}.`;
}

// Faixa aceita de cada regra: a mesma do backend (ESQUEMA em backend/src/regras.js).
export const FAIXAS_REGRAS = {
  'pontos.curtir': [0, 1000],
  'pontos.comentar': [0, 1000],
  'pontos.curtidaRecebida': [0, 1000],
  'pontos.comentarioRecebido': [0, 1000],
  'pontos.publicarPost': [0, 1000],
  'limites.pontosDiariosEngajador': [0, 100000],
  'limites.pontosDiariosCriador': [0, 100000],
  'limites.cooldownSegundos': [0, 3600],
  'limites.comentarioMinCaracteres': [0, 1000],
  'limites.comentariosPontuadosPorPost': [0, 100],
  'limites.cadastrosPorIpHora': [0, 100000],
  'limites.denunciasPorDia': [0, 1000],
  'limites.postsPorDia': [0, 1000],
  'ranking.limiarTopGeral': [0, 1000000],
  'ranking.tamanho': [3, 500],
  'periodo.inicioSemanaDia': [0, 6],
  'periodo.inicioSemanaHora': [0, 23],
  'periodo.fusoHorarioMinutos': [-720, 840],
  'texto.tituloMax': [10, 300],
  'texto.descricaoMax': [0, 5000],
  'texto.comentarioMax': [20, 10000],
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
// Os tetos do dia saem das regras (um número só). No modo api, fonte-api.js chama de novo com as regras do servidor.
export const comTetos = (limites) =>
  Object.assign(limites, { engajadorMax: REGRAS.limites.pontosDiariosEngajador, criadorMax: REGRAS.limites.pontosDiariosCriador, postsMax: REGRAS.limites.postsPorDia });
comTetos(EU.limites);

// Quem administra, no modo exemplo: quem abre o site por um endereço de /admin ou com ?admin (no modo api, quem diz é o servidor).
if (!SEM_EXEMPLO && typeof window !== 'undefined') EU.admin = window.location.pathname.startsWith('/admin') || new URLSearchParams(window.location.search).has('admin');

// Modo de textos longos (auditoria de estouro): com ?longos no endereço, os exemplos viram textos bem maiores,
// em português e em inglês (nome de 40+ letras, título de 120, mensagem de 200, 1.234.567 pts, link sem espaço).
// ?placar=lider (vistoria): no Placar você lidera, com 40 pts à frente do 2º, para ver o card "Sua posição" de quem lidera.
// Os primeiros comentários de cada post (os mais antigos): completam a lista até o total que o post mostra, para as páginas
// de "Ver mais comentários" terem o que trazer. Chegaram de 3 em 3 minutos logo depois do post.
if (!SEM_EXEMPLO) {
  const TEXTOS = [
    'Mandei o link no canal do time. Já tem gente testando.',
    'Tem o código em algum repositório? Queria ver o exemplo inteiro.',
    'Li no ônibus e já anotei duas coisas para tentar amanhã.',
    'Aqui deu certo na segunda tentativa. Na primeira esqueci uma variável de ambiente.',
    'Gostei que você contou o que deu errado também.',
    'Isso vale para projeto pequeno ou só compensa com time grande?',
    'Passei uma tarde inteira nesse problema na semana passada.',
    'Qual versão do Node você está usando?',
    'Faz uma continuação com o antes e o depois!',
    'Discordo de um ponto só: aqui o caminho mais simples deu menos trabalho.',
    'Salvei para a próxima reunião de arquitetura.',
    'Comecei a usar hoje cedo e já senti diferença.',
    'Dá para fazer o mesmo no Windows ou precisa do WSL?',
    'Explicação direta, sem enrolar. Valeu!',
    'Fiz parecido no estágio e aprendi bastante.',
    'Quanto tempo levou para o time se acostumar?',
    'Faltou o link da documentação. Consegue colocar?',
  ];
  const quandoFoi = (min) => {
    if (min < 60) return `há ${min} min`;
    if (min < 1440) return `há ${Math.floor(min / 60)} h`;
    const d = new Date(AGORA.getTime() - min * 60000);
    const dias = Math.round((new Date(AGORA).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
    const [semana, data] = diaCurto(dias).split(', ');
    return dias < 7 ? `${dias === 1 ? 'ontem' : semana}, ${d.toTimeString().slice(0, 5)}` : data;
  };
  POSTS.forEach((p, i) => {
    const lista = (COMENTARIOS[p.id] ||= []);
    const quem = Object.keys(PESSOAS).filter((u) => u !== p.autor);
    const idade = idadeMin(p.quando, p.hora);
    for (let falta = p.comentarios - lista.length; falta > 0; falta--) {
      lista.push({ autor: quem[(falta + i) % quem.length], quando: quandoFoi(idade - falta * 3), texto: TEXTOS[(falta + i * 5) % TEXTOS.length] });
    }
    lista.forEach((c, n) => Object.assign(c, { id: `${p.id}-${n + 1}` }));
  });
}

export const EXEMPLO_LIDER = !SEM_EXEMPLO && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('placar') === 'lider';
export const TEXTOS_LONGOS = !SEM_EXEMPLO && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('longos');
export const ERRO_LONGO = SEM_EXEMPLO ? '' :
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
      else EU.criador = { lugar: i + 1, pts: PONTOS_SEMANA.criador.eu };
    } else if (PESSOAS[u]) PESSOAS[u][tipo].lugar = i + 1;
  });
}
EU.engajador = { lugar: EU.lugar, pts: EU.semana };

// Pontos totais da Ana = saldo + o que já resgatou (o Perfil, a Carteira e os Prêmios contam a mesma história).
EU.pontosTotais = EU.saldo + RESGATES.reduce((s, r) => s + r.pts, 0);
EU.pontos = EU.pontosTotais;
// Top geral: ordem dos pontos totais de todo mundo (o Placar "Top geral", o Perfil e o Detalhe usam o mesmo número).
export const RANKING_GERAL = [...Object.keys(PESSOAS), 'eu'].sort((a, b) => (b === 'eu' ? EU.pontos : PESSOAS[b].pontos) - (a === 'eu' ? EU.pontos : PESSOAS[a].pontos));
RANKING_GERAL.forEach((u, i) => {
  if (u === 'eu') EU.topGeral = i + 1;
  else PESSOAS[u].topGeral = i + 1;
});
// Os pontos com que essa ordem foi feita, como PONTOS_SEMANA. No modo api vêm na mesma resposta que a ordem: EU.pontos (Carteira)
// e o total do Perfil chegam em outra hora e podem já ser outros.
export const PONTOS_GERAL = Object.fromEntries(RANKING_GERAL.map((u) => [u, (u === 'eu' ? EU : PESSOAS[u]).pontos]));

// Conquistas de cada pessoa saem dos próprios números (nada marcado à mão):
// pódio = 1º a 3º no Engajador ou no Criador; sem post não há conquista de post nem lugar de criador.
const CURTIDAS_SEMANA = (u) => ACOES_SEMANA[u === EU.usuario ? 'eu' : u]?.[0] ?? 0;
const COMENTARIOS_SEMANA = (u) => ACOES_SEMANA[u === EU.usuario ? 'eu' : u]?.[1] ?? 0;
export function conquistasDe(p, semPosts = false) {
  const posts = semPosts ? 0 : p.posts;
  const lugares = [p.engajador?.lugar, semPosts ? null : p.criador?.lugar].filter(Boolean);
  const regra = {
    link: posts >= 1,
    comentario: COMENTARIOS_SEMANA(p.usuario) >= 1,
    atividade: COMENTARIOS_SEMANA(p.usuario) >= 10,
    placar: lugares.some((l) => l <= 10),
    coracao: CURTIDAS_SEMANA(p.usuario) >= 100,
    coroa: lugares.some((l) => l <= 3),
    grade: posts >= 50,
    video: false,
    calendario: false,
  };
  return CONQUISTAS.map((c) => ({ ...c, feita: regra[c.icone] ?? false }));
}

// Top da semana (Feed e Login): as pessoas e você, em ordem de pontos.
export function placarDaSemana(meus) {
  // modo api: só quem está no placar da semana (quem ainda não pontuou não tem lugar)
  const todos = [...Object.values(PESSOAS).filter((p) => p.engajador).map((p) => ({ p, pts: p.engajador.pts })), { p: { ...EU, eu: true, nome: 'Você' }, pts: meus }];
  // empate: a ordem do Placar (quem chegou primeiro aos pontos)
  const lugar = (l) => l.p.engajador?.lugar ?? 1e9;
  return todos.sort((a, b) => b.pts - a.pts || lugar(a) - lugar(b));
}

// "Sua posição" no Placar: o que falta para passar quem está logo acima (nunca "faltam 0"): empate pede 1 pt;
// quem lidera vê a vantagem sobre o 2º. A lista vem em ordem de pontos: [{ p: pessoa (eu: true para você), pts }].
// falta: pts para passar quem está acima (0 para quem lidera); valor e max: a barra de progresso.
export function frasePlacar(lista) {
  const i = lista.findIndex((l) => l.p.eu);
  const primeiroNome = (l) => l.p.nome.split(' ')[0];
  if (i < 0) return null;
  if (i === 0) {
    const segundo = lista[1];
    if (!segundo) return { texto: 'Você lidera', valor: 1, max: 1, falta: 0 };
    const vantagem = lista[0].pts - segundo.pts;
    return vantagem === 0
      ? { texto: `Empate com ${primeiroNome(segundo)} no 1º lugar · ${comPts(1)} para ficar na frente`, valor: lista[0].pts, max: lista[0].pts + 1, falta: 1 }
      : { texto: `Você lidera · ${comPts(vantagem)} à frente do 2º lugar`, valor: 1, max: 1, falta: 0 };
  }
  const acima = lista[i - 1];
  const falta = acima.pts - lista[i].pts + 1;
  return {
    texto: acima.pts === lista[i].pts ? `Empate com ${primeiroNome(acima)} · ${comPts(falta)} para passar` : `Faltam ${comPts(falta)} para passar ${primeiroNome(acima)}`,
    valor: lista[i].pts,
    max: acima.pts + 1,
    falta,
  };
}

// Post Destaque do Feed (o mesmo critério do backend, GET /api/posts/destaque): primeiro o prêmio "Post em destaque"
// ainda no prazo; senão, o post publicado nesta semana do Placar com mais curtidas + comentários de outras
// pessoas (empate: mais comentários delas, depois o publicado primeiro). Curtida e comentário do próprio autor não
// contam, como nos pontos; a contagem mostrada continua a real. Sem nada de outra pessoa na semana, não há destaque.
// No modo api, fonte-api.js preenche DESTAQUE com a resposta do servidor (falhou = não deu para saber: o bloco some).
// No Feed, ?destaque=nenhum mostra o vazio.
export const DESTAQUE = { id: null, motivo: 'semana', falhou: false };
// Modo api: os posts de hoje de outras pessoas e em quantos você já curtiu e comentou, contados pelo servidor (o feed vem em
// páginas). posts null = o servidor não disse: a tela conta o que tem.
export const ENGAJAR_HOJE = { posts: null, engajados: 0 };
// Modo exemplo: só se sabe quem comentou por COMENTARIOS e o que a Ana curtiu pelo EXTRATO.
function engajamentoDeOutros(p) {
  const quem = (u) => (u === 'eu' ? EU.usuario : u);
  const autor = quem(p.autor);
  const curtiu = autor === EU.usuario && EXTRATO.some((d) => d.itens.some((i) => i.tipo === 'curtida' && i.post === p.id));
  const comentou = (COMENTARIOS[p.id] || []).filter((c) => quem(c.autor) === autor).length;
  return { curtidas: p.curtidas - (curtiu ? 1 : 0), comentarios: p.comentarios - comentou };
}
export function postDestaque() {
  if (SEM_EXEMPLO) return DESTAQUE.id ? { post: post(DESTAQUE.id), motivo: DESTAQUE.motivo } : null;
  const desde = (7 * 86400 - segundosAteReset()) / 60; // minutos desde o começo da semana
  const total = (l) => l.outros.curtidas + l.outros.comentarios;
  const [melhor] = POSTS.map((p) => ({ p, idade: idadeMin(p.quando, p.hora), outros: engajamentoDeOutros(p) }))
    .filter((l) => l.idade <= desde && total(l) > 0)
    .sort((a, b) => total(b) - total(a) || b.outros.comentarios - a.outros.comentarios || b.idade - a.idade);
  return melhor ? { post: melhor.p, motivo: 'semana' } : null;
}

// Feed em lista (Layout 1 · Lista densa): idade do post em minutos, a partir do texto ("há 2 h", "ontem", "há 3 dias"),
// contada do mesmo AGORA dos exemplos. Texto que não dá para ler vai para o fim da lista.
// Post de outro dia pode trazer a hora ("21:40"): a idade conta daquele horário, para a lista não mostrar
// todos os dias anteriores com a mesma hora do AGORA.
export function idadeMin(quando, hora) {
  const t = String(quando).toLowerCase();
  if (t === 'agora') return 0;
  const m = t === 'ontem' ? ['', '1', 'dia'] : t.match(/há ([0-9]+) (min|h|dia|dias|semana|semanas)\b/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  const minutos = { min: 1, h: 60, dia: 1440, dias: 1440, semana: 10080, semanas: 10080 }[m[2]] * Number(m[1]);
  if (!hora || minutos < 1440) return minutos;
  const [h, mi] = hora.split(':').map(Number);
  const dia = new Date(AGORA.getTime() - minutos * 60000);
  dia.setHours(h, mi, 0, 0);
  return (AGORA - dia) / 60000; // sem arredondar: o horário do post volta exato ("11:40", não "11:39")
}

const NOMES_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const doisDigitos = (n) => String(n).padStart(2, '0');

// Dia do post para o grupo da lista: "Hoje · domingo, 6 de dezembro", "Ontem · sábado, 5 de dezembro" ou "Quinta-feira, 3 de dezembro".
export function diaDoPost(quando, horaDoPost) {
  const momento = new Date(AGORA.getTime() - idadeMin(quando, horaDoPost) * 60000);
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
    const d = diaDoPost(p.quando, p.hora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === d.chave) ultimo.posts.push(p);
    else grupos.push({ ...d, posts: [p] });
  }
  return grupos;
}

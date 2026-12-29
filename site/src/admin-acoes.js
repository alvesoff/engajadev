// Ações das telas de administrador (prêmios, resgates e denúncias). Só as telas de /admin baixam este arquivo.
// Modo api: as rotas do "Mapa de telas de admin e moderação" (backend/README.md); quem confere se a pessoa é admin é o servidor.
// Modo exemplo: as mesmas respostas, montadas com os dados de exemplo e guardadas só na memória da página.
import { api, conferirEnvio, enviarConferindo } from './api.js';
import { API } from './fonte.js';
import { AGORA, COMENTARIOS, EU, PESSOAS, POSTS, PREMIOS, REGRAS, iniciaisDe } from './dados.js';
import { esperaRede } from './estado.jsx';
import { MOTIVOS_DENUNCIA, MOTIVOS_PERFIL, removidosDeExemplo } from './post-acoes.js';

// O nome que o backend põe no perfil limpo (NOME_NEUTRO, em backend/src/denuncias.js).
export const NOME_NEUTRO = 'Participante';

// O resgate, se ele já está nessa situação: a página que começa nele tem só ele (a lista vai do mais novo ao mais antigo).
const atendido = async (id, status) => {
  const { resgates } = await api(`/admin/resgates?status=${status}&limite=1&antes=${id + 1}`);
  return resgates.find((r) => r.id === id) || null;
};
// O prêmio, se o servidor já tem um com esses valores: serve(p) diz quais prêmios olhar.
const premioSalvo = async (corpo, serve) => (await doServidor.premios()).find((p) => serve(p) && Object.keys(corpo).every((k) => p[k] === corpo[k])) || null;
const doServidor = {
  // status: pendente, entregue ou cancelado. antes = o "proximo" da página anterior.
  resgates: ({ status, antes, limite = 20 }) => api(`/admin/resgates?status=${status}&limite=${limite}${antes ? `&antes=${antes}` : ''}`),
  atender: (id, status) => enviarConferindo(() => api(`/admin/resgates/${id}`, { metodo: 'PUT', corpo: { status } }), () => atendido(id, status)),
  conferirAtendido: (id, status, causa) => conferirEnvio(() => atendido(id, status), causa),
  premios: async () => (await api('/admin/premios')).premios,
  // sem resposta, procura um prêmio igual que não estava na lista (jaTinha = os ids dela) antes de deixar repetir
  criarPremio: (corpo, jaTinha) => enviarConferindo(() => api('/admin/premios', { metodo: 'POST', corpo }), () => premioSalvo(corpo, (p) => !jaTinha.includes(p.id))),
  // corpo = só o que mudou (o estoque da tela pode estar velho: alguém pode ter resgatado no meio)
  editarPremio: (id, corpo) => enviarConferindo(() => api(`/admin/premios/${id}`, { metodo: 'PUT', corpo }), () => premioSalvo(corpo, (p) => p.id === id)),
  denuncias: () => api('/admin/denuncias'),
  manter: (postId) => api(`/admin/denuncias/${postId}/manter`, { metodo: 'POST' }),
  // os que a moderação tirou do ar; antes = o "proximo" da página anterior
  removidos: ({ antes, limite = 20 } = {}) => api(`/admin/posts-removidos?limite=${limite}${antes ? `&antes=${antes}` : ''}`),
  devolver: (postId) => api(`/admin/posts/${postId}/devolver`, { metodo: 'POST' }),
  manterComentario: (id) => api(`/admin/denuncias/comentarios/${id}/manter`, { metodo: 'POST' }),
  manterPerfil: (id) => api(`/admin/denuncias/perfis/${id}/manter`, { metodo: 'POST' }),
  limparPerfil: (id) => api(`/admin/denuncias/perfis/${id}/limpar`, { metodo: 'POST' }),
  removerFoto: (id) => api(`/admin/denuncias/perfis/${id}/remover-foto`, { metodo: 'POST' }),
};

const TIPOS = { destaque: 'Destaques', brinde: 'Brindes' };
const ICONES = { destaque: 'raio', brinde: 'premio' };

function deExemplo() {
  const HORA = 3600e3;
  const PAGINA = 5;
  const gente = Object.values(PESSOAS);
  const premios = PREMIOS.map((p, i) => ({
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    custo: p.pts,
    estoque: [4, 25, null, 6][i % 4],
    tipo: p.tipo === 'Destaques' ? 'destaque' : 'brinde',
    diasDestaque: p.tipo === 'Destaques' ? 1 : null,
    ativo: true,
  }));
  const brindes = premios.filter((p) => p.tipo === 'brinde');
  const resgates = Array.from({ length: 10 }, (_, i) => {
    const p = brindes[i % brindes.length];
    const u = gente[i % gente.length];
    return {
      id: 10 - i,
      premio: { id: p.id, nome: p.nome, tipo: p.tipo },
      custo: p.custo,
      status: i < 7 ? 'pendente' : i < 9 ? 'entregue' : 'cancelado',
      criadoEm: AGORA.getTime() - (i * 19 + 2) * HORA,
      usuario: { nome: u.nome, usuario: u.usuario, email: `${u.usuario}@exemplo.com` },
    };
  });
  const denuncia = (i, motivo, detalhe) => ({ id: i, motivo, detalhe, criadoEm: AGORA.getTime() - i * 5 * HORA, quem: { nome: gente[i].nome, usuario: gente[i].usuario } });
  let fila = [
    ['sql-dashboards', [denuncia(1, 'link_quebrado', 'Abre uma página de erro desde ontem.'), denuncia(2, 'link_quebrado', ''), denuncia(3, 'spam', '')]],
    ['estudos-algoritmos', [denuncia(4, 'outro', 'O texto é cópia de outro post, sem dar o crédito.')]],
  ].map(([id, denuncias]) => {
    const p = POSTS.find((x) => x.id === id);
    const motivos = {};
    for (const d of denuncias) motivos[d.motivo] = (motivos[d.motivo] || 0) + 1;
    return { post: { id, titulo: p.titulo, url: `https://${p.url}`, autor: PESSOAS[p.autor] }, total: denuncias.length, motivos, denuncias };
  });
  const doPost = 'atalhos-vscode';
  const comentario = COMENTARIOS[doPost][1];
  let comentarios = [
    {
      comentario: { id: comentario.id, texto: comentario.texto, pontuou: true, autor: PESSOAS[comentario.autor] },
      post: { id: doPost, titulo: POSTS.find((p) => p.id === doPost).titulo },
      total: 1,
      motivos: { spam: 1 },
      denuncias: [denuncia(5, 'spam', 'Escreve a mesma frase em vários posts.')],
    },
  ];
  const pontosDo = (p) => p.curtidas * REGRAS.pontos.curtidaRecebida + p.comentarios * REGRAS.pontos.comentarioRecebido;
  removidosDeExemplo.push(
    {
      post: { id: 'commits-pequenos', autor: 'pedrocosta', plataforma: 'devto', quando: 'há 4 dias', titulo: 'Commits pequenos, revisões rápidas', resumo: 'Como divido uma tarefa grande em partes que alguém consegue revisar em dez minutos.', url: 'dev.to/pedrocosta/commits-pequenos', curtidas: 14, comentarios: 0 },
      em: AGORA.getTime() - 26 * HORA,
    },
    {
      post: { id: 'primeiro-dockerfile', autor: 'rafanunes', plataforma: 'linkedin', quando: 'há 3 semanas', titulo: 'Meu primeiro Dockerfile, linha por linha', resumo: 'O que cada instrução faz e o que eu tiraria hoje.', url: 'linkedin.com/posts/rafanunes/dockerfile', curtidas: 9, comentarios: 0 },
      em: AGORA.getTime() - 17 * 24 * HORA,
      semPontos: true, // de antes de o site guardar os pontos
    },
  );
  const DO_PERFIL = [denuncia(6, 'nome_ofensivo', 'A bio xinga quem usa outra linguagem.'), denuncia(7, 'outra_pessoa', '')];
  let perfis = [
    {
      perfil: { id: 'marcosvieira', nome: PESSOAS.marcosvieira.nome, usuario: 'marcosvieira', bio: PESSOAS.marcosvieira.bio, criadoEm: AGORA.getTime() - 120 * 24 * HORA, posts: PESSOAS.marcosvieira.posts, foto: PESSOAS.marcosvieira.foto ?? null, fotoGrande: PESSOAS.marcosvieira.fotoGrande ?? null },
      total: DO_PERFIL.length,
      motivos: { nome_ofensivo: 1, outra_pessoa: 1 },
      denuncias: DO_PERFIL,
    },
  ];
  const tirarPerfil = (id) => {
    perfis = perfis.filter((d) => d.perfil.id !== id);
  };
  // aplica na hora ou depois da rede simulada (?rede=lenta, ?rede=falha)
  const responder = (chave, aplicar) => (esperaRede(chave) || Promise.resolve()).then(aplicar);
  const noCatalogo = (p) => {
    const i = PREMIOS.findIndex((x) => x.id === p.id);
    const antes = PREMIOS[i];
    const novo = { icone: ICONES[p.tipo], tipo: TIPOS[p.tipo], ...antes, id: p.id, nome: p.nome, descricao: p.descricao, pts: p.custo };
    if (i < 0) p.ativo && PREMIOS.push(novo);
    else PREMIOS.splice(i, 1, ...(p.ativo ? [novo] : []));
  };
  return {
    async resgates({ status, antes, limite = PAGINA }) {
      const todos = resgates.filter((r) => r.status === status && (!antes || r.id < antes));
      const pagina = todos.slice(0, limite);
      return { resgates: pagina, proximo: todos.length > limite ? pagina.at(-1).id : null, pendentes: resgates.filter((r) => r.status === 'pendente').length };
    },
    atender: (id, status) => responder(`atender:${id}`, () => Object.assign(resgates.find((r) => r.id === id), { status })),
    async premios() {
      return premios.map((p) => ({ ...p }));
    },
    criarPremio: (corpo) =>
      responder('premio', () => {
        const novo = { ...corpo, id: `premio-${premios.length + 1}` };
        premios.push(novo);
        noCatalogo(novo);
        return { ...novo };
      }),
    editarPremio: (id, corpo) =>
      responder('premio', () => {
        const p = Object.assign(premios.find((x) => x.id === id), corpo);
        noCatalogo(p);
        return { ...p };
      }),
    async denuncias() {
      fila = fila.filter((d) => POSTS.some((p) => p.id === d.post.id));
      comentarios = comentarios.filter((d) => COMENTARIOS[d.post.id]?.some((c) => c.id === d.comentario.id));
      return { fila, comentarios, perfis, motivos: { ...MOTIVOS_DENUNCIA, ...MOTIVOS_PERFIL } };
    },
    manter: (postId) =>
      responder(`manter:${postId}`, () => {
        fila = fila.filter((d) => d.post.id !== postId);
      }),
    async removidos() {
      const posts = removidosDeExemplo.map(({ post: p, em, semPontos }) => ({
        id: p.id,
        titulo: p.titulo,
        url: `https://${p.url}`,
        autor: PESSOAS[p.autor],
        removidoEm: em,
        removidoPor: { nome: EU.nome, usuario: EU.usuario },
        pontos: semPontos ? null : pontosDo(p),
      }));
      return { posts, proximo: null };
    },
    devolver: (postId) =>
      responder(`devolver:${postId}`, () => {
        const [{ post, semPontos }] = removidosDeExemplo.splice(removidosDeExemplo.findIndex((r) => r.post.id === postId), 1);
        POSTS.push(post);
        return { devolvido: true, pontos: semPontos ? null : pontosDo(post) };
      }),
    manterComentario: (id) =>
      responder(`manter:${id}`, () => {
        comentarios = comentarios.filter((d) => d.comentario.id !== id);
      }),
    manterPerfil: (id) => responder(`manter:${id}`, () => tirarPerfil(id)),
    limparPerfil: (id) =>
      responder(`limpar:${id}`, () => {
        tirarPerfil(id);
        Object.assign(PESSOAS[id], { nome: NOME_NEUTRO, iniciais: iniciaisDe(NOME_NEUTRO), bio: '', foto: null, fotoGrande: null });
      }),
    removerFoto: (id) =>
      responder(`foto:${id}`, () => {
        tirarPerfil(id);
        Object.assign(PESSOAS[id], { foto: null, fotoGrande: null });
      }),
  };
}

export const acoesAdmin = API ? doServidor : deExemplo();
// "6 de dez., 12:27"
export const dataHora = (ms) => new Date(ms).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
// Modo api: só quem está em ADMIN_EMAILS (o servidor confere em todo pedido). Modo exemplo: as telas abrem pelo endereço.
export const podeAdministrar = () => !API || !!EU.admin;

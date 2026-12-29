// Telas de administrador (resgates, denúncias, prêmios), denunciar e remover post.
// Primeiro no modo api, com o fetch simulado no formato do backend (backend/src/rotas); no fim, no modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: true };
const post = (id, titulo, autor) => ({ id, url: `https://dev.to/x/${id}`, titulo, descricao: '', rede: 'devto', criadoEm: AGORA - 36e5, editadoEm: null, autor, curtidas: 0, comentarios: 0, curtiu: false, comentou: false });
const BRUNO = { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' };
const POST_7 = post(7, 'Testes que não quebram', BRUNO);
const POST_8 = post(8, 'Filas no Node', { id: 1, nome: 'Ana Dev', usuario: 'anadev' });
const resgate = (id, nome, status = 'pendente') => ({ id, premio: { id: 1, nome, tipo: 'brinde' }, custo: 100, status, post: null, destaqueAte: null, criadoEm: AGORA - id * 1000, atualizadoEm: null, usuario: { ...BRUNO, email: 'bruno@exemplo.com' } });
const CAMISETA = { id: 3, nome: 'Camiseta', descricao: 'Do P ao GG.', custo: 120, estoque: 10, tipo: 'brinde', diasDestaque: null, ativo: true };
const MOTIVOS = { spam: 'Spam ou propaganda', outro: 'Outro motivo' };
const FILA = [{ post: { id: 7, titulo: POST_7.titulo, url: POST_7.url, rede: 'devto', criadoEm: AGORA, autor: BRUNO }, total: 2, motivos: { spam: 2 }, ultima: AGORA, denuncias: [{ id: 1, motivo: 'spam', detalhe: 'Só propaganda.', criadoEm: AGORA, quem: { nome: 'Carla', usuario: 'carla' } }, { id: 2, motivo: 'spam', detalhe: '', criadoEm: AGORA, quem: { nome: 'Davi', usuario: 'davi' } }] }];

let rotas;
let chamadas;
const pedidos = (inicio) => chamadas.filter((c) => c.chave.startsWith(inicio));

function preparar(eu = EU_API) {
  const vazio = [200, { pessoas: [] }];
  rotas = {
    'GET /api/auth/eu': [200, eu],
    'GET /api/regras': [200, {}],
    'GET /api/posts?limite=50': [200, { posts: [POST_8, POST_7], proximo: null }],
    'GET /api/posts/7': [200, { post: POST_7, comentarios: [] }],
    'GET /api/posts/7?comentarios=0': [200, { post: POST_7 }],
    'GET /api/posts/8': [200, { post: POST_8, comentarios: [] }],
    'GET /api/posts/8?comentarios=0': [200, { post: POST_8 }],
    'GET /api/rankings?periodo=semana&tipo=engajador': vazio,
    'GET /api/rankings?periodo=semana&tipo=criador': vazio,
    'GET /api/rankings?periodo=geral&tipo=total': vazio,
    'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, semana: 9, hoje: { engajador: 0, criador: 0 }, extrato: [], resgates: [] }],
    'GET /api/premios': [200, { premios: [] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 9 }, posicoes: { semana: {} }, numeros: { posts: 1 }, posts: [] }],
    'GET /api/denuncias/motivos': [200, { motivos: MOTIVOS }],
    'GET /api/admin/resgates?status=pendente&limite=20': [200, { resgates: [resgate(9, 'Camiseta'), resgate(8, 'Adesivos')], proximo: 8, pendentes: 3 }],
    'GET /api/admin/resgates?status=pendente&limite=20&antes=8': [200, { resgates: [resgate(5, 'Mentoria')], proximo: null, pendentes: 3 }],
    'GET /api/admin/resgates?status=pendente&limite=1': [200, { resgates: [], proximo: null, pendentes: 3 }],
    'GET /api/admin/premios': [200, { premios: [CAMISETA] }],
    'GET /api/admin/denuncias': [200, { fila: FILA, motivos: MOTIVOS }],
  };
}

async function abrir(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}
const clicar = (nome, dentro = screen) => fireEvent.click(dentro.getByRole('button', { name: nome }));
const modal = () => within(screen.getByRole('dialog'));

beforeEach(() => {
  preparar();
  chamadas = [];
  vi.stubGlobal('fetch', vi.fn((url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
    const [status, corpo] = rotas[chave] || [404, { erro: `sem rota simulada: ${chave}` }];
    return Promise.resolve(new Response(corpo === undefined ? null : JSON.stringify(corpo), { status }));
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

describe('Quem vê o Admin (modo api)', () => {
  it('quem administra vê o Admin no menu da conta; quem não administra, não', async () => {
    const menu = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Menu da conta' }, ESPERA));
      return screen.findByRole('dialog', { name: 'Menu da conta' }, ESPERA);
    };
    await abrir('/u/anadev');
    expect(within(await menu()).getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin/resgates');
    cleanup();
    preparar({ ...EU_API, admin: false });
    await abrir('/u/anadev');
    expect(within(await menu()).getByRole('link', { name: 'Sair' })).toBeTruthy();
    expect(document.querySelector('a[href^="/admin"]')).toBeNull();
  });

  it.each(['resgates', 'denuncias', 'premios', 'regras'])('/admin/%s fica fechada para quem não administra, sem pedir nada às rotas de admin', async (secao) => {
    preparar({ ...EU_API, admin: false });
    await abrir(`/admin/${secao}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Esta página é só de quem administra' }, ESPERA)).toBeTruthy();
    expect(document.querySelector('.topo .selo')).toBeNull();
    expect(chamadas.filter((c) => c.chave.includes('/api/admin'))).toEqual([]);
  });
});

describe('Atender resgates (modo api)', () => {
  it('mostra o total por atender e o e-mail, e "Ver mais" busca a página seguinte', async () => {
    const { container } = await abrir('/admin/resgates');
    expect(await screen.findByText('bruno@exemplo.com', { selector: 'li:first-child a' }, ESPERA)).toBeTruthy();
    expect(container.querySelector('.equacao__termo').textContent).toBe('3resgates por atender');
    clicar('Ver mais resgates');
    expect(await screen.findByText('Mentoria', {}, ESPERA)).toBeTruthy();
    expect(container.querySelectorAll('.lista-admin li')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Ver mais resgates' })).toBeNull();
  });

  it('entregue pede confirmação, manda o status e tira o pedido da fila e do total', async () => {
    rotas['PUT /api/admin/resgates/9'] = [200, resgate(9, 'Camiseta', 'entregue')];
    const { container } = await abrir('/admin/resgates');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como entregue: Camiseta, de Bruno QA' }, ESPERA));
    expect(pedidos('PUT')).toEqual([]);
    clicar('Marcar como entregue', modal());
    expect(await screen.findByText('Camiseta entregue')).toBeTruthy();
    expect(pedidos('PUT')).toEqual([{ chave: 'PUT /api/admin/resgates/9', corpo: { status: 'entregue' } }]);
    expect(container.querySelector('.equacao__termo b').textContent).toBe('2');
    expect(container.querySelectorAll('.lista-admin li')).toHaveLength(1);
  });

  it('se outra pessoa já atendeu (409), avisa e recarrega a lista', async () => {
    rotas['PUT /api/admin/resgates/9'] = [409, { erro: 'Este resgate já está entregue.' }];
    await abrir('/admin/resgates');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar o resgate de Camiseta, de Bruno QA' }, ESPERA));
    clicar('Cancelar resgate', modal());
    expect(await screen.findByText('Este resgate já está entregue.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(pedidos('GET /api/admin/resgates?status=pendente&limite=20')).toHaveLength(2));
  });

  it('o servidor falhou: confere que nada mudou, a confirmação continua aberta e dá para tentar de novo', async () => {
    rotas['PUT /api/admin/resgates/9'] = [500, { erro: 'Algo deu errado.' }];
    rotas['GET /api/admin/resgates?status=entregue&limite=1&antes=10'] = [200, { resgates: [], proximo: null, pendentes: 3 }];
    await abrir('/admin/resgates');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como entregue: Camiseta, de Bruno QA' }, ESPERA));
    clicar('Marcar como entregue', modal());
    expect(await modal().findByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    expect(modal().getByRole('alert').textContent).toBe('O servidor teve um problema, mas conferimos: o pedido ainda não mudou. Pode tentar de novo.');
  });

  it('o servidor falhou e nem a conferência respondeu: o motivo continua o mesmo depois de Conferir', async () => {
    const conferencia = 'GET /api/admin/resgates?status=entregue&limite=1&antes=10';
    rotas['PUT /api/admin/resgates/9'] = [503, { erro: 'O servidor está sem conexão com o banco.' }];
    rotas[conferencia] = [500, { erro: 'Algo deu errado.' }];
    await abrir('/admin/resgates');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como entregue: Camiseta, de Bruno QA' }, ESPERA));
    clicar('Marcar como entregue', modal());
    expect((await modal().findByRole('alert')).textContent).toBe('O servidor não está respondendo e não sabemos se o pedido mudou. Confira antes de repetir.');
    rotas[conferencia] = [200, { resgates: [], proximo: null, pendentes: 3 }];
    clicar('Conferir', modal());
    expect(await modal().findByText('O servidor não está respondendo, mas conferimos: o pedido ainda não mudou. Pode tentar de novo.')).toBeTruthy();
    expect(pedidos('PUT')).toHaveLength(1);
  });
});

describe('Número de pendentes na aba Resgates (modo api)', () => {
  const contagem = 'GET /api/admin/resgates?status=pendente&limite=1';
  const aba = (nome) => screen.findByRole('link', { name: nome }, ESPERA);

  it.each([
    ['deu certo', [200, { ok: true }], 'Nenhuma denúncia para conferir'],
    ['outra pessoa já tratou', [404, { erro: 'Este post não tem denúncias abertas.' }], 'Este post não tem denúncias abertas.'],
  ])('depois de uma ação em Denúncias (%s), o número é buscado de novo', async (_, resposta, texto) => {
    rotas['POST /api/admin/denuncias/7/manter'] = resposta;
    await abrir('/admin/denuncias');
    expect(await aba('Resgates (3)')).toBeTruthy();
    rotas[contagem] = [200, { resgates: [], proximo: null, pendentes: 4 }];
    fireEvent.click(await screen.findByRole('button', { name: /^Manter post/ }, ESPERA));
    clicar('Manter post', modal());
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(await aba('Resgates (4)')).toBeTruthy();
  });

  it('depois de salvar um prêmio, também; se zerou, o número some', async () => {
    rotas['PUT /api/admin/premios/3'] = [200, { ...CAMISETA, nome: 'Camiseta preta' }];
    await abrir('/admin/premios');
    expect(await aba('Resgates (3)')).toBeTruthy();
    rotas[contagem] = [200, { resgates: [], proximo: null, pendentes: 0 }];
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Camiseta' }, ESPERA));
    fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: 'Camiseta preta' } });
    fireEvent.submit(document.querySelector('[role="dialog"] form'));
    expect(await aba('Resgates')).toBeTruthy();
  });
});

describe('Prêmios (modo api)', () => {
  const editar = async () => {
    await abrir('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Camiseta' }, ESPERA));
  };

  it('ao editar manda só o que mudou: o estoque da tela não volta para o servidor', async () => {
    rotas['PUT /api/admin/premios/3'] = [200, { ...CAMISETA, custo: 150, estoque: 7 }];
    await editar();
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '150' } });
    clicar('Salvar mudanças');
    expect(await screen.findByText('Camiseta atualizado')).toBeTruthy();
    expect(pedidos('PUT')).toEqual([{ chave: 'PUT /api/admin/premios/3', corpo: { custo: 150 } }]);
    expect(screen.getByText(/7 em estoque/)).toBeTruthy(); // o número que veio do servidor
  });

  it('estoque mexido vai (vazio = sem limite) e tirar do catálogo manda ativo: false', async () => {
    rotas['PUT /api/admin/premios/3'] = [200, { ...CAMISETA, estoque: null, ativo: false }];
    await editar();
    fireEvent.change(screen.getByLabelText('Estoque'), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Mostrar no catálogo'));
    clicar('Salvar mudanças');
    expect(await screen.findByText('Fora do catálogo')).toBeTruthy();
    expect(pedidos('PUT')[0].corpo).toEqual({ estoque: null, ativo: false });
  });

  it('salvar sem mudar nada só fecha, sem pedido', async () => {
    await editar();
    clicar('Salvar mudanças');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pedidos('PUT')).toEqual([]);
  });

  const formNovo = async (campos) => {
    await abrir('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar prêmio' }, ESPERA));
    for (const [rotulo, value] of Object.entries(campos)) fireEvent.change(screen.getByLabelText(rotulo === 'Nome' ? /^Nome/ : rotulo), { target: { value } });
  };

  it('"1.000" é mil, no custo e no estoque; o que não é número inteiro pede correção em vez de virar outro valor', async () => {
    rotas['POST /api/admin/premios'] = [201, { ...CAMISETA, id: 4, nome: 'Mochila', custo: 1000, estoque: 2000 }];
    await formNovo({ Nome: 'Mochila' });
    const erroDe = (rotulo) => screen.getByLabelText(rotulo).closest('.campo').textContent;
    for (const errado of ['1.5', '1.00', '10.00', '1,000', '1.0000', '1e3', '-5']) {
      fireEvent.change(screen.getByLabelText('Custo'), { target: { value: errado } });
      fireEvent.change(screen.getByLabelText('Estoque'), { target: { value: errado } });
      clicar('Criar prêmio', modal());
      expect(erroDe('Custo'), errado).toContain('Use um número inteiro de 1 a 1.000.000.');
      expect(erroDe('Estoque'), errado).toContain('Use um número inteiro de 0 a 1.000.000');
    }
    expect(pedidos('POST')).toEqual([]);
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '1.000' } });
    fireEvent.change(screen.getByLabelText('Estoque'), { target: { value: '2.000' } });
    clicar('Criar prêmio', modal());
    expect(await screen.findByText('Mochila criado')).toBeTruthy();
    expect(pedidos('POST')[0].corpo).toMatchObject({ custo: 1000, estoque: 2000 });
  });

  // A resposta se perde: o pedido chega (ou não) ao servidor e a tela só vê a conexão cair.
  const perder = (inicio, aoChegar = () => {}) => {
    const normal = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((url, init = {}) => {
      const chave = `${init.method || 'GET'} ${url}`;
      if (!chave.startsWith(inicio)) return normal(url, init);
      chamadas.push({ chave, corpo: init.body && JSON.parse(init.body) });
      aoChegar(JSON.parse(init.body));
      return Promise.reject(new TypeError('Failed to fetch'));
    }));
  };

  it('criar com a resposta perdida: se o servidor criou, a tela acha o prêmio e não cria outro', async () => {
    await formNovo({ Nome: 'Mochila', Custo: '300' });
    perder('POST /api/admin/premios', (corpo) => (rotas['GET /api/admin/premios'] = [200, { premios: [CAMISETA, { ...corpo, id: 4 }] }]));
    clicar('Criar prêmio', modal());
    expect(await screen.findByText('Mochila criado')).toBeTruthy();
    expect(pedidos('POST')).toHaveLength(1);
  });

  it('criar com a conexão caída: a tela só diz que não salvou depois de conferir', async () => {
    await formNovo({ Nome: 'Mochila', Custo: '300' });
    perder('POST /api/admin/premios');
    clicar('Criar prêmio', modal());
    expect(await modal().findByText(/conferimos: o prêmio ainda não foi salvo/)).toBeTruthy();
    cleanup();
    await formNovo({ Nome: 'Mochila', Custo: '300' });
    perder('', () => {});
    clicar('Criar prêmio', modal());
    expect(await modal().findByText(/não sabemos se o prêmio foi salvo.*se ele já foi criado, não se repete/)).toBeTruthy();
  });

  it('o servidor falhou ao criar: a janela diz que foi ele, com as palavras das outras telas', async () => {
    await formNovo({ Nome: 'Mochila', Custo: '300' });
    rotas['POST /api/admin/premios'] = [500, { erro: 'Algo deu errado.' }];
    clicar('Criar prêmio', modal());
    expect((await modal().findByRole('alert')).textContent).toBe('O servidor teve um problema, mas conferimos: o prêmio ainda não foi salvo. O que você escreveu continua aqui; pode tentar de novo.');
  });

  it('editar com a resposta perdida: a tela confere e mostra o que ficou salvo', async () => {
    await editar();
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '150' } });
    perder('PUT /api/admin/premios/3', (corpo) => (rotas['GET /api/admin/premios'] = [200, { premios: [{ ...CAMISETA, ...corpo }] }]));
    clicar('Salvar mudanças');
    expect(await screen.findByText('Camiseta atualizado')).toBeTruthy();
    expect(screen.getByText(/150/)).toBeTruthy();
  });

  it('criar confere os campos antes de enviar e mostra o erro do servidor no campo certo', async () => {
    rotas['POST /api/admin/premios'] = [400, { erro: 'O nome já existe.', campo: 'nome' }];
    await abrir('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar prêmio' }, ESPERA));
    clicar('Post em destaque', modal());
    clicar('Criar prêmio', modal());
    expect(modal().getAllByRole('alert')).toHaveLength(3); // nome, custo e dias
    expect(pedidos('POST')).toEqual([]);
    fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: ' Post no topo ' } });
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Tempo no topo do feed'), { target: { value: '3' } });
    clicar('Criar prêmio', modal());
    expect((await modal().findByText('O nome já existe.')).closest('.campo').textContent).toMatch(/^Nome/);
    expect(pedidos('POST')[0].corpo).toEqual({ nome: 'Post no topo', descricao: '', custo: 25, estoque: null, tipo: 'destaque', diasDestaque: 3, ativo: true });
  });
});

describe('Denúncias (modo api)', () => {
  it('manter fecha as denúncias; o post sai da fila', async () => {
    rotas['POST /api/admin/denuncias/7/manter'] = [200, { mantido: true }];
    await abrir('/admin/denuncias');
    expect(await screen.findByText('Só propaganda.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Spam ou propaganda (2)')).toBeTruthy();
    clicar(/^Manter post/);
    clicar('Manter post', modal());
    expect(await screen.findByText('Nenhuma denúncia para conferir')).toBeTruthy();
    expect(pedidos('POST')).toHaveLength(1);
  });

  it('remover avisa que o autor perde os pontos e apaga pelo DELETE do post', async () => {
    rotas['DELETE /api/posts/7'] = [200, { removido: true, motivo: 'moderacao' }];
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: /^Remover post/ }, ESPERA));
    expect(modal().getByText(/Bruno QA perde os pontos/)).toBeTruthy();
    clicar('Remover post', modal());
    expect(await screen.findByText('Nenhuma denúncia para conferir')).toBeTruthy();
    expect(pedidos('DELETE')).toHaveLength(1);
  });

  it('se outra pessoa já tratou (404), avisa e recarrega a fila', async () => {
    rotas['POST /api/admin/denuncias/7/manter'] = [404, { erro: 'Este post não tem denúncias abertas.' }];
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: /^Manter post/ }, ESPERA));
    clicar('Manter post', modal());
    expect(await screen.findByText('Este post não tem denúncias abertas.')).toBeTruthy();
    await waitFor(() => expect(pedidos('GET /api/admin/denuncias')).toHaveLength(2));
  });
});

describe('Denúncias de comentários (modo api)', () => {
  const DE_COMENTARIO = { comentario: { id: 7, texto: 'Compre seguidores no meu perfil.', criadoEm: AGORA, pontuou: true, autor: BRUNO }, post: { id: 8, titulo: POST_8.titulo }, total: 3, motivos: { spam: 3 }, ultima: AGORA, denuncias: [1, 2, 3].map((id) => ({ id, motivo: 'spam', detalhe: '', criadoEm: AGORA, quem: { nome: `Pessoa ${id}`, usuario: `pessoa${id}` } })) };
  beforeEach(() => {
    rotas['GET /api/admin/denuncias'] = [200, { fila: FILA, comentarios: [DE_COMENTARIO], motivos: MOTIVOS }];
  });

  it('posts e comentários numa fila só; manter o comentário não tira o post de mesmo número', async () => {
    rotas['POST /api/admin/denuncias/comentarios/7/manter'] = [200, { mantido: true }];
    const { container } = await abrir('/admin/denuncias');
    expect(await screen.findByText('“Compre seguidores no meu perfil.”', {}, ESPERA)).toBeTruthy();
    expect(container.querySelector('.equacao__termo').textContent).toBe('2itens para conferir');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Comentário de Bruno QA', POST_7.titulo]);
    clicar('Manter comentário de Bruno QA');
    clicar('Manter comentário', modal());
    expect(await screen.findByText('Comentário mantido')).toBeTruthy();
    expect(pedidos('POST')).toHaveLength(1);
    expect(screen.queryByText('“Compre seguidores no meu perfil.”')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: POST_7.titulo })).toBeTruthy();
    expect(container.querySelector('.equacao__termo').textContent).toBe('1item para conferir');
  });

  it('no próprio post e no próprio comentário não dá para decidir: a tela diz que é com outra pessoa', async () => {
    const eu = { id: 1, nome: 'Ana Dev', usuario: 'anadev' };
    const meuPost = { ...FILA[0], post: { ...FILA[0].post, autor: eu } };
    rotas['GET /api/admin/denuncias'] = [200, { fila: [meuPost], comentarios: [{ ...DE_COMENTARIO, comentario: { ...DE_COMENTARIO.comentario, autor: eu } }], motivos: MOTIVOS }];
    await abrir('/admin/denuncias');
    await screen.findByText('“Compre seguidores no meu perfil.”', {}, ESPERA);
    expect(screen.getAllByText('É sobre você, então quem denunciou não aparece. Outra pessoa que administra precisa decidir.')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^(Manter|Remover) / })).toBeNull();
    // com uma só pessoa administrando, a tela diz como resolver
    expect(screen.getByText('Se só você administra, ela fica nesta lista até você remover o post: abra o post no Feed e toque em Remover post.')).toBeTruthy();
    expect(screen.getByText('Se só você administra, ela fica nesta lista até você apagar o comentário: abra o post no Feed e toque em Apagar no seu comentário.')).toBeTruthy();
  });

  it('remover diz quem perde e quem mantém os pontos, e apaga pelo DELETE do comentário', async () => {
    rotas['DELETE /api/posts/8/comentarios/7'] = [200, { apagado: true, motivo: 'moderacao', post: POST_8 }];
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: 'Remover comentário de Bruno QA' }, ESPERA));
    expect(modal().getByText(/Bruno QA perde os pontos que ganhou com ele; quem postou mantém os seus/)).toBeTruthy();
    clicar('Remover comentário', modal());
    expect(await screen.findByText('Comentário removido')).toBeTruthy();
    expect(pedidos('DELETE')).toHaveLength(1);
    expect(screen.queryByText('“Compre seguidores no meu perfil.”')).toBeNull();
  });
});

describe('Remover comentário que não rendeu pontos (modo api)', () => {
  it('a confirmação não fala de pontos', async () => {
    const item = { comentario: { id: 9, texto: 'Oi!', criadoEm: AGORA, pontuou: false, autor: BRUNO }, post: { id: 8, titulo: POST_8.titulo }, total: 1, motivos: { spam: 1 }, ultima: AGORA, denuncias: [{ id: 1, motivo: 'spam', detalhe: '', criadoEm: AGORA, quem: { nome: 'Carla', usuario: 'carla' } }] };
    rotas['GET /api/admin/denuncias'] = [200, { fila: [], comentarios: [item], motivos: MOTIVOS }];
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: 'Remover comentário de Bruno QA' }, ESPERA));
    expect(modal().getByText('Ele sai do post para todo mundo e não tem volta.')).toBeTruthy();
  });
});

describe('Posts removidos (modo api)', () => {
  const removido = (id, titulo, pontos) => ({ id, titulo, url: `https://dev.to/x/${id}`, rede: 'devto', autor: BRUNO, removidoEm: AGORA - id * 1000, removidoPor: { nome: 'Ana Dev', usuario: 'anadev' }, pontos });
  const abrirAba = async () => {
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: 'Posts removidos' }, ESPERA));
  };
  const devolver = async (titulo) => fireEvent.click(await screen.findByRole('button', { name: `Devolver ao feed: ${titulo}` }, ESPERA));
  beforeEach(() => {
    rotas['GET /api/admin/posts-removidos?limite=20'] = [200, { posts: [removido(21, 'Git para quem começa', 5), removido(22, 'Post antigo', null)], proximo: '900-22' }];
    rotas['GET /api/admin/posts-removidos?limite=20&antes=900-22'] = [200, { posts: [removido(23, 'Post sem curtida', 0)], proximo: null }];
  });

  it('confirma antes, diz o que acontece com os pontos, tira da lista e busca a fila de novo', async () => {
    rotas['POST /api/admin/posts/21/devolver'] = [200, { devolvido: true, pontos: 4 }];
    await abrirAba();
    await devolver('Git para quem começa');
    expect(modal().getByText(/Os 5 pontos que Bruno QA perdeu voltam, até o limite do dia/)).toBeTruthy();
    expect(pedidos('POST')).toEqual([]);
    const filas = pedidos('GET /api/admin/denuncias').length;
    rotas['GET /api/admin/resgates?status=pendente&limite=1'] = [200, { resgates: [], proximo: null, pendentes: 4 }];
    clicar('Devolver ao feed', modal());
    expect(await screen.findByText('Post de volta ao feed, com 4 pts para Bruno QA')).toBeTruthy(); // o número do servidor
    expect(await screen.findByRole('link', { name: 'Resgates (4)' })).toBeTruthy(); // como nas outras ações do Admin
    expect(screen.queryByText('Git para quem começa')).toBeNull();
    expect(screen.getByText('Post antigo')).toBeTruthy();
    await waitFor(() => expect(document.activeElement.textContent).toMatch(/^Post antigo/)); // o foco segue na lista
    await waitFor(() => expect(pedidos('GET /api/admin/denuncias')).toHaveLength(filas + 1));
  });

  it('no post de quem está vendo não há Devolver: a tela diz que é com outra pessoa', async () => {
    const meu = { ...removido(24, 'Meu post', 5), autor: { id: 1, nome: 'Ana Dev', usuario: 'anadev' } };
    rotas['GET /api/admin/posts-removidos?limite=20'] = [200, { posts: [meu, removido(21, 'Git para quem começa', 5)], proximo: null }];
    await abrirAba();
    expect(await screen.findByRole('button', { name: 'Devolver ao feed: Git para quem começa' }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Devolver ao feed: Meu post' })).toBeNull();
    expect(screen.getAllByText('O post é seu: outra pessoa que administra precisa decidir.')).toHaveLength(1);
  });

  it('avisa quando os pontos não voltam ou não existiam, e traz a página seguinte', async () => {
    await abrirAba();
    await devolver('Post antigo');
    expect(modal().getByText(/os que Bruno QA perdeu não voltam/)).toBeTruthy();
    clicar('Voltar', modal());
    clicar('Ver mais posts');
    await devolver('Post sem curtida');
    expect(modal().getByText(/Ele não tinha rendido pontos para Bruno QA/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver mais posts' })).toBeNull();
  });

  it('se o post já voltou (409), avisa e recarrega a lista', async () => {
    rotas['POST /api/admin/posts/21/devolver'] = [409, { erro: 'Este post já está no ar.' }];
    await abrirAba();
    await devolver('Git para quem começa');
    clicar('Devolver ao feed', modal());
    expect(await screen.findByText('Este post já está no ar.')).toBeTruthy();
    await waitFor(() => expect(pedidos('GET /api/admin/posts-removidos')).toHaveLength(2));
    await waitFor(() => expect(document.activeElement.textContent).toBe('Posts removidos'));
  });

  it('devolver o último da lista leva o foco para o de cima; o único, para a aba', async () => {
    rotas['GET /api/admin/posts-removidos?limite=20'] = [200, { posts: [removido(21, 'Primeiro', 5), removido(22, 'Segundo', 5)], proximo: null }];
    rotas['POST /api/admin/posts/21/devolver'] = [200, { devolvido: true, pontos: 5 }];
    rotas['POST /api/admin/posts/22/devolver'] = [200, { devolvido: true, pontos: 5 }];
    await abrirAba();
    await devolver('Segundo');
    clicar('Devolver ao feed', modal());
    await waitFor(() => expect(document.activeElement.textContent).toMatch(/^Primeiro/));
    await devolver('Primeiro');
    clicar('Devolver ao feed', modal());
    expect(await screen.findByText('Nenhum post removido')).toBeTruthy();
    await waitFor(() => expect(document.activeElement.textContent).toBe('Posts removidos'));
  });
});

describe('Denunciar e remover no post (modo api)', () => {
  it('denunciar exige o motivo, e o detalhe em "outro"; depois o botão vira Denunciado', async () => {
    preparar({ ...EU_API, admin: false });
    rotas['POST /api/posts/7/denuncias'] = [201, { ok: true }];
    await abrir('/p/7');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    expect(screen.queryByRole('button', { name: 'Remover post' })).toBeNull();
    fireEvent.click(await modal().findByRole('button', { name: 'Enviar denúncia' }));
    expect(modal().getByText('Escolha o motivo da denúncia.')).toBeTruthy();
    fireEvent.click(modal().getByLabelText('Outro motivo'));
    clicar('Enviar denúncia', modal());
    expect(modal().getByText('Conte em poucas palavras qual é o problema.')).toBeTruthy();
    expect(pedidos('POST')).toEqual([]);
    fireEvent.change(modal().getByRole('textbox'), { target: { value: 'É cópia de outro.' } });
    clicar('Enviar denúncia', modal());
    expect((await screen.findByRole('button', { name: 'Denunciado' })).getAttribute('aria-disabled')).toBe('true');
    expect(pedidos('POST')).toEqual([{ chave: 'POST /api/posts/7/denuncias', corpo: { motivo: 'outro', detalhe: 'É cópia de outro.' } }]);
  });

  it('quem já denunciou (409) lê a mensagem do servidor e só pode fechar', async () => {
    rotas['POST /api/posts/7/denuncias'] = [409, { erro: 'Você já denunciou este post. A moderação vai analisar.' }];
    await abrir('/p/7');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    fireEvent.click(await modal().findByLabelText('Spam ou propaganda'));
    clicar('Enviar denúncia', modal());
    expect(await modal().findByText(/Você já denunciou este post/)).toBeTruthy();
    expect(modal().queryByRole('button', { name: 'Enviar denúncia' })).toBeNull();
    fireEvent.click(modal().getByText('Fechar'));
    expect(screen.getByRole('button', { name: 'Denunciado' })).toBeTruthy();
  });

  it('no próprio post não há Denunciar; remover leva ao feed, sem o post', async () => {
    rotas['DELETE /api/posts/8'] = [200, { removido: true, motivo: 'autor' }];
    preparar({ ...EU_API, admin: false });
    rotas['DELETE /api/posts/8'] = [200, { removido: true, motivo: 'autor' }];
    await abrir('/p/8');
    fireEvent.click(await screen.findByRole('button', { name: 'Remover post' }, ESPERA));
    expect(screen.queryByRole('button', { name: 'Denunciar' })).toBeNull();
    expect(modal().getByText(/continuam seus/)).toBeTruthy();
    rotas['GET /api/posts?limite=50'] = [200, { posts: [POST_7], proximo: null }];
    clicar('Remover post', modal());
    expect(await screen.findByText('Post removido')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: 'Feed' }, ESPERA)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Filas no Node')).toBeNull());
  });
});

describe('Aplicar as regras com a resposta perdida (modo api)', () => {
  it('não afirma que nada mudou: diz que repetir é seguro, e tentar de novo aplica', async () => {
    const regra = (chave, valor, min, max) => ({ chave, valor, min, max });
    const { REGRAS, FAIXAS_REGRAS } = await import('../dados.js');
    const detalhe = (curtir) => [200, { regras: Object.entries(FAIXAS_REGRAS).map(([k, f]) => regra(k, k === 'pontos.curtir' ? curtir : REGRAS[k.split('.')[0]][k.split('.')[1]], ...f)) }];
    rotas['GET /api/admin/regras'] = detalhe(1);
    await abrir('/admin/regras');
    fireEvent.change(await screen.findByLabelText('Curtir um post', {}, ESPERA), { target: { value: '2' } });
    clicar('Revisar e aplicar');
    const responder = fetch.getMockImplementation();
    fetch.mockImplementation((url, init) => (init?.method === 'PUT' ? Promise.reject(new TypeError('Failed to fetch')) : responder(url, init)));
    clicar('Aplicar regras', modal());
    expect((await modal().findByRole('alert', {}, ESPERA)).textContent).toBe('A conexão falhou antes da resposta. Tente de novo: se já tiver sido feito, nada se repete.');
    fetch.mockImplementation(responder);
    rotas['PUT /api/admin/regras'] = [500, { erro: 'Algo deu errado.' }];
    clicar('Aplicar regras', modal());
    expect(await modal().findByText('O servidor teve um problema. Tente de novo: se já tiver sido feito, nada se repete.', {}, ESPERA)).toBeTruthy();
    rotas['PUT /api/admin/regras'] = detalhe(2);
    clicar('Aplicar regras', modal());
    expect(await screen.findByText('Regras aplicadas · 1 mudança', {}, ESPERA)).toBeTruthy();
    expect(pedidos('PUT')).toEqual(Array(2).fill({ chave: 'PUT /api/admin/regras', corpo: { 'pontos.curtir': 2 } }));
  });
});

describe('Modo exemplo', () => {
  async function exemplo(rota) {
    window.history.replaceState(null, '', rota);
    vi.resetModules();
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    return render(
      <MemoryRouter initialEntries={[rota]}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
  }

  it('/admin leva aos resgates, com páginas; atender baixa o total', async () => {
    const { container } = await exemplo('/admin');
    expect(await screen.findByRole('button', { name: 'Ver mais resgates' }, ESPERA)).toBeTruthy();
    expect(container.querySelector('.equacao__termo b').textContent).toBe('7');
    fireEvent.click(screen.getAllByRole('button', { name: /^Marcar como entregue/ })[0]);
    clicar('Marcar como entregue', modal());
    await waitFor(() => expect(container.querySelector('.equacao__termo b').textContent).toBe('6'));
    expect(chamadas).toEqual([]);
  });

  it('post removido pela fila aparece em Posts removidos e volta ao feed', async () => {
    await exemplo('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: 'Remover post: SQL que não mente: dashboards honestos' }, ESPERA));
    clicar('Remover post', modal());
    expect(await screen.findByText('Post removido')).toBeTruthy();
    const { POSTS } = await import('../dados.js');
    expect(POSTS.some((p) => p.id === 'sql-dashboards')).toBe(false);
    clicar('Posts removidos');
    fireEvent.click(await screen.findByRole('button', { name: 'Devolver ao feed: SQL que não mente: dashboards honestos' }, ESPERA));
    clicar('Devolver ao feed', modal());
    expect(await screen.findByText(/^Post de volta ao feed/)).toBeTruthy();
    expect(POSTS.filter((p) => p.id === 'sql-dashboards')).toHaveLength(1);
  });

  it('prêmio criado aparece na lista do admin e no catálogo', async () => {
    await exemplo('/admin/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar prêmio' }, ESPERA));
    fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: 'Boné' } });
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '400' } });
    clicar('Criar prêmio', modal());
    expect(await screen.findByText('Boné criado')).toBeTruthy();
    expect((await import('../dados.js')).PREMIOS.some((p) => p.nome === 'Boné' && p.pts === 400)).toBe(true);
  });

  it('Esc no Denunciar aberto sobre a gaveta fecha só o de cima, e digitar não tira o foco do campo', async () => {
    await exemplo('/feed/p/build-monorepo');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    const campo = await screen.findByLabelText(/^Detalhe/);
    campo.focus();
    fireEvent.change(campo, { target: { value: 'abc' } });
    expect(document.activeElement).toBe(campo);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

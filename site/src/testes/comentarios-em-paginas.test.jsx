// Comentários do post em páginas: a primeira vem com a tela e "Ver mais comentários" pede a seguinte com o cursor recebido.
// Modo api com um servidor simulado no formato de GET /api/posts/:id/comentarios (backend/src/rotas/posts.js) e modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 4000 };
const AGORA = Date.now();
const ANA = { id: 1, nome: 'Ana Dev', usuario: 'anadev' };
const BRUNO = { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' };
const VER_MAIS = { name: 'Ver mais comentários' };
const NOVO = 'Rodei no projeto daqui e resolveu.';

const baloes = () => [...document.querySelectorAll('.comentario[data-id]')].map((li) => li.dataset.id);
const contador = () => screen.getByRole('heading', { name: /^Comentários ·/ }).textContent;
const escrever = (texto) => {
  fireEvent.change(screen.getByRole('textbox', { name: /comentar no post/i }), { target: { value: texto } });
  fireEvent.click(screen.getByRole('button', { name: /^comentar$/i }));
};
const doisPaineis = () => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
};
afterEach(() => {
  cleanup();
  delete window.matchMedia;
  window.history.replaceState(null, '', '/');
});

describe('Modo api', () => {
  let banco; // comentários do post 7, do mais novo para o mais antigo
  let dono; // quem postou o post 7
  let pedidos; // "MÉTODO /caminho" de cada chamada
  let antesDeResponder; // um teste segura ou derruba uma resposta: recebe a chave e devolve uma promessa ou [status, corpo]

  const post = () => ({ id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: AGORA - 72e5, editadoEm: null, autor: dono, curtidas: 4, comentarios: banco.length, curtiu: false });
  const comentario = (id) => ({ id, texto: `Comentário número ${id}`, criadoEm: AGORA - 6e4, autor: BRUNO });
  const semear = (n) => (banco = Array.from({ length: n }, (_, i) => comentario(100 + n - i)));

  function resposta(chave, corpo) {
    if (chave === 'GET /api/auth/eu') return [200, { ...ANA, email: 'ana@exemplo.com', bio: '', criadoEm: AGORA, admin: false }];
    if (chave === 'GET /api/carteira') return [200, { saldo: 0, totalGanho: 0, resgatado: 0, semana: 0, hoje: { engajador: 0, criador: 0, posts: 0 }, extrato: [], proximo: null, resgates: [] }];
    if (chave === 'GET /api/posts?limite=50') return [200, { posts: [post()], proximo: null }];
    if (chave === 'GET /api/posts/7?comentarios=0') return [200, { post: post() }];
    const pagina = chave.match(/^GET \/api\/posts\/7\/comentarios\?limite=(\d+)(?:&antes=(\d+))?$/);
    if (pagina) {
      const [, limite, antes] = pagina.map(Number);
      const resto = antes ? banco.filter((c) => c.id < antes) : banco;
      const comentarios = resto.slice(0, limite);
      return [200, { comentarios, total: banco.length, proximo: resto.length > limite ? comentarios.at(-1).id : null }];
    }
    if (chave === 'POST /api/posts/7/comentarios') {
      const novo = { ...comentario(banco[0] ? banco[0].id + 1 : 1), texto: corpo.texto, criadoEm: Date.now(), autor: ANA };
      banco.unshift(novo);
      return [201, { comentario: novo, pontos: { engajador: 3 } }];
    }
    return [404, { erro: `sem rota simulada: ${chave}` }];
  }

  beforeEach(() => {
    dono = BRUNO;
    pedidos = [];
    antesDeResponder = () => null;
    vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
      const chave = `${init.method || 'GET'} ${url}`;
      pedidos.push(chave);
      const pronta = resposta(chave, init.body && JSON.parse(init.body));
      const [status, corpo] = (await antesDeResponder(chave)) || pronta;
      return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
    }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function abrir(rota) {
    window.history.replaceState(null, '', rota);
    vi.resetModules();
    vi.stubEnv('VITE_FONTE', 'api');
    await (await import('../fonte-api.js')).default();
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={[rota]}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
  }
  const paginas = () => pedidos.filter((p) => p.startsWith('GET /api/posts/7/comentarios'));

  it('página do post: o post vem sem comentários, a primeira página é pedida uma vez e o cursor recebido volta em antes até acabar', async () => {
    semear(45);
    await abrir('/p/7');
    const botao = await screen.findByRole('button', VER_MAIS, ESPERA);
    expect(pedidos).toContain('GET /api/posts/7?comentarios=0');
    expect(pedidos).not.toContain('GET /api/posts/7');
    expect(paginas()).toEqual(['GET /api/posts/7/comentarios?limite=20']);
    expect(baloes()).toHaveLength(20);
    expect(contador()).toBe('Comentários · 45');
    expect(screen.getByText('Os 20 mais recentes')).toBeTruthy();

    fireEvent.click(botao);
    await waitFor(() => expect(baloes()).toHaveLength(40), ESPERA);
    fireEvent.click(screen.getByRole('button', VER_MAIS));
    await waitFor(() => expect(baloes()).toHaveLength(45), ESPERA);
    expect(paginas().slice(1)).toEqual(['GET /api/posts/7/comentarios?limite=20&antes=126', 'GET /api/posts/7/comentarios?limite=20&antes=106']);
    expect(baloes()).toEqual(banco.map((c) => String(c.id)));
    expect(screen.queryByRole('button', VER_MAIS)).toBeNull();
    expect(screen.getByText('Mais recentes primeiro')).toBeTruthy();
  });

  it.each([['painel do Feed', true], ['gaveta', false]])('%s: mostra a primeira página e carrega a seguinte', async (_, larga) => {
    if (larga) doisPaineis();
    semear(21);
    await abrir('/feed/p/7');
    fireEvent.click(await screen.findByRole('button', VER_MAIS, ESPERA));
    await waitFor(() => expect(baloes()).toHaveLength(21), ESPERA);
    expect(paginas()).toHaveLength(2);
    expect(screen.queryByRole('button', VER_MAIS)).toBeNull();
  });

  // O servidor dá 0 a quem comenta no próprio post (backend/test/antigaming.test.js): nem a página, nem a gaveta do Feed prometem pontos.
  it.each([['/p/7', 'Responda quem comentou no seu post.'], ['/feed/p/7', 'Responda quem comentou.']])('no próprio post, %s não promete pontos e chama para responder; comentário curto sai direto', async (rota, frase) => {
    dono = ANA;
    semear(2);
    await abrir(rota);
    const campo = await screen.findByRole('textbox', { name: 'Comentar no seu post' }, ESPERA);
    await waitFor(() => expect(baloes()).toHaveLength(2), ESPERA);
    expect(campo.placeholder).toBe(frase);
    expect(campo.closest('form').textContent).not.toMatch(/pts|\+\d/);
    fireEvent.change(campo, { target: { value: 'Valeu!' } });
    expect(campo.closest('form').textContent).not.toMatch(/pts|\+\d/);
    fireEvent.submit(campo.closest('form'));
    await waitFor(() => expect(pedidos).toContain('POST /api/posts/7/comentarios'), ESPERA);
    expect(screen.queryByText(/não pontua: são precisos/)).toBeNull();
  });

  it('no próprio post sem comentário de outra pessoa, a frase não fala em responder', async () => {
    dono = ANA;
    semear(0);
    await abrir('/p/7');
    const campo = await screen.findByRole('textbox', { name: 'Comentar no seu post' }, ESPERA);
    expect(campo.placeholder).toBe('Conte mais sobre o seu post.');
    expect(screen.getByText('Ninguém comentou ainda.')).toBeTruthy();
  });

  it('no post de outra pessoa a frase e os pontos continuam', async () => {
    semear(1);
    await abrir('/p/7');
    const campo = await screen.findByRole('textbox', { name: 'Comentar no post de Bruno' }, ESPERA);
    expect(campo.placeholder).toMatch(/^Escreva um comentário útil para Bruno/);
    expect(campo.closest('form').textContent).toMatch(/\+3 pts com 20\+ caracteres/);
  });

  it('carregando a primeira página: esqueleto com a forma dos balões e nada de "Seja a primeira pessoa"; sem comentários, o vazio aparece direto', async () => {
    semear(3);
    let soltar;
    antesDeResponder = (chave) => (chave.includes('/comentarios') ? new Promise((ok) => (soltar = () => ok(null))) : null);
    await abrir('/p/7');
    expect(await screen.findByText('Carregando os comentários…', {}, ESPERA)).toBeTruthy();
    expect(document.querySelectorAll('.comentario .esqueleto.avatar')).toHaveLength(3);
    expect(screen.queryByText(/Seja a primeira pessoa a comentar/)).toBeNull();
    await act(async () => soltar());
    await waitFor(() => expect(baloes()).toHaveLength(3), ESPERA);
    expect(screen.queryByText('Carregando os comentários…')).toBeNull();
    cleanup();

    semear(0);
    await abrir('/p/7');
    expect(await screen.findByText('Seja a primeira pessoa a comentar e ganhe 3 pts.', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Carregando os comentários…')).toBeNull();
  });

  it('a primeira página falha: o post continua, o erro fica no lugar da lista e "Tentar de novo" traz os comentários', async () => {
    semear(2);
    let falhou = false;
    antesDeResponder = (chave) => {
      if (falhou || !chave.includes('/comentarios')) return null;
      falhou = true;
      return Promise.reject(new Error('rede'));
    };
    await abrir('/p/7');
    expect(await screen.findByRole('heading', { name: 'Não deu para carregar os comentários' }, ESPERA)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Testes que não quebram' })).toBeTruthy();
    expect(screen.queryByText(/Seja a primeira pessoa a comentar/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(baloes()).toHaveLength(2), ESPERA);
    expect(screen.queryByText('Não deu para carregar os comentários')).toBeNull();
  });

  it('a página seguinte: botão ocupado com o mesmo texto e um pedido só; se falha, a lista fica e o mesmo cursor é pedido de novo', async () => {
    semear(25);
    await abrir('/p/7');
    const botao = await screen.findByRole('button', VER_MAIS, ESPERA);
    let derrubar;
    antesDeResponder = () => new Promise((_, falha) => (derrubar = () => falha(new Error('rede'))));
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(botao.getAttribute('aria-busy')).toBe('true');
    expect(botao.textContent).toBe('Ver mais comentários');
    expect(botao.querySelector('.giro')).toBeTruthy();
    expect(paginas()).toHaveLength(2);
    await act(async () => derrubar());
    expect((await screen.findByRole('alert', {}, ESPERA)).textContent).toMatch(/não deu para carregar mais comentários/i);
    expect(baloes()).toHaveLength(20);
    expect(botao.getAttribute('aria-busy')).toBeNull();
    antesDeResponder = () => null;
    fireEvent.click(botao);
    await waitFor(() => expect(baloes()).toHaveLength(25), ESPERA);
    expect(paginas()[2]).toBe(paginas()[1]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('comentário novo entra no alto sem recarregar, soma no total e não se repete nem falta na página seguinte', async () => {
    semear(25);
    await abrir('/p/7');
    await screen.findByRole('button', VER_MAIS, ESPERA);
    escrever(NOVO);
    await screen.findByText(NOVO, { selector: '.comentario p' }, ESPERA);
    expect(contador()).toBe('Comentários · 26');
    expect(baloes()[0]).toBe('126');
    expect(paginas()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', VER_MAIS));
    await waitFor(() => expect(baloes()).toHaveLength(26), ESPERA);
    expect(baloes()).toEqual(banco.map((c) => String(c.id)));
    expect(contador()).toBe('Comentários · 26');
  });

  it('publicar enquanto a primeira página carrega: o comentário aparece uma vez e o total velho da resposta não volta a contagem', async () => {
    semear(2);
    let soltar;
    antesDeResponder = (chave) => (chave.startsWith('GET /api/posts/7/comentarios') ? new Promise((ok) => (soltar = ok)) : null);
    await abrir('/p/7');
    await screen.findByText('Carregando os comentários…', {}, ESPERA);
    escrever(NOVO);
    await screen.findByText(NOVO, { selector: '.comentario p' }, ESPERA);
    // a lista já traz o comentário publicado, mas o total foi contado antes dele
    await act(async () => soltar([200, { comentarios: banco, total: 2, proximo: null }]));
    await waitFor(() => expect(baloes()).toEqual(['103', '102', '101']), ESPERA);
    expect(contador()).toBe('Comentários · 3');
  });

  it('o total é o do servidor: comentários de outras pessoas desde que o feed carregou entram na conta', async () => {
    semear(3);
    antesDeResponder = (chave) => (chave.includes('/comentarios') ? [200, { comentarios: banco, total: 9, proximo: null }] : null);
    await abrir('/feed');
    fireEvent.click(await screen.findByRole('link', { name: /^Comentar no post de/ }, ESPERA));
    await waitFor(() => expect(contador()).toBe('Comentários · 9'), ESPERA);
  });

  it('teclado: o foco vai para o primeiro comentário que chegou; quem foi escrever enquanto esperava continua no campo', async () => {
    semear(45);
    await abrir('/p/7');
    const botao = await screen.findByRole('button', VER_MAIS, ESPERA);
    botao.focus();
    fireEvent.click(botao);
    await waitFor(() => expect(document.activeElement.dataset.id).toBe('125'), ESPERA);
    botao.focus();
    fireEvent.click(botao);
    const campo = screen.getByRole('textbox', { name: /comentar no post/i });
    campo.focus();
    await waitFor(() => expect(baloes()).toHaveLength(45), ESPERA);
    await new Promise((r) => setTimeout(r, 50));
    expect(document.activeElement).toBe(campo);
  });
});

describe('Modo exemplo', () => {
  async function abrir(rota) {
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={[rota]}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
  }

  it('página do post: 5 por vez até os 12 que o post conta, com o botão ocupado na espera', async () => {
    await abrir('/p/build-monorepo');
    fireEvent.click(await screen.findByRole('button', VER_MAIS, ESPERA));
    expect(baloes()).toHaveLength(5);
    expect(screen.getByRole('button', VER_MAIS).getAttribute('aria-busy')).toBe('true');
    await waitFor(() => expect(baloes()).toHaveLength(10), ESPERA);
    fireEvent.click(screen.getByRole('button', VER_MAIS));
    await waitFor(() => expect(baloes()).toHaveLength(12), ESPERA);
    expect(new Set(baloes()).size).toBe(12);
    expect(contador()).toBe('Comentários · 12');
    expect(screen.queryByRole('button', VER_MAIS)).toBeNull();
  });

  it('?rede=falha: a página seguinte falha uma vez, a lista fica e pedir de novo traz', async () => {
    window.history.replaceState(null, '', '/?rede=falha');
    await abrir('/feed/p/build-monorepo');
    fireEvent.click(await screen.findByRole('button', VER_MAIS, ESPERA));
    expect((await screen.findByText(/não deu para carregar mais comentários/i, {}, ESPERA)).closest('[role="alert"]')).toBeTruthy();
    expect(baloes()).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', VER_MAIS));
    await waitFor(() => expect(baloes()).toHaveLength(10), ESPERA);
  });

  it('?comentarios=erro e ?comentarios=carregando mostram os estados da primeira página', async () => {
    await abrir('/p/build-monorepo?comentarios=erro');
    await screen.findByRole('heading', { name: 'Não deu para carregar os comentários' }, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(baloes()).toHaveLength(5), ESPERA);
    cleanup();
    await abrir('/p/build-monorepo?comentarios=carregando');
    await screen.findByText('Carregando os comentários…', {}, ESPERA);
    expect(document.querySelectorAll('.comentario .esqueleto.avatar')).toHaveLength(5);
  });
});

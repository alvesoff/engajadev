// Telas que mostravam dado errado, no modo api com o fetch simulado: pontos do post e da Atividade que ninguém ganhou, @ com
// outras maiúsculas, a gaveta que reabria ao voltar, o servidor fora do ar (sem resposta, visitante, muitos pedidos) e para
// onde vai quem abre um link sem ter entrado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const BRUNO = { id: 2, nome: 'Bruno QA', usuario: 'brunoqa', bio: '', criadoEm: AGORA - 864e5 * 60 };
const POST_7 = { id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: AGORA - 36e5, editadoEm: null, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' }, curtidas: 1, comentarios: 2, curtiu: false, comentou: false };
const COM_PONTOS = { ...POST_7, pontosGerados: { curtidas: 0, comentarios: 3 } };
const COMENTARIO_DO_BRUNO = { id: 31, texto: 'Obrigado a quem leu!', criadoEm: AGORA - 6e4, autor: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' } };
const placar = (periodo, tipo) => [`GET /api/rankings?periodo=${periodo}&tipo=${tipo}`, [200, { pessoas: [] }]];
const perfil = (usuario, posts = []) => [200, { usuario, pontos: { total: 9 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: posts.length }, posts }];

let rotas;
const respostas = () => ({
  'GET /api/auth/eu': [200, EU_API],
  'GET /api/regras': [200, {}],
  'GET /api/termos': [200, { versao: '1' }],
  'GET /api/posts?limite=50': [200, { posts: [POST_7], proximo: null }],
  'GET /api/posts/destaque': [200, { destaque: null }],
  'GET /api/posts/7?comentarios=0': [200, { post: COM_PONTOS }],
  'GET /api/posts/7/comentarios?limite=20': [200, { comentarios: [COMENTARIO_DO_BRUNO], total: 2, proximo: null }],
  ...Object.fromEntries([placar('semana', 'engajador'), placar('semana', 'criador'), placar('geral', 'engajador'), placar('geral', 'criador')]),
  'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, semana: 9, hoje: { engajador: 2, criador: 1 }, extrato: [], proximo: null, resgates: [] }],
  'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
  'GET /api/premios': [200, { premios: [] }],
  'GET /api/usuarios/anadev': perfil(EU_API),
  'GET /api/usuarios/brunoqa': perfil(BRUNO, [POST_7]),
});
const SEM_SESSAO = [401, { erro: 'Entre na sua conta para continuar.' }];
function responder(url, { method = 'GET', signal } = {}) {
  const r = rotas[`${method} ${url}`];
  if (r === 'cair') return Promise.reject(new TypeError('Failed to fetch'));
  // nunca responde: só acaba quando o site desiste
  if (r === 'mudo') return new Promise((_, falha) => signal.addEventListener('abort', () => falha(new DOMException('Aborted', 'AbortError'))));
  const [status, corpo] = (typeof r === 'function' ? r() : r) || [404, { erro: `sem rota simulada: ${method} ${url}` }];
  return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}

/** Os módulos como numa página nova, no modo api, com o início já feito. */
async function iniciar(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  await (await import('../fonte-api.js')).default();
  return servidor;
}
async function abrir(rota) {
  const servidor = await iniciar(rota);
  const [{ ProvedorEstado }, { default: App }] = [await import('../estado.jsx'), await import('../App.jsx')];
  const roteador = createMemoryRouter([{ path: '*', element: <ProvedorEstado><App /></ProvedorEstado> }], { initialEntries: [window.location.pathname] });
  render(<RouterProvider router={roteador} />);
  return { servidor, roteador, caminho: () => roteador.state.location.pathname };
}
const escrever = (campo, value) => fireEvent.change(campo, { target: { value } });

beforeEach(() => {
  globalThis.localStorage?.clear(); // o Node mais novo esconde o do jsdom
  globalThis.sessionStorage?.clear();
  rotas = respostas();
  vi.stubGlobal('fetch', vi.fn(responder));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Pontos deste post', () => {
  // uma linha só embaixo do post: "3 pts gerados neste post"
  const cartao = async () => (await screen.findAllByText(/neste post$/, {}, ESPERA)).find((e) => e.matches('.pontos-post'));
  const total = (c) => c.querySelector('.pts').textContent;

  it('mostra o que o servidor somou, e não a contagem vezes a regra', async () => {
    await abrir('/p/7');
    const c = await cartao();
    await waitFor(() => expect(total(c)).toBe('3 pts'), ESPERA); // 2 comentários e 1 curtida dariam 7
    expect(c.textContent).toBe('3 pts gerados neste post');
  });

  it('curtir e comentar trazem o número novo', async () => {
    rotas['POST /api/posts/7/curtida'] = [200, { post: { ...POST_7, curtidas: 2, curtiu: true, pontosGerados: { curtidas: 1, comentarios: 3 } }, pontos: { engajador: 1, criador: 1 } }];
    rotas['POST /api/posts/7/comentarios'] = [201, { comentario: { id: 32, texto: 'x', criadoEm: AGORA, autor: EU_API, pontuou: true }, pontos: { engajador: 3, criador: 2 }, pontosGerados: { curtidas: 1, comentarios: 6 } }];
    await abrir('/p/7');
    const c = await cartao();
    await waitFor(() => expect(total(c)).toBe('3 pts'), ESPERA);
    fireEvent.click((await screen.findAllByRole('button', { name: /^Curtir,/ }, ESPERA))[0]);
    await waitFor(() => expect(total(c)).toBe('4 pts'), ESPERA);
    const campo = screen.getByRole('textbox', { name: /coment/i });
    escrever(campo, 'Um comentário caprichado, com bastante detalhe.');
    fireEvent.submit(campo.closest('form'));
    await waitFor(() => expect(total(c)).toBe('7 pts'), ESPERA);
  });

  it('a lista do Feed que chega depois do post troca as curtidas e não apaga os pontos', async () => {
    let soltar;
    const segura = new Promise((ok) => { soltar = ok; });
    rotas['GET /api/posts?limite=50'] = [200, { posts: [{ ...POST_7, curtidas: 5 }], proximo: null }];
    vi.stubGlobal('fetch', vi.fn(async (url, opcoes) => {
      if (url === '/api/posts?limite=50') await segura;
      return responder(url, opcoes);
    }));
    await abrir('/p/7'); // pelo link: o post e a lista saem juntos, e a lista demora mais
    const c = await cartao();
    await waitFor(() => expect(total(c)).toBe('3 pts'), ESPERA);
    soltar();
    await screen.findAllByRole('button', { name: /^Curtir,.* 5 / }, ESPERA);
    expect(total(c)).toBe('3 pts');
    expect(fetch.mock.calls.filter(([url]) => url === '/api/posts/7?comentarios=0')).toHaveLength(1); // sem buscar o post de novo
  });

  it('enquanto o servidor não disse, mostra "—", nunca uma conta inventada', async () => {
    rotas['GET /api/posts/7?comentarios=0'] = [200, { post: POST_7 }]; // API de antes desta versão
    await abrir('/p/7');
    const c = await cartao();
    await screen.findByText('Obrigado a quem leu!', {}, ESPERA);
    expect(total(c)).toBe('— pts');
    expect(c.textContent).toBe('— pts gerados neste post');
  });
});

describe('Gaveta do feed', () => {
  it('fechar e voltar no navegador não abre a gaveta de novo', async () => {
    const { roteador, caminho } = await abrir('/placar');
    await roteador.navigate('/feed');
    fireEvent.click(await screen.findByRole('link', { name: /^Comentar no post de/ }, ESPERA));
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(caminho()).toBe('/feed/p/7');
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(caminho()).toBe('/feed'), ESPERA);
    await roteador.navigate(-1);
    // fechar já foi o voltar: o seguinte leva à tela de antes do Feed
    await waitFor(() => expect(caminho()).toBe('/placar'), ESPERA);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Perfil de outra pessoa', () => {
  it('a Atividade não promete pontos por um comentário que pode não ter rendido', async () => {
    const { roteador } = await abrir('/p/7');
    await screen.findByText('Obrigado a quem leu!', {}, ESPERA); // o autor comentou no próprio post: 0 ponto
    await roteador.navigate('/u/brunoqa');
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    const item = (await screen.findByText('Comentou em “Testes que não quebram”', {}, ESPERA)).closest('li');
    expect(item.textContent).not.toMatch(/\+\d/);
  });

  it.each([['/u/BRUNOQA', 'Bruno QA'], ['/u/AnaDev', 'Ana Dev']])('%s: o @ com outras maiúsculas abre a mesma pessoa', async (rota, nome) => {
    const usuario = rota.slice(3);
    rotas[`GET /api/usuarios/${usuario}`] = rotas[`GET /api/usuarios/${usuario.toLowerCase()}`];
    await abrir(rota);
    expect(await screen.findByRole('heading', { level: 1, name: nome }, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Perfil não encontrado')).toBeNull();
  });
});

describe('Servidor fora do ar', () => {
  it('sem resposta nenhuma, o aviso aparece depois de uma espera só (70 s), e não de duas', async () => {
    rotas = new Proxy({}, { get: () => 'mudo' });
    vi.useFakeTimers();
    let servidor;
    iniciar('/carteira').then((s) => {
      servidor = s;
    });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(70_500);
    expect(servidor?.foraDoAr).toBe(true);
  });

  it('não diz a quem nunca entrou que a sessão dele continua aberta', async () => {
    rotas['GET /api/auth/eu'] = 'cair';
    await abrir('/feed');
    expect(await screen.findByRole('heading', { level: 1, name: 'O servidor está fora do ar' }, ESPERA)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/sua sessão continua aberta/i);
    expect(screen.getByText(/Se você já tinha entrado, isso não encerra a sua sessão/)).toBeTruthy();
  });

  it.each([
    [503, 'O servidor ainda não está pronto', /Esta tela abre sozinha quando ele responder/],
    [502, 'O servidor está fora do ar', /Tente de novo em instantes/],
  ])('resposta %i na abertura: a tela volta sozinha quando o servidor responde, também a quem não tem sessão', async (status, titulo, texto) => {
    vi.stubEnv('VITE_ESCALA_NOVA_TENTATIVA', '0.01');
    let n = 0;
    rotas['GET /api/auth/eu'] = () => (++n < 4 ? [status, { erro: 'O servidor está iniciando.' }] : [401, { erro: 'Entre na sua conta.' }]);
    const { servidor } = await abrir('/feed');
    servidor.recomecar = vi.fn();
    expect(await screen.findByRole('heading', { level: 1, name: titulo }, ESPERA)).toBeTruthy();
    expect(screen.getByText(texto)).toBeTruthy();
    await vi.waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'), ESPERA);
    expect(n).toBe(4);
    await new Promise((ok) => setTimeout(ok, 200));
    expect(servidor.recomecar).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ erro: 'Muitos pedidos a partir desta rede. Espere um pouco e tente de novo.', esperarSegundos: 42 }, /Espere 42 segundos e tente de novo/],
    [{ erro: 'Muitos pedidos.' }, /Espere um minuto e tente de novo/],
  ])('muitos pedidos (429) não é servidor fora do ar: diz para esperar', async (corpo, texto) => {
    rotas['GET /api/auth/eu'] = [429, corpo];
    await abrir('/feed');
    expect(await screen.findByRole('heading', { level: 1, name: 'Muitos pedidos em pouco tempo' }, ESPERA)).toBeTruthy();
    expect(screen.getByText(texto)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/fora do ar/i);
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeTruthy();
  });
});

describe('Termos e Privacidade', () => {
  const marca = async () => {
    await screen.findByRole('heading', { level: 1 }, ESPERA); // antes disso é a casca da abertura
    return screen.getByRole('link', { name: /^EngajaDev/ }).getAttribute('href');
  };

  it.each(['/termos', '/privacidade'])('%s: a marca leva ao feed quem está na conta, e ao Entrar quem não está', async (rota) => {
    await abrir(rota);
    expect(await marca()).toBe('/feed');
    cleanup();
    rotas['GET /api/auth/eu'] = SEM_SESSAO;
    await abrir(rota);
    expect(await marca()).toBe('/entrar');
  });

  it.each([['sem conta', SEM_SESSAO, '/entrar'], ['com conta', [200, EU_API], '/feed']])('aberta numa aba nova, %s: Voltar leva a uma tela que a pessoa pode usar', async (_, sessao, destino) => {
    rotas['GET /api/auth/eu'] = sessao;
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1);
    const { caminho } = await abrir('/termos');
    fireEvent.click(await screen.findByRole('button', { name: 'Voltar' }, ESPERA));
    await waitFor(() => expect(caminho()).toBe(destino), ESPERA);
  });
});

describe('Link aberto por quem não entrou', () => {
  async function entrarVindoDe(rota) {
    rotas['GET /api/auth/eu'] = SEM_SESSAO;
    rotas['POST /api/auth/entrar'] = [200, EU_API];
    const ir = vi.fn();
    const real = window.location;
    vi.stubGlobal('location', new Proxy({}, { get: (_, k) => (k === 'assign' ? ir : real[k]) }));
    await abrir(rota);
    expect(real.pathname).toBe('/entrar');
    escrever(await screen.findByLabelText(/e-mail/i, {}, ESPERA), 'anadev@exemplo.com');
    escrever(screen.getByLabelText(/^senha/i), 'senha-forte-123');
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    await waitFor(() => expect(ir).toHaveBeenCalled(), ESPERA);
    return ir.mock.calls[0][0];
  }
  it.each([['/p/7', '/p/7'], ['/feed/p/7', '/feed/p/7'], ['/u/brunoqa', '/u/brunoqa'], ['/entrar', '/feed']])('%s: depois de entrar, vai para %s', async (rota, destino) => {
    expect(await entrarVindoDe(rota)).toBe(destino);
  });
});

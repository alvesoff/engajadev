// Itens do teste de usuário (relatório de 21/12/2026): cada teste falhava antes da correção.
// Os de modo api usam o fetch simulado (como modo-api.test.jsx): cada um carrega os módulos de novo com VITE_FONTE=api.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const autor = (id, nome, usuario) => ({ id, nome, usuario });
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const POST_7 = { id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: 'Como escrevo testes.', rede: 'devto', criadoEm: AGORA - 2 * 36e5, editadoEm: null, autor: autor(2, 'Bruno QA', 'brunoqa'), curtidas: 4, comentarios: 0, curtiu: false };
const REGRAS_API = {
  pontos: { curtir: 2, comentar: 5, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3, cadastrosPorIpHora: 10, denunciasPorDia: 10 },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};
const ranking = (pessoas) => ({ periodo: 'semana', tipo: 'engajador', inicio: 0, fim: 0, minimo: 1, pessoas });
const carteira = (saldo, resgates = []) => ({ saldo, totalGanho: saldo, resgatado: 0, porPapel: { engajador: saldo, criador: 0 }, semana: saldo, hoje: { engajador: 0, criador: 0 }, extrato: [], proximo: null, resgates });
const PREMIO = { id: 1, nome: 'Adesivos EngajaDev', descricao: 'Um adesivo.', custo: 15, estoque: null, tipo: 'brinde', diasDestaque: null, ativo: true };

let rotas;
function respostasPadrao() {
  return {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/regras': [200, REGRAS_API],
    'GET /api/posts?limite=50': [200, { posts: [POST_7], proximo: null, destaques: [] }],
    'GET /api/posts/7?comentarios=0': [200, { post: POST_7 }],
    'GET /api/posts/7/comentarios?limite=20': [200, { comentarios: [], total: POST_7.comentarios, proximo: null }],
    'GET /api/rankings?periodo=semana&tipo=engajador': [200, ranking([{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 1 }])],
    'GET /api/rankings?periodo=semana&tipo=criador': [200, ranking([])],
    'GET /api/rankings?periodo=geral&tipo=total': [200, ranking([{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 40 }])],
    'GET /api/carteira': [200, carteira(100)],
    'GET /api/premios': [200, { premios: [PREMIO] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 100, semana: 0, porPapel: { engajador: 100, criador: 0 } }, posicoes: { semana: { engajador: null, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }],
  };
}
function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  const r = typeof rotas[chave] === 'function' ? rotas[chave](init) : rotas[chave];
  if (r === 'cair') return Promise.reject(new TypeError('Failed to fetch'));
  const [status, corpo] = r || [404, { erro: `sem rota simulada: ${chave}` }];
  return Promise.resolve(new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}
async function abrirTela(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const fonte = await import('../fonte.js');
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  fonte.servidor.recomecar = vi.fn();
  render(
    <MemoryRouter initialEntries={[window.location.pathname]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  return { ...fonte, dados: await import('../dados.js') };
}

beforeEach(() => {
  rotas = respostasPadrao();
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Item 1 · página do post', () => {
  it('post de quem está no Top geral abre em /p/:id sem número inventado', async () => {
    await abrirTela('/p/7');
    expect(await screen.findByRole('heading', { level: 1, name: 'Testes que não quebram' }, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/undefined|NaN/)).toBeNull();
  });

  it('junto do autor, só a rede e quando: sem contagem de posts nem posição, nem no post da própria pessoa', async () => {
    const POST_8 = { ...POST_7, id: 8, url: 'https://dev.to/anadev/filas', titulo: 'Filas no Node', autor: autor(1, 'Ana Dev', 'anadev') };
    rotas['GET /api/posts/8?comentarios=0'] = [200, { post: POST_8 }];
    rotas['GET /api/posts/8/comentarios?limite=20'] = [200, { comentarios: [], total: 0, proximo: null }];
    rotas['GET /api/rankings?periodo=geral&tipo=total'] = [200, ranking([{ posicao: 1, id: 2, nome: 'Bruno QA', usuario: 'brunoqa', pontos: 40 }, { posicao: 2, id: 1, nome: 'Ana Dev', usuario: 'anadev', pontos: 30 }])];
    for (const rota of ['/p/7', '/p/8']) {
      await abrirTela(rota);
      await screen.findByRole('heading', { level: 1 }, ESPERA);
      // A tela de carregando também tem h1: espera a linha do autor aparecer (a tela do post vem em arquivo próprio).
      const seletor = 'article .capa__onde';
      await waitFor(() => expect(document.querySelector(seletor), rota).toBeTruthy(), ESPERA);
      expect(document.querySelector('article .capa__quem').textContent, rota).not.toMatch(/Top geral|posts/);
      cleanup();
    }
  });

  it('tela que quebra mostra o erro com botão Voltar, não a página em branco', async () => {
    const { default: Fronteira } = await import('../componentes/Fronteira.jsx');
    const Quebrada = () => {
      throw new Error('boom');
    };
    render(
      <MemoryRouter initialEntries={['/feed', '/p/1']} initialIndex={1}>
        <Fronteira>
          <Quebrada />
        </Fronteira>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: /Não deu para abrir esta página/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Voltar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeTruthy();
  });

  it('ao trocar de endereço o erro some e a tela nova abre', async () => {
    const { default: Fronteira } = await import('../componentes/Fronteira.jsx');
    let quebra = true;
    const Tela = () => {
      if (quebra) throw new Error('boom');
      return <h1>Tela boa</h1>;
    };
    const em = (chave) => (
      <MemoryRouter>
        <Fronteira chave={chave}>
          <Tela />
        </Fronteira>
      </MemoryRouter>
    );
    const { rerender } = render(em('/p/1'));
    expect(screen.getByRole('link', { name: 'Voltar' })).toBeTruthy();
    quebra = false;
    rerender(em('/feed'));
    expect(screen.getByRole('heading', { name: 'Tela boa' })).toBeTruthy();
  });
});

describe('Item 3 · resgate sem repetir', () => {
  it('Meus resgates e Últimos resgates mostram o pedido uma vez só', async () => {
    let resgates = [];
    rotas['GET /api/carteira'] = () => [200, carteira(100 - resgates.length * 15, resgates)];
    rotas['POST /api/premios/1/resgatar'] = () => {
      resgates = [{ id: 5, premio: { id: 1, nome: PREMIO.nome }, custo: 15, status: 'pendente', criadoEm: AGORA }];
      return [201, { resgate: resgates[0], saldo: 85 }];
    };
    await abrirTela('/premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Adesivos EngajaDev' }, ESPERA));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar resgate/ }));
    await screen.findByText('Resgate confirmado', {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: /^Fechar|Concluir|Entendi|Ver meus resgates/ }));
    const ultimos = await screen.findByRole('heading', { name: /Últimos resgates/ }, ESPERA);
    const lista = ultimos.closest('section').querySelector('ul');
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Meus resgates' }));
    const meus = screen.getByLabelText('Meus resgates', { selector: 'section' });
    expect(within(meus).getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('Item 4 · servidor fora do ar', () => {
  it('com a API fora do ar, a tela logada avisa e não vai para /entrar', async () => {
    rotas['GET /api/auth/eu'] = 'cair';
    await abrirTela('/feed');
    expect(window.location.pathname).toBe('/feed');
    expect(await screen.findByRole('heading', { level: 1, name: /servidor está fora do ar/i })).toBeTruthy();
    expect(screen.getByText(/isso não encerra a sua sessão/i)).toBeTruthy();
    // a barra de cima só com o nome: sem coração e sem barra de baixo
    expect(document.querySelector('.topo').textContent).toBe('EngajaDev');
    expect(document.querySelectorAll('.topo a, .topo button')).toHaveLength(1);
    expect(document.querySelector('.barra-baixo')).toBeNull();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeTruthy();
  });

  it('erro 502 do servidor também é "fora do ar"; 401 continua levando ao login', async () => {
    rotas['GET /api/auth/eu'] = [502, { erro: 'Bad gateway' }];
    await abrirTela('/carteira');
    expect(window.location.pathname).toBe('/carteira');
    expect(await screen.findByText(/servidor está fora do ar/i)).toBeTruthy();
    cleanup();
    rotas['GET /api/auth/eu'] = [401, { erro: 'Entre na sua conta para continuar.' }];
    await abrirTela('/carteira');
    expect(window.location.pathname).toBe('/entrar');
  });

  it('a raiz / com a API fora do ar mostra a página de quem ainda não tem conta', async () => {
    rotas['GET /api/auth/eu'] = 'cair';
    await abrirTela('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mostre seu post para outros devs' }, ESPERA)).toBeTruthy();
    expect(window.location.pathname).toBe('/');
    expect(screen.queryByText(/servidor está fora do ar/i)).toBeNull();
  });

  it('o login continua abrindo com o servidor fora do ar', async () => {
    rotas['GET /api/auth/eu'] = 'cair';
    await abrirTela('/entrar');
    expect(window.location.pathname).toBe('/entrar');
    expect(screen.queryByText(/servidor está fora do ar/i)).toBeNull();
  });
});

describe('Item 10 · /padrao no modo api', () => {
  it('não fica em branco: explica que o guia usa dados de exemplo e tem botão de voltar', async () => {
    await abrirTela('/padrao');
    expect(await screen.findByRole('heading', { level: 1, name: /guia de design usa dados de exemplo/i }, ESPERA)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Voltar ao feed/ }).length).toBeGreaterThan(0);
  });
});

describe('Item 11 · placar com singular e 4º lugar', () => {
  it('"1 pt" e "4º lugar" quando a lista tem só o 4º', async () => {
    const pessoas = [1, 2, 3, 4].map((n) => ({ posicao: n, id: 10 + n, nome: `Pessoa ${n}`, usuario: `pessoa${n}`, pontos: 5 - n }));
    rotas['GET /api/rankings?periodo=semana&tipo=engajador'] = [200, ranking(pessoas)];
    await abrirTela('/placar');
    const titulo = await screen.findByRole('heading', { name: /4º lugar/ }, ESPERA);
    expect(titulo.textContent).not.toMatch(/Do 4º ao 4º/);
    const lista = titulo.closest('section').querySelector('ol');
    expect(lista.textContent).toMatch(/1\s*pt(?!s)/);
    expect(lista.textContent).not.toMatch(/1\s*pts/);
  });
});

describe('Item 12 · iniciais do avatar sem partir emoji', () => {
  it('iniciais usa grafemas: emoji e letras compostas ficam inteiros', async () => {
    const { iniciaisDe } = await import('../dados.js');
    expect(iniciaisDe('Fábio Çação 日本 😀')).toBe('F日');
    expect(iniciaisDe('😀 Ana')).toBe('A');
    expect(iniciaisDe('👨‍👩‍👧 Família')).toBe('F');
    expect(iniciaisDe('ana')).toBe('A');
    expect(iniciaisDe('  ')).toBe('');
    for (const nome of ['😀', 'Ana 🇧🇷', 'élia Souza']) expect(iniciaisDe(nome)).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|�/);
  });

  it('modo api: nome com emoji no fim vira iniciais sem caractere quebrado', async () => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, nome: 'Fábio Çação 😀' }];
    const { dados } = await abrirTela('/feed');
    expect(dados.EU.iniciais).toBe('FÇ');
    expect(dados.EU.iniciais).not.toMatch(/�/);
  });
});

describe('Item 13 · card sem descrição', () => {
  it('a prévia e o card do post sem descrição não mostram texto de enchimento', async () => {
    const { default: PostPrevia } = await import('../componentes/PostPrevia.jsx');
    const { ProvedorEstado } = await import('../estado.jsx');
    render(
      <MemoryRouter>
        <ProvedorEstado>
          <PostPrevia post={{ id: 'previa', autor: 'eu', plataforma: 'devto', url: 'dev.to/ana/post', quando: 'agora', titulo: 'Meu post', resumo: '' }} />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    expect(screen.getByText('Meu post')).toBeTruthy();
    expect(screen.queryByText(/descrição curta aparece aqui/i)).toBeNull();
  });
});

describe('Prévia do próprio post', () => {
  it('no Cadastro e no Postar, a prévia não promete pontos por curtir ou comentar', async () => {
    const { default: PostPrevia } = await import('../componentes/PostPrevia.jsx');
    const { POSTS } = await import('../dados.js');
    const { ProvedorEstado } = await import('../estado.jsx');
    const { container } = render(
      <MemoryRouter>
        <ProvedorEstado>
          <PostPrevia post={{ id: 'previa', autor: { nome: 'Ana Dev', usuario: 'anadev', iniciais: 'AD', foto: null }, plataforma: 'devto', url: 'dev.to/ana/post', quando: 'agora', titulo: 'Meu post', resumo: 'Uma linha.' }} />
          <PostPrevia post={{ ...POSTS[0], autor: 'eu', titulo: 'Meu post', resumo: 'Uma linha.' }} />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    expect(screen.getAllByText('Meu post').length).toBeGreaterThan(1);
    expect(container.textContent).not.toMatch(/\+\s?\d|\bpts?\b|curtir e comentar/i);
  });
});

describe('Item 14 · comentário curto avisa antes de enviar', () => {
  it('o primeiro envio só avisa; enviar de novo publica sem pontuar; escrever mais zera o aviso', async () => {
    rotas['POST /api/posts/7/comentarios'] = [201, { comentario: { id: 9, texto: 'curto', criadoEm: AGORA, autor: autor(1, 'Ana Dev', 'anadev') }, pontos: { engajador: 0, motivo: 'comentario_curto' } }];
    await abrirTela('/p/7');
    const campo = await screen.findByLabelText(/Comentar no post de Bruno/, {}, ESPERA);
    fireEvent.change(campo, { target: { value: 'curto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
    const aviso = await screen.findByText(/não pontua/);
    expect(aviso.textContent).toMatch(/5 caracteres/);
    expect(fetch.mock.calls.some(([u, i]) => i?.method === 'POST' && u.endsWith('/comentarios'))).toBe(false);
    fireEvent.change(campo, { target: { value: 'curto!' } });
    expect(screen.queryByText(/não pontua/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
    await screen.findByRole('button', { name: 'Publicar sem pontuar' });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar sem pontuar' }));
    await waitFor(() => expect(fetch.mock.calls.some(([u, i]) => i?.method === 'POST' && u.endsWith('/comentarios'))).toBe(true), ESPERA);
  });

  it('na gaveta, com o aviso de comentário curto, o botão não promete os +3 pts', async () => {
    await abrirTela('/feed/p/7');
    const campo = await screen.findByRole('textbox', { name: /Comentar no post de Bruno/ }, ESPERA);
    const botao = () => within(document.querySelector('.comentar-barra')).getByRole('button', { name: /^Comentar|^Publicar sem pontuar/ });
    fireEvent.change(campo, { target: { value: 'curto' } });
    expect(botao().textContent).toMatch(/\+\d/);
    fireEvent.click(botao());
    await screen.findByText(/não pontua/);
    expect(botao().textContent).toMatch(/Publicar sem pontuar/);
    expect(botao().textContent).not.toMatch(/\+\d|vale \d/);
    fireEvent.change(campo, { target: { value: 'curto!' } });
    expect(botao().textContent).toMatch(/\+\d/);
  });

  it('comentário com 20+ caracteres envia direto, sem aviso', async () => {
    rotas['POST /api/posts/7/comentarios'] = [201, { comentario: { id: 9, texto: 'x', criadoEm: AGORA, autor: autor(1, 'Ana Dev', 'anadev') }, pontos: { engajador: 5 } }];
    await abrirTela('/p/7');
    const campo = await screen.findByLabelText(/Comentar no post de Bruno/, {}, ESPERA);
    fireEvent.change(campo, { target: { value: 'Esse texto passa dos vinte caracteres' } });
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
    await waitFor(() => expect(fetch.mock.calls.some(([u, i]) => i?.method === 'POST' && u.endsWith('/comentarios'))).toBe(true), ESPERA);
    expect(screen.queryByText(/não pontua: são precisos/)).toBeNull();
  });
});

describe('Iniciais do avatar com emoji no nome', () => {
  it('palavras sem letra não viram inicial', async () => {
    const { iniciaisDe } = await import('../dados.js');
    expect(iniciaisDe('😀 Silva')).toBe('S');
    expect(iniciaisDe('Ana Dev')).toBe('AD');
  });
});

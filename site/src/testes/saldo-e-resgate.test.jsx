// Saldo, resgate e carteira no modo api, com o fetch simulado: o resgate que perde a resposta, o preço que muda no meio,
// o saldo que muda com o site aberto e o saldo que não carregou.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5 * 30, admin: false };
const CANECA = { id: 1, nome: 'Caneca', descricao: 'De cerâmica.', custo: 4, estoque: 5, tipo: 'brinde', diasDestaque: null, ativo: true };
const REGRAS_API = {
  pontos: { curtir: 1, comentar: 3, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3 },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};

let rotas;
let chamadas;
let banco; // { saldo, resgates }: o que o servidor tem
const carteira = () => [200, { saldo: banco.saldo, totalGanho: 18, resgatado: 0, semana: 9, hoje: { engajador: 2, criador: 1 }, extrato: [], proximo: null, resgates: banco.resgates }];
const semRede = () => {
  throw new TypeError('Failed to fetch');
};
// O servidor cobra. Com a mesma chave, devolve o resgate já feito.
function cobrar(corpo) {
  const feito = banco.resgates.find((r) => r.chave === corpo.chave);
  if (feito) return [200, { resgate: feito, saldo: banco.saldo, repetido: true }];
  const resgate = { id: banco.resgates.length + 1, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'pendente', chave: corpo.chave, criadoEm: Date.now() };
  banco.resgates.unshift(resgate);
  banco.saldo -= 4;
  return [201, { resgate, saldo: banco.saldo }];
}

beforeEach(() => {
  banco = { saldo: 18, resgates: [] };
  chamadas = [];
  rotas = {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/regras': [200, REGRAS_API],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null }],
    'GET /api/carteira': carteira,
    'GET /api/premios': () => [200, { premios: [CANECA] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 18 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }],
  };
  for (const p of ['semana', 'geral']) for (const t of ['engajador', 'criador']) rotas[`GET /api/rankings?periodo=${p}&tipo=${t}`] = [200, { pessoas: [] }];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    const corpo = init.body ? JSON.parse(init.body) : undefined;
    chamadas.push({ chave, corpo });
    const [status, dados] = typeof rotas[chave] === 'function' ? rotas[chave](corpo) : rotas[chave] || [404, { erro: `sem rota: ${chave}` }];
    return new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function abrir(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  vi.stubEnv('VITE_ESCALA_NOVA_TENTATIVA', '1000'); // as telas não tentam sozinhas durante o teste
  await (await import('../fonte-api.js')).default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  return render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
}
const pedidos = (chave) => chamadas.filter((c) => c.chave === chave);
const RESGATAR = 'POST /api/premios/1/resgatar';
const modal = () => within(screen.getByRole('dialog'));
const tocar = (nome) => fireEvent.click(modal().getByRole('button', { name: nome }));
const topo = (nome) => screen.findByRole('link', { name: nome }, ESPERA);
async function abrirCaneca() {
  await abrir('/premios');
  fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA));
}

describe('Do aviso de brinde aos Prêmios', () => {
  it('o aviso abre Prêmios com o saldo devolvido, e um resgate com a resposta perdida se confere sem mexer no sino', async () => {
    const aviso = (id, status) => ({ id, tipo: 'resgate', criadoEm: Date.now() - 6e4, lida: false, quem: null, pessoas: 0, post: null, resgate: { status, premio: 'Caneca' } });
    rotas['GET /api/notificacoes'] = [200, { notificacoes: [aviso(9, 'cancelado'), aviso(8, 'entregue')], proximo: null, naoLidas: 2 }];
    rotas['POST /api/notificacoes/9/lida'] = [200, { naoLidas: 1 }];
    rotas[RESGATAR] = (corpo) => (cobrar(corpo), semRede());
    banco.saldo = 14;
    await abrir('/notificacoes');
    const linha = await screen.findByRole('link', { name: /Seu pedido “Caneca” foi cancelado e os pontos voltaram/ }, ESPERA);
    banco.saldo = 18; // o cancelamento devolveu os pontos com o site aberto
    fireEvent.click(linha);
    fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA));
    expect(await topo(/^Saldo 18 pontos/)).toBeTruthy();
    tocar('Confirmar resgate');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
    expect(await topo(/^Saldo 14 pontos/)).toBeTruthy();
    expect(document.querySelector('.sino__botao').getAttribute('aria-label')).toBe('Notificações: 1 nova');
  });
});

describe('Resgate com a resposta perdida', () => {
  it('o servidor cobrou e a resposta se perdeu: a tela confere sozinha e mostra o resgate, sem cobrar de novo', async () => {
    rotas[RESGATAR] = (corpo) => (cobrar(corpo), semRede());
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
    expect(banco).toMatchObject({ saldo: 14, resgates: [{ id: 1 }] });
    expect(await topo(/^Saldo 14 pontos/)).toBeTruthy();
  });

  it('sem conseguir conferir, diz que não sabe e o botão só confere; quando a rede volta, aparece o resgate feito', async () => {
    rotas[RESGATAR] = (corpo) => (cobrar(corpo), (rotas['GET /api/carteira'] = semRede), semRede());
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect(await modal().findByText(/não sabemos se o resgate foi feito/, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/nenhum ponto saiu/i)).toBeNull();
    expect(modal().queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    tocar('Conferir');
    await waitFor(() => expect(modal().getByRole('button', { name: 'Conferir' })).toBeTruthy());
    rotas['GET /api/carteira'] = carteira;
    // fechar e abrir de novo não vira um pedido novo: confere o anterior
    tocar('Cancelar');
    fireEvent.click(screen.getByRole('button', { name: 'Resgatar Caneca' }));
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
    expect(banco.saldo).toBe(14);
  });

  it('o pedido nem chegou: diz que conferiu, e Tentar de novo vai com a mesma chave', async () => {
    rotas[RESGATAR] = semRede;
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect(await modal().findByText(/conferimos: nenhum ponto saiu do seu saldo/, {}, ESPERA)).toBeTruthy();
    rotas[RESGATAR] = cobrar;
    tocar('Tentar de novo');
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    const [a, b] = pedidos(RESGATAR).map((p) => p.corpo.chave);
    expect(a).toMatch(/^[\w-]{8,100}$/);
    expect(b).toBe(a);
    // outro resgate, depois deste dar certo, é outra tentativa
    fireEvent.click(modal().getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resgatar Caneca' }));
    tocar('Confirmar resgate');
    await waitFor(() => expect(banco.resgates).toHaveLength(2));
    expect(pedidos(RESGATAR)[2].corpo.chave).not.toBe(a);
  });

  it('com a API anterior, que não devolve a chave, reconhece o resgate novo do mesmo prêmio', async () => {
    banco.resgates = [{ id: 40, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'entregue' }];
    rotas[RESGATAR] = () => {
      banco.resgates = [{ id: 41, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'pendente' }, ...banco.resgates];
      banco.saldo = 14;
      return semRede();
    };
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
  });
});

describe('Preço que mudou entre abrir e confirmar', () => {
  const mudarPara = (custo) => {
    rotas[RESGATAR] = (corpo) => (corpo.custo === custo ? cobrar(corpo) : [409, { erro: `O preço mudou: agora são ${custo} pontos. Confira antes de confirmar.`, campo: 'custo', custo }]);
  };
  it('manda o preço visto; recusado, mostra o novo e só cobra depois de a pessoa confirmar de novo', async () => {
    mudarPara(7);
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect(await modal().findByText(/O preço mudou: agora são 7 pontos/, {}, ESPERA)).toBeTruthy();
    expect(modal().getByText('−7 pts')).toBeTruthy();
    expect(modal().getByText('11 pts')).toBeTruthy();
    tocar('Confirmar resgate');
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    expect(pedidos(RESGATAR).map((p) => p.corpo.custo)).toEqual([4, 7]);
  });
  it('se o preço novo não cabe no saldo, diz quanto falta e não deixa confirmar', async () => {
    mudarPara(20);
    await abrirCaneca();
    tocar('Confirmar resgate');
    await modal().findByText(/agora são 20 pontos/, {}, ESPERA);
    expect(modal().getByText('Faltam').nextSibling.textContent).toBe('2 pts');
    expect(modal().getByRole('button', { name: 'Confirmar resgate' }).disabled).toBe(true);
  });
});

describe('Saldo com o site aberto', () => {
  it.each(['/carteira', '/premios'])('abrir %s busca o saldo de agora, também no topo', async (rota) => {
    await abrir('/notificacoes');
    expect(await topo(/^Saldo 18 pontos/)).toBeTruthy();
    banco.saldo = 25;
    const link = [...document.querySelectorAll('a')].find((a) => a.getAttribute('href') === rota);
    fireEvent.click(link);
    expect(await topo(/^Saldo 25 pontos/)).toBeTruthy();
    if (rota === '/carteira') expect(document.querySelector('.bilhete .numero').textContent).toBe('25pts');
  });

  it('voltar para a aba atualiza o saldo e Meus resgates (o Admin cancelou); trocar de aba várias vezes não repete o pedido', async () => {
    banco = { saldo: 14, resgates: [{ id: 1, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'pendente', chave: null }] };
    await abrir('/premios');
    expect(await screen.findByText('Pedido feito', {}, ESPERA)).toBeTruthy();
    banco = { saldo: 18, resgates: [{ ...banco.resgates[0], status: 'cancelado' }] };
    const antes = pedidos('GET /api/carteira').length;
    const voltar = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await voltar(); // acabou de abrir: ainda é o saldo de agora
    expect(pedidos('GET /api/carteira')).toHaveLength(antes);
    const agora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(agora + 10_000);
    for (let i = 0; i < 5; i += 1) await voltar();
    vi.mocked(Date.now).mockRestore();
    expect(await topo(/^Saldo 18 pontos/)).toBeTruthy();
    expect(await screen.findByText('Cancelado', {}, ESPERA)).toBeTruthy();
    expect(pedidos('GET /api/carteira')).toHaveLength(antes + 1);
  });
});

describe('Saldo que não carregou', () => {
  it('a internet falhou ao abrir: nem o topo nem a Carteira mostram 0; quando carrega, os dois se acertam', async () => {
    rotas['GET /api/carteira'] = semRede;
    const { container } = await abrir('/carteira');
    expect(await topo('Saldo ainda não carregado. Abrir carteira')).toBeTruthy();
    expect(await screen.findByText(/Não deu para carregar seu saldo/, {}, ESPERA)).toBeTruthy();
    expect(container.querySelector('.topo .saldo-chip').textContent).not.toMatch(/\d/);
    expect(container.querySelector('.bilhete').textContent).not.toMatch(/\d/);
    expect(screen.queryByText('Limites de hoje')).toBeNull();
    rotas['GET /api/carteira'] = carteira;
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(await topo(/^Saldo 18 pontos/)).toBeTruthy();
    expect(container.querySelector('.bilhete .numero').textContent).toBe('18pts');
    expect(screen.getByText('Limites de hoje')).toBeTruthy();
  });

  it('em outra tela, o saldo aparece quando a internet volta', async () => {
    rotas['GET /api/carteira'] = semRede;
    await abrir('/notificacoes');
    expect(await topo('Saldo ainda não carregado. Abrir carteira')).toBeTruthy();
    rotas['GET /api/carteira'] = carteira;
    fireEvent(window, new Event('online'));
    expect(await topo(/^Saldo 18 pontos/)).toBeTruthy();
  });

  it('quem tem 0 de verdade continua vendo 0', async () => {
    banco.saldo = 0;
    const { container } = await abrir('/carteira');
    expect(await topo(/^Saldo 0 pontos/)).toBeTruthy();
    expect(container.querySelector('.bilhete .numero').textContent).toBe('0pts');
  });
});

describe('Admin: marcar como entregue com a resposta perdida', () => {
  const PEDIDO = { id: 9, premio: { id: 1, nome: 'Caneca', tipo: 'brinde' }, custo: 4, status: 'pendente', criadoEm: Date.now(), usuario: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa', email: 'bruno@exemplo.com' } };
  const ENTREGUES = 'GET /api/admin/resgates?status=entregue&limite=1&antes=10';
  const PUT = 'PUT /api/admin/resgates/9';
  beforeEach(() => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, admin: true }];
    rotas['GET /api/admin/resgates?status=pendente&limite=20'] = [200, { resgates: [PEDIDO], proximo: null, pendentes: 1 }];
    rotas[PUT] = semRede;
  });
  const marcar = async () => {
    await abrir('/admin/resgates');
    fireEvent.click(await screen.findByRole('button', { name: /^Marcar como entregue: Caneca/ }, ESPERA));
    tocar('Marcar como entregue');
  };

  it('o servidor marcou: a tela confere e tira da fila', async () => {
    rotas[ENTREGUES] = [200, { resgates: [{ ...PEDIDO, status: 'entregue' }], proximo: null, pendentes: 0 }];
    await marcar();
    expect(await screen.findByText('Caneca entregue', {}, ESPERA)).toBeTruthy();
    expect(pedidos(PUT)).toHaveLength(1);
  });

  it('nem conferir deu: diz que não sabe e o botão confere; não marcou: diz que conferiu e deixa repetir', async () => {
    rotas[ENTREGUES] = semRede;
    await marcar();
    expect(await modal().findByText(/não sabemos se o pedido mudou/, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/nada mudou/i)).toBeNull();
    rotas[ENTREGUES] = [200, { resgates: [{ ...PEDIDO, id: 3, status: 'entregue' }], proximo: null, pendentes: 1 }]; // outro pedido, mais antigo
    tocar('Conferir');
    expect(await modal().findByText(/conferimos: o pedido ainda não mudou/, {}, ESPERA)).toBeTruthy();
    expect(pedidos(PUT)).toHaveLength(1);
    rotas[PUT] = [200, { ...PEDIDO, status: 'entregue' }];
    tocar('Tentar de novo');
    expect(await screen.findByText('Caneca entregue', {}, ESPERA)).toBeTruthy();
  });
});

describe('Post removido depois de os pontos dele já terem sido trocados', () => {
  const devendo = () => [200, { ...carteira()[1], saldo: 0, aCobrir: 2 }];

  it('a Carteira mostra 0 (nunca negativo), diz por que os próximos pontos não somam e conta certo o que falta', async () => {
    rotas['GET /api/carteira'] = devendo;
    const { container } = await abrir('/carteira');
    await waitFor(() => expect(container.querySelector('.bilhete .numero').textContent).toBe('0pts'), ESPERA);
    const bilhete = container.querySelector('.bilhete').textContent;
    expect(bilhete).toContain('Os próximos 2 pts cobrem o que você já trocou: a moderação removeu um post ou comentário seu, e os pontos dele saíram.');
    await waitFor(() => expect(container.querySelector('.bilhete').textContent).toContain('Faltam 6 pts'), ESPERA); // 4 da caneca + 2
  });

  it('em Prêmios, o que falta é o mesmo que o servidor vai cobrar', async () => {
    rotas['GET /api/carteira'] = devendo;
    await abrir('/premios');
    expect(await screen.findByText('Faltam 6 pts', {}, ESPERA)).toBeTruthy();
  });

  it('sem nada a cobrir, a Carteira não fala disso', async () => {
    const { container } = await abrir('/carteira');
    await waitFor(() => expect(container.querySelector('.bilhete .numero').textContent).toBe('18pts'), ESPERA);
    expect(container.textContent).not.toMatch(/cobrem o que você já trocou/);
  });
});

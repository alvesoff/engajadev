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
let banco; // { saldo, resgates, extrato, removidos }: o que o servidor tem
const carteira = () => [200, { saldo: banco.saldo, totalGanho: 18, resgatado: 0, semana: 9, hoje: { engajador: 2, criador: 1 }, extrato: banco.extrato || [], proximo: null, resgates: banco.resgates, removidos: banco.removidos }];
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
  for (const p of ['semana', 'geral']) for (const t of ['engajador', 'criador', 'total']) rotas[`GET /api/rankings?periodo=${p}&tipo=${t}`] = [200, { pessoas: [] }];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    const corpo = init.body ? JSON.parse(init.body) : undefined;
    chamadas.push({ chave, corpo });
    const [status, dados] = typeof rotas[chave] === 'function' ? await rotas[chave](corpo) : rotas[chave] || [404, { erro: `sem rota: ${chave}` }];
    return new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.sessionStorage.clear();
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
// O saldo que a pessoa vê: em Prêmios, no alto da tela; na Carteira, no número grande.
const saldoEmPremios = (n) => waitFor(() => expect(document.querySelector('.pontos__saldo b').textContent).toBe(String(n)), ESPERA);
const saldoNaCarteira = (n) => waitFor(() => expect(document.querySelector('.pontos__saldo b').textContent).toBe(String(n)), ESPERA);
const barra = (nome) => fireEvent.click(within(document.querySelector('.barra-baixo')).getByText(nome).closest('a'));
async function abrirCaneca() {
  await abrir('/premios');
  fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA));
}

describe('Do aviso de brinde aos Prêmios', () => {
  it('o aviso abre Prêmios com o saldo devolvido, e um resgate com a resposta perdida se confere sem mexer no coração', async () => {
    const aviso = (id, status) => ({ id, tipo: 'resgate', criadoEm: Date.now() - 6e4, lida: false, quem: null, pessoas: 0, post: null, resgate: { status, premio: 'Caneca' } });
    rotas['GET /api/historico'] = [200, { seguidores: [], posts: [], avisos: [aviso(9, 'cancelado'), aviso(8, 'entregue')], naoLidas: 2, ate: 9 }];
    rotas['POST /api/notificacoes/lidas'] = [200, { naoLidas: 1 }];
    rotas[RESGATAR] = (corpo) => (cobrar(corpo), semRede());
    banco.saldo = 14;
    await abrir('/notificacoes');
    const linha = await screen.findByRole('link', { name: /Seu pedido “Caneca” foi cancelado e os pontos voltaram/ }, ESPERA);
    banco.saldo = 18; // o cancelamento devolveu os pontos com o site aberto
    fireEvent.click(linha);
    fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA));
    await saldoEmPremios(18);
    tocar('Confirmar resgate');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
    await saldoEmPremios(14);
    expect(document.querySelector('.coracao__botao').getAttribute('aria-label')).toBe('Histórico: 1 novidade');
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
    await saldoEmPremios(14);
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

  it.each([
    [500, 'O servidor teve um problema'],
    [503, 'O servidor não está respondendo'],
  ])('falha %i no pedido: diz que foi o servidor, com as palavras das outras telas, e que nenhum ponto saiu', async (status, causa) => {
    rotas[RESGATAR] = [status, { erro: 'Algo deu errado.' }];
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect((await modal().findByRole('alert', {}, ESPERA)).textContent).toBe(`${causa}, mas conferimos: nenhum ponto saiu do seu saldo. Pode tentar de novo, você não paga duas vezes.`);
    expect(modal().getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });

  it('o servidor falha e nem a conferência responde: o motivo continua o mesmo depois de Conferir', async () => {
    rotas[RESGATAR] = () => ((rotas['GET /api/carteira'] = semRede), [500, { erro: 'Algo deu errado.' }]);
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect((await modal().findByRole('alert', {}, ESPERA)).textContent).toBe('O servidor teve um problema e não sabemos se o resgate foi feito. Confira antes de pedir de novo.');
    rotas['GET /api/carteira'] = carteira;
    tocar('Conferir');
    expect(await modal().findByText('O servidor teve um problema, mas conferimos: nenhum ponto saiu do seu saldo. Pode tentar de novo, você não paga duas vezes.', {}, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
  });

  it('sem resposta nenhuma, continua dizendo que foi a conexão', async () => {
    rotas[RESGATAR] = semRede;
    await abrirCaneca();
    tocar('Confirmar resgate');
    expect((await modal().findByRole('alert', {}, ESPERA)).textContent).toMatch(/^A conexão falhou, mas conferimos: nenhum ponto saiu/);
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

// A conexão cai, a tela confere (nada ainda) e o pedido chega ao servidor segundos depois, com a pessoa já em outro lugar.
describe('O pedido que chega atrasado não cobra duas vezes', () => {
  const chaves = () => pedidos(RESGATAR).map((p) => p.corpo.chave);
  const abrirDeNovo = async () => fireEvent.click(await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA));
  async function perderPedido() {
    let atrasado;
    rotas[RESGATAR] = (corpo) => ((atrasado = corpo), semRede());
    await abrirCaneca();
    tocar('Confirmar resgate');
    await modal().findByText(/conferimos: nenhum ponto saiu do seu saldo/, {}, ESPERA);
    rotas[RESGATAR] = cobrar;
    return () => cobrar(atrasado);
  }
  const irPara = (rota) => fireEvent.click([...document.querySelectorAll('a')].find((a) => a.getAttribute('href') === rota));
  const sairEVoltar = async () => {
    tocar('Cancelar');
    irPara('/carteira');
    await screen.findByRole('heading', { name: 'Extrato' }, ESPERA);
    irPara('/premios');
  };
  const recarregar = async () => {
    cleanup();
    await abrir('/premios');
  };
  const semArmazenamento = async () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
  };
  afterEach(() => vi.restoreAllMocks());

  it.each([['sair da tela e voltar', sairEVoltar], ['recarregar', recarregar]])('%s: ao abrir o prêmio, a tela acha o resgate feito em vez de cobrar outro', async (_, voltar) => {
    const chegar = await perderPedido();
    chegar();
    await voltar();
    await abrirDeNovo();
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(pedidos(RESGATAR)).toHaveLength(1);
    expect(banco).toMatchObject({ saldo: 14, resgates: [{ id: 1 }] });
  });

  it.each([['sair da tela e voltar', sairEVoltar], ['recarregar', recarregar]])('%s antes de o pedido chegar: confirmar de novo leva a mesma chave', async (_, voltar) => {
    const chegar = await perderPedido();
    await voltar();
    await abrirDeNovo();
    await modal().findByText(/conferimos: nenhum ponto saiu do seu saldo/, {}, ESPERA);
    chegar(); // entre conferir e confirmar
    tocar('Tentar de novo');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(new Set(chaves()).size).toBe(1);
    expect(banco.saldo).toBe(14);
    expect(banco.resgates).toHaveLength(1);
  });

  it('a chave está guardada antes de o pedido sair', async () => {
    let guardado;
    rotas[RESGATAR] = (corpo) => ((guardado = Object.values({ ...window.sessionStorage })), cobrar(corpo));
    await abrirCaneca();
    tocar('Confirmar resgate');
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    expect(guardado.map((v) => JSON.parse(v))).toEqual([{ chave: chaves()[0], incerta: true }]);
    expect(window.sessionStorage).toHaveLength(0); // deu certo: acabou a tentativa
  });

  it('sem armazenamento no navegador, a chave fica na memória e vale ao sair da tela e voltar', async () => {
    await semArmazenamento();
    const chegar = await perderPedido();
    chegar();
    await sairEVoltar();
    await abrirDeNovo();
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(banco.saldo).toBe(14);
  });

  it('20 toques em Confirmar: um pedido e uma cobrança', async () => {
    rotas[RESGATAR] = cobrar;
    await abrirCaneca();
    const botao = modal().getByRole('button', { name: 'Confirmar resgate' });
    for (let i = 0; i < 20; i += 1) fireEvent.click(botao);
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    expect(pedidos(RESGATAR)).toHaveLength(1);
    expect(banco.saldo).toBe(14);
  });

  it('20 tentativas sem resposta, todas gravadas atrasadas: a mesma chave e uma cobrança', async () => {
    const atrasados = [];
    rotas[RESGATAR] = (corpo) => (atrasados.push(corpo), semRede());
    await abrirCaneca();
    tocar('Confirmar resgate');
    for (let i = 1; i < 20; i += 1) fireEvent.click(await modal().findByRole('button', { name: 'Tentar de novo' }, ESPERA));
    await modal().findByRole('button', { name: 'Tentar de novo' }, ESPERA);
    atrasados.forEach(cobrar);
    expect(new Set(atrasados.map((c) => c.chave)).size).toBe(1);
    expect(atrasados).toHaveLength(20);
    expect(banco.saldo).toBe(14);
  });

  it('querer mesmo dois do mesmo prêmio: depois do primeiro confirmado, o segundo é outro pedido', async () => {
    const chegar = await perderPedido();
    chegar();
    await recarregar();
    await abrirDeNovo();
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    tocar('Continuar');
    await abrirDeNovo();
    tocar('Confirmar resgate');
    await waitFor(() => expect(banco.resgates).toHaveLength(2), ESPERA);
    expect(new Set(chaves()).size).toBe(2);
    await saldoEmPremios(10);
  });

  it('saiu da conta e entrou de novo antes de o pedido chegar: ao abrir o prêmio, avisa que ele já foi pedido', async () => {
    const chegar = await perderPedido();
    window.sessionStorage.clear(); // sair da conta apaga a tentativa
    await recarregar();
    await screen.findByRole('button', { name: 'Resgatar Caneca' }, ESPERA);
    chegar();
    await abrirDeNovo();
    expect(await modal().findByText(/Você já pediu este prêmio \(agora\)\. Confirmar faz outro pedido e tira mais 4 pts do seu saldo\./, {}, ESPERA)).toBeTruthy();
    expect(banco.resgates).toHaveLength(1);
    // quem quer mesmo dois continua podendo
    tocar('Confirmar resgate');
    await waitFor(() => expect(banco.resgates).toHaveLength(2), ESPERA);
  });

  it.each([['de dois dias atrás', { criadoEm: Date.now() - 2 * 864e5 }], ['cancelado', { status: 'cancelado' }], ['de outro prêmio', { premio: { id: 2, nome: 'Adesivo' } }]])('pedido %s não vira aviso', async (_, mudou) => {
    banco.resgates.push({ id: 9, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'pendente', criadoEm: Date.now() - 6e4, ...mudou });
    await abrirCaneca();
    await waitFor(() => expect(pedidos('GET /api/carteira').length).toBeGreaterThan(1), ESPERA);
    expect(modal().getByText(/não muda sua posição/)).toBeTruthy();
    expect(modal().queryByText(/Você já pediu/)).toBeNull();
  });

  it.each([['conferindo', true], ['repetindo o pedido', false]])('a equipe cancelou antes (%s): diz que foi cancelado e que os pontos voltaram, não que está confirmado', async (_, aoAbrir) => {
    const chegar = await perderPedido();
    const cancelar = () => {
      chegar();
      banco.resgates[0].status = 'cancelado';
      banco.saldo = 18;
    };
    if (aoAbrir) {
      cancelar();
      await recarregar();
      await abrirDeNovo();
    } else {
      cancelar();
      tocar('Tentar de novo');
    }
    const aviso = within(await screen.findByRole('dialog', { name: 'Resgate cancelado' }, ESPERA));
    expect(aviso.getByText(/a equipe cancelou\. Os pontos voltaram para o seu saldo/)).toBeTruthy();
    expect(document.querySelector('.premios-janela dl').textContent).toBe('Saldo agora18 pts');
    expect(screen.queryByText(/confirmado/)).toBeNull();
    // pedir outra vez é outro pedido
    tocar('Continuar');
    await abrirDeNovo();
    tocar('Confirmar resgate');
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(chaves().at(-1)).not.toBe(chaves()[0]);
  });

  it('dois aparelhos: o outro gastou o saldo; a recusa traz o saldo de verdade para a tela e encerra a tentativa', async () => {
    rotas[RESGATAR] = () => [400, { erro: 'Faltam 2 pontos para este prêmio.', faltam: 2 }];
    await abrirCaneca();
    banco.saldo = 2; // resgatado no celular, com esta tela aberta
    tocar('Confirmar resgate');
    expect(await modal().findByText('Faltam 2 pontos para este prêmio.', {}, ESPERA)).toBeTruthy();
    await saldoEmPremios(2);
    expect(modal().getByText('Seu saldo').nextSibling.textContent).toBe('2 pts');
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('sessão vencida ou excesso de pedidos na repetição não apagam a tentativa sem resposta', async () => {
    const chegar = await perderPedido();
    rotas[RESGATAR] = [429, { erro: 'Muitos pedidos. Espere um pouco.' }];
    tocar('Tentar de novo');
    await modal().findByText('Muitos pedidos. Espere um pouco.', {}, ESPERA);
    chegar();
    rotas[RESGATAR] = cobrar;
    await recarregar();
    await abrirDeNovo();
    expect(await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA)).toBeTruthy();
    expect(banco.saldo).toBe(14);
  });

  it('outra pessoa na mesma aba não herda a chave, e sair da conta não deixa nada guardado', async () => {
    await perderPedido();
    const [chave] = chaves();
    cleanup();
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, id: 2, usuario: 'biadev' }];
    rotas['GET /api/usuarios/biadev'] = rotas['GET /api/usuarios/anadev'];
    await abrir('/premios');
    await abrirDeNovo();
    expect(modal().queryByText(/conferimos/)).toBeNull();
    tocar('Confirmar resgate');
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    expect(chaves()[1]).not.toBe(chave);
    expect(window.sessionStorage).toHaveLength(1); // a da primeira pessoa
    rotas['POST /api/auth/sair'] = [200, {}];
    const { servidor } = await import('../fonte.js');
    servidor.recomecar = vi.fn();
    await servidor.sair();
    expect(servidor.recomecar).toHaveBeenCalledWith('/entrar');
    expect(window.sessionStorage).toHaveLength(0);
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
    expect(document.querySelector('.premios-janela dl').textContent).toBe('Seu saldo18 ptsCusto−7 ptsDepois do resgate11 pts');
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
  it.each([['Carteira', saldoNaCarteira], ['Prêmios', saldoEmPremios]])('abrir %s busca o saldo de agora', async (nome, saldo) => {
    await abrir('/notificacoes');
    if (nome === 'Prêmios') {
      barra('Carteira'); // no celular, Prêmios abre pela Carteira
      await saldoNaCarteira(18);
    }
    banco.saldo = 25; // mudou no servidor com o site aberto
    if (nome === 'Carteira') barra('Carteira');
    else fireEvent.click(screen.getByRole('link', { name: 'Ver prêmios' }));
    await saldo(25);
  });

  it('voltar para a aba atualiza o saldo e Meus resgates (o Admin cancelou); trocar de aba várias vezes não repete o pedido', async () => {
    banco = { saldo: 14, resgates: [{ id: 1, premio: { id: 1, nome: 'Caneca' }, custo: 4, status: 'pendente', chave: null }] };
    await abrir('/premios');
    await screen.findByRole('heading', { name: 'Caneca' }, ESPERA);
    banco = { saldo: 18, resgates: [{ ...banco.resgates[0], status: 'cancelado' }] };
    const antes = pedidos('GET /api/carteira').length;
    const voltar = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await voltar(); // acabou de abrir: ainda é o saldo de agora
    expect(pedidos('GET /api/carteira')).toHaveLength(antes);
    const agora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(agora + 10_000);
    for (let i = 0; i < 5; i += 1) await voltar();
    vi.mocked(Date.now).mockRestore();
    await saldoEmPremios(18);
    expect(pedidos('GET /api/carteira')).toHaveLength(antes + 1);
    fireEvent.click(screen.getByRole('tab', { name: 'Meus resgates' }));
    expect(screen.getByText('Cancelado')).toBeTruthy(); // já estava atualizado, antes de a aba buscar de novo
  });
});

describe('Saldo que não carregou', () => {
  it('a internet falhou ao abrir: a Carteira não mostra 0; quando carrega, o número aparece', async () => {
    rotas['GET /api/carteira'] = semRede;
    const { container } = await abrir('/carteira');
    expect(await screen.findByText(/Não deu para carregar seu saldo/, {}, ESPERA)).toBeTruthy();
    expect(container.querySelector('.pontos__saldo').textContent).not.toMatch(/\d/);
    // os tetos são da regra: aparecem mesmo sem o saldo, sem dizer quanto já foi ganho
    const limites = screen.getByRole('region', { name: 'Limites de hoje' });
    expect(limites.textContent).toMatch(/até 40 pts/);
    expect(limites.textContent).toMatch(/até 80 pts/);
    expect(limites.textContent).toMatch(/até 40 pts por dia.*até 80 pts por dia/);
    expect(limites.querySelector('.pontos__pts')).toBeNull();
    expect(within(limites).queryByRole('progressbar')).toBeNull();
    rotas['GET /api/carteira'] = carteira;
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    await saldoNaCarteira(18);
    expect(screen.getByText('Limites de hoje')).toBeTruthy();
  });

  it('catálogo ainda sem prêmio: a ação principal da Carteira é ganhar pontos, e Ver prêmios fica secundário', async () => {
    rotas['GET /api/premios'] = [200, { premios: [] }];
    banco.extrato = [{ id: 1, tipo: 'curtir', papel: 'engajador', pontos: 1, criadoEm: Date.now(), post: { id: 3, titulo: 'Um post' } }];
    await abrir('/carteira');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Ganhar pontos no feed' }).className).toContain('btn--primario'), ESPERA);
    expect(screen.getByRole('link', { name: 'Ver prêmios' }).className).toContain('btn--texto');
  });

  it('enquanto o catálogo não chega, os botões da Carteira ficam escondidos: o principal não troca debaixo do dedo', async () => {
    let chegar;
    const catalogo = rotas['GET /api/premios'];
    banco.extrato = [{ id: 1, tipo: 'curtir', papel: 'engajador', pontos: 1, criadoEm: Date.now(), post: { id: 3, titulo: 'Um post' } }];
    rotas['GET /api/premios'] = () => new Promise((ok) => { chegar = () => ok(typeof catalogo === 'function' ? catalogo() : catalogo); });
    await abrir('/feed');
    barra('Carteira');
    await waitFor(() => expect(document.querySelector('.carteira .pontos__acoes')).toBeTruthy(), ESPERA);
    expect(document.querySelector('.pontos__acoes').classList.contains('carteira__espera')).toBe(true);
    await waitFor(() => expect(chegar).toBeTruthy(), ESPERA);
    await act(async () => chegar());
    await waitFor(() => expect(document.querySelector('.carteira__espera')).toBeNull(), ESPERA);
    expect(screen.getByRole('link', { name: 'Ver prêmios' }).className).toContain('btn--primario');
    expect(screen.queryByRole('link', { name: 'Ganhar pontos no feed' })).toBeNull();
  });

  it('em outra tela, o saldo é buscado de novo quando a internet volta', async () => {
    rotas['GET /api/carteira'] = semRede;
    await abrir('/notificacoes');
    const antes = pedidos('GET /api/carteira').length;
    rotas['GET /api/carteira'] = carteira;
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(pedidos('GET /api/carteira').length).toBeGreaterThan(antes), ESPERA);
    barra('Carteira');
    await saldoNaCarteira(18);
  });

  it('quem tem 0 de verdade continua vendo 0', async () => {
    banco.saldo = 0;
    await abrir('/carteira');
    await saldoNaCarteira(0);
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

const ANTES = Date.now() - 60_000;
const lancamento = (id, pontos, criadoEm = ANTES) => ({ id, tipo: 'curtir', papel: 'engajador', pontos, criadoEm, post: { id: 7, titulo: 'Filas no Node' } });
const pedido = (id, status, extra) => ({ id, premio: { id: 1, nome: 'Caneca' }, custo: 4, status, criadoEm: ANTES + 1000, atualizadoEm: ANTES + 2000, ...extra });

describe('Extrato e Meus resgates', () => {
  const pontos = () => [...document.querySelectorAll('.carteira__dia li .pontos__pts b')].map((e) => Number(e.textContent.replace('−', '-')));
  const totalDoDia = () => document.querySelector('.carteira__dia > div .pontos__pts').textContent;

  it('o extrato mostra os resgates: a soma é o saldo, e o cancelado sai e volta', async () => {
    banco = { saldo: 6, extrato: [lancamento(1, 10)], resgates: [pedido(2, 'pendente'), pedido(1, 'cancelado')] };
    await abrir('/carteira');
    expect(await screen.findByText('Resgate de Caneca cancelado', {}, ESPERA)).toBeTruthy();
    expect(screen.getAllByText('Resgatou Caneca')).toHaveLength(2);
    expect(pontos().reduce((s, n) => s + n, 0)).toBe(6);
    expect(totalDoDia()).toBe('+6 pts');
    fireEvent.click(screen.getByRole('button', { name: 'Resgates' }));
    expect(pontos().sort()).toEqual([-4, -4, 4]);
    expect(totalDoDia()).toBe('−4 pts');
    expect(screen.queryByText(/lançamentos mais recentes/)).toBeNull();
  });

  it('com o extrato cortado, diz isso e deixa de fora o resgate mais antigo que a lista', async () => {
    banco = { saldo: 6, extrato: Array.from({ length: 30 }, (_, i) => lancamento(60 - i, 1, ANTES - i)), resgates: [pedido(1, 'entregue', { nome: 'x', criadoEm: ANTES - 864e5 * 9 })] };
    await abrir('/carteira');
    expect(await screen.findByText(/Os mais antigos também contam no seu saldo/, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Resgatou Caneca')).toBeNull();
  });

  it('Meus resgates tem data, e o cancelado não aparece como desconto', async () => {
    const quando = new Date(2026, 11, 20, 9, 5).getTime();
    banco.resgates = [pedido(2, 'pendente', { criadoEm: quando }), pedido(1, 'cancelado', { criadoEm: quando })];
    await abrir('/premios');
    fireEvent.click(await screen.findByRole('tab', { name: 'Meus resgates' }, ESPERA));
    const itens = within(screen.getByRole('tabpanel', { name: 'Meus resgates' })).getAllByRole('listitem');
    expect(itens[0].textContent).toMatch(/Pedido em 20 de dez\..*−4 pts/);
    expect(itens[1].textContent).toMatch(/Os pontos voltaram para o seu saldo\.Cancelado4 pts/);
    expect(itens[1].textContent).not.toContain('−');
  });
});

describe('Post removido pela moderação', () => {
  it('a Carteira diz que os pontos do post removido saíram; o Perfil não conta isso como atividade', async () => {
    banco.removidos = [{ id: 5, titulo: 'Meu post', removidoEm: ANTES }];
    banco.extrato = [lancamento(1, 2)];
    await abrir('/carteira');
    const item = (await screen.findByText('Seu post “Meu post” foi removido pela moderação', {}, ESPERA)).closest('li');
    expect(item.textContent).toContain('Os pontos que ele rendeu saíram do saldo');
    expect(item.querySelector('.pontos__pts')).toBeNull();
    cleanup();
    await abrir('/u/anadev');
    fireEvent.click(await screen.findByRole('tab', { name: 'Atividade' }, ESPERA));
    expect(await screen.findByText('Curtiu “Filas no Node”', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/removido pela moderação/)).toBeNull();
  });
});

describe('Prêmio que acabou', () => {
  const acabou = [409, { erro: 'Este prêmio acabou. Escolha outro.' }];
  it('depois do aviso, o catálogo mostra Esgotado e não oferece repetir', async () => {
    rotas[RESGATAR] = acabou;
    await abrirCaneca();
    rotas['GET /api/premios'] = [200, { premios: [{ ...CANECA, estoque: 0 }] }];
    tocar('Confirmar resgate');
    expect(await modal().findByText('Este prêmio acabou. Escolha outro.', {}, ESPERA)).toBeTruthy();
    expect(modal().queryByRole('button', { name: /Tentar de novo|Confirmar/ })).toBeNull();
    tocar('Voltar ao catálogo');
    expect(screen.getByText('Esgotado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resgatar Caneca' })).toBeNull();
  });

  it('quem leva o último vê Esgotado logo depois', async () => {
    rotas[RESGATAR] = (corpo) => ((rotas['GET /api/premios'] = [200, { premios: [{ ...CANECA, estoque: 0 }] }]), cobrar(corpo));
    await abrirCaneca();
    tocar('Confirmar resgate');
    await screen.findByRole('dialog', { name: 'Resgate confirmado' }, ESPERA);
    fireEvent.click(modal().getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Esgotado')).toBeTruthy();
  });

  it('catálogo vazio: a tela explica que os prêmios não foram publicados e que os pontos ficam guardados', async () => {
    rotas['GET /api/premios'] = [200, { premios: [] }];
    await abrir('/premios');
    expect(await screen.findByRole('heading', { name: 'Os prêmios ainda não foram publicados' }, ESPERA)).toBeTruthy();
    expect(screen.getByText(/pontos ficam guardados no saldo/)).toBeTruthy();
  });
});

describe('Virada do dia com o site aberto', () => {
  it('depois da meia-noite de Brasília, os limites de hoje zeram com um pedido só', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: Date.UTC(2026, 11, 24, 2, 58) }); // 23:58
    let hoje = { engajador: 40, criador: 1 };
    rotas['GET /api/carteira'] = () => [200, { ...carteira()[1], hoje }];
    await abrir('/carteira');
    const engajando = () => screen.getByRole('progressbar', { name: 'Curtindo e comentando' }).closest('li').querySelector('.pontos__pts b').textContent;
    await waitFor(() => expect(engajando()).toBe('40'), ESPERA);
    const antes = pedidos('GET /api/carteira').length;
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(pedidos('GET /api/carteira')).toHaveLength(antes); // ainda é o mesmo dia
    hoje = { engajador: 0, criador: 0 };
    await act(async () => void vi.advanceTimersByTime(2 * 60_000));
    await waitFor(() => expect(engajando()).toBe('0'), ESPERA);
    await act(async () => void vi.advanceTimersByTime(10 * 60_000));
    expect(pedidos('GET /api/carteira')).toHaveLength(antes + 1);
  });
});

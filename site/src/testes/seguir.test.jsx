// Seguir pessoas (modo api, com o fetch simulado): o botão do perfil, os números, as listas de Seguidores e Seguindo e o aviso no sino.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { matchPath } from 'react-router-dom';
import { COM_CONTA } from '../rotas-telas.js';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'ana@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const BIA = { nome: 'Bia Ramos', usuario: 'biaramos', bio: '', criadoEm: AGORA - 864e5 * 90 };
const perfil = (usuario, numeros, sigo) => [200, { usuario, pontos: { total: 120 }, posicoes: { semana: {} }, numeros: { posts: 3, ...numeros }, sigo, posts: [] }];
const linha = (usuario, nome, sigo = false) => ({ usuario, nome, sigo, eu: usuario === 'anadev' });
const pagina = (pessoas, total, proximo = null) => [200, { pessoas, total, proximo }];
const SEGUIR = '/api/usuarios/biaramos/seguir';
const SEGUIDORES = '/api/usuarios/biaramos/seguidores?limite=20';

let rotas;
let chamadas;
const pedidos = (chave) => chamadas.filter((c) => c === chave).length;
function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  chamadas.push(chave);
  const r = typeof rotas[chave] === 'function' ? rotas[chave]() : rotas[chave];
  return Promise.resolve(r).then((x) => {
    if (x === 'caiu') throw new TypeError('Failed to fetch');
    const [status, corpo] = x || [404, { erro: `sem rota simulada: ${chave}` }];
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  });
}
// Uma resposta que só chega quando o teste manda.
function segurada(resposta) {
  let soltar;
  const espera = new Promise((ok) => {
    soltar = () => ok(resposta);
  });
  return [() => espera, () => act(async () => soltar())];
}

let local;
let navegar;
function Espia() {
  local = useLocation();
  navegar = useNavigate();
  return null;
}
async function abrir(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Espia />
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: /Bia Ramos|Ana Dev|Histórico/ }, ESPERA);
}
// "12 seguidores", na linha de números do perfil
const numero = (nome) => [...document.querySelectorAll('.perfil-topo__numeros li')].map((li) => li.textContent.trim()).find((x) => x.endsWith(` ${nome}`));
const botao = (nome) => screen.findByRole('button', { name: nome }, ESPERA);

beforeEach(() => {
  chamadas = [];
  rotas = {
    'GET /api/auth/eu': [200, EU],
    'GET /api/regras': [200, {}],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null }],
    'GET /api/posts/destaque': [200, { destaque: null }],
    'GET /api/carteira': [200, { saldo: 0, totalGanho: 0, semana: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], resgates: [] }],
    'GET /api/premios': [200, { premios: [] }],
    'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
    'GET /api/usuarios/anadev': perfil(EU, { seguidores: 0, seguindo: 2 }, null),
    'GET /api/usuarios/biaramos': perfil(BIA, { seguidores: 12, seguindo: 5 }, false),
    [`POST ${SEGUIR}`]: [200, { seguindo: true, numeros: { seguidores: 13, seguindo: 5 } }],
    [`DELETE ${SEGUIR}`]: [200, { seguindo: false, numeros: { seguidores: 12, seguindo: 5 } }],
    [`GET ${SEGUIDORES}`]: pagina([linha('caiomendes', 'Caio Mendes', true), linha('dudaalves', 'Duda Alves')], 12, 40),
    [`GET ${SEGUIDORES}&antes=40`]: pagina([linha('dudaalves', 'Duda Alves'), linha('theolima', 'Theo Lima')], 12),
  };
  for (const p of ['semana', 'geral']) for (const t of ['engajador', 'criador']) rotas[`GET /api/rankings?periodo=${p}&tipo=${t}`] = [200, { pessoas: [] }];
  vi.stubGlobal('fetch', vi.fn(responder));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Botão de seguir no perfil', () => {
  it('muda na hora, dois toques mandam um pedido só e o número fica o do servidor', async () => {
    const [resposta, soltar] = segurada([200, { seguindo: true, numeros: { seguidores: 15, seguindo: 5 } }]);
    rotas[`POST ${SEGUIR}`] = resposta;
    await abrir('/u/biaramos');
    const bt = await botao('Seguir Bia Ramos');
    expect(numero('seguidores')).toMatch(/^12/);
    fireEvent.click(bt);
    fireEvent.click(bt);
    expect(bt.textContent).toBe('Seguindo Bia Ramos');
    expect(numero('seguidores')).toMatch(/^13/);
    expect(pedidos(`POST ${SEGUIR}`)).toBe(1);
    expect(pedidos(`DELETE ${SEGUIR}`)).toBe(0);
    await soltar();
    await waitFor(() => expect(numero('seguidores')).toMatch(/^15/));
    fireEvent.click(bt);
    expect(bt.textContent).toBe('Seguir Bia Ramos');
    await waitFor(() => expect(pedidos(`DELETE ${SEGUIR}`)).toBe(1));
  });

  it('se falhar, volta como estava e oferece tentar de novo', async () => {
    rotas[`POST ${SEGUIR}`] = () => 'caiu';
    await abrir('/u/biaramos');
    const bt = await botao('Seguir Bia Ramos');
    fireEvent.click(bt);
    expect(bt.textContent).toBe('Seguindo Bia Ramos');
    await waitFor(() => expect(bt.textContent).toBe('Seguir Bia Ramos'));
    expect(numero('seguidores')).toMatch(/^12/);
    rotas[`POST ${SEGUIR}`] = [200, { seguindo: true, numeros: { seguidores: 13, seguindo: 5 } }];
    const deNovo = await botao(/Tentar de novo/);
    fireEvent.click(deNovo);
    await waitFor(() => expect(bt.textContent).toBe('Seguindo Bia Ramos'));
    expect(pedidos(`POST ${SEGUIR}`)).toBe(2);
  });

  it('o servidor falhou: o aviso diz que foi o seguir e que foi o servidor', async () => {
    rotas[`POST ${SEGUIR}`] = [500, { erro: 'Algo deu errado no servidor. Tente de novo em instantes.' }];
    await abrir('/u/biaramos');
    fireEvent.click(await botao('Seguir Bia Ramos'));
    await botao(/Tentar de novo/);
    expect(document.querySelector('.aviso .cresce').textContent).toBe('Não deu para seguir. O servidor teve um problema.');
  });

  it('a nova tentativa pelo próprio botão dá certo: o aviso de falha some da tela', async () => {
    rotas[`POST ${SEGUIR}`] = () => 'caiu';
    await abrir('/u/biaramos');
    const bt = await botao('Seguir Bia Ramos');
    fireEvent.click(bt);
    await botao(/Tentar de novo/);
    await waitFor(() => expect(bt.getAttribute('aria-busy')).toBeNull());
    const [resposta, soltar] = segurada([200, { seguindo: true, numeros: { seguidores: 13, seguindo: 5 } }]);
    rotas[`POST ${SEGUIR}`] = resposta;
    fireEvent.click(bt);
    await soltar();
    await waitFor(() => expect(screen.queryByText(/Não deu para seguir/)).toBeNull());
    expect(bt.textContent).toBe('Seguindo Bia Ramos');
    expect(pedidos(`POST ${SEGUIR}`)).toBe(2);
  });

  it('seguir outra pessoa não tira o aviso de quem ainda falhou', async () => {
    rotas[`POST ${SEGUIR}`] = () => 'caiu';
    rotas['POST /api/usuarios/dudaalves/seguir'] = [200, { seguindo: true, numeros: { seguidores: 1, seguindo: 0 } }];
    await abrir('/u/biaramos/seguidores');
    const duda = await botao('Seguir Duda Alves');
    fireEvent.click(await botao('Seguir Bia Ramos'));
    await botao(/Tentar de novo/);
    fireEvent.click(duda);
    await waitFor(() => expect(duda.textContent).toBe('Seguindo Duda Alves'));
    await waitFor(() => expect(duda.getAttribute('aria-busy')).toBeNull());
    expect(screen.getByText(/Não deu para seguir/)).toBeTruthy();
  });

  it('uma leitura do perfil que saiu antes do toque não desfaz o que a pessoa fez', async () => {
    await abrir('/u/biaramos');
    await botao('Seguir Bia Ramos');
    const [resposta, soltar] = segurada(perfil(BIA, { seguidores: 12, seguindo: 5 }, false));
    act(() => navegar('/u/anadev'));
    await screen.findByRole('heading', { level: 1, name: 'Ana Dev' }, ESPERA);
    rotas['GET /api/usuarios/biaramos'] = resposta;
    act(() => navegar('/u/biaramos'));
    const bt = await botao('Seguir Bia Ramos');
    fireEvent.click(bt);
    await waitFor(() => expect(bt.getAttribute('aria-busy')).toBeNull());
    await soltar();
    await screen.findByText('Bia ainda não postou', {}, ESPERA);
    expect(bt.textContent).toBe('Seguindo Bia Ramos');
    expect(numero('seguidores')).toMatch(/^13/);
  });

  it('não existe no próprio perfil, nem com a API que ainda não tem seguir', async () => {
    await abrir('/u/anadev');
    expect(screen.queryByRole('button', { name: /^Segui/ })).toBeNull();
    expect(numero('seguidores')).toMatch(/^0/);
    cleanup();
    rotas['GET /api/usuarios/biaramos'] = perfil(BIA, {}, undefined);
    await abrir('/u/biaramos');
    await screen.findByText('Bia ainda não postou', {}, ESPERA);
    expect(screen.queryByRole('button', { name: /^Segui/ })).toBeNull();
    expect(numero('seguidores')).toBeUndefined();
    expect(numero('posts')).toBe('3 posts');
  });

  it('um seguidor só: o nome do número fica no singular', async () => {
    rotas['GET /api/usuarios/biaramos'] = perfil(BIA, { seguidores: 1, seguindo: 5 }, false);
    await abrir('/u/biaramos');
    await waitFor(() => expect(numero('seguidor')).toBe('1 seguidor'));
  });
});

describe('Listas de Seguidores e Seguindo', () => {
  it('abre pelo número, tem endereço próprio e o voltar fecha', async () => {
    await abrir('/u/biaramos');
    const numero = await screen.findByRole('link', { name: '12 seguidores' }, ESPERA);
    numero.focus();
    fireEvent.click(numero);
    const janela = await screen.findByRole('dialog', { name: 'Seguidores de Bia' }, ESPERA);
    expect(local.pathname).toBe('/u/biaramos/seguidores');
    expect(document.title).toBe('Seguidores · Bia Ramos · EngajaDev');
    expect(within(janela).getByRole('heading').textContent).toBe('Seguidores de Bia · 12');
    act(() => navegar(-1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(local.pathname).toBe('/u/biaramos');
    expect(document.activeElement).toBe(numero);
    expect(pedidos('GET /api/usuarios/biaramos')).toBe(1); // o perfil atrás continua o mesmo, sem carregar de novo
  });

  it('aberta pelo endereço, fechar leva ao perfil', async () => {
    await abrir('/u/biaramos/seguidores');
    const janela = await screen.findByRole('dialog', {}, ESPERA);
    fireEvent.click(within(janela).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(local.pathname).toBe('/u/biaramos'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('segue dali mesmo, e "Ver mais" traz a página seguinte sem repetir ninguém e leva o foco à primeira que chegou', async () => {
    rotas['POST /api/usuarios/dudaalves/seguir'] = [200, { seguindo: true, numeros: { seguidores: 1, seguindo: 0 } }];
    await abrir('/u/biaramos/seguidores');
    const janela = await screen.findByRole('dialog', {}, ESPERA);
    const duda = await within(janela).findByRole('button', { name: 'Seguir Duda Alves' }, ESPERA);
    expect(within(janela).getByRole('button', { name: 'Seguindo Caio Mendes' })).toBeTruthy();
    expect(within(janela).getByRole('link', { name: /Duda Alves.*@dudaalves/ }).getAttribute('href')).toBe('/u/dudaalves');
    fireEvent.click(duda);
    expect(duda.textContent).toBe('Seguindo Duda Alves');
    const mais = within(janela).getByRole('button', { name: 'Ver mais pessoas' });
    mais.focus();
    fireEvent.click(mais);
    const theo = await within(janela).findByRole('link', { name: /Theo Lima/ }, ESPERA);
    expect(within(janela).getAllByRole('link')).toHaveLength(3);
    expect(document.activeElement).toBe(theo);
    expect(within(janela).queryByRole('button', { name: 'Ver mais pessoas' })).toBeNull();
  });

  it('você entra na lista ao seguir o dono do perfil e aparece sem botão', async () => {
    rotas['GET /api/usuarios/biaramos'] = perfil(BIA, { seguidores: 0, seguindo: 5 }, false);
    rotas[`GET ${SEGUIDORES}`] = pagina([], 0);
    rotas[`POST ${SEGUIR}`] = [200, { seguindo: true, numeros: { seguidores: 1, seguindo: 5 } }];
    await abrir('/u/biaramos/seguidores');
    const janela = await screen.findByRole('dialog', {}, ESPERA);
    expect(await within(janela).findByText('Bia ainda não tem seguidores', {}, ESPERA)).toBeTruthy();
    fireEvent.click(within(janela).getByRole('button', { name: 'Seguir Bia Ramos' }));
    expect(await within(janela).findByRole('link', { name: /Ana Dev \(você\)/ }, ESPERA)).toBeTruthy();
    expect(within(janela).queryByRole('button', { name: /^Segui/ })).toBeNull();
    expect(janela.contains(document.activeElement)).toBe(true);
  });

  it('lista vazia do próprio perfil ajuda a sair dela, sem falar em pontos', async () => {
    rotas['GET /api/usuarios/anadev'] = perfil(EU, { seguidores: 0, seguindo: 0 }, null);
    rotas['GET /api/usuarios/anadev/seguindo?limite=20'] = pagina([], 0);
    rotas['GET /api/usuarios/anadev/seguidores?limite=20'] = pagina([], 0);
    await abrir('/u/anadev/seguindo');
    let janela = await screen.findByRole('dialog', { name: 'Quem você segue' }, ESPERA);
    expect(within(janela).getByRole('link', { name: 'Ver quem está no placar' }).getAttribute('href')).toBe('/placar');
    expect(janela.textContent).not.toMatch(/ponto|pts/i);
    act(() => navegar('/u/anadev/seguidores'));
    janela = await screen.findByRole('dialog', { name: 'Seus seguidores' }, ESPERA);
    expect(within(janela).getByRole('link', { name: 'Postar link' })).toBeTruthy();
    expect(janela.textContent).not.toMatch(/ponto|pts/i);
  });

  it('erro na primeira página e na seguinte: tentar de novo resolve', async () => {
    rotas[`GET ${SEGUIDORES}`] = () => 'caiu';
    await abrir('/u/biaramos/seguidores');
    const janela = await screen.findByRole('dialog', {}, ESPERA);
    await within(janela).findByText('Não deu para carregar a lista', {}, ESPERA);
    rotas[`GET ${SEGUIDORES}`] = pagina([linha('caiomendes', 'Caio Mendes')], 12, 40);
    rotas[`GET ${SEGUIDORES}&antes=40`] = () => 'caiu';
    fireEvent.click(within(janela).getByRole('button', { name: 'Tentar de novo' }));
    const mais = await within(janela).findByRole('button', { name: 'Ver mais pessoas' }, ESPERA);
    fireEvent.click(mais);
    expect((await within(janela).findByRole('alert', {}, ESPERA)).textContent).toMatch(/Não deu para carregar mais pessoas|Sem conexão/);
    expect(within(janela).getByRole('link', { name: /Caio Mendes/ })).toBeTruthy(); // quem já estava continua na tela
    rotas[`GET ${SEGUIDORES}&antes=40`] = pagina([linha('theolima', 'Theo Lima')], 12);
    fireEvent.click(mais);
    expect(await within(janela).findByRole('link', { name: /Theo Lima/ }, ESPERA)).toBeTruthy();
  });

  it('da lista vai ao perfil da pessoa, mesmo só com nome e @ conhecidos, e o voltar traz a lista', async () => {
    const [resposta, soltar] = segurada(perfil({ ...BIA, nome: 'Duda Alves', usuario: 'dudaalves' }, { seguidores: 7, seguindo: 1 }, false));
    rotas['GET /api/usuarios/dudaalves'] = resposta;
    await abrir('/u/biaramos/seguidores');
    const janela = await screen.findByRole('dialog', {}, ESPERA);
    fireEvent.click(await within(janela).findByRole('link', { name: /Duda Alves/ }, ESPERA));
    expect(await screen.findByRole('heading', { level: 1, name: 'Duda Alves' }, ESPERA)).toBeTruthy(); // os números ainda não chegaram
    expect(screen.queryByRole('dialog')).toBeNull();
    await soltar();
    await waitFor(() => expect(numero('seguidores')).toBe('7 seguidores'));
    act(() => navegar(-1));
    expect(await screen.findByRole('dialog', { name: 'Seguidores de Bia' }, ESPERA)).toBeTruthy();
  });

  it('sem conta, os dois endereços pedem para entrar', () => {
    for (const rota of ['/u/bia/seguidores', '/u/bia/seguindo']) expect(COM_CONTA.some((r) => matchPath(r, rota))).toBe(true);
  });
});

describe('Novo seguidor no histórico', () => {
  it('diz quem seguiu e abre o perfil da pessoa', async () => {
    rotas['GET /api/historico'] = [200, { seguidores: [{ quem: { id: 4, usuario: 'dudaalves', nome: 'Duda Alves' }, criadoEm: AGORA - 6e4, sigo: false }], posts: [], avisos: [], naoLidas: 0, ate: 3 }];
    await abrir('/notificacoes');
    const secao = (await screen.findByRole('heading', { name: 'Começaram a seguir você' }, ESPERA)).closest('section');
    expect(within(secao).getByRole('link', { name: /Duda Alves/ }).getAttribute('href')).toBe('/u/dudaalves');
  });
});

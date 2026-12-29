// Placar no modo api: a ordem, o total mostrado e a frase de quanto falta saem todos dos pontos que vieram com o placar. A API
// guarda o placar por alguns segundos e a Carteira não: quem acabou de pontuar tem um saldo mais novo que a posição, e misturar
// os dois mostrava 46 pontos em 2º, 43 em 1º e "Faltam -2 pts".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const NOMES = { anadev: [1, 'Ana Dev'], brunoqa: [2, 'Bruno QA'], carla: [3, 'Carla Ops'], duda: [4, 'Duda Web'] };
const placar = (...linhas) => [200, { pessoas: linhas.map(([usuario, pontos], i) => ({ posicao: i + 1, id: NOMES[usuario]?.[0] ?? 100 + i, nome: NOMES[usuario]?.[1] ?? usuario, usuario, pontos })) }];
const carteira = (total, semana = total) => [200, { saldo: total, totalGanho: total, resgatado: 0, porPapel: { engajador: total, criador: 0 }, semana, hoje: { engajador: 0, criador: 0, posts: 0 }, extrato: [], proximo: null, resgates: [] }];
const ENGAJADOR = 'GET /api/rankings?periodo=semana&tipo=engajador';
const CRIADOR = 'GET /api/rankings?periodo=semana&tipo=criador';
const GERAL = 'GET /api/rankings?periodo=geral&tipo=total';

let rotas;
beforeEach(() => {
  rotas = {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null, destaques: [] }],
    'GET /api/notificacoes/nao-lidas': [200, { naoLidas: 0 }],
    'GET /api/carteira': carteira(46),
    [ENGAJADOR]: placar(),
    [CRIADOR]: placar(),
    [GERAL]: placar(['brunoqa', 43], ['anadev', 40]),
  };
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const [status, corpo] = rotas[`${init.method || 'GET'} ${url}`] || [404, { erro: 'sem rota' }];
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function abrirPlacar() {
  window.history.replaceState(null, '', '/placar');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  const [{ servidor }, dados, { ProvedorEstado }, { default: App }] = [await import('../fonte.js'), await import('../dados.js'), await import('../estado.jsx'), await import('../App.jsx')];
  render(<MemoryRouter initialEntries={['/placar']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  await screen.findByRole('region', { name: /^Pódio/ }, { timeout: 5000 });
  return { servidor, dados };
}
const aba = (name) => fireEvent.click(screen.getByRole('button', { name }));
const semEspacoFixo = (e) => e.textContent.replace(/\u00a0/g, ' ');
function naTela() {
  const cartao = screen.getByRole('region', { name: /^Sua posição ·/ });
  // o pódio vem na ordem 2º, 1º, 3º; o lugar sem ninguém não tem número
  const podio = [1, 2, 3].map((n) => document.querySelector(`.podio__lugar--${n}:not(.podio__lugar--livre)`)).filter(Boolean)
    .map((l) => [l.querySelector('.nome-pessoa').title, parseInt(l.querySelector('.numero').textContent, 10)]);
  return { lugar: semEspacoFixo(cartao.querySelector('.numero')), pontos: semEspacoFixo(cartao.querySelector('.subtitulo.num')), frase: semEspacoFixo(cartao.querySelector('p.pessoa__nome')), podio };
}
const NA_ORDEM = { lugar: '2º', pontos: '40 pts', frase: 'Faltam 4 pts para passar Bruno', podio: [['Bruno QA', 43], ['Você', 40]] };

describe('Placar: ordem, total e frase com o mesmo número', () => {
  it('Top geral com o saldo mais novo que o placar', async () => {
    await abrirPlacar();
    aba('Top geral');
    expect(naTela()).toEqual(NA_ORDEM);
  });

  it('Top geral aberto: a Carteira e o perfil de outra pessoa chegam depois e não mudam só um dos números', async () => {
    rotas['GET /api/carteira'] = carteira(40);
    const { servidor, dados } = await abrirPlacar();
    aba('Top geral');
    expect(naTela()).toEqual(NA_ORDEM);
    rotas['GET /api/carteira'] = carteira(46);
    rotas['GET /api/usuarios/brunoqa'] = [200, { usuario: { id: 2, nome: 'Bruno QA', usuario: 'brunoqa', bio: '', criadoEm: Date.now() }, pontos: { total: 30, semana: 0 }, posicoes: { semana: { engajador: null, criador: null } }, numeros: { posts: 0 }, posts: [] }];
    await act(async () => {
      await servidor.carregarCarteira();
      await servidor.carregarPerfil('brunoqa');
    });
    expect([dados.EU.pontos, dados.PESSOAS.brunoqa.pontos]).toEqual([46, 30]);
    aba('Top da semana');
    aba('Top geral');
    expect(naTela()).toEqual(NA_ORDEM);
  });

  it('Top geral com a API anterior, que só conta o papel com o mínimo de pontos', async () => {
    rotas[GERAL] = [400, { erro: 'Tipo inválido.' }];
    rotas['GET /api/rankings?periodo=geral&tipo=engajador'] = placar(['brunoqa', 43], ['anadev', 40]);
    rotas['GET /api/rankings?periodo=geral&tipo=criador'] = placar();
    await abrirPlacar();
    aba('Top geral');
    expect(naTela()).toEqual(NA_ORDEM);
  });

  it('Top da semana e Top geral: empate pede 1 pt, e com menos de 10 pontos vale o que o placar trouxe', async () => {
    rotas[ENGAJADOR] = placar(['brunoqa', 7], ['anadev', 7], ['carla', 2]);
    rotas[CRIADOR] = placar(['carla', 5], ['anadev', 3]);
    rotas[GERAL] = placar(['anadev', 10], ['carla', 10]);
    await abrirPlacar();
    expect(naTela()).toEqual({ lugar: '2º', pontos: '7 pts', frase: 'Empate com Bruno · 1 pt para passar', podio: [['Bruno QA', 7], ['Você', 7], ['Carla Ops', 2]] });
    aba('Criador');
    expect(naTela()).toEqual({ lugar: '2º', pontos: '3 pts', frase: 'Faltam 3 pts para passar Carla', podio: [['Carla Ops', 5], ['Você', 3]] });
    aba('Top geral');
    expect(naTela()).toEqual({ lugar: '1º', pontos: '10 pts', frase: 'Empate com Carla no 1º lugar · 1 pt para ficar na frente', podio: [['Você', 10], ['Carla Ops', 10]] });
  });

  it('quem ainda não pontuou não tem "Sua posição", mas tem o "Como ganhar pontos" logo abaixo do pódio, uma vez só', async () => {
    rotas[ENGAJADOR] = placar(['brunoqa', 7], ['carla', 5]);
    await abrirPlacar();
    expect(screen.queryByRole('region', { name: /^Sua posição/ })).toBeNull();
    const link = screen.getByRole('link', { name: 'Como ganhar pontos' });
    expect(link.getAttribute('href')).toBe('/como-pontuar');
    expect(document.querySelector('.podio-card').nextElementSibling).toBe(link);
    aba('Top geral'); // aqui ela tem posição: o link fica dentro do bloco
    expect(screen.getByRole('link', { name: 'Como ganhar pontos' }).closest('section').textContent).toMatch(/^Sua posição/);
  });

  // o servidor manda só o topo da lista e, à parte, a linha de quem está logado
  const voce = (posicao, pontos, ...vizinhos) => ({ posicao, pontos, vizinhos: vizinhos.map(([lugar, usuario, pts]) => ({ posicao: lugar, id: lugar, nome: `Pessoa ${lugar}`, usuario, pontos: pts })) });
  const comVoce = ([status, corpo], v) => [status, { ...corpo, voce: v }];

  it('depois do último da lista: posição, pontos, quanto falta e "Perto de você", sem entrar na lista', async () => {
    rotas[ENGAJADOR] = comVoce(placar(['brunoqa', 90], ['carla', 80]), voce(57, 6, [55, 'p55', 9], [56, 'p56', 8], [58, 'p58', 6], [59, 'p59', 5]));
    rotas[CRIADOR] = comVoce(placar(['carla', 80]), null);
    rotas[GERAL] = comVoce(placar(['brunoqa', 90]), voce(63, 12, [61, 'p61', 14], [62, 'p62', 12]));
    await abrirPlacar();
    expect(naTela()).toMatchObject({ lugar: '57º', pontos: '6 pts', frase: 'Faltam 3 pts para passar Pessoa' });
    const perto = () => [...document.querySelectorAll('.lista-ranking--perto .linha-ranking')].map((l) => `${l.querySelector('.linha-ranking__pos').textContent} ${l.querySelector('.nome-pessoa').textContent}`);
    expect(perto()).toEqual(['55 Pessoa 55', '56 Pessoa 56', '57 Você', '58 Pessoa 58', '59 Pessoa 59']);
    expect(document.querySelectorAll('.placar-lista .linha-ranking--eu, .podio a[href$="/anadev"]')).toHaveLength(0);
    aba('Criador'); // não pontuou aqui
    expect(screen.queryByRole('region', { name: /^Sua posição/ })).toBeNull();
    aba('Top geral'); // última pessoa do placar, empatada com quem chegou antes
    expect(naTela()).toMatchObject({ lugar: '63º', pontos: '12 pts', frase: 'Empate com Pessoa · 1 pt para passar' });
    expect(perto()).toEqual(['61 Pessoa 61', '62 Pessoa 62', '63 Você']);
  });

  it('lista cheia não diz que só aquelas pessoas pontuaram', async () => {
    const gente = Array.from({ length: 50 }, (_, i) => [`p${i}`, 99 - i]);
    rotas[ENGAJADOR] = comVoce(placar(...gente), voce(57, 6, [56, 'x56', 8]));
    rotas[CRIADOR] = placar(...gente.slice(0, 49));
    await abrirPlacar();
    const conta = () => document.querySelector('.placar-lista .rotulo--neutro').textContent;
    expect(conta()).toBe('50 primeiros');
    aba('Criador');
    expect(conta()).toBe('49 devs pontuaram');
  });

  it('quem volta para a lista não fica com a posição antiga', async () => {
    rotas[ENGAJADOR] = comVoce(placar(['brunoqa', 90], ['carla', 80]), voce(57, 6, [56, 'p56', 8]));
    const { servidor, dados } = await abrirPlacar();
    expect(dados.FORA_DA_LISTA.engajador).toEqual({ inicio: 55, ordem: ['p56', 'eu'] });
    rotas[ENGAJADOR] = comVoce(placar(['brunoqa', 90], ['anadev', 85]), voce(2, 85, [1, 'brunoqa', 90]));
    await act(() => servidor.carregarPlacar());
    expect(dados.FORA_DA_LISTA.engajador).toBeNull();
    expect([dados.RANKING.semana.engajador.indexOf('eu'), dados.PONTOS_SEMANA.engajador.eu]).toEqual([1, 85]);
  });

  it('quem sai do Top geral perde a posição, e o pódio de Entrar desempata na ordem do placar', async () => {
    rotas[ENGAJADOR] = placar(['brunoqa', 7], ['carla', 7], ['duda', 7]);
    const { servidor, dados } = await abrirPlacar();
    expect(dados.PESSOAS.brunoqa.topGeral).toBe(1);
    rotas[ENGAJADOR] = placar(['duda', 7], ['carla', 7], ['brunoqa', 7]);
    rotas[GERAL] = placar(['anadev', 40]);
    await act(() => servidor.carregarPlacar());
    expect(dados.PESSOAS.brunoqa.topGeral).toBeUndefined();
    expect(dados.placarDaSemana(0).slice(0, 3).map((l) => l.p.usuario)).toEqual(['duda', 'carla', 'brunoqa']);
  });
});

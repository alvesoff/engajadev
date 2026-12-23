// A raiz (/) no modo api: quem já entrou neste navegador nunca vê a apresentação por engano, mesmo com a API demorando ou
// fora do ar; quem nunca entrou vê a página na hora, sem esperar a API.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { armazenamento } from './armazenamento.js';
import Abertura from '../Abertura.jsx';
import { CHAVE_JA_ENTROU, jaEntrouAqui } from '../ja-entrou.js';

const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now(), admin: false };
const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sinal = () => localStorage.getItem(CHAVE_JA_ENTROU);

let responderSessao; // termina o GET /api/auth/eu na hora que o teste quiser
let outras; // respostas dos outros pedidos, por "MÉTODO /caminho"
async function abrirRaiz() {
  window.history.replaceState(null, '', '/');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  servidor.recomecar = vi.fn();
  const estado = { pronto: false };
  const fim = iniciar().then(() => (estado.pronto = true));
  return { servidor, estado, fim };
}
beforeEach(() => {
  vi.stubGlobal('localStorage', armazenamento());
  outras = {};
  const sessao = new Promise((ok) => (responderSessao = (status, corpo) => ok(resposta(status, corpo))));
  vi.stubGlobal('fetch', vi.fn((url, { method = 'GET' } = {}) => (url === '/api/auth/eu' ? sessao : Promise.resolve(outras[`${method} ${url}`]?.() ?? resposta(404, { erro: 'sem rota simulada' })))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Raiz para quem já entrou neste navegador', () => {
  it('com a API demorando mais de 1 s, espera a sessão e abre direto no Feed, sem recarregar', async () => {
    localStorage.setItem(CHAVE_JA_ENTROU, '1');
    const { servidor, estado, fim } = await abrirRaiz();
    await espera(1300);
    expect(estado.pronto).toBe(false);
    responderSessao(200, EU_API);
    await fim;
    expect(window.location.pathname).toBe('/feed');
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });

  it('se a API falha, marca o aviso de fora do ar e mantém o sinal', async () => {
    localStorage.setItem(CHAVE_JA_ENTROU, '1');
    const { servidor, fim } = await abrirRaiz();
    responderSessao(502, { erro: 'Bad gateway' });
    await fim;
    expect(servidor.foraDoAr).toBe(true);
    expect(window.location.pathname).toBe('/');
    expect(sinal()).toBe('1');
  });

  it('sessão vencida: fica na raiz, com a página pública, e o sinal some', async () => {
    localStorage.setItem(CHAVE_JA_ENTROU, '1');
    const { servidor, fim } = await abrirRaiz();
    responderSessao(401, { erro: 'Entre na sua conta para continuar.' });
    await fim;
    expect(window.location.pathname).toBe('/');
    expect(servidor.foraDoAr).toBe(false);
    expect(sinal()).toBeNull();
  });

  it('a espera é a casca do Feed; sem o sinal, só a marca', () => {
    const abrir = () => render(<MemoryRouter initialEntries={['/']}><Abertura /></MemoryRouter>).container;
    expect(abrir().querySelector('.fila')).toBeNull();
    cleanup();
    localStorage.setItem(CHAVE_JA_ENTROU, '1');
    expect(abrir().querySelector('.fila')).toBeTruthy();
  });
});

describe('Raiz para quem nunca entrou', () => {
  it('abre sem esperar a API; se ainda assim houver sessão, vai ao Feed e guarda o sinal', async () => {
    const { servidor, fim } = await abrirRaiz();
    await fim; // a sessão ainda não respondeu
    expect(window.location.pathname).toBe('/');
    expect(servidor.foraDoAr).toBeFalsy();
    responderSessao(200, EU_API);
    await vi.waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/feed'));
    expect(sinal()).toBe('1');
  });

  it('com o armazenamento bloqueado, vale a página pública', () => {
    localStorage.getItem = () => {
      throw new Error('bloqueado');
    };
    expect(jaEntrouAqui()).toBe(false);
  });
});

describe('O sinal acompanha a conta', () => {
  it('entrar e cadastrar gravam; sair e excluir a conta apagam', async () => {
    const { servidor } = await abrirRaiz();
    Object.assign(outras, {
      'POST /api/auth/entrar': () => resposta(200, EU_API),
      'POST /api/auth/cadastro': () => resposta(201, EU_API),
      'POST /api/auth/sair': () => resposta(200, {}),
      'DELETE /api/conta': () => resposta(200, {}),
    });
    await servidor.entrar('anadev@exemplo.com', 'senha-forte-123');
    expect(sinal()).toBe('1');
    await servidor.sair();
    expect(sinal()).toBeNull();
    await servidor.cadastrar({ nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', senha: 'senha-forte-123', aceitouTermos: true });
    expect(sinal()).toBe('1');
    await servidor.excluirConta({ senha: 'senha-forte-123' });
    expect(sinal()).toBeNull();
  });

  it('senha errada não grava, e sair sem conexão não apaga (a sessão continua no servidor)', async () => {
    const { servidor } = await abrirRaiz();
    Object.assign(outras, { 'POST /api/auth/entrar': () => resposta(401, { erro: 'E-mail ou senha incorretos.' }), 'POST /api/auth/sair': () => resposta(502, { erro: 'fora do ar' }) });
    await expect(servidor.entrar('anadev@exemplo.com', 'errada')).rejects.toThrow();
    expect(sinal()).toBeNull();
    localStorage.setItem(CHAVE_JA_ENTROU, '1');
    await servidor.sair().catch(() => {});
    expect(sinal()).toBe('1');
  });
});

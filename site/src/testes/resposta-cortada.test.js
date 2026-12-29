// A resposta que chega pela metade ou que para no meio (api.js): não é sucesso, e o limite de espera vale até o corpo terminar.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, enviarConferindo, AVISO_APOS_MS, TEMPO_MAX_MS, TEXTO_ACORDANDO } from '../api.js';

const INTEIRA = JSON.stringify({ comentario: { id: 7, texto: 'oi' }, pontos: { engajador: 3 } });
const responder = (status, text, extra) => vi.stubGlobal('fetch', vi.fn(async (_u, init) => ({ ok: status < 400, status, headers: new Headers(), text: () => text(init), ...extra?.(init) })));
/** Um corpo que começa e nunca termina: só o limite de espera acaba com ele. */
const parado = ({ signal }) => new Promise((_ok, falha) => signal.addEventListener('abort', () => falha(new DOMException('x', 'AbortError'))));
const avisando = () => document.querySelector('.aviso-servidor')?.textContent === TEXTO_ACORDANDO;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('resposta cortada no meio', () => {
  it.each([
    ['a conexão cai no meio do corpo', async () => Promise.reject(new TypeError('terminated'))],
    ['o corpo chega pela metade', async () => INTEIRA.slice(0, 30)],
    ['o corpo chega vazio', async () => ''],
    ['chega uma página no lugar da resposta', async () => '<!doctype html><title>502</title>'],
  ])('%s: falha de conexão, em português, e não sucesso', async (_nome, texto) => {
    responder(201, texto);
    const e = await api('/posts/1/comentarios', { metodo: 'POST', corpo: {} }).catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e.status).toBe(0);
    expect(e.message).toBe('A conexão caiu antes do fim da resposta. Confira sua internet e tente de novo.');
  });

  it('quem confere antes de repetir (resgate) confere também quando a resposta vem cortada', async () => {
    responder(201, async () => INTEIRA.slice(0, 30));
    const conferir = vi.fn(async () => ({ feito: true }));
    await expect(enviarConferindo(() => api('/premios/1/resgatar', { metodo: 'POST', corpo: {} }), conferir)).resolves.toEqual({ feito: true });
    expect(conferir).toHaveBeenCalledTimes(1);
  });

  it('sem corpo de propósito (204) e "null" continuam sendo respostas inteiras', async () => {
    responder(204, async () => '');
    await expect(api('/auth/sair', { metodo: 'POST' })).resolves.toBe(null);
    responder(200, async () => 'null');
    await expect(api('/previa')).resolves.toBe(null);
  });

  it('recusa com o corpo cortado continua sendo recusa', async () => {
    responder(409, async () => '{"erro":"Voc');
    const e = await api('/x', { metodo: 'POST' }).catch((x) => x);
    expect(e.status).toBe(409);
    expect(e.message).toMatch(/^O servidor não respondeu como esperado/);
    responder(400, async () => Promise.reject(new TypeError('terminated')));
    expect((await api('/x', { metodo: 'POST' }).catch((x) => x)).status).toBe(400);
  });
});

describe('resposta que começa e para', () => {
  it.each([
    ['texto', {}, (init) => parado(init), undefined],
    ['arquivo', { arquivo: true }, undefined, (init) => ({ blob: () => parado(init) })],
  ])('%s: o aviso fica até o corpo terminar, e aos 70 s a tela é solta', async (_nome, opcoes, texto, extra) => {
    responder(200, texto, extra);
    let fim = null;
    api('/x', { metodo: 'POST', ...opcoes }).then((v) => (fim = v), (e) => (fim = e));
    await vi.advanceTimersByTimeAsync(AVISO_APOS_MS + 1);
    expect(avisando()).toBe(true);
    await vi.advanceTimersByTimeAsync(TEMPO_MAX_MS - AVISO_APOS_MS - 1000);
    expect(fim).toBe(null);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fim).toBeInstanceOf(Error);
    expect(fim.status).toBe(0);
    expect(fim.message).toMatch(/demorou demais.*Tente de novo/);
    expect(avisando()).toBe(false);
  });
});

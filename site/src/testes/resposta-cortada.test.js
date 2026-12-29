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
  it('o aviso fica até o corpo terminar, e aos 70 s a tela é solta', async () => {
    responder(200, parado);
    let fim = null;
    api('/x', { metodo: 'POST' }).then((v) => (fim = v), (e) => (fim = e));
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

describe('arquivo que chega aos pedaços', () => {
  const NOME = 'engajadev-meus-dados-2026-12-29.json';
  let mandar; // o próximo pedaço; sem nada, termina; com um erro, a conexão cai
  let interrompido;
  let fim;
  beforeEach(() => {
    interrompido = false;
    fim = null;
    vi.stubGlobal('fetch', vi.fn(async (_u, { signal }) => {
      const corpo = new ReadableStream({
        start(c) {
          mandar = (parte) => (parte instanceof Error ? c.error(parte) : parte ? c.enqueue(new TextEncoder().encode(parte)) : c.close());
          signal.addEventListener('abort', () => {
            interrompido = true;
            c.error(signal.reason);
          });
        },
      });
      return new Response(corpo, { status: 200, headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="${NOME}"` } });
    }));
    api('/conta/copia', { metodo: 'POST', arquivo: true }).then((v) => (fim = v), (e) => (fim = e));
  });
  const passar = (ms) => vi.advanceTimersByTimeAsync(ms);

  it('devagar, mas chegando: demora mais de 70 s ao todo e termina inteiro', async () => {
    const partes = ['{"perfil":', '{"nome":"Ana"},', '"posts":[]', '}'];
    for (const parte of partes) {
      await passar(TEMPO_MAX_MS - 1000);
      expect(fim).toBe(null);
      expect(avisando()).toBe(true); // 69 s sem chegar nada: a pessoa sabe que ainda está esperando
      mandar(parte);
      await passar(1);
      expect(avisando()).toBe(false); // chegou um pedaço: não está mais parado
    }
    mandar();
    await passar(1);
    expect(fim.nome).toBe(NOME);
    expect(JSON.parse(await fim.blob.text())).toEqual({ perfil: { nome: 'Ana' }, posts: [] });
    await passar(TEMPO_MAX_MS * 2);
    expect(interrompido).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('para no meio: 70 s depois do último pedaço a tela é solta, e o pedido é interrompido', async () => {
    await passar(60_000);
    mandar('{"perfil":');
    await passar(TEMPO_MAX_MS - 1);
    expect(fim).toBe(null);
    await passar(1);
    expect(fim.status).toBe(0);
    expect(fim.message).toMatch(/demorou demais.*Tente de novo/);
    expect(interrompido).toBe(true);
    expect(avisando()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a conexão cai no meio: falha na hora, e nenhum pedaço vira arquivo', async () => {
    mandar('{"perfil":');
    await passar(1);
    mandar(new TypeError('terminated'));
    await passar(1);
    expect(fim.status).toBe(0);
    expect(fim.message).toBe('A conexão caiu antes do fim do arquivo. Tente de novo.');
    expect(vi.getTimerCount()).toBe(0);
  });
});

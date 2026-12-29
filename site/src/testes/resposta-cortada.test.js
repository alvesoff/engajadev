// A resposta que chega pela metade (api.js) não é sucesso.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { api, enviarConferindo } from '../api.js';

const INTEIRA = JSON.stringify({ comentario: { id: 7, texto: 'oi' }, pontos: { engajador: 3 } });
const responder = (status, text) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 400, status, text })));

afterEach(() => vi.unstubAllGlobals());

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

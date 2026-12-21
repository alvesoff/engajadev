// Aviso "servidor acordando" (api.js): tempo simulado, sem rede de verdade.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, AVISO_APOS_MS, TEMPO_MAX_MS, TEXTO_ACORDANDO } from '../api.js';

const aviso = () => document.querySelector('.aviso-servidor');
const visivel = () => !!aviso() && !aviso().hidden && aviso().textContent === TEXTO_ACORDANDO;
const resposta = (corpo = { ok: true }) => ({ ok: true, status: 200, text: async () => JSON.stringify(corpo) });

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('aviso de servidor dormindo', () => {
  it('resposta rápida: nenhum aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resposta()));
    await api('/regras');
    await vi.advanceTimersByTimeAsync(AVISO_APOS_MS + 1000);
    expect(visivel()).toBe(false);
  });

  it('passou de 4 s: avisa em região viva, sem travar; some quando responde', async () => {
    let responder;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((ok) => (responder = () => ok(resposta())))));
    const p = api('/regras');
    await vi.advanceTimersByTimeAsync(AVISO_APOS_MS - 1);
    expect(visivel()).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(visivel()).toBe(true);
    expect(aviso().getAttribute('role')).toBe('status');
    expect(aviso().getAttribute('aria-live')).toBe('polite');
    expect(aviso().textContent).toMatch(/dormindo e está acordando.*até 1 minuto/);
    await vi.advanceTimersByTimeAsync(45000); // espera longa (Render ~50 s) continua sem erro
    expect(visivel()).toBe(true);
    responder();
    await expect(p).resolves.toEqual({ ok: true });
    expect(visivel()).toBe(false);
  });

  it('vários pedidos juntos: um aviso só, que some quando o último responde', async () => {
    const pend = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise((ok) => pend.push(() => ok(resposta())))));
    const a = api('/a');
    const b = api('/b');
    await vi.advanceTimersByTimeAsync(AVISO_APOS_MS + 1);
    expect(document.querySelectorAll('.aviso-servidor')).toHaveLength(1);
    pend[0]();
    await a;
    expect(visivel()).toBe(true);
    pend[1]();
    await b;
    expect(visivel()).toBe(false);
  });

  it('timeout generoso: depois de 70 s falha com mensagem para tentar de novo e o aviso some', async () => {
    vi.stubGlobal('fetch', vi.fn((_u, { signal }) => new Promise((_ok, falha) => signal.addEventListener('abort', () => falha(new DOMException('x', 'AbortError'))))));
    const p = api('/regras').catch((e) => e);
    await vi.advanceTimersByTimeAsync(TEMPO_MAX_MS - 1000);
    expect(visivel()).toBe(true);
    await vi.advanceTimersByTimeAsync(1001);
    const e = await p;
    expect(e.status).toBe(0);
    expect(e.message).toMatch(/demorou demais.*Tente de novo/);
    expect(visivel()).toBe(false);
  });

  it('falha de rede rápida: erro de conexão, sem aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('rede'); }));
    const e = await api('/x').catch((er) => er);
    expect(e.message).toMatch(/Sem conexão/);
    await vi.advanceTimersByTimeAsync(AVISO_APOS_MS + 1);
    expect(visivel()).toBe(false);
  });
});

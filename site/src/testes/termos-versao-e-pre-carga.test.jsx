// Termos no modo api: a versão em vigor vem de GET /api/termos; se falhar, aparece o erro com "Tentar de novo" e o texto
// continua na tela. E o build do modo api pede fonte-api.js no próprio HTML (sem esperar a entrada rodar).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';

const ESPERA = { timeout: 3000 };
const json = (status, corpo) => Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));

async function abrirTermos(respostas) {
  window.history.replaceState(null, '', '/termos');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const chamadas = [];
  vi.stubGlobal('fetch', vi.fn((url) => {
    chamadas.push(url);
    if (url === '/api/auth/eu') return json(401, { erro: 'Entre na sua conta para continuar.' });
    if (url === '/api/regras') return json(200, { pontos: {}, limites: {}, ranking: {}, periodo: {}, texto: {} });
    if (url === '/api/termos') return respostas.shift()();
    return json(404, { erro: 'sem rota' });
  }));
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={['/termos']}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  return chamadas;
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Termos de uso · versão em vigor (modo api)', () => {
  it('mostra a versão que o servidor devolve', async () => {
    const chamadas = await abrirTermos([() => json(200, { versao: '2026-12-18' })]);
    expect(await screen.findByText(/Versão em vigor: 2026-12-18/, {}, ESPERA)).toBeTruthy();
    expect(chamadas).toContain('/api/termos');
  });

  it('se GET /api/termos falhar, mostra o erro com Tentar de novo, mantém o texto e a nova tentativa funciona', async () => {
    const chamadas = await abrirTermos([() => json(500, { erro: 'Falhou.' }), () => json(200, { versao: '2026-12-18' })]);
    const alerta = await screen.findByRole('alert', {}, ESPERA);
    expect(alerta.textContent).toMatch(/Não deu para ver a versão em vigor/);
    expect(screen.getByRole('heading', { level: 2, name: 'O que é o EngajaDev' })).toBeTruthy(); // o texto não some
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByText(/Versão em vigor: 2026-12-18/, {}, ESPERA)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Tentar de novo/ })).toBeNull());
    expect(chamadas.filter((u) => u === '/api/termos')).toHaveLength(2);
  });

  it.each([['sem a versão', () => json(200, {})], ['vazia', () => new Response(null, { status: 204 })]])('com a resposta %s, mostra o erro com Tentar de novo, mantém o texto e a nova tentativa funciona', async (_, resposta) => {
    await abrirTermos([async () => resposta(), () => json(200, { versao: '2026-12-18' })]);
    expect((await screen.findByRole('alert', {}, ESPERA)).textContent).toMatch(/Não deu para ver a versão em vigor/);
    expect(screen.getByRole('heading', { level: 2, name: 'O que é o EngajaDev' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByText(/Versão em vigor: 2026-12-18/, {}, ESPERA)).toBeTruthy();
  });

  it('a Política de privacidade não pede a versão', async () => {
    window.history.replaceState(null, '', '/privacidade');
    const { default: Legal } = await import('../paginas/Legal.jsx');
    const fetchFalso = vi.fn();
    vi.stubGlobal('fetch', fetchFalso);
    render(
      <MemoryRouter initialEntries={['/privacidade']}>
        <Legal />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Política de privacidade' })).toBeTruthy();
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe('Build do modo api · pré-carga da fonte-api', () => {
  it('o vite.config.js põe o modulepreload de fonte-api.js no index.html, para toda rota', () => {
    const vite = fs.readFileSync(path.resolve(__dirname, '../../vite.config.js'), 'utf8');
    expect(vite).toMatch(/fonte-api\\\.js/);
    expect(vite).toMatch(/rel="modulepreload" href=/);
  });
});

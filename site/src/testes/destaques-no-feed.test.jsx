// A fileira de destaques do Feed no modo api: junta os comprados que estão valendo (GET /api/posts, "destaques") com o da semana
// (GET /api/posts/destaque), sem repetir. Sem nenhum, ou se a busca falhar, a fileira some e o Feed continua.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const post = (id, nome, extra) => ({ id, url: `https://dev.to/p/${id}`, titulo: `Título ${id}`, descricao: '', rede: 'devto', criadoEm: Date.now() - id * 6e4, editadoEm: null, autor: { id, nome, usuario: `pessoa${id}` }, curtidas: 1, comentarios: 0, curtiu: false, comentou: false, ...extra });
let rotas;
beforeEach(() => {
  rotas = {
    '/api/auth/eu': [200, { id: 99, nome: 'Ana Dev', usuario: 'anadev', email: 'ana@exemplo.com', bio: '', criadoEm: 0, admin: false }],
    '/api/posts?limite=50': [200, { posts: [post(1, 'Bia Ramos'), post(2, 'Caio Mendes')], proximo: null, destaques: [] }],
    '/api/posts/destaque': [200, { destaque: null }],
  };
  vi.stubGlobal('fetch', vi.fn((url) => {
    const [status, corpo] = rotas[url] || [404, { erro: 'sem rota' }];
    return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function abrir() {
  window.history.replaceState(null, '', '/feed');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={['/feed']}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Título 1' }, ESPERA);
}
const naFileira = () => [...document.querySelectorAll('.destaques__item')].map((a) => a.getAttribute('aria-label'));

it('os comprados entram na ordem do servidor, sem repetir o que as duas respostas trazem, mesmo fora dos 50 do feed', async () => {
  rotas['/api/posts?limite=50'][1].destaques = [post(2, 'Caio Mendes'), post(9, 'Duda Alves')];
  rotas['/api/posts/destaque'] = [200, { destaque: { ...post(9, 'Duda Alves'), motivo: 'premio' } }];
  await abrir();
  expect(naFileira()).toEqual(['Destaque de Caio Mendes: Título 2', 'Destaque de Duda Alves: Título 9']);
});

it('sem comprado, entra o da semana; o toque abre em tela cheia, e Esc fecha com o foco de volta na foto', async () => {
  rotas['/api/posts/destaque'] = [200, { destaque: { ...post(1, 'Bia Ramos'), motivo: 'semana' } }];
  await abrir();
  expect(naFileira()).toEqual(['Destaque de Bia Ramos: Título 1']);
  const foto = document.querySelector('.destaques__item');
  fireEvent.click(foto);
  expect(await screen.findByRole('dialog', { name: 'Post em destaque: Título 1' })).toBeTruthy();
  expect(document.activeElement.getAttribute('aria-label')).toBe('Fechar');
  fireEvent.keyDown(document.activeElement, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(foto);
});

it.each([
  ['sem nenhum destaque', [200, { destaque: null }]],
  ['se a busca do destaque falhar', [500, { erro: 'Algo deu errado.' }]],
])('%s, a fileira some e os posts continuam', async (_, resposta) => {
  rotas['/api/posts/destaque'] = resposta;
  await abrir();
  expect(document.querySelector('.destaques')).toBeNull();
  expect(document.querySelectorAll('.cartao-post').length).toBe(2);
});

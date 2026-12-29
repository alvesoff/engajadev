// Postar no modo api com os mesmos casos de link do teste da API (backend/test/casos-de-link.js): o que é repetido, o que só
// parece e o link que fica salvo. O servidor simulado usa as funções de verdade do backend para reconhecer o link.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { analisarLink, chaveDoPost } from '../../../backend/src/redes.js';
import { MESMO_POST, POSTS_DIFERENTES, SALVOS } from '../../../backend/test/casos-de-link.js';

const ESPERA = { timeout: 3000 };
const EU = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5, admin: false };
const REPETIDO = [409, { erro: 'Este link já foi divulgado no EngajaDev.', campo: 'url' }];
let salvos;
let recusa;

function publicar({ url, titulo }) {
  if (recusa) return recusa;
  const link = analisarLink(url);
  const chave = (l) => chaveDoPost(l.url, l.rede)?.chave ?? l.url;
  if (salvos.some((s) => s.url === link.url || chave(s) === chave(link))) return REPETIDO;
  salvos.push({ id: salvos.length + 1, ...link, titulo, descricao: '', criadoEm: Date.now(), autor: EU, curtidas: 0, comentarios: 0, curtiu: false });
  return [201, { post: salvos.at(-1), pontos: { criador: 0 } }];
}

async function carregar(rota) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const { servidor } = await import('../fonte.js');
  const { default: iniciar } = await import('../fonte-api.js');
  await iniciar();
  const { POSTS } = await import('../dados.js');
  return { servidor, POSTS };
}
async function abrir(rota) {
  await carregar(rota);
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
}

beforeEach(() => {
  salvos = [];
  recusa = null;
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const [status, corpo] =
      init.method === 'POST' && url === '/api/posts' ? publicar(JSON.parse(init.body))
        : url === '/api/auth/eu' ? [200, EU]
          : url.startsWith('/api/posts?') ? [200, { posts: [], proximo: null, destaques: [] }]
            : [404, { erro: 'sem rota simulada' }];
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Postar: o mesmo resultado da API para cada link', () => {
  it.each(MESMO_POST)('repetido: %s', async (_, a, b) => {
    const { servidor } = await carregar('/postar');
    await servidor.postar({ url: a, titulo: 'Primeiro', descricao: '' });
    await expect(servidor.postar({ url: b, titulo: 'Segundo', descricao: '' })).rejects.toMatchObject({ status: 409, campo: 'url' });
  });

  it.each(POSTS_DIFERENTES)('não é repetido: %s', async (_, a, b) => {
    const { servidor, POSTS } = await carregar('/postar');
    await servidor.postar({ url: a, titulo: 'Primeiro', descricao: '' });
    await servidor.postar({ url: b, titulo: 'Segundo', descricao: '' });
    expect(POSTS).toHaveLength(2);
  });

  // "Abrir no ..." usa https:// + o url guardado
  it.each(SALVOS)('link que abre depois de publicar: %s', async (_, colado, salvo) => {
    const { servidor, POSTS } = await carregar('/postar');
    await servidor.postar({ url: colado, titulo: 'Salvo', descricao: '' });
    expect(`https://${POSTS[0].url}`).toBe(salvo);
  });

  it('sem https no meio de um texto, a porta também fica', async () => {
    const { servidor } = await carregar('/postar');
    expect(servidor.acharLink('veja site.dev:8443/x agora')).toBe('site.dev:8443/x');
  });
});

describe('Postar: "Tentar de novo" só quando repetir pode dar certo', () => {
  const tentarPublicar = async (resposta) => {
    recusa = resposta;
    await abrir('/postar');
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: 'https://dev.to/ana/filas' } });
    fireEvent.click(await screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA)); // a busca da prévia termina antes
    fireEvent.change(screen.getByRole('textbox', { name: /^título/i }), { target: { value: 'Filas no Node' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByText(resposta[1].erro, {}, ESPERA);
  };

  it.each([
    ['link repetido', REPETIDO],
    ['limite do dia', [429, { erro: 'Você já divulgou 5 posts hoje. Volte amanhã!', motivo: 'limite_posts' }]],
    ['título recusado', [400, { erro: 'O título deve ter de 3 a 120 caracteres.', campo: 'titulo' }]],
  ])('%s: o botão continua "Publicar"', async (_, resposta) => {
    await tentarPublicar(resposta);
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(screen.getByRole('button', { name: /^publicar$/i }).disabled).toBe(false);
  });

  it.each([
    ['erro do servidor', [500, { erro: 'Algo deu errado do nosso lado.' }]],
    ['pedidos demais', [429, { erro: 'Muitos pedidos. Espere um pouco.', esperarSegundos: 5 }]],
  ])('%s: "Tentar de novo" e, repetindo, publica', async (_, resposta) => {
    await tentarPublicar(resposta);
    recusa = null;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByRole('heading', { name: 'Seu post está no feed' }, ESPERA);
  });
});

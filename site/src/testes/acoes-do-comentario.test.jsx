// Ações no balão do comentário. Modo api com um servidor simulado no formato do backend (backend/src/rotas) e modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 4000 };
const AGORA = Date.now();
const ANA = { id: 1, nome: 'Ana Dev', usuario: 'anadev' };
const BRUNO = { id: 2, nome: 'Bruno QA', usuario: 'brunoqa' };
const APAGAR = { name: 'Apagar seu comentário' };

const baloes = () => [...document.querySelectorAll('.comentario[data-id]')].map((li) => li.dataset.id);
const contador = () => screen.getByRole('heading', { name: /^Comentários ·/ }).textContent;
const modal = () => within(screen.getByRole('dialog'));
const balao = (id) => within(document.querySelector(`.comentario[data-id="${id}"]`));

let banco; // comentários do post 7, do mais novo para o mais antigo
let pedidos;
let responder; // um teste troca uma resposta: recebe a chave e devolve [status, corpo]

async function montar(rota) {
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}
async function abrir(rota = '/p/7') {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  await (await import('../fonte-api.js')).default();
  await montar(rota);
  await waitFor(() => expect(baloes().length).toBeGreaterThan(0), ESPERA);
}

beforeEach(() => {
  pedidos = [];
  responder = () => null;
  banco = [[104, ANA], [103, BRUNO], [102, ANA], [101, BRUNO]].map(([id, autor]) => ({ id, texto: `Comentário número ${id}`, criadoEm: AGORA - 6e4, autor, ...(autor === ANA && { pontuou: id === 102 }) }));
  const post = () => ({ id: 7, url: 'https://dev.to/brunoqa/testes', titulo: 'Testes que não quebram', descricao: '', rede: 'devto', criadoEm: AGORA - 72e5, editadoEm: null, autor: BRUNO, curtidas: 4, comentarios: banco.length, curtiu: false, comentou: banco.some((c) => c.autor === ANA) });
  const resposta = (chave) => {
    if (chave === 'GET /api/auth/eu') return [200, { ...ANA, email: 'ana@exemplo.com', bio: '', criadoEm: AGORA, admin: false }];
    if (chave === 'GET /api/posts?limite=50') return [200, { posts: [post()], proximo: null }];
    if (chave === 'GET /api/posts/7?comentarios=0') return [200, { post: post() }];
    if (chave.startsWith('GET /api/posts/7/comentarios')) return [200, { comentarios: banco, total: banco.length, proximo: null }];
    const apagar = chave.match(/^DELETE \/api\/posts\/7\/comentarios\/(\d+)$/);
    if (apagar) {
      banco = banco.filter((c) => c.id !== Number(apagar[1]));
      return [200, { post: post() }];
    }
    if (chave === 'GET /api/denuncias/motivos?de=comentario') return [200, { motivos: { spam: 'Spam ou propaganda', outro: 'Outro motivo' } }];
    if (/^POST \/api\/posts\/7\/comentarios\/\d+\/denuncias$/.test(chave)) return [201, { ok: true }];
    return [404, { erro: `sem rota simulada: ${chave}` }];
  };
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    pedidos.push({ chave, corpo: init.body && JSON.parse(init.body) });
    const [status, corpo] = responder(chave) || resposta(chave);
    return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});
const enviados = (metodo) => pedidos.filter((p) => p.chave.startsWith(metodo)).map((p) => p.chave);

describe('Apagar o próprio comentário (modo api)', () => {
  it('só os seus têm Apagar; confirma antes, e o balão, a contagem e o foco se acertam sem recarregar', async () => {
    await abrir();
    expect(screen.getAllByRole('button', APAGAR)).toHaveLength(2);
    expect(balao(103).queryByRole('button', APAGAR)).toBeNull();

    fireEvent.click(balao(102).getByRole('button', APAGAR));
    expect(modal().getByText('“Comentário número 102”')).toBeTruthy();
    expect(modal().getByText(/não tem volta. Os pontos que ele rendeu ficam, e comentar de novo neste post não soma outra vez/)).toBeTruthy();
    fireEvent.click(modal().getByRole('button', { name: 'Voltar' }));
    expect(enviados('DELETE')).toEqual([]);

    fireEvent.click(balao(102).getByRole('button', APAGAR));
    fireEvent.click(modal().getByRole('button', { name: 'Apagar comentário' }));
    await waitFor(() => expect(baloes()).toEqual(['104', '103', '101']), ESPERA);
    expect(enviados('DELETE')).toEqual(['DELETE /api/posts/7/comentarios/102']);
    expect(contador()).toBe('Comentários · 3');
    expect(screen.getByText('Comentário apagado')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement.dataset.id).toBe('101'), ESPERA);
  });

  it('o foco vai para o vizinho mesmo quando o quadro do navegador chega antes de a lista ser redesenhada', async () => {
    vi.stubGlobal('requestAnimationFrame', (f) => f() ?? 0); // o Safari pode chamar antes de o React desenhar
    await abrir();
    fireEvent.click(balao(102).getByRole('button', APAGAR));
    fireEvent.click(modal().getByRole('button', { name: 'Apagar comentário' }));
    await waitFor(() => expect(baloes()).toEqual(['104', '103', '101']), ESPERA);
    await waitFor(() => expect(document.activeElement.dataset.id).toBe('101'), ESPERA);
  });

  it('o que não rendeu pontos (curto, por exemplo) não fala deles, nem o que acabou de ser publicado', async () => {
    await abrir();
    const SEM_PONTOS = 'Ele sai do post para todo mundo e não tem volta.';
    fireEvent.click(balao(104).getByRole('button', APAGAR));
    expect(modal().getByText(SEM_PONTOS)).toBeTruthy();
    fireEvent.click(modal().getByRole('button', { name: 'Voltar' }));

    const publicar = async (id, texto, pontuou) => {
      responder = (chave) => (chave === 'POST /api/posts/7/comentarios' ? [201, { comentario: { id, texto, criadoEm: AGORA, autor: ANA, pontuou }, pontos: { engajador: 0, criador: pontuou ? 2 : 0 } }] : null);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: texto } });
      fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
      await waitFor(() => expect(baloes()[0]).toBe(String(id)), ESPERA);
      fireEvent.click(balao(id).getByRole('button', APAGAR));
    };
    await publicar(105, 'Um comentário que não coube no limite do dia.', false);
    expect(modal().getByText(SEM_PONTOS)).toBeTruthy();
    fireEvent.click(modal().getByRole('button', { name: 'Voltar' }));
    await publicar(106, 'Um comentário que rendeu só para quem postou.', true);
    expect(modal().getByText(/Os pontos que ele rendeu ficam/)).toBeTruthy();
  });

  it('se já tinha sido apagado em outro aparelho (404), avisa e tira o balão do mesmo jeito', async () => {
    await abrir();
    responder = (chave) => (chave.startsWith('DELETE') ? [404, { erro: 'Este comentário não existe mais.' }] : null);
    fireEvent.click(balao(104).getByRole('button', APAGAR));
    fireEvent.click(modal().getByRole('button', { name: 'Apagar comentário' }));
    expect(await screen.findByText('Este comentário não existe mais.', {}, ESPERA)).toBeTruthy();
    expect(baloes()).toEqual(['103', '102', '101']);
    expect(contador()).toBe('Comentários · 3');
  });

  it('sem conexão, nada muda na lista e dá para tentar de novo', async () => {
    await abrir();
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('rede'))));
    fireEvent.click(balao(104).getByRole('button', APAGAR));
    fireEvent.click(modal().getByRole('button', { name: 'Apagar comentário' }));
    expect(await modal().findByText(/se já tiver sido feito, nada se repete/, {}, ESPERA)).toBeTruthy();
    expect(baloes()).toHaveLength(4);
    vi.stubGlobal('fetch', real);
    fireEvent.click(modal().getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(baloes()).toHaveLength(3), ESPERA);
  });
});

describe('Denunciar o comentário de outra pessoa (modo api)', () => {
  const DENUNCIAR = { name: 'Denunciar o comentário de Bruno QA' };

  it('só os dos outros têm Denunciar; envia o motivo e só aquele balão vira Denunciado', async () => {
    await abrir();
    expect(screen.getAllByRole('button', DENUNCIAR)).toHaveLength(2);
    expect(balao(104).queryByRole('button', { name: /^Denunci/ })).toBeNull();
    fireEvent.click(balao(103).getByRole('button', DENUNCIAR));
    fireEvent.click(await modal().findByRole('button', { name: 'Enviar denúncia' }));
    expect(modal().getByText('Escolha o motivo da denúncia.')).toBeTruthy();
    expect(enviados('POST')).toEqual([]);
    fireEvent.click(modal().getByLabelText('Spam ou propaganda'));
    fireEvent.click(modal().getByRole('button', { name: 'Enviar denúncia' }));
    const feito = await balao(103).findByRole('button', { name: 'Denunciado: o comentário de Bruno QA' }, ESPERA);
    expect(feito.getAttribute('aria-disabled')).toBe('true');
    expect(pedidos.filter((p) => p.chave.startsWith('POST'))).toEqual([{ chave: 'POST /api/posts/7/comentarios/103/denuncias', corpo: { motivo: 'spam', detalhe: '' } }]);
    expect(balao(101).getByRole('button', DENUNCIAR)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Denunciar' })).toBeTruthy(); // o do post continua
  });

  it('quem já denunciou (409) lê o aviso e, ao fechar, o balão vira Denunciado', async () => {
    await abrir();
    responder = (chave) => (chave.startsWith('POST') ? [409, { erro: 'Você já denunciou este comentário. A moderação vai analisar.' }] : null);
    fireEvent.click(balao(101).getByRole('button', DENUNCIAR));
    fireEvent.click(await modal().findByLabelText('Spam ou propaganda'));
    fireEvent.click(modal().getByRole('button', { name: 'Enviar denúncia' }));
    expect(await modal().findByText(/Você já denunciou este comentário/, {}, ESPERA)).toBeTruthy();
    fireEvent.click(modal().getByText('Fechar'));
    expect(balao(101).getByRole('button', { name: /^Denunciado/ })).toBeTruthy();
  });
});

describe('Modo exemplo', () => {
  it('apagar tira o seu comentário, baixa a contagem, e a página seguinte não repete nem pula', async () => {
    await montar('/p/open-source-sem-medo');
    fireEvent.click(await screen.findByRole('button', APAGAR, ESPERA));
    fireEvent.click(modal().getByRole('button', { name: 'Apagar comentário' }));
    await waitFor(() => expect(baloes()).toHaveLength(4), ESPERA);
    expect(contador()).toBe('Comentários · 14');
    fireEvent.click(screen.getByRole('button', { name: 'Ver mais comentários' }));
    await waitFor(() => expect(baloes()).toHaveLength(9), ESPERA);
    expect(baloes()).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `open-source-sem-medo-${n}`));
  });
});

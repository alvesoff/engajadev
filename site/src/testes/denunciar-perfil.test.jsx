// Denunciar o perfil de outra pessoa, a fila do Admin (manter, tirar a foto ou limpar o perfil) e o aviso no histórico de quem denunciou.
// Modo api, com o fetch simulado no formato do backend (backend/src/rotas); no fim, o modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const AGORA = Date.now();
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: AGORA - 864e5 * 30, admin: false };
const perfilDe = (id, nome, usuario) => ({ usuario: { id, nome, usuario, bio: 'Bia que testa.', criadoEm: AGORA - 864e5 * 60 }, pontos: { total: 9 }, posicoes: { semana: {} }, numeros: { posts: 0 }, posts: [] });
const MOTIVOS_PERFIL = { nome_ofensivo: 'Nome, foto ou bio com ofensa', outra_pessoa: 'Se passa por outra pessoa', outro: 'Outro motivo' };
const denuncia = (id, quem, detalhe = '') => ({ id, motivo: 'nome_ofensivo', detalhe, criadoEm: AGORA, quem });
const PERFIS = [
  { perfil: { id: 2, nome: 'Nome Feio', usuario: 'bruno', bio: 'Bio feia.', criadoEm: AGORA - 864e5 * 60, posts: 3 }, total: 1, motivos: { nome_ofensivo: 1 }, ultima: AGORA, denuncias: [denuncia(1, { nome: 'Carla', usuario: 'carla' }, 'Ofende a turma.')] },
  { perfil: { id: 1, nome: 'Ana Dev', usuario: 'anadev', bio: '', criadoEm: AGORA - 864e5 * 60, posts: 1 }, total: 2, motivos: { nome_ofensivo: 2 }, ultima: AGORA, denuncias: [denuncia(2, null), denuncia(3, null)] },
];

let rotas;
let chamadas;
const enviados = () => chamadas.filter((c) => c.chave.startsWith('POST'));

function preparar(admin = false) {
  const vazio = [200, { pessoas: [] }];
  rotas = {
    'GET /api/auth/eu': [200, { ...EU_API, admin }],
    'GET /api/regras': [200, {}],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null }],
    'GET /api/rankings?periodo=semana&tipo=engajador': vazio,
    'GET /api/rankings?periodo=semana&tipo=criador': vazio,
    'GET /api/rankings?periodo=geral&tipo=engajador': vazio,
    'GET /api/rankings?periodo=geral&tipo=criador': vazio,
    'GET /api/carteira': [200, { saldo: 9, totalGanho: 9, semana: 9, hoje: { engajador: 0, criador: 0 }, extrato: [], resgates: [] }],
    'GET /api/premios': [200, { premios: [] }],
    'GET /api/usuarios/anadev': [200, perfilDe(1, 'Ana Dev', 'anadev')],
    'GET /api/usuarios/bruno': [200, perfilDe(2, 'Bruno QA', 'bruno')],
    'GET /api/denuncias/motivos?de=perfil': [200, { motivos: MOTIVOS_PERFIL }],
    'GET /api/admin/resgates?status=pendente&limite=1': [200, { resgates: [], proximo: null, pendentes: 0 }],
    'GET /api/admin/denuncias': [200, { fila: [], perfis: PERFIS, motivos: MOTIVOS_PERFIL }],
  };
}
async function abrir(rota, api = true) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  if (api) {
    vi.stubEnv('VITE_FONTE', 'api');
    await (await import('../fonte-api.js')).default();
  }
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}
const modal = () => within(screen.getByRole('dialog'));
const clicar = (nome, dentro = screen) => fireEvent.click(dentro.getByRole('button', { name: nome }));

beforeEach(() => {
  preparar();
  chamadas = [];
  vi.stubGlobal('fetch', vi.fn((url, init = {}) => {
    const chave = `${init.method || 'GET'} ${url}`;
    chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
    const [status, corpo] = rotas[chave] || [404, { erro: `sem rota simulada: ${chave}` }];
    return Promise.resolve(new Response(JSON.stringify(corpo), { status }));
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

describe('Denunciar perfil (modo api)', () => {
  it('no perfil de outra pessoa, com os motivos de perfil; depois o botão vira Denunciado', async () => {
    rotas['POST /api/usuarios/bruno/denuncias'] = [201, { ok: true }];
    await abrir('/u/bruno');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    fireEvent.click(await modal().findByLabelText('Se passa por outra pessoa'));
    expect(modal().getByRole('heading', { name: 'Denunciar este perfil' })).toBeTruthy();
    expect(modal().getByText(/A pessoa não fica sabendo que foi você/)).toBeTruthy();
    clicar('Enviar denúncia', modal());
    expect((await screen.findByRole('button', { name: 'Denunciado' })).getAttribute('aria-disabled')).toBe('true');
    expect(enviados()).toEqual([{ chave: 'POST /api/usuarios/bruno/denuncias', corpo: { motivo: 'outra_pessoa', detalhe: '' } }]);
  });

  it('quem já denunciou (409) lê a mensagem do servidor e só pode fechar', async () => {
    rotas['POST /api/usuarios/bruno/denuncias'] = [409, { erro: 'Você já denunciou este perfil. A moderação vai analisar.' }];
    await abrir('/u/bruno');
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    fireEvent.click(await modal().findByLabelText('Nome, foto ou bio com ofensa'));
    clicar('Enviar denúncia', modal());
    expect(await modal().findByText(/Você já denunciou este perfil/)).toBeTruthy();
    fireEvent.click(modal().getByText('Fechar'));
    expect(screen.getByRole('button', { name: 'Denunciado' })).toBeTruthy();
  });

  it('no próprio perfil não há Denunciar', async () => {
    await abrir('/u/anadev');
    expect(await screen.findByRole('link', { name: 'Editar perfil' }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Denunciar' })).toBeNull();
  });
});

describe('Perfil na fila do Admin (modo api)', () => {
  beforeEach(() => preparar(true));

  it('mostra nome, @, bio, idade da conta e posts; limpar explica o que muda e tira só ele da fila', async () => {
    rotas['POST /api/admin/denuncias/perfis/2/limpar'] = [200, { fechadas: 1 }];
    const { container } = await abrir('/admin/denuncias');
    const card = within((await screen.findByText('Bio: “Bio feia.”', {}, ESPERA)).closest('section'));
    expect(card.getByRole('link', { name: 'Nome Feio' }).getAttribute('href')).toBe('/u/bruno');
    expect(card.getByText(/^@bruno · conta criada em .+ · 3 posts$/)).toBeTruthy();
    expect(card.getByText('Carla,')).toBeTruthy();
    expect(card.getByText('Ofende a turma.')).toBeTruthy();
    clicar('Limpar perfil de Nome Feio');
    expect(modal().getByText(/O nome vira “Participante”, a bio fica vazia e a foto é apagada.*A conta, o @bruno, os posts e os pontos continuam/)).toBeTruthy();
    clicar('Limpar perfil', modal());
    expect(await screen.findByText('Perfil limpo')).toBeTruthy();
    expect(enviados().map((c) => c.chave)).toEqual(['POST /api/admin/denuncias/perfis/2/limpar']);
    expect(screen.queryByText('Bio: “Bio feia.”')).toBeNull();
    expect(container.querySelector('.equacao__termo').textContent).toBe('1item para conferir');
  });

  it('com foto, mostra a imagem e deixa tirar só ela; sem foto, o botão não existe', async () => {
    const r = await rotas['GET /api/admin/denuncias'][1];
    const perfis = r.perfis.map((x) => (x.perfil.id === 2 ? { ...x, perfil: { ...x.perfil, foto: '/api/fotos/a.jpg', fotoGrande: '/api/fotos/a-grande.jpg' } } : x));
    rotas['GET /api/admin/denuncias'] = [200, { ...r, perfis }];
    rotas['POST /api/admin/denuncias/perfis/2/remover-foto'] = [200, { fechadas: 1 }];
    await abrir('/admin/denuncias');
    expect((await screen.findByAltText('Foto do perfil de Nome Feio', {}, ESPERA)).getAttribute('src')).toBe('/api/fotos/a-grande.jpg');
    expect(screen.getAllByRole('button', { name: /^Tirar a foto/ })).toHaveLength(1);
    clicar('Tirar a foto do perfil de Nome Feio');
    clicar('Tirar a foto', modal());
    expect(await screen.findByText('Foto removida')).toBeTruthy();
    expect(enviados().map((c) => c.chave)).toEqual(['POST /api/admin/denuncias/perfis/2/remover-foto']);
    expect(screen.queryByText('Bio: “Bio feia.”')).toBeNull();
  });

  it('manter chama a rota do perfil; se outra pessoa já tratou (404), avisa e recarrega', async () => {
    rotas['POST /api/admin/denuncias/perfis/2/manter'] = [404, { erro: 'Este perfil não tem denúncias abertas.' }];
    await abrir('/admin/denuncias');
    fireEvent.click(await screen.findByRole('button', { name: 'Manter perfil de Nome Feio' }, ESPERA));
    clicar('Manter perfil', modal());
    expect(await screen.findByText('Este perfil não tem denúncias abertas.')).toBeTruthy();
    await waitFor(() => expect(chamadas.filter((c) => c.chave === 'GET /api/admin/denuncias')).toHaveLength(2));
  });

  it('a denúncia do próprio perfil não diz quem denunciou nem deixa decidir', async () => {
    await abrir('/admin/denuncias');
    const card = within((await screen.findByRole('link', { name: 'Ana Dev' }, ESPERA)).closest('section'));
    expect(card.getByText('É sobre você, então quem denunciou não aparece. Outra pessoa que administra precisa decidir.')).toBeTruthy();
    expect(card.queryByRole('button')).toBeNull();
  });

  it('API que ainda não manda perfis: a tela abre sem quebrar', async () => {
    rotas['GET /api/admin/denuncias'] = [200, { fila: [], motivos: {} }];
    await abrir('/admin/denuncias');
    expect(await screen.findByText('Nenhuma denúncia para conferir', {}, ESPERA)).toBeTruthy();
  });
});

describe('Aviso de denúncia analisada (modo api)', () => {
  it('diz só o resultado e leva aos Termos', async () => {
    const aviso = (id, tipo) => ({ id, tipo, criadoEm: AGORA, lida: false, quem: null, pessoas: 0, post: null, resgate: null });
    rotas['GET /api/notificacoes'] = [200, { notificacoes: [aviso(2, 'denuncia_com_remocao'), aviso(1, 'denuncia_sem_remocao')], proximo: null, naoLidas: 2 }];
    const { container } = await abrir('/notificacoes');
    expect(await screen.findByText('Sua denúncia foi analisada. O que você apontou saiu do ar.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Sua denúncia foi analisada. Nada saiu do ar.')).toBeTruthy();
    expect([...container.querySelectorAll('.historico__avisos a')].map((a) => a.getAttribute('href'))).toEqual(['/termos', '/termos']);
  });
});

describe('Modo exemplo', () => {
  it('denuncia sem servidor; no Admin, limpar troca o nome no perfil', async () => {
    await abrir('/u/biaramos', false);
    fireEvent.click(await screen.findByRole('button', { name: 'Denunciar' }, ESPERA));
    fireEvent.click(await modal().findByLabelText('Spam ou propaganda'));
    clicar('Enviar denúncia', modal());
    expect(await screen.findByRole('button', { name: 'Denunciado' })).toBeTruthy();
    cleanup();
    await abrir('/admin/denuncias', false);
    fireEvent.click(await screen.findByRole('button', { name: 'Limpar perfil de Marcos Vieira' }, ESPERA));
    clicar('Limpar perfil', modal());
    expect(await screen.findByText('Perfil limpo')).toBeTruthy();
    expect((await import('../dados.js')).PESSOAS.marcosvieira).toMatchObject({ nome: 'Participante', iniciais: 'P', bio: '' });
    expect(chamadas).toEqual([]);
  });
});

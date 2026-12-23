// Mudar e-mail (Minha conta) e Confirmar e-mail, no modo api (fetch simulado no formato do backend) e no modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: '', criadoEm: Date.now() - 864e5 * 30, admin: false };
const REGRAS_API = {
  pontos: { curtir: 2, comentar: 5, curtidaRecebida: 1, comentarioRecebido: 2, publicarPost: 0 },
  limites: { pontosDiariosEngajador: 40, pontosDiariosCriador: 80, cooldownSegundos: 10, comentarioMinCaracteres: 20, comentariosPontuadosPorPost: 1, postsPorDia: 3, cadastrosPorIpHora: 10, denunciasPorDia: 10 },
  ranking: { limiarTopGeral: 10, tamanho: 50 },
  periodo: { inicioSemanaDia: 1, inicioSemanaHora: 0, fusoHorarioMinutos: -180 },
  texto: { tituloMax: 120, descricaoMax: 500, comentarioMax: 1000 },
};
const vazio = (periodo, tipo) => ({ periodo, tipo, inicio: 0, fim: 0, minimo: 1, pessoas: [] });

let rotas;
let chamadas;
function responder(url, init = {}) {
  const chave = `${init.method || 'GET'} ${url}`;
  chamadas.push({ chave, corpo: init.body ? JSON.parse(init.body) : undefined });
  const r = typeof rotas[chave] === 'function' ? rotas[chave](init) : rotas[chave];
  const [status, corpo] = r || [404, { erro: `sem rota simulada: ${chave}` }];
  return Promise.resolve(new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } }));
}

async function abrirApi(rota, { logado = true } = {}) {
  window.history.replaceState(null, '', rota);
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  if (!logado) rotas['GET /api/auth/eu'] = [401, { erro: 'Você não está conectado.' }];
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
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
async function abrirExemplo(rota) {
  vi.resetModules();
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

beforeEach(() => {
  chamadas = [];
  rotas = {
    'GET /api/auth/eu': [200, EU_API],
    'GET /api/regras': [200, REGRAS_API],
    'GET /api/posts?limite=50': [200, { posts: [], proximo: null, destaques: [] }],
    'GET /api/rankings?periodo=semana&tipo=engajador': [200, vazio('semana', 'engajador')],
    'GET /api/rankings?periodo=semana&tipo=criador': [200, vazio('semana', 'criador')],
    'GET /api/rankings?periodo=geral&tipo=engajador': [200, vazio('geral', 'engajador')],
    'GET /api/rankings?periodo=geral&tipo=criador': [200, vazio('geral', 'criador')],
    'GET /api/carteira': [200, { saldo: 0, totalGanho: 0, resgatado: 0, porPapel: { engajador: 0, criador: 0 }, semana: 0, hoje: { engajador: 0, criador: 0 }, extrato: [], proximo: null, resgates: [] }],
    'GET /api/premios': [200, { premios: [] }],
    'GET /api/usuarios/anadev': [200, { usuario: EU_API, pontos: { total: 0, semana: 0, porPapel: { engajador: 0, criador: 0 } }, posicoes: { semana: { engajador: null, criador: null }, geral: { engajador: null, criador: null } }, numeros: { posts: 0, curtidasRecebidas: 0, comentariosRecebidos: 0, curtidasFeitas: 0, comentariosFeitos: 0 }, posts: [] }],
    'GET /api/auth/sessoes': [200, { outras: 0 }],
  };
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const digitar = (rotulo, valor) => fireEvent.change(typeof rotulo === 'string' || rotulo instanceof RegExp ? screen.getByLabelText(rotulo) : rotulo, { target: { value: valor } });
const campo = (rotulo) => screen.findByLabelText(rotulo, {}, ESPERA);
const posts = (chave) => chamadas.filter((c) => c.chave === chave);

describe('Mudar e-mail (Minha conta)', () => {
  const abrirConta = async () => {
    await abrirApi('/conta');
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar e-mail' }, ESPERA));
    await screen.findByLabelText('E-mail novo', {}, ESPERA);
  };

  it('mostra o e-mail atual, valida e manda senha e e-mail novo; avisa que falta abrir o link', async () => {
    rotas['POST /api/auth/mudar-email'] = [200, { ok: true, emailNovo: 'novo@exemplo.com' }];
    await abrirConta();
    expect(screen.getByText('anadev@exemplo.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText('Digite um e-mail válido, como voce@exemplo.com.')).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-email-novo');
    digitar('E-mail novo', 'anadev@exemplo.com');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText('Este já é o seu e-mail.')).toBeTruthy();
    digitar('E-mail novo', ' novo@exemplo.com ');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText('Digite sua senha atual.')).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-email-senha');
    expect(posts('POST /api/auth/mudar-email')).toHaveLength(0);

    digitar('Sua senha', 'minhasenha1');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText(/Enviamos um link para novo@exemplo\.com/, {}, ESPERA)).toBeTruthy();
    expect(posts('POST /api/auth/mudar-email')[0].corpo).toEqual({ senhaAtual: 'minhasenha1', emailNovo: 'novo@exemplo.com' });
    expect(screen.getByLabelText('Sua senha').value).toBe('');
    expect(screen.getByLabelText('E-mail novo').value).toBe('');
  });

  it('erros do servidor: senha errada no campo da senha, e-mail em uso no campo do e-mail', async () => {
    await abrirConta();
    rotas['POST /api/auth/mudar-email'] = [400, { erro: 'A senha atual está errada.', campo: 'senhaAtual' }];
    digitar('E-mail novo', 'novo@exemplo.com');
    digitar('Sua senha', 'errada123');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText('A senha atual está errada.', {}, ESPERA)).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-email-senha');
    rotas['POST /api/auth/mudar-email'] = [409, { erro: 'Já existe uma conta com este e-mail.', campo: 'email' }];
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText('Já existe uma conta com este e-mail.', {}, ESPERA)).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-email-novo');
  });

  it('modo exemplo: simula o pedido', async () => {
    await abrirExemplo('/conta');
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar e-mail' }, ESPERA));
    digitar(await campo('E-mail novo'), 'novo@exemplo.com');
    digitar('Sua senha', 'qualquer123');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link ao e-mail novo' }));
    expect(await screen.findByText(/Enviamos um link para novo@exemplo\.com/, {}, ESPERA)).toBeTruthy();
  });
});

describe('Cancelar a troca de e-mail', () => {
  it('modo api: com troca pendente, Cancelar troca avisa o servidor e o pendente some', async () => {
    rotas['GET /api/auth/eu'] = [200, { ...EU_API, emailPendente: 'invasor@exemplo.com' }];
    rotas['POST /api/auth/cancelar-email'] = [200, { ...EU_API, emailPendente: null }];
    await abrirApi('/conta');
    expect(await screen.findByText(/Falta confirmar invasor@exemplo.com/, {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar troca' }));
    expect(await screen.findByText('Troca cancelada. O link enviado ao e-mail novo não vale mais.', {}, ESPERA)).toBeTruthy();
    expect(chamadas.filter((c) => c.chave === 'POST /api/auth/cancelar-email')).toHaveLength(1);
    expect(screen.queryByText(/Falta confirmar/)).toBeNull();
  });
});

describe('Confirmar e-mail', () => {
  it('modo api: confirma ao abrir, uma vez só, e leva ao Entrar', async () => {
    rotas['POST /api/auth/confirmar-email'] = [200, { ok: true, email: 'novo@exemplo.com' }];
    await abrirApi('/confirmar-email?token=tok1', { logado: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'E-mail confirmado' }, ESPERA)).toBeTruthy();
    expect(screen.getByText('Seu e-mail agora é novo@exemplo.com. Use ele para entrar.')).toBeTruthy();
    expect(posts('POST /api/auth/confirmar-email')).toHaveLength(1);
    expect(posts('POST /api/auth/confirmar-email')[0].corpo).toEqual({ token: 'tok1' });
  });

  it('modo api: o link do e-mail traz o token no #fragmento', async () => {
    rotas['POST /api/auth/confirmar-email'] = [200, { ok: true, email: 'novo@exemplo.com' }];
    await abrirApi('/confirmar-email#token=tok2', { logado: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'E-mail confirmado' }, ESPERA)).toBeTruthy();
    expect(posts('POST /api/auth/confirmar-email')).toHaveLength(1);
    expect(posts('POST /api/auth/confirmar-email')[0].corpo).toEqual({ token: 'tok2' });
  });

  it.each([
    ['com sessão, pede outro link em Minha conta', true, '/conta'],
    ['sem sessão, vai direto ao Entrar', false, '/entrar'],
  ])('link vencido: mostra a mensagem do servidor e, %s', async (_, logado, destino) => {
    rotas['POST /api/auth/confirmar-email'] = [400, { erro: 'Este link não vale mais.', campo: 'token' }];
    await abrirApi('/confirmar-email?token=velho', { logado });
    expect(await screen.findByRole('heading', { level: 1, name: 'Link vencido' }, ESPERA)).toBeTruthy();
    expect(screen.getByText('Este link não vale mais.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pedir outro link' }).getAttribute('href')).toBe(destino);
    expect(document.querySelectorAll('.form-entrada .btn')).toHaveLength(1);
  });

  it('falha que não é do link: tenta de novo com o mesmo link', async () => {
    rotas['POST /api/auth/confirmar-email'] = [429, { erro: 'Muitos pedidos. Espere 1 minuto.' }];
    await abrirApi('/confirmar-email?token=bom', { logado: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'Não deu para confirmar' }, ESPERA)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pedir outro link' })).toBeNull();
    rotas['POST /api/auth/confirmar-email'] = [200, { ok: true, email: 'novo@exemplo.com' }];
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'E-mail confirmado' }, ESPERA)).toBeTruthy();
    expect(posts('POST /api/auth/confirmar-email')).toHaveLength(2);
  });

  it('link incompleto: não chama o servidor e a única ação é pedir outro', async () => {
    await abrirApi('/confirmar-email', { logado: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'Link incompleto' }, ESPERA)).toBeTruthy();
    expect(posts('POST /api/auth/confirmar-email')).toHaveLength(0);
    expect([...document.querySelectorAll('.form-entrada .btn')].map((b) => b.getAttribute('href'))).toEqual(['/entrar']);
  });

  it('modo exemplo: confirma sem servidor', async () => {
    await abrirExemplo('/confirmar-email?token=bom');
    expect(await screen.findByRole('heading', { level: 1, name: 'E-mail confirmado' }, ESPERA)).toBeTruthy();
  });
});

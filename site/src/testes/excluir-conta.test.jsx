// Excluir a própria conta (Minha conta): confirmação com senha, erros do servidor, acessibilidade do diálogo e modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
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
    'GET /api/rankings?periodo=geral&tipo=total': [200, vazio('geral', 'total')],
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
const posts = (chave) => chamadas.filter((c) => c.chave === chave);

const clicar = (nome) => fireEvent.click(screen.getByRole('button', { name: nome }));

describe('Excluir minha conta (Minha conta)', () => {
  const abrirConta = async () => {
    await abrirApi('/conta');
    await screen.findByRole('button', { name: 'Trocar e-mail' }, ESPERA);
    const { servidor } = await import('../fonte.js');
    servidor.recomecar = vi.fn();
    return servidor;
  };

  it('o cartão explica o que acontece e o botão abre um diálogo com foco na senha', async () => {
    await abrirConta();
    expect(screen.getByRole('heading', { name: 'Excluir conta' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    clicar('Excluir minha conta');
    const dialogo = await screen.findByRole('dialog', { name: 'Excluir sua conta?' });
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement.id).toBe('conta-excluir-senha');
    expect(dialogo.textContent).toMatch(/o link de cada post fica guardado, só para ninguém postar o mesmo link de novo;/);
    expect(dialogo.textContent).toMatch(/pontos que outras pessoas ganharam com você continuam com elas/);
    // Esc fecha sem excluir
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(posts('DELETE /api/conta')).toHaveLength(0);
  });

  it('sem senha não envia: mostra o erro no campo e mantém o foco nele', async () => {
    await abrirConta();
    clicar('Excluir minha conta');
    await screen.findByRole('dialog');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir minha conta' }));
    expect(await screen.findByText('Digite sua senha para confirmar.')).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-excluir-senha');
    expect(posts('DELETE /api/conta')).toHaveLength(0);
  });

  it('manda a senha por DELETE /api/conta e, ao excluir, recomeça em /entrar avisando', async () => {
    rotas['DELETE /api/conta'] = [204, undefined];
    const servidor = await abrirConta();
    clicar('Excluir minha conta');
    await screen.findByRole('dialog');
    digitar(screen.getByLabelText('Confirme com sua senha'), 'minhasenha1');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir minha conta' }));
    await waitFor(() => expect(posts('DELETE /api/conta')).toHaveLength(1), ESPERA);
    expect(posts('DELETE /api/conta')[0].corpo).toEqual({ senha: 'minhasenha1' });
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?conta=excluida'), ESPERA);
  });

  it('senha errada: a mensagem do servidor aparece no campo, a conta continua e o diálogo fica aberto', async () => {
    rotas['DELETE /api/conta'] = [400, { erro: 'A senha está errada.', campo: 'senha' }];
    const servidor = await abrirConta();
    clicar('Excluir minha conta');
    await screen.findByRole('dialog');
    digitar(screen.getByLabelText('Confirme com sua senha'), 'errada123');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir minha conta' }));
    expect(await screen.findByText('A senha está errada.', {}, ESPERA)).toBeTruthy();
    expect(document.activeElement.id).toBe('conta-excluir-senha');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(servidor.recomecar).not.toHaveBeenCalled();
  });

  it('sem conexão: o aviso fica na janela, o campo da senha não vira erro, a senha continua e dá para tentar de novo', async () => {
    let cair = true;
    rotas['DELETE /api/conta'] = () => {
      if (cair) throw new TypeError('Failed to fetch');
      return [204, undefined];
    };
    const servidor = await abrirConta();
    clicar('Excluir minha conta');
    const janela = within(await screen.findByRole('dialog'));
    const campo = janela.getByLabelText('Confirme com sua senha');
    digitar(campo, 'minhasenha1');
    fireEvent.click(janela.getByRole('button', { name: 'Excluir minha conta' }));
    const aviso = await janela.findByText(/Confira sua internet/, {}, ESPERA);
    expect(aviso.closest('.alerta--erro')).toBeTruthy();
    expect(aviso.closest('.campo')).toBeNull();
    expect(campo.getAttribute('aria-invalid')).not.toBe('true');
    expect(campo.value).toBe('minhasenha1');
    const confirmar = janela.getByRole('button', { name: 'Excluir minha conta' });
    await waitFor(() => expect(document.activeElement).toBe(confirmar));
    expect(servidor.recomecar).not.toHaveBeenCalled();
    cair = false;
    fireEvent.click(confirmar);
    await waitFor(() => expect(servidor.recomecar).toHaveBeenCalledWith('/entrar?conta=excluida'), ESPERA);
  });

  it('recusa que não é da senha (a única pessoa admin): o aviso fica na janela', async () => {
    rotas['DELETE /api/conta'] = [409, { erro: 'Você é a única pessoa admin.' }];
    await abrirConta();
    clicar('Excluir minha conta');
    const janela = within(await screen.findByRole('dialog'));
    digitar(janela.getByLabelText('Confirme com sua senha'), 'minhasenha1');
    fireEvent.click(janela.getByRole('button', { name: 'Excluir minha conta' }));
    expect((await janela.findByText('Você é a única pessoa admin.', {}, ESPERA)).closest('.alerta--erro')).toBeTruthy();
    expect(janela.getByLabelText('Confirme com sua senha').getAttribute('aria-invalid')).not.toBe('true');
  });

  it('muitas tentativas (429): avisa, desliga o botão e a sessão continua', async () => {
    rotas['DELETE /api/conta'] = [429, { erro: 'Muitas tentativas com a senha errada. Espere 15 minutos e tente de novo.', esperarSegundos: 900 }];
    await abrirConta();
    clicar('Excluir minha conta');
    await screen.findByRole('dialog');
    digitar(screen.getByLabelText('Confirme com sua senha'), 'errada123');
    const confirmar = within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir minha conta' });
    fireEvent.click(confirmar);
    expect(await screen.findByText(/Muitas tentativas com a senha errada/, {}, ESPERA)).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir minha conta' }).disabled).toBe(true));
  });

  it('modo exemplo: não mostra o cartão de excluir (não há servidor)', async () => {
    await abrirExemplo('/conta');
    await screen.findByRole('button', { name: 'Trocar e-mail' }, ESPERA);
    expect(screen.queryByRole('heading', { name: 'Excluir conta' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir minha conta' })).toBeNull();
  });

  it('Entrar explica a sessão que terminou durante a troca da senha', async () => {
    await abrirApi('/entrar?sessao=senha', { logado: false });
    expect(await screen.findByText(/^Sua sessão terminou durante a troca da senha\. Entre com a senha nova\. Se ela não for aceita, use a de antes\.$/)).toBeTruthy();
  });

  it('Entrar mostra o aviso de conta excluída vindo de ?conta=excluida', async () => {
    await abrirApi('/entrar?conta=excluida', { logado: false });
    expect(await screen.findByText('Sua conta foi excluída e seus dados pessoais foram apagados.', {}, ESPERA)).toBeTruthy();
  });
});

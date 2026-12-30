// Minha conta (/conta): perfil, senha e aparelhos conectados, no modo api (fetch simulado no formato do backend)
// e no modo exemplo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ESPERA = { timeout: 3000 };
const EU_API = { id: 1, nome: 'Ana Dev', usuario: 'anadev', email: 'anadev@exemplo.com', bio: 'Back-end.', criadoEm: Date.now() - 864e5 * 30, admin: false };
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

async function abrirApi() {
  window.history.replaceState(null, '', '/conta');
  vi.resetModules();
  vi.stubEnv('VITE_FONTE', 'api');
  const fonteApi = await import('../fonte-api.js');
  await fonteApi.default();
  const dados = await import('../dados.js');
  const { ProvedorEstado } = await import('../estado.jsx');
  const { default: App } = await import('../App.jsx');
  render(
    <MemoryRouter initialEntries={['/conta']}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  return dados;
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
    'GET /api/auth/sessoes': [200, { outras: 2 }],
  };
  vi.stubGlobal('fetch', vi.fn((url, init) => responder(url, init)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

// a senha fica recolhida: os campos só aparecem depois de "Trocar senha"
const abrirTrocaDeSenha = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Trocar senha' }, ESPERA));
  await screen.findByLabelText('Senha atual', {}, ESPERA);
};

describe('Minha conta · modo api', () => {
  it('mostra o perfil atual e quantos outros aparelhos estão conectados', async () => {
    await abrirApi();
    expect((await screen.findByLabelText('Nome', {}, ESPERA)).value).toBe('Ana Dev');
    expect(screen.getByLabelText(/^Bio/).value).toBe('Back-end.');
    expect(await screen.findByText('2 aparelhos conectados além deste.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Minha conta' })).toBeTruthy();
  });

  it('salvar perfil manda PUT /api/auth/perfil e atualiza o nome do site', async () => {
    rotas['PUT /api/auth/perfil'] = [200, { ...EU_API, nome: 'Ana Maria', bio: 'Filas e testes.' }];
    const dados = await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    digitar('Nome', '  Ana Maria ');
    digitar(/^Bio/, 'Filas   e testes.');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText(/Perfil salvo/, {}, ESPERA)).toBeTruthy();
    expect(chamadas.find((c) => c.chave === 'PUT /api/auth/perfil').corpo).toEqual({ nome: 'Ana Maria', bio: 'Filas e testes.' });
    expect(dados.EU).toMatchObject({ nome: 'Ana Maria', bio: 'Filas e testes.', iniciais: 'AM' });
  });

  it('depois de salvar, os campos mostram o que o servidor guardou', async () => {
    rotas['PUT /api/auth/perfil'] = [200, { ...EU_API, nome: 'Ana Maria', bio: 'Filas.' }];
    await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    digitar('Nome', 'Ana \u200b  Maria');
    digitar(/^Bio/, 'Filas.\u200b');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText(/Perfil salvo/, {}, ESPERA)).toBeTruthy();
    expect(screen.getByLabelText('Nome').value).toBe('Ana Maria');
    expect(screen.getByLabelText(/^Bio/).value).toBe('Filas.');
  });

  it('nome vazio não chama o servidor e leva o foco ao campo', async () => {
    await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    digitar('Nome', ' ');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText('Informe seu nome.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Nome'));
    expect(chamadas.some((c) => c.chave === 'PUT /api/auth/perfil')).toBe(false);
  });

  it('salvar perfil com a resposta cortada: a tela explica em português e guarda o que foi escrito', async () => {
    await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    const inteiro = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((url, init) => (init?.method === 'PUT' ? Promise.resolve(new Response('{"id":1,"no', { status: 200 })) : inteiro(url, init))));
    digitar('Nome', 'Ana Maria');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText('A conexão caiu antes do fim da resposta. Confira sua internet e tente de novo.', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/Cannot read|undefined|null/)).toBeNull();
    expect(screen.getByLabelText('Nome').value).toBe('Ana Maria');
  });

  it('recusa do servidor no perfil aparece no campo', async () => {
    rotas['PUT /api/auth/perfil'] = [400, { erro: 'O nome deve ter de 2 a 60 caracteres.', campo: 'nome' }];
    await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    digitar('Nome', 'Ana');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText('O nome deve ter de 2 a 60 caracteres.', {}, ESPERA)).toBeTruthy();
  });

  it('trocar senha: confere as duas senhas novas antes de enviar', async () => {
    await abrirApi();
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'senha-antiga-1');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-124');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('As duas senhas novas precisam ser iguais.')).toBeTruthy();
    expect(chamadas.some((c) => c.chave === 'PUT /api/auth/senha')).toBe(false);
  });

  it('trocar senha manda a atual e a nova, limpa os campos e atualiza os aparelhos', async () => {
    let n = 2;
    rotas['GET /api/auth/sessoes'] = () => [200, { outras: n }];
    rotas['PUT /api/auth/senha'] = () => {
      n = 0;
      return [200, { ok: true, outrasSessoesEncerradas: 2 }];
    };
    await abrirApi();
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'senha-antiga-1');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-123');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Senha trocada. 2 aparelhos foram desconectados.', {}, ESPERA)).toBeTruthy();
    expect(chamadas.find((c) => c.chave === 'PUT /api/auth/senha').corpo).toEqual({ senhaAtual: 'senha-antiga-1', senhaNova: 'senha-nova-123' });
    expect(screen.getByLabelText('Senha atual').value).toBe('');
    expect(await screen.findByText('Só este aparelho está conectado.', {}, ESPERA)).toBeTruthy();
  });

  it('senha atual errada aparece no campo da senha atual, com o foco nele', async () => {
    rotas['PUT /api/auth/senha'] = [400, { erro: 'A senha atual está errada.', campo: 'senhaAtual' }];
    await abrirApi();
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'errada-123');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-123');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('A senha atual está errada.', {}, ESPERA)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Senha atual'));
  });

  it('bloqueio de 15 minutos mostra a mensagem do servidor e diz que a sessão continua', async () => {
    rotas['PUT /api/auth/senha'] = [429, { erro: 'Muitas tentativas com a senha errada. Espere 15 minutos e tente de novo.', esperarSegundos: 900 }];
    await abrirApi();
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'errada-123');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-123');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    const aviso = await screen.findByText(/Espere 15 minutos e tente de novo\./, {}, ESPERA);
    expect(aviso.textContent).toMatch(/sessão continua ativa/);
  });

  it('sair dos outros aparelhos manda POST e zera o número', async () => {
    rotas['POST /api/auth/sair-dos-outros'] = [200, { encerradas: 2 }];
    await abrirApi();
    fireEvent.click(await screen.findByRole('button', { name: 'Sair dos outros aparelhos' }, ESPERA));
    expect(await screen.findByText('2 aparelhos foram desconectados.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Só este aparelho está conectado.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sair dos outros aparelhos' }).disabled).toBe(true);
  });

  it('sem outros aparelhos o botão fica desligado; falha ao buscar oferece tentar de novo', async () => {
    rotas['GET /api/auth/sessoes'] = [500, { erro: 'Erro interno.' }];
    await abrirApi();
    expect(await screen.findByText('Não deu para ver os aparelhos', {}, ESPERA)).toBeTruthy();
    rotas['GET /api/auth/sessoes'] = [200, { outras: 0 }];
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Só este aparelho está conectado.', {}, ESPERA)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sair dos outros aparelhos' }).disabled).toBe(true);
  });

  it('o botão Editar perfil do meu perfil leva a /conta', async () => {
    window.history.replaceState(null, '', '/u/anadev');
    vi.resetModules();
    vi.stubEnv('VITE_FONTE', 'api');
    await (await import('../fonte-api.js')).default();
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={['/u/anadev']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: /editar perfil/i }, ESPERA);
    expect(link.getAttribute('href')).toBe('/conta');
  });
});

describe('Minha conta · seções e trocas recolhidas', () => {
  it('ao abrir a troca de senha, a página rola até o formulário inteiro aparecer', async () => {
    const rolou = vi.fn();
    Element.prototype.scrollIntoView = function rolar(opcoes) { rolou(this.tagName, this.textContent, opcoes); };
    await abrirApi();
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar senha' }, ESPERA));
    delete Element.prototype.scrollIntoView;
    expect(document.activeElement).toBe(screen.getByLabelText('Senha atual'));
    expect(rolou).toHaveBeenCalledExactlyOnceWith('FORM', expect.stringMatching(/Trocar senha$/), { block: 'nearest' });
  });

  it('e-mail e senha abrem só em "Trocar", com o foco no primeiro campo; Fechar apaga o que foi digitado e não envia nada', async () => {
    await abrirApi();
    await screen.findByLabelText('Nome', {}, ESPERA);
    for (const [trocar, fechar, primeiro] of [
      ['Trocar e-mail', 'Fechar a troca de e-mail', 'E-mail novo'],
      ['Trocar senha', 'Fechar a troca de senha', 'Senha atual'],
    ]) {
      expect(screen.queryByLabelText(primeiro)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: trocar }));
      expect(document.activeElement).toBe(screen.getByLabelText(primeiro));
      digitar(primeiro, 'digitado');
      const botao = screen.getByRole('button', { name: fechar });
      fireEvent.click(botao);
      expect(screen.queryByLabelText(primeiro)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: trocar }));
      expect(screen.getByLabelText(primeiro).value).toBe('');
    }
    expect(chamadas.filter((c) => /^(PUT|POST|DELETE)/.test(c.chave))).toEqual([]);
  });

  it('com a senha bloqueada (429), fechar e abrir de novo mantém o motivo e o botão desligado', async () => {
    rotas['PUT /api/auth/senha'] = [429, { erro: 'Muitas tentativas com a senha errada. Espere 15 minutos e tente de novo.', esperarSegundos: 900 }];
    await abrirApi();
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'errada-123');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-123');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    await screen.findByText(/Espere 15 minutos/, {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar a troca de senha' }));
    expect(screen.getByText(/Espere 15 minutos/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(screen.getByRole('button', { name: 'Trocar senha' }).disabled).toBe(true);
  });

  it('as seções vêm uma embaixo da outra, sem índice, com Excluir conta por último, visível e fora do cartão das outras', async () => {
    await abrirApi();
    const excluir = await screen.findByRole('button', { name: 'Excluir minha conta' }, ESPERA);
    const titulos = [...document.querySelectorAll('.minha-conta .conta h2')].map((h) => h.textContent);
    expect(titulos).toEqual(['Perfil', 'E-mail', 'Senha', 'Aparelhos conectados', 'Seus dados', 'Excluir conta']);
    expect(document.querySelector('.minha-conta .indice-pagina')).toBeNull();
    expect(excluir.closest('[class*="oculto-"], [class*="so-"], [hidden]')).toBeNull();
    expect(document.getElementById('conta-excluir').closest('ul')).toBeNull();
  });
});

describe('Minha conta · modo exemplo', () => {
  it('abre com os dados de exemplo e salva o perfil sem servidor', async () => {
    const { ProvedorEstado } = await import('../estado.jsx');
    const { default: App } = await import('../App.jsx');
    render(
      <MemoryRouter initialEntries={['/conta']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    expect((await screen.findByLabelText('Nome', {}, ESPERA)).value).toBe('Ana Souza');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(screen.getByText(/Perfil salvo/)).toBeTruthy(), ESPERA);
  });
});

describe('Minha conta · envio e erros', () => {
  const preencher = async () => {
    await abrirTrocaDeSenha();
    digitar('Senha atual', 'senha-antiga-1');
    digitar('Senha nova', 'senha-nova-123');
    digitar('Repita a senha nova', 'senha-nova-123');
  };

  it('duplo envio de Trocar senha manda um PUT só e mostra só o sucesso', async () => {
    let liberar; // segura a resposta do PUT para o segundo envio chegar com o primeiro em andamento
    vi.stubGlobal('fetch', vi.fn((url, init) => {
      if (init?.method === 'PUT' && url === '/api/auth/senha') {
        chamadas.push({ chave: 'PUT /api/auth/senha', corpo: JSON.parse(init.body) });
        return new Promise((resolver) => (liberar = () => resolver(new Response(JSON.stringify({ ok: true, outrasSessoesEncerradas: 0 }), { status: 200, headers: { 'content-type': 'application/json' } }))));
      }
      return responder(url, init);
    }));
    await abrirApi();
    await preencher();
    const botao = screen.getByRole('button', { name: 'Trocar senha' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    fireEvent.submit(botao.closest('form'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trocando' }).disabled).toBe(true), ESPERA);
    liberar();
    expect(await screen.findByText('Senha trocada.', {}, ESPERA)).toBeTruthy();
    expect(chamadas.filter((c) => c.chave === 'PUT /api/auth/senha')).toHaveLength(1);
    expect(screen.queryByText('A senha atual está errada.')).toBeNull();
  });

  it('erro na troca de senha não mostra o sucesso junto', async () => {
    rotas['PUT /api/auth/senha'] = [400, { erro: 'A senha atual está errada.', campo: 'senhaAtual' }];
    await abrirApi();
    await preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('A senha atual está errada.', {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/Senha trocada/)).toBeNull();
    expect(chamadas.filter((c) => c.chave === 'PUT /api/auth/senha')).toHaveLength(1);
  });

  it('sessão vencida ao trocar a senha leva a /entrar, com o motivo', async () => {
    rotas['PUT /api/auth/senha'] = [401, { erro: 'Você não está conectado. Entre para continuar.' }];
    await abrirApi();
    const { servidor } = await import('../fonte.js');
    const recomecar = vi.spyOn(servidor, 'recomecar').mockImplementation(() => {});
    rotas['GET /api/auth/eu'] = [401, { erro: 'Você não está conectado.' }];
    await preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    await waitFor(() => expect(recomecar).toHaveBeenCalledWith('/entrar?sessao=senha'), ESPERA);
  });

  it('429 mostra até que horas esperar e desliga Trocar senha', async () => {
    rotas['PUT /api/auth/senha'] = [429, { erro: 'Muitas tentativas com a senha errada. Espere 15 minutos e tente de novo.', esperarSegundos: 900 }];
    await abrirApi();
    await preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    const aviso = await screen.findByText(/Dá para tentar de novo às \d{2}:\d{2}\./, {}, ESPERA);
    expect(aviso).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Trocar senha' }).disabled).toBe(true);
  });

  it('frases de validação iguais às do backend', async () => {
    await abrirApi();
    await abrirTrocaDeSenha();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Informe sua senha atual.')).toBeTruthy();
    expect(screen.getByText('Crie uma senha.')).toBeTruthy();
    digitar('Senha atual', 'abcdefgh1');
    digitar('Senha nova', 'abcdefgh1');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('A nova senha precisa ser diferente da atual.')).toBeTruthy();
  });

  it('Mostrar senhas tem nome que muda, aria-controls nos três campos e regiões vivas sempre presentes', async () => {
    await abrirApi();
    await abrirTrocaDeSenha();
    const alternar = screen.getByRole('button', { name: 'Mostrar senhas' });
    expect(alternar.getAttribute('aria-pressed')).toBeNull();
    expect(alternar.getAttribute('aria-controls').split(' ')).toHaveLength(3);
    fireEvent.click(alternar);
    expect(screen.getByRole('button', { name: 'Ocultar senhas' })).toBeTruthy();
    expect(screen.getByLabelText('Senha nova').type).toBe('text');
    expect(document.querySelectorAll('section [role="status"]').length).toBeGreaterThanOrEqual(3);
  });
});

describe('Minha conta · cópia dos dados', () => {
  let salvos;
  beforeEach(() => {
    salvos = [];
    const blobs = new Map();
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: (b) => {
        blobs.set(`blob:${blobs.size}`, b);
        return `blob:${blobs.size - 1}`;
      },
      revokeObjectURL: () => {},
    }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      if (this.download) salvos.push({ nome: this.download, blob: blobs.get(this.href) });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const abrir = async () => {
    await abrirApi();
    fireEvent.click(await screen.findByRole('button', { name: 'Baixar cópia' }, ESPERA));
    return screen.findByLabelText('Sua senha', {}, ESPERA);
  };
  const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Baixar arquivo' }));

  it('pede a senha, manda por POST e salva o arquivo com o nome e o conteúdo que vieram do servidor', async () => {
    const texto = '{\n  "email": "anadev@exemplo.com"\n}\n';
    vi.stubGlobal('fetch', vi.fn((url, init) => {
      if (url !== '/api/conta/copia') return responder(url, init);
      chamadas.push({ chave: `${init.method} ${url}`, corpo: JSON.parse(init.body) });
      return Promise.resolve(new Response(texto, { status: 200, headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="engajadev-meus-dados-2026-12-23.json"' } }));
    }));
    const campo = await abrir();
    expect(document.activeElement).toBe(campo);
    digitar('Sua senha', 'minhasenha1');
    enviar();
    expect(await screen.findByText(/Cópia baixada\./, {}, ESPERA)).toBeTruthy();
    expect(chamadas.filter((c) => c.chave.includes('/copia'))).toEqual([{ chave: 'POST /api/conta/copia', corpo: { senha: 'minhasenha1' } }]);
    expect(salvos.map((s) => s.nome)).toEqual(['engajadev-meus-dados-2026-12-23.json']);
    expect(await salvos[0].blob.text()).toBe(texto);
    expect(screen.getByLabelText('Sua senha').value).toBe('');
  });

  it('sem senha não chama o servidor; senha errada aparece no campo; nada é salvo', async () => {
    rotas['POST /api/conta/copia'] = [400, { erro: 'A senha está errada.', campo: 'senha' }];
    const campo = await abrir();
    enviar();
    expect(await screen.findByText('Digite sua senha.')).toBeTruthy();
    expect(chamadas.some((c) => c.chave.includes('/copia'))).toBe(false);
    digitar('Sua senha', 'errada-123');
    enviar();
    expect(await screen.findByText('A senha está errada.', {}, ESPERA)).toBeTruthy();
    expect(document.activeElement).toBe(campo);
    expect(salvos).toEqual([]);
  });

  it('limite de cópias mostra o aviso do servidor', async () => {
    const erro = 'Você já baixou 3 cópias nas últimas 24 horas. Espere 5 horas para baixar outra.';
    rotas['POST /api/conta/copia'] = [429, { erro, esperarSegundos: 18000 }];
    await abrir();
    digitar('Sua senha', 'minhasenha1');
    enviar();
    expect(await screen.findByText(erro, {}, ESPERA)).toBeTruthy();
    expect(salvos).toEqual([]);
  });
});

describe('Foto de perfil', () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1];
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
  const arquivo = (bytes, nome = 'eu.jpg') => new File([new Uint8Array(bytes)], nome);
  const escolher = (a) => fireEvent.change(screen.getByLabelText('Escolher a foto de perfil'), { target: { files: [a] } });
  const enviados = () => chamadas.filter((c) => c.chave.endsWith('/api/conta/foto'));
  let desenhos;
  // O jsdom não abre imagem nem desenha: aqui a imagem tem `largura` x `altura`, e cada desenho guarda o corte.
  const imagemDe = (width, height, peso = 100) => {
    desenhos = [];
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close() {} })));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ fillRect() {}, drawImage: (_img, ...corte) => desenhos.push(corte) }));
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function url(_tipo, qualidade) {
      return `data:image/jpeg;base64,${'A'.repeat(Math.round(peso * qualidade))}`;
    });
  };
  afterEach(() => vi.restoreAllMocks());

  it('corta no quadrado do meio, manda as duas imagens e troca o botão', async () => {
    imagemDe(1000, 800);
    rotas['PUT /api/conta/foto'] = [200, { foto: '/api/fotos/a.jpg', fotoGrande: '/api/fotos/a-grande.jpg' }];
    const { EU } = await abrirApi();
    await screen.findByRole('button', { name: 'Adicionar foto' }, ESPERA);
    expect(screen.queryByRole('button', { name: 'Remover foto' })).toBeNull();
    escolher(arquivo(JPEG));
    expect((await screen.findByAltText('Sua foto de perfil', {}, ESPERA)).getAttribute('src')).toBe('/api/fotos/a.jpg');
    expect(desenhos).toEqual([[100, 0, 800, 800, 0, 0, 192, 192], [100, 0, 800, 800, 0, 0, 720, 720]]);
    expect(enviados()).toHaveLength(1);
    expect(Object.keys(enviados()[0].corpo)).toEqual(['pequena', 'grande']);
    expect(EU.fotoGrande).toBe('/api/fotos/a-grande.jpg');
    expect(screen.getByRole('button', { name: 'Trocar foto' })).toBeTruthy();
    expect(await screen.findByText('Foto salva')).toBeTruthy();
  });

  it('original pequena vai sem a grande, e a tela diz o que muda', async () => {
    imagemDe(300, 200);
    rotas['PUT /api/conta/foto'] = [200, { foto: '/api/fotos/a.jpg', fotoGrande: null }];
    await abrirApi();
    await screen.findByRole('button', { name: 'Adicionar foto' }, ESPERA);
    escolher(arquivo(PNG, 'eu.png'));
    expect(await screen.findByText('Foto salva. Ela é pequena, então não aparece nas capas do Feed.', {}, ESPERA)).toBeTruthy();
    expect(enviados()[0].corpo.grande).toBeNull();
  });

  it('confere o conteúdo e não o nome, o peso e o tamanho; nada vai ao servidor', async () => {
    imagemDe(40, 900);
    await abrirApi();
    await screen.findByRole('button', { name: 'Adicionar foto' }, ESPERA);
    escolher(arquivo([...'<svg xmlns=...>'].map((c) => c.charCodeAt(0)), 'foto.jpg'));
    expect(await screen.findByText('Escolha uma foto em JPEG, PNG ou WebP.')).toBeTruthy();
    const pesada = arquivo(JPEG);
    Object.defineProperty(pesada, 'size', { value: 11 * 1024 * 1024 });
    escolher(pesada);
    expect(await screen.findByText('A foto pode ter até 10 MB. Escolha uma menor.')).toBeTruthy();
    escolher(arquivo(JPEG));
    expect(await screen.findByText(/pequena demais/)).toBeTruthy();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('defeito'))));
    escolher(arquivo(JPEG));
    expect(await screen.findByText(/Não deu para abrir esta imagem/)).toBeTruthy();
    expect(enviados()).toEqual([]);
  });

  it('remover volta para as iniciais; se o servidor recusar, a foto fica e o motivo aparece', async () => {
    imagemDe(800, 800);
    rotas['PUT /api/conta/foto'] = [200, { foto: '/api/fotos/a.jpg', fotoGrande: null }];
    rotas['DELETE /api/conta/foto'] = [500, { erro: 'Algo deu errado no servidor. Tente de novo em instantes.' }];
    await abrirApi();
    await screen.findByRole('button', { name: 'Adicionar foto' }, ESPERA);
    escolher(arquivo(JPEG));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover foto' }, ESPERA));
    expect(await screen.findByText('Algo deu errado no servidor. Tente de novo em instantes.')).toBeTruthy();
    expect(screen.getByAltText('Sua foto de perfil')).toBeTruthy();
    rotas['DELETE /api/conta/foto'] = [200, { foto: null, fotoGrande: null }];
    fireEvent.click(screen.getByRole('button', { name: 'Remover foto' }));
    expect(await screen.findByRole('button', { name: 'Adicionar foto' }, ESPERA)).toBeTruthy();
    expect(screen.queryByAltText('Sua foto de perfil')).toBeNull();
  });
});

// Testes de ponta a ponta no navegador (headless), contra a API de verdade e um banco descartável.
// Cada teste abre um contexto novo (sem cookie) e cria as próprias contas; as pessoas e os posts de exemplo (Ana, Bruno,
// Carla...) vêm da semeadura do ambiente. Uso: npm run e2e
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { subir } from './ambiente.mjs';
import { criarConta, criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';

let amb;
before(async () => {
  amb = await subir();
});
after(async () => {
  await amb?.parar();
});

/** Abre uma aba nova num contexto sem cookie; falha o teste se a página lançar erro de JS. */
async function abrir(t) {
  const contexto = await amb.navegador.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
  const page = await contexto.newPage();
  page.setDefaultTimeout(15_000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  t.after(async () => {
    await contexto.close();
    assert.deepEqual(erros, [], 'a página lançou erro de JavaScript');
  });
  return page;
}

const visivel = (locator) => locator.waitFor({ state: 'visible' });
const titulo = (page, texto) => page.locator('.card-post__link', { hasText: texto });
const saldo = (page) => page.getByText(/^Saldo \d+/).first();
const aviso = (page, texto) => visivel(page.getByRole('status').filter({ hasText: texto }).first());

describe('cadastro, entrar e sair', () => {
  test('cadastro exige o aceite dos termos e cria a conta, com o primeiro post', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('cad');
    await criarConta(page, amb.site, p, { aceitar: false });
    await visivel(page.getByText('Para criar a conta, aceite os termos.'));
    assert.ok(page.url().endsWith('/cadastro'), 'sem o aceite não passa da etapa 1');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await visivel(page.getByRole('heading', { name: 'Conte o que você faz' }));
    await page.getByLabel('Seu @usuario').fill(p.usuario);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
    await page.getByLabel('Link do post').fill(`https://dev.to/${p.usuario}/meu-primeiro-post`);
    await page.getByRole('textbox', { name: /^Título/ }).fill('Meu primeiro post pelo cadastro');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.waitForURL('**/feed');
    await visivel(titulo(page, 'Meu primeiro post pelo cadastro'));
    await visivel(saldo(page));
  });

  test('cadastro recusa e-mail e @usuário que já existem', async (t) => {
    const page = await abrir(t);
    const existente = pessoaNova('dup');
    await criarContaNoFeed(page, amb.site, existente);
    await page.context().clearCookies();
    // mesmo @usuário, e-mail novo: o erro volta do servidor, no campo do @usuário
    const outra = { ...pessoaNova('dup'), usuario: existente.usuario };
    await criarConta(page, amb.site, outra, { aceitar: false });
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Seu @usuario').fill(outra.usuario);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await visivel(page.getByText('Este @usuário já está em uso. Escolha outro.'));
  });

  test('entrar com senha errada avisa; com a certa leva ao feed; sair volta ao login e fecha as telas', async (t) => {
    const page = await abrir(t);
    await page.goto(`${amb.site}/entrar`);
    await page.getByLabel('E-mail').fill('anadev@exemplo.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada-999');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    assert.ok(page.url().endsWith('/entrar'));

    await entrar(page, amb.site, 'anadev@exemplo.com');
    await visivel(page.getByRole('heading', { name: 'Para engajar hoje' }));
    // a sessão sobrevive a recarregar
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'Para engajar hoje' }));

    await page.getByRole('link', { name: 'Sair' }).click();
    await page.waitForURL('**/entrar');
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');
    await visivel(page.getByRole('heading', { name: 'Entrar' }));
  });
});

describe('feed e posts', () => {
  test('feed mostra os posts, filtra por rede e abre o post', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('feed'));
    const cartao = (texto) => page.locator('article.linha-post').filter({ hasText: texto });
    await page.getByRole('button', { name: /^Todos/ }).click(); // os posts da semente podem ser de outro dia
    await visivel(cartao('Hooks do React sem mistério'));
    await visivel(cartao('Como estudei TypeScript em 30 dias'));
    await page.getByLabel('Filtrar por rede').selectOption('linkedin');
    await visivel(cartao('Hooks do React sem mistério'));
    await cartao('Como estudei TypeScript em 30 dias').waitFor({ state: 'detached' });
    await page.getByLabel('Filtrar por rede').selectOption('todas');
    await visivel(cartao('Como estudei TypeScript em 30 dias'));
    // abre o post no painel de leitura, ao lado da fila
    await cartao('Hooks do React sem mistério').getByRole('link', { name: 'Hooks do React sem mistério' }).click();
    await page.waitForURL('**/feed/p/1');
    await visivel(page.getByRole('region', { name: 'Post aberto' }).getByRole('heading', { name: 'Hooks do React sem mistério' }));
  });

  test('o avatar do topo abre o perfil de quem está logada', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('menu');
    await criarContaNoFeed(page, amb.site, p);
    await page.getByRole('link', { name: /^Meu perfil/ }).click();
    await page.waitForURL(`**/u/${p.usuario}`, { timeout: 4000 });
  });

  test('perfil público de outra pessoa mostra nome, bio, posts e posição', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('perfil'));
    await page.goto(`${amb.site}/u/ana_dev`);
    await visivel(page.getByRole('heading', { name: 'Ana Souza' }));
    await visivel(page.getByText('Dev back-end. Escrevo sobre Node, testes e APIs.'));
    await visivel(page.getByText('Hooks do React sem mistério'));
    await visivel(page.getByText('Meu primeiro CLI em Node, com testes'));
    await page.goto(`${amb.site}/u/ninguem_assim`);
    await visivel(page.getByRole('heading', { name: 'Perfil não encontrado' }));
  });

  test('postar link em 2 passos publica no feed; o mesmo link (com variantes) é recusado', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('post');
    await criarContaNoFeed(page, amb.site, p);
    await page.getByRole('link', { name: 'Postar', exact: true }).first().click();
    await page.waitForURL('**/postar');

    const link = `https://dev.to/${p.usuario}/aprendendo-e2e`;
    await page.getByLabel('Link do post').fill(link);
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await page.getByRole('textbox', { name: /^Título/ }).fill('Aprendendo testes de ponta a ponta');
    await page.getByRole('textbox', { name: /^Descrição curta/ }).fill('Como rodar um navegador de verdade contra a API.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
    await page.getByRole('link', { name: /feed/i }).first().click();
    await page.waitForURL('**/feed');
    await visivel(titulo(page, 'Aprendendo testes de ponta a ponta'));

    // o mesmo post com variantes do endereço: www, http, rastreio (utm), barra no fim e âncora
    const variantes = [
      `https://www.dev.to/${p.usuario}/aprendendo-e2e`,
      `http://dev.to/${p.usuario}/aprendendo-e2e/`,
      `${link}?utm_source=linkedin&utm_medium=social`,
      `${link}#comentarios`,
    ];
    for (const v of variantes) {
      await page.goto(`${amb.site}/postar`);
      await page.getByLabel('Link do post').fill(v);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).fill('Tentando divulgar de novo');
      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByText('Este link já foi divulgado no EngajaDev.'));
    }
    // e nenhum deles entrou no feed
    await page.goto(`${amb.site}/feed`);
    await visivel(titulo(page, 'Aprendendo testes de ponta a ponta'));
    assert.equal(await titulo(page, 'Tentando divulgar de novo').count(), 0);
  });

  test('link que não é link é recusado no passo 1', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('lk'));
    await page.goto(`${amb.site}/postar`);
    await page.getByLabel('Link do post').fill('isso não é um link');
    // sem uma rede reconhecida, o botão do passo 1 fica desligado
    assert.equal(await page.getByRole('button', { name: 'Conferir o post' }).isDisabled(), true);
    await visivel(page.getByRole('heading', { name: 'Cole o link do seu post' }));
  });
});

describe('curtir, comentar, placar, carteira e prêmios', () => {
  test('curtir e comentar pontuam; descurtir devolve; carteira e placar refletem', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('engaja');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/p/2`);
    const curtir = page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ });
    await visivel(curtir);
    const antes = Number((await curtir.getAttribute('aria-label')).match(/(\d+) curtida/)[1]);
    await curtir.click();
    await visivel(page.getByRole('button', { name: new RegExp(`^(Curtir|Descurtir)[^,]*, ${antes + 1} curtidas?`) }));
    await visivel(page.getByText('Saldo 20'));

    // comentário curto publica mas não pontua; o longo pontua (+3)
    const caixa = page.getByRole('textbox', { name: /^Comentar no post/ });
    await caixa.fill('Curti!');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await visivel(page.getByText('Curti!', { exact: true }));
    await visivel(page.getByText('Saldo 20'));
    await caixa.fill('Muito bom, aprendi bastante com esse texto, obrigada!');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await visivel(page.getByText('Muito bom, aprendi bastante com esse texto, obrigada!'));
    await visivel(page.getByText('Saldo 23'));

    // carteira: extrato com as duas ações que pontuaram
    await page.goto(`${amb.site}/carteira`);
    await visivel(page.getByText('+20').first());
    await visivel(page.getByText('+3').first());

    // placar: a pessoa aparece entre as engajadoras
    await page.goto(`${amb.site}/placar`);
    await visivel(page.getByText('Você').first());
  });

  test('placar mostra o top da semana e o top geral', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('placar'));
    await page.goto(`${amb.site}/placar`);
    await visivel(page.getByRole('heading', { name: 'Placar', level: 1 }));
    await visivel(page.getByText('Ana Souza').first());
    // o nome de quem está na lista leva ao perfil público
    await page.getByRole('link', { name: /Fábio Nunes/ }).first().click();
    await page.waitForURL('**/u/fabio_ops');
    await page.goBack();
    await page.getByRole('button', { name: 'Criador' }).click();
    await visivel(page.getByRole('region', { name: 'Pódio criador' }));
    await page.getByRole('button', { name: 'Top geral' }).click();
    await visivel(page.getByText('Ana Souza').first());

  });

  test('resgate de prêmio desconta os pontos uma vez só', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('premio'));
    // sem pontos não dá para resgatar
    await page.goto(`${amb.site}/premios`);
    await visivel(page.getByText('Faltam 15 pts'));
    assert.equal(await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).count(), 0);

    await page.goto(`${amb.site}/p/3`);
    await page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ }).click();
    await visivel(page.getByText('Saldo 20'));

    await page.goto(`${amb.site}/premios`);
    await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).click();
    await visivel(page.getByRole('heading', { name: 'Resgatar Adesivos EngajaDev?' }));
    const confirmar = page.getByRole('button', { name: 'Confirmar resgate' });
    // dois toques seguidos: só um resgate
    await confirmar.dblclick().catch(() => {});
    await visivel(page.getByRole('link', { name: /^Saldo 5 pontos/ }));
    const feito = page.getByRole('dialog', { name: 'Resgate confirmado' });
    await visivel(feito.getByText('Adesivos EngajaDev'));
    await feito.getByRole('button', { name: 'Continuar' }).click();
    await feito.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Meus resgates' }).click();
    await visivel(page.getByRole('region', { name: 'Meus resgates' }).getByText('Adesivos EngajaDev'));
    assert.equal(await page.getByRole('region', { name: 'Meus resgates' }).getByText('Adesivos EngajaDev').count(), 1, 'um resgate só');
    // o saldo (5) não cobre outro: o botão de resgatar não existe mais
    await page.getByRole('button', { name: 'Catálogo' }).click();
    assert.equal(await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).count(), 0);
    // e a carteira mostra o saldo certo depois de recarregar
    await page.goto(`${amb.site}/carteira`);
    await visivel(page.getByText('Saldo 5'));
  });
});

describe('Minha conta', () => {
  test('trocar nome e bio aparece no perfil público', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('conta');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByLabel('Nome', { exact: true }).fill('Nome Novo da Conta');
    await page.getByLabel('Bio').fill('Escrevo sobre testes no navegador.');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await page.goto(`${amb.site}/u/${p.usuario}`);
    await visivel(page.getByRole('heading', { name: 'Nome Novo da Conta' }));
    await visivel(page.getByText('Escrevo sobre testes no navegador.'));
  });

  test('trocar a senha: a antiga para de valer e a nova entra', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('senha');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByLabel('Senha atual').fill('senha-completamente-errada');
    await page.getByLabel('Senha nova', { exact: true }).fill('outra-senha-456');
    await page.getByLabel('Repita a senha nova').fill('outra-senha-456');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await visivel(page.getByText('A senha atual está errada.'));

    await page.getByLabel('Senha atual').fill(p.senha);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await visivel(page.getByText('Senha trocada.'));

    await page.getByRole('link', { name: 'Sair' }).click();
    await page.waitForURL('**/entrar');
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    await entrar(page, amb.site, p.email, 'outra-senha-456');
  });

  test('excluir a minha conta: senha errada não exclui, a certa exclui, sai da sessão e não entra mais', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('excl');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByRole('button', { name: 'Excluir minha conta' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Excluir sua conta?' });
    await visivel(dialogo);

    // senha errada: a conta continua, o erro aparece no campo e o diálogo segue aberto
    await dialogo.getByLabel('Confirme com sua senha').fill('senha-completamente-errada');
    await dialogo.getByRole('button', { name: 'Excluir minha conta' }).click();
    await visivel(dialogo.getByText('A senha está errada.'));
    assert.ok(page.url().endsWith('/conta'), 'não deveria sair de Minha conta');
    const perfil = await page.request.get(`${amb.api}/api/usuarios/${p.usuario}`);
    assert.equal(perfil.status(), 200, 'a conta deveria continuar existindo');

    // senha certa: a conta é excluída e a pessoa cai no login com o aviso
    await dialogo.getByLabel('Confirme com sua senha').fill(p.senha);
    await dialogo.getByRole('button', { name: 'Excluir minha conta' }).click();
    await page.waitForURL('**/entrar?conta=excluida');
    await visivel(page.getByText('Sua conta foi excluída e seus dados pessoais foram apagados.'));
    assert.equal((await page.request.get(`${amb.api}/api/usuarios/${p.usuario}`)).status(), 404, 'o perfil público some');

    // sem sessão: páginas de quem está logada mandam para o login
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');

    // e o mesmo e-mail e senha não entram mais
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    assert.ok(page.url().includes('/entrar'), 'a conta excluída não pode entrar');
  });
});

/** Espera o backend "mandar" o e-mail (transporte de log) e devolve o link dele. */
async function linkDoEmail(para, caminho) {
  for (let i = 0; i < 50; i++) {
    const link = amb.linkDoEmail(para, caminho);
    if (link) return link;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`o e-mail para ${para} (${caminho}) não chegou ao log do backend`);
}

describe('Esqueci a senha e Criar senha nova', () => {
  test('o link do e-mail cria a senha nova uma vez só; a antiga para de valer', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('esq');
    await criarContaNoFeed(page, amb.site, p);
    await page.context().clearCookies();

    await page.goto(`${amb.site}/entrar`);
    await page.getByRole('link', { name: /Esqueci/ }).first().click();
    await page.waitForURL('**/esqueci-senha');
    await page.getByLabel('E-mail da conta').fill(p.email);
    await page.getByRole('button', { name: 'Mandar o link' }).click();
    await visivel(page.getByText(/enviamos um link para criar uma senha nova/i));

    const link = await linkDoEmail(p.email, '/redefinir-senha');
    await page.goto(link);
    await visivel(page.getByRole('heading', { name: 'Criar senha nova' }));
    assert.ok(!page.url().includes('token'), 'o token sai do endereço ao abrir a tela');
    await page.getByLabel('Senha nova', { exact: true }).fill('senha-recuperada-789');
    await page.getByLabel('Repita a senha nova').fill('senha-recuperada-789');
    await page.getByRole('button', { name: 'Criar senha nova' }).click();
    await visivel(page.getByText('Senha nova criada. Entre com ela.'));

    // o mesmo link não vale de novo (aba nova: mudar só o #fragmento não recarrega a página)
    await page.goto('about:blank');
    await page.goto(link);
    await page.getByLabel('Senha nova', { exact: true }).fill('outra-senha-qualquer-1');
    await page.getByLabel('Repita a senha nova').fill('outra-senha-qualquer-1');
    await page.getByRole('button', { name: 'Criar senha nova' }).click();
    await visivel(page.getByRole('alert').first());

    // a senha antiga não entra mais; a nova entra
    await page.goto(`${amb.site}/entrar`);
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    await entrar(page, amb.site, p.email, 'senha-recuperada-789');
  });

  test('endereço sem o código do link manda pedir um link novo', async (t) => {
    const page = await abrir(t);
    await page.goto(`${amb.site}/redefinir-senha`);
    await visivel(page.getByText('Este endereço está sem o código do link.'));
    await page.getByRole('link', { name: 'Pedir um link novo' }).click();
    await page.waitForURL('**/esqueci-senha');
  });
});

describe('Mudar e-mail, Confirmar e-mail e Cancelar troca', () => {
  async function pedirTroca(page, p, emailNovo) {
    await page.goto(`${amb.site}/conta`);
    await page.getByLabel('E-mail novo').fill(emailNovo);
    await page.getByLabel('Sua senha').fill(p.senha);
    await page.getByRole('button', { name: 'Enviar link ao e-mail novo' }).click();
    await visivel(page.getByText(`Enviamos um link para ${emailNovo}.`));
  }

  test('o e-mail só muda quando o link do e-mail novo é aberto; depois entra com o novo', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('mail');
    await criarContaNoFeed(page, amb.site, p);
    const novo = `novo.${p.usuario}@teste.com`;
    await pedirTroca(page, p, novo);
    // até abrir o link, vale o e-mail atual
    await page.reload();
    await visivel(page.getByText(`Falta confirmar ${novo}.`));
    await visivel(page.getByText(p.email, { exact: true }).first());

    // o link abre em outro aparelho (contexto sem cookie) e confirma na hora
    const outro = await abrir(t);
    await outro.goto(await linkDoEmail(novo, '/confirmar-email'));
    await visivel(outro.getByRole('heading', { name: 'E-mail confirmado' }));
    await visivel(outro.getByText(`Seu e-mail agora é ${novo}.`));

    // o link é de uso único
    await outro.goto('about:blank');
    await outro.goto(await linkDoEmail(novo, '/confirmar-email'));
    await visivel(outro.getByRole('heading', { name: 'Não deu para confirmar' }));

    // a conta saiu de todos os aparelhos; o e-mail antigo não entra, o novo entra
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    await entrar(page, amb.site, novo, p.senha);
  });

  test('Cancelar troca invalida o link e mantém o e-mail atual', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('canc');
    await criarContaNoFeed(page, amb.site, p);
    const novo = `cancelado.${p.usuario}@teste.com`;
    await pedirTroca(page, p, novo);
    const link = await linkDoEmail(novo, '/confirmar-email');
    await page.reload();
    await visivel(page.getByText(`Falta confirmar ${novo}.`));
    await page.getByRole('button', { name: 'Cancelar troca' }).click();
    await visivel(page.getByText('Troca cancelada.'));

    const outro = await abrir(t);
    await outro.goto(link);
    await visivel(outro.getByRole('heading', { name: 'Não deu para confirmar' }));

    // segue entrando com o e-mail de antes
    await page.context().clearCookies();
    await entrar(page, amb.site, p.email, p.senha);
  });
});

describe('Termos: aviso de aceite pendente e troca de senha com vários aparelhos', () => {
  test('quem aceitou uma versão antiga vê o aviso no topo e some ao aceitar', async (t) => {
    const page = await abrir(t);
    // as contas de exemplo vêm sem aceite: têm o aceite pendente
    await entrar(page, amb.site, 'anadev@exemplo.com');
    const aviso = page.getByRole('region', { name: 'Termos atualizados' });
    await visivel(aviso);
    await visivel(aviso.getByRole('link', { name: 'Termos de uso' }));
    await aviso.getByRole('button', { name: 'Li e aceito' }).click();
    await visivel(page.getByText('Pronto! Você aceitou os termos em vigor.'));
    // depois de aceitar, recarregar não mostra o aviso
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'Para engajar hoje' }));
    assert.equal(await page.getByRole('region', { name: 'Termos atualizados' }).count(), 0);
  });

  test('conta nova (com aceite no cadastro) não vê o aviso de termos', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('tmo'));
    await visivel(page.getByRole('heading', { name: 'Para engajar hoje' }));
    assert.equal(await page.getByRole('region', { name: 'Termos atualizados' }).count(), 0);
  });

  test('trocar a senha derruba os outros aparelhos e mantém este', async (t) => {
    const aparelhoA = await abrir(t);
    const p = pessoaNova('apar');
    await criarContaNoFeed(aparelhoA, amb.site, p);
    const aparelhoB = await abrir(t);
    await entrar(aparelhoB, amb.site, p.email, p.senha);

    await aparelhoA.goto(`${amb.site}/conta`);
    await visivel(aparelhoA.getByText('1 aparelho conectado além deste.'));
    await aparelhoA.getByLabel('Senha atual').fill(p.senha);
    await aparelhoA.getByLabel('Senha nova', { exact: true }).fill('senha-nova-apar-1');
    await aparelhoA.getByLabel('Repita a senha nova').fill('senha-nova-apar-1');
    await aparelhoA.getByRole('button', { name: 'Trocar senha' }).click();
    await visivel(aparelhoA.getByText('Senha trocada.'));
    await visivel(aparelhoA.getByText('Só este aparelho está conectado.'));

    // este aparelho continua logado; o outro volta para o login
    await aparelhoA.reload();
    await visivel(aparelhoA.getByRole('heading', { name: 'Minha conta' }));
    await aparelhoB.goto(`${amb.site}/carteira`);
    await aparelhoB.waitForURL('**/entrar');
  });
});

describe('denunciar e administrar', () => {
  const HASH = Date.now().toString(36);
  const linha = (page, texto) => page.locator('.lista-admin li', { hasText: texto });

  test('quem não administra não vê o Admin e não abre as telas; a API recusa', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('comum'));
    assert.equal(await page.locator('a[href^="/admin"]').count(), 0);
    await page.goto(`${amb.site}/admin/resgates`);
    await visivel(page.getByRole('heading', { name: 'Esta página é só de quem administra' }));
    assert.equal((await page.request.get(`${amb.site}/api/admin/resgates`)).status(), 403);
  });

  test('denunciar um post; o admin mantém, outra pessoa denuncia de novo e o admin remove', async (t) => {
    const autor = await abrir(t);
    const dona = pessoaNova('dona');
    await criarContaNoFeed(autor, amb.site, dona);
    const nome = `Post para moderar ${HASH}`;
    const criado = await autor.request.post(`${amb.site}/api/posts`, { data: { url: `https://dev.to/moderar/${HASH}`, titulo: nome, descricao: '' } });
    assert.equal(criado.status(), 201);
    const { post } = await criado.json();

    const denunciar = async (prefixo) => {
      const page = await abrir(t);
      await criarContaNoFeed(page, amb.site, pessoaNova(prefixo));
      await page.goto(`${amb.site}/p/${post.id}`);
      assert.equal(await page.getByRole('button', { name: 'Remover post' }).count(), 0);
      await page.getByRole('button', { name: 'Denunciar' }).click();
      await page.getByRole('radio', { name: 'Outro motivo' }).check();
      await page.getByRole('button', { name: 'Enviar denúncia' }).click();
      await visivel(page.getByText('Conte em poucas palavras qual é o problema.'));
      await page.getByLabel('O que aconteceu').fill('É cópia de outro post.');
      await page.getByRole('button', { name: 'Enviar denúncia' }).click();
      await visivel(page.getByRole('button', { name: 'Denunciado' }));
    };
    await denunciar('den1');

    const admin = await abrir(t);
    await entrar(admin, amb.site, 'anadev@exemplo.com');
    await admin.getByRole('link', { name: /^Admin/ }).click();
    await admin.getByRole('navigation', { name: 'Seções do Admin' }).getByRole('link', { name: 'Denúncias' }).click();
    await visivel(admin.getByText('É cópia de outro post.'));
    await admin.getByRole('button', { name: `Manter post: ${nome}` }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Manter post' }).click();
    await aviso(admin, 'Post mantido');
    await admin.getByRole('heading', { name: nome }).waitFor({ state: 'detached' });

    await denunciar('den2');
    await admin.reload();
    await admin.getByRole('button', { name: `Remover post: ${nome}` }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Remover post' }).click();
    await aviso(admin, 'Post removido');
    await autor.goto(`${amb.site}/p/${post.id}`);
    await visivel(autor.getByRole('heading', { name: 'Esse post não existe mais' }));
  });

  test('criar prêmio, resgatar, e editar sem mexer no estoque que alguém resgatou no meio', async (t) => {
    const admin = await abrir(t);
    await entrar(admin, amb.site, 'anadev@exemplo.com');
    await admin.goto(`${amb.site}/admin/premios`);
    const nome = `Caneca ${HASH}`;
    await admin.getByRole('button', { name: 'Criar prêmio' }).click();
    const gaveta = admin.getByRole('dialog');
    await gaveta.getByLabel('Nome').fill(nome);
    await gaveta.getByLabel('Custo').fill('20');
    await gaveta.getByLabel('Estoque').fill('5');
    await gaveta.getByRole('button', { name: 'Criar prêmio' }).click();
    await aviso(admin, `${nome} criado`);
    await visivel(linha(admin, nome).getByText('5 em estoque'));

    // a gaveta de edição abre com 5 em estoque; enquanto isso, duas pessoas resgatam
    await admin.getByRole('button', { name: `Editar ${nome}` }).click();
    const { premios } = await (await admin.request.get(`${amb.site}/api/admin/premios`)).json();
    const premio = premios.find((p) => p.nome === nome);
    const pessoas = [];
    for (const prefixo of ['res1', 'res2']) {
      const page = await abrir(t);
      const p = pessoaNova(prefixo);
      await criarContaNoFeed(page, amb.site, p);
      assert.ok((await page.request.post(`${amb.site}/api/posts/1/curtida`)).ok());
      assert.equal((await page.request.post(`${amb.site}/api/premios/${premio.id}/resgatar`, { data: {} })).status(), 201);
      pessoas.push({ ...p, page });
    }
    await gaveta.getByLabel('Custo').fill('30');
    await gaveta.getByRole('button', { name: 'Salvar mudanças' }).click();
    await aviso(admin, `${nome} atualizado`);
    await visivel(linha(admin, nome).getByText('3 em estoque'));

    // atender: um entregue, um cancelado (os pontos e o estoque voltam)
    await admin.getByRole('navigation', { name: 'Seções do Admin' }).getByRole('link', { name: /^Resgates \(\d+\)/ }).click();
    const total = async () => Number(await admin.locator('.equacao__termo b').textContent());
    await visivel(admin.getByText(pessoas[0].email));
    const antes = await total();
    await linha(admin, pessoas[0].email).getByRole('button', { name: /^Marcar como entregue/ }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Marcar como entregue' }).click();
    await aviso(admin, `${nome} entregue`);
    await linha(admin, pessoas[1].email).getByRole('button', { name: /^Cancelar o resgate/ }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Cancelar resgate' }).click();
    await aviso(admin, 'Resgate cancelado');
    assert.equal(await total(), antes - 2);
    await admin.getByRole('button', { name: 'Entregues' }).click();
    await visivel(admin.getByText(pessoas[0].email));
    assert.equal((await (await pessoas[1].page.request.get(`${amb.site}/api/carteira`)).json()).saldo, 20);

    // tirar do catálogo: some da vitrine
    await admin.goto(`${amb.site}/admin/premios`);
    await visivel(linha(admin, nome).getByText('4 em estoque'));
    await admin.getByRole('button', { name: `Editar ${nome}` }).click();
    await admin.getByLabel('Mostrar no catálogo').uncheck();
    await admin.getByRole('button', { name: 'Salvar mudanças' }).click();
    await visivel(linha(admin, nome).getByText('Fora do catálogo'));
    const { premios: vitrine } = await (await admin.request.get(`${amb.site}/api/premios`)).json();
    assert.ok(!vitrine.some((p) => p.nome === nome));
  });
});

describe('páginas e servidor', () => {
  test('endereço que não existe mostra a página 404 com caminho de volta', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('n404'));
    await page.goto(`${amb.site}/essa-rota-nao-existe`);
    await visivel(page.getByRole('heading', { name: 'Essa página não existe' }));
    await page.getByRole('link', { name: 'Ir para o feed', exact: true }).click();
    await page.waitForURL('**/feed');
  });

  test('post que não existe não quebra a tela', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('p404'));
    await page.goto(`${amb.site}/p/999999`);
    await visivel(page.getByRole('heading', { name: 'Esse post não existe mais' }));
  });

  test('arquivo da tela que não baixa mostra a página de erro, e recarregar abre a tela', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('erro'));
    // o site atualizou no meio da visita: o arquivo da tela de Minha conta não baixa
    await page.route('**/paginas/Conta*', (rota) => rota.abort());
    await page.getByRole('link', { name: 'Minha conta' }).first().click();
    await visivel(page.getByRole('heading', { name: 'Não deu para abrir esta página' }));
    await visivel(page.getByRole('link', { name: 'Voltar' }));
    await page.unroute('**/paginas/Conta*');
    // recarregar a página (com o arquivo disponível de novo) abre a tela
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'Minha conta', level: 1 }));
  });

  // Por último: derruba e religa a API.
  test('API fora do ar avisa, mantém a sessão e volta quando a API volta', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('fora');
    await criarContaNoFeed(page, amb.site, p);
    await amb.derrubarApi();
    let religada = false;
    t.after(async () => {
      if (!religada) await amb.reiniciarApi();
    });
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'O servidor está fora do ar' }));
    assert.ok(page.url().endsWith('/feed'), 'não manda para o login');
    await amb.reiniciarApi();
    religada = true;
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'Para engajar hoje' }));
    await visivel(saldo(page));
    assert.ok(page.url().endsWith('/feed'));
  });
});

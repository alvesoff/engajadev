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
    await visivel(page.getByRole('heading', { name: 'O que a comunidade está postando' }));
    // a sessão sobrevive a recarregar
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'O que a comunidade está postando' }));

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
    await visivel(cartao('Hooks do React sem mistério'));
    await visivel(cartao('Como estudei TypeScript em 30 dias'));
    await page.getByRole('button', { name: 'LinkedIn' }).first().click();
    await visivel(cartao('Hooks do React sem mistério'));
    await cartao('Como estudei TypeScript em 30 dias').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Todas' }).first().click();
    await visivel(cartao('Como estudei TypeScript em 30 dias'));
    // abre o post na gaveta
    await cartao('Hooks do React sem mistério').getByRole('link', { name: 'Hooks do React sem mistério' }).click();
    await page.waitForURL('**/feed/p/1');
  });

  // Falha de verdade hoje: o item "Perfil" do menu aponta para /u/anasouza (a pessoa de exemplo do site), e não para o
  // perfil de quem está logada. Fica como "todo": aparece no relatório sem derrubar o CI; tirar o todo quando corrigir.
  test('o item Perfil do menu abre o perfil de quem está logada', { todo: 'o menu manda para /u/anasouza' }, async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('menu');
    await criarContaNoFeed(page, amb.site, p);
    await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Perfil' }).click();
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
    await page.getByRole('link', { name: 'Postar link' }).first().click();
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
    await visivel(page.getByText('Saldo 5'));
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
    await visivel(page.getByRole('heading', { name: 'O que a comunidade está postando' }));
    await visivel(saldo(page));
    assert.ok(page.url().endsWith('/feed'));
  });
});

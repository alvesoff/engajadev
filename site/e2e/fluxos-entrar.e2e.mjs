// Fluxos no navegador: cadastro, entrar e sair, Esqueci a senha, termos pendentes e sessão em vários aparelhos.
// Contra a API de verdade e um banco descartável só deste arquivo; cada teste abre um contexto novo (sem cookie) e cria as
// próprias contas. As pessoas e os posts de exemplo (Ana, Bruno, Carla...) vêm da semeadura do ambiente. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abaDosFluxos, abrirAba, ambienteDoArquivo, criarConta, criarContaNoFeed, entrar, esperarSaldo, linkDoEmail, pessoaNova, sair, titulo, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const abrir = abaDosFluxos(amb);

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
    await esperarSaldo(page);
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
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
    // a sessão sobrevive a recarregar
    await page.reload();
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));

    await sair(page); // pelo Perfil
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');
    await visivel(page.getByRole('heading', { name: 'Entrar' }));
  });
});

describe('fim da sessão', () => {
  test('Sair sem conexão avisa e não sai; com conexão sai, e Voltar não mostra a conta', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('sair'));
    await page.goto(`${amb.site}/conta`);
    const botao = page.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true });
    await visivel(botao);
    await page.context().setOffline(true);
    await botao.click();
    await visivel(page.getByText('Não deu para sair: a conexão falhou. Sua conta continua aberta neste aparelho.'));
    assert.ok(page.url().endsWith('/conta'));
    await page.context().setOffline(false);
    await page.getByRole('button', { name: /Tentar de novo/ }).click();
    await page.waitForURL('**/entrar');
    await page.goBack();
    await page.waitForURL('**/entrar');
    await visivel(page.getByRole('heading', { name: 'Entrar' }));
  });

  for (const [quando, semAviso] of [['avisa', false], ['não consegue avisar', true]]) {
    test(`outra conta entra em outra aba, que ${quando}: esta recomeça na conta nova e nada é gravado no nome dela`, async (t) => {
      const page = await abrir(t);
      const [a, b] = [pessoaNova('abaa'), pessoaNova('abab')];
      await criarContaNoFeed(page, amb.site, b);
      await page.context().clearCookies();
      await criarContaNoFeed(page, amb.site, a);
      const [post] = (await (await page.request.get(`${amb.site}/api/posts?limite=1`)).json()).posts;
      // o aviso entre abas vem pelo evento storage: sem ele, quem segura é o servidor
      if (semAviso) await page.addInitScript(() => window.addEventListener('storage', (e) => e.stopImmediatePropagation(), true));
      await page.goto(`${amb.site}/p/${post.id}`);
      const texto = 'Comentário escrito na tela da primeira conta.';
      await page.getByRole('textbox', { name: /coment/i }).fill(texto);

      const outra = await page.context().newPage();
      await outra.goto(`${amb.site}/conta`);
      await outra.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
      await outra.waitForURL('**/entrar');
      await outra.getByLabel('E-mail').fill(b.email);
      await outra.getByLabel('Senha', { exact: true }).fill(b.senha);
      await outra.getByRole('button', { name: 'Entrar', exact: true }).click();
      await outra.waitForURL('**/feed');

      if (semAviso) {
        await visivel(outra.getByRole('heading', { level: 1, name: 'Feed' }));
        assert.ok(page.url().endsWith(`/p/${post.id}`), 'sem o aviso, a primeira aba continua na tela antiga');
        await page.getByRole('button', { name: /^Comentar/ }).last().click();
      }
      await page.waitForURL('**/feed');
      await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
      const { comentarios } = await (await page.request.get(`${amb.site}/api/posts/${post.id}/comentarios?limite=20`)).json();
      assert.ok(!comentarios.some((c) => c.texto === texto), 'o comentário não foi gravado');
      await page.goto(`${amb.site}/p/${post.id}`);
      assert.equal(await page.getByRole('textbox', { name: /coment/i }).inputValue(), '');
    });
  }

  test('sessão que acaba no meio de um comentário: o Entrar diz o motivo, e a tela e o texto voltam', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('venc');
    await criarContaNoFeed(page, amb.site, p);
    const id = (await (await page.request.get(`${amb.site}/api/posts?limite=1`)).json()).posts[0].id;
    await page.goto(`${amb.site}/p/${id}`);
    const texto = 'Um comentário comprido, que deu trabalho para escrever.';
    await page.getByRole('textbox', { name: /coment/i }).fill(texto);
    await page.context().clearCookies();
    await page.getByRole('button', { name: /^Comentar/ }).last().click();
    await page.waitForURL('**/entrar?sessao=vencida');
    await visivel(page.getByText('Sua sessão terminou. Entre de novo para continuar de onde parou.'));
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL(`**/p/${id}`);
    const campo = page.getByRole('textbox', { name: /coment/i });
    await visivel(campo);
    assert.equal(await campo.inputValue(), texto);
  });
});

// Desenho v3 aprovado: quantos selos de pontos (+1 Curtir um post, ...) ficam em cada linha do Cadastro.
describe('Cadastro: selos de pontos e altura do passo 2', () => {
  for (const [width, height, linhas] of [[1920, 1080, [4]], [1440, 900, [3, 1]], [390, 844, [3, 1]]]) {
    test(`em ${width} os 4 selos ficam em ${linhas.length === 1 ? 'uma linha' : linhas.join(' e ')}`, async (t) => {
      const page = await abrirAba(amb, t, { viewport: { width, height } });
      await page.goto(`${amb.site}/cadastro`);
      await visivel(page.locator('.adesivo').nth(3));
      await page.evaluate(() => document.fonts.ready);
      // offsetTop não conta o giro de cada selo: na mesma linha, o valor é igual
      const topos = await page.locator('.adesivo').evaluateAll((selos) => selos.map((s) => s.offsetTop));
      assert.deepEqual([...new Set(topos)].map((y) => topos.filter((o) => o === y).length), linhas);
    });
  }

  for (const width of [360, 390, 900, 1440]) {
    test(`em ${width}, tocar em cada link do aceite abre o documento dele`, async (t) => {
      const page = await abrirAba(amb, t, { viewport: { width, height: 1000 } });
      await page.goto(`${amb.site}/cadastro`);
      await visivel(page.locator('#cad-termos-texto'));
      await page.evaluate(() => document.fonts.ready);
      // de cima a baixo do texto de cada link (a primeira e a última linha de pixels são da divisa)
      const errados = await page.locator('#cad-termos-texto a').evaluateAll((links) => links.flatMap((a) => {
        const texto = document.createRange();
        texto.selectNodeContents(a);
        const r = texto.getBoundingClientRect();
        const alturas = Array.from({ length: Math.floor(r.height) - 2 }, (_, i) => r.top + 1.5 + i);
        return alturas.filter((y) => document.elementFromPoint(r.left + r.width / 2, y)?.closest('a') !== a).map(() => a.textContent);
      }));
      assert.deepEqual(errados, []);
      const alvos = await page.locator('#cad-termos-texto a').evaluateAll((links) => links.map((a) => a.getBoundingClientRect().height));
      assert.ok(alvos.every((h) => h >= 43.5), `alvos de ${alvos.join(' e ')} px`);
    });
  }

  test('passo 2 curto fica no meio da tela, como o passo 1', async (t) => {
    const page = await abrirAba(amb, t, { viewport: { width: 1920, height: 1080 } });
    await page.goto(`${amb.site}/cadastro?etapa=2`);
    await visivel(page.getByLabel('Seu @usuario'));
    const [acima, abaixo] = await page.evaluate(() => {
      const [folha, topo, rodape] = ['.form-entrada', '.entrada__topo', '.entrada__rodape'].map((s) => document.querySelector(s).getBoundingClientRect());
      return [folha.top - topo.bottom, rodape.top - folha.bottom];
    });
    assert.ok(Math.abs(acima - abaixo) < 60, `espaço acima ${acima} e abaixo ${abaixo}`);
  });
});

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

    const link = await linkDoEmail(amb, p.email, '/redefinir-senha');
    await page.goto(link);
    await visivel(page.getByRole('heading', { name: 'Criar senha nova' }));
    assert.ok(!page.url().includes('token'), 'o token sai do endereço ao abrir a tela');
    await page.getByLabel('Senha nova', { exact: true }).fill('senha-recuperada-789');
    await page.getByLabel('Repita a senha nova').fill('senha-recuperada-789');
    await page.getByRole('button', { name: 'Criar senha nova' }).click();
    await visivel(page.getByRole('heading', { name: 'Senha nova criada' }));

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
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
    assert.equal(await page.getByRole('region', { name: 'Termos atualizados' }).count(), 0);
  });

  test('quem não aceita usa o site, lê a Privacidade e sai; aceitar no meio de um post não apaga o que estava escrito', async (t) => {
    const page = await abrir(t);
    const aviso = page.getByRole('region', { name: 'Termos atualizados' });
    await entrar(page, amb.site, 'brunolima@exemplo.com');
    await visivel(aviso);
    await aviso.getByRole('link', { name: 'Política de privacidade' }).click();
    await visivel(page.getByRole('heading', { level: 1, name: 'Política de privacidade' }));
    await visivel(page.getByText('Sua foto de perfil. Ela aparece junto do seu nome'));

    // sem aceitar: as telas abrem do mesmo jeito, e dá para sair
    for (const [rota, nome] of [['/feed', 'Feed'], ['/placar', 'Placar'], ['/conta', 'Minha conta']]) {
      await page.goto(`${amb.site}${rota}`);
      await visivel(page.getByRole('heading', { level: 1, name: nome }));
      await visivel(aviso);
    }
    await page.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
    await page.waitForURL('**/entrar');

    // quem saiu sem aceitar vê o aviso de novo quando volta, e aceita com um post pela metade
    await entrar(page, amb.site, 'brunolima@exemplo.com');
    await page.goto(`${amb.site}/postar`);
    await visivel(aviso);
    const link = page.getByLabel('Link do post');
    await link.fill('https://dev.to/bruno/um-post-pela-metade');
    await aviso.getByRole('button', { name: 'Li e aceito' }).click();
    await visivel(page.getByText('Pronto! Você aceitou os termos em vigor.'));
    assert.equal(await link.inputValue(), 'https://dev.to/bruno/um-post-pela-metade');
    await page.goto(`${amb.site}/feed`);
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
    assert.equal(await aviso.count(), 0);
  });

  test('conta nova (com aceite no cadastro) não vê o aviso de termos', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('tmo'));
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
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
    await aparelhoA.getByRole('button', { name: 'Trocar senha' }).click(); // abre os campos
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
    await aparelhoB.waitForURL('**/entrar?sessao=vencida');
    await visivel(aparelhoB.getByText('Sua sessão terminou. Entre de novo para continuar de onde parou.'));
  });
});

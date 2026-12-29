// O que a pessoa escreveu e não enviou: continua lá ao voltar, ao trocar de tela, ao recarregar e depois de uma falha; some
// quando é enviado e quando ela sai da conta, e nunca aparece para outra pessoa. Contra a API de verdade. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, criarConta, criarContaNoFeed, entrar, pessoaNova, sair, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const CELULAR = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
async function pessoaNoFeed(t, prefixo) {
  const page = await abrirAba(amb, t, CELULAR);
  page.setDefaultTimeout(8_000);
  const p = pessoaNova(prefixo);
  await criarContaNoFeed(page, amb.site, p);
  return { page, p };
}
const menu = (page, nome) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: nome, exact: true });
/** Fecha o teclado (tira o foco do campo): a barra de baixo volta. */
const fecharTeclado = (page) => page.evaluate(() => document.activeElement?.blur());
const irAoPlacar = async (page) => {
  await fecharTeclado(page);
  await menu(page, 'Placar').click();
  await visivel(page.getByRole('heading', { level: 1, name: 'Placar' }));
};
/** O campo tem este texto. Espera um pouco: a tela pode ainda estar chegando. */
async function temTexto(campo, texto, quando) {
  await visivel(campo);
  for (let i = 0; i < 20 && (await campo.inputValue()) !== texto; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(await campo.inputValue(), texto, quando);
}
const guardado = (page) => page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]));

describe('rascunho', { concurrency: 4 }, () => {
  test('comentário: fica ao voltar, ao recarregar e depois de uma falha; enviado, some', async (t) => {
    const { page } = await pessoaNoFeed(t, 'coment');
    const campo = page.locator('.comentar-caixa__campo');
    const texto = 'Este comentário ainda não foi enviado para ninguém.';
    await page.goto(`${amb.site}/p/1`);
    await campo.fill(texto);
    await irAoPlacar(page);
    await page.goBack();
    await temTexto(campo, texto, 'ao voltar');
    await page.reload();
    await temTexto(campo, texto, 'ao recarregar');
    await page.route('**/api/posts/1/comentarios', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await page.getByRole('button', { name: 'Comentar', exact: true }).last().click();
    await visivel(page.getByRole('button', { name: 'Tentar de novo' }));
    await irAoPlacar(page);
    await page.goBack();
    await temTexto(campo, texto, 'depois da falha');
    await page.unroute('**/api/posts/1/comentarios');
    await page.getByRole('button', { name: 'Comentar', exact: true }).last().click();
    await visivel(page.locator('.comentario', { hasText: texto }));
    await temTexto(campo, '', 'enviado');
    await page.reload();
    await temTexto(campo, '', 'enviado, ao recarregar');
    assert.ok(!(await guardado(page)).includes('ainda não foi enviado'));
  });

  test('comentário: quem sai da tela com o envio no meio não encontra o texto já enviado', async (t) => {
    const { page } = await pessoaNoFeed(t, 'meio');
    let soltar;
    const segurar = new Promise((ok) => (soltar = ok));
    await page.route('**/api/posts/1/comentarios', async (r) => {
      if (r.request().method() === 'POST') await segurar;
      await r.continue();
    });
    await page.goto(`${amb.site}/p/1`);
    const campo = page.locator('.comentar-caixa__campo');
    await campo.fill('Enviado enquanto a pessoa ia para outra tela.');
    await page.getByRole('button', { name: 'Comentar', exact: true }).last().click();
    await irAoPlacar(page);
    const resposta = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/comentarios'));
    soltar();
    await (await resposta).finished();
    await page.waitForTimeout(200);
    await page.goBack();
    await visivel(page.locator('.comentario', { hasText: 'Enviado enquanto a pessoa' }));
    await temTexto(campo, '', 'já enviado');
  });

  test('comentário na gaveta do Feed: fechar, arrastar e abrir em página inteira não apagam o texto', async (t) => {
    const { page } = await pessoaNoFeed(t, 'gaveta');
    const abrir = page.locator('.post__comentar').first();
    const campo = page.locator('.comentar-barra__campo');
    const texto = 'Escrito na gaveta, sem enviar.';
    await abrir.click();
    await campo.fill(texto);
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    await abrir.click();
    await temTexto(campo, texto, 'depois do X');
    await page.waitForFunction(() => document.querySelector('.gaveta').getAnimations().length === 0); // terminou de subir
    const alca = await page.locator('.gaveta__puxador').boundingBox();
    await page.mouse.move(195, alca.y + alca.height / 2);
    await page.mouse.down();
    await page.mouse.move(195, 500, { steps: 6 });
    await page.mouse.up();
    await page.locator('.gaveta').waitFor({ state: 'detached' });
    await abrir.click();
    await temTexto(campo, texto, 'depois de arrastar');
    await page.getByRole('button', { name: 'Página inteira' }).click();
    await temTexto(page.locator('.comentar-caixa__campo'), texto, 'na página inteira');
  });

  test('Postar: o passo 2 volta com tudo ao trocar de tela e ao recarregar; publicado, começa vazio', async (t) => {
    const { page, p } = await pessoaNoFeed(t, 'postar');
    const link = `https://dev.to/${p.usuario}/rascunho-que-fica`;
    const titulo = page.getByRole('textbox', { name: /^Título/ });
    const descricao = page.getByRole('textbox', { name: /^Descrição/ });
    await menu(page, 'Postar').click();
    await page.getByLabel('Link do post').fill(link);
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await titulo.fill('Rascunho que fica');
    await descricao.fill('Com a descrição também.');
    await page.getByRole('link', { name: 'Voltar ao feed' }).click();
    await visivel(page.locator('.post').first());
    await menu(page, 'Postar').click();
    await temTexto(titulo, 'Rascunho que fica', 'ao voltar para a tela');
    await page.reload();
    await temTexto(titulo, 'Rascunho que fica', 'ao recarregar');
    await temTexto(descricao, 'Com a descrição também.', 'ao recarregar');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
    await page.getByRole('link', { name: 'Ver no feed' }).click();
    await visivel(page.locator('.post').first());
    await menu(page, 'Postar').click();
    await temTexto(page.getByLabel('Link do post'), '', 'publicado');
    assert.ok(!(await guardado(page)).includes('Rascunho que fica'));
  });

  test('Minha conta: nome e bio não salvos ficam; salvos, deixam de ser rascunho; senha nunca é guardada', async (t) => {
    const { page, p } = await pessoaNoFeed(t, 'conta');
    const [nome, bio] = [page.locator('#conta-nome'), page.locator('#conta-bio')];
    await page.goto(`${amb.site}/conta`);
    await nome.fill('Nome ainda não salvo');
    await bio.fill('Bio ainda não salva');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await page.locator('#conta-senha-atual').fill(p.senha);
    await page.locator('#conta-senha-nova').fill('outra-senha-secreta-9');
    await page.getByRole('button', { name: 'Trocar e-mail' }).click();
    await page.locator('#conta-email-senha').fill(p.senha);
    const tudo = await guardado(page);
    assert.ok(tudo.includes('Bio ainda não salva'));
    for (const segredo of [p.senha, 'outra-senha-secreta-9']) assert.ok(!tudo.includes(segredo), 'senha guardada no navegador');
    await irAoPlacar(page);
    await page.goBack();
    await temTexto(nome, 'Nome ainda não salvo', 'ao voltar');
    await page.reload();
    await temTexto(bio, 'Bio ainda não salva', 'ao recarregar');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await visivel(page.getByText('Perfil salvo.'));
    assert.ok(!(await guardado(page)).includes('ainda não salv'), 'salvo, não é mais rascunho');
    await page.reload();
    await temTexto(nome, 'Nome ainda não salvo', 'agora salvo');
  });

  test('some ao sair da conta, e outra pessoa no mesmo navegador nunca o vê', async (t) => {
    const { page, p } = await pessoaNoFeed(t, 'sair');
    const campo = page.locator('.comentar-caixa__campo');
    const segredo = 'Só quem escreveu pode ler este rascunho.';
    await page.goto(`${amb.site}/p/1`);
    await campo.fill(segredo);
    await fecharTeclado(page);
    await sair(page);
    assert.ok(!(await guardado(page)).includes(segredo), 'saiu e o texto ficou no navegador');
    await entrar(page, amb.site, p.email, p.senha);
    await page.goto(`${amb.site}/p/1`);
    await temTexto(campo, '', 'a mesma pessoa, depois de sair');

    // sem sair: a sessão acaba, e quem entra é outra pessoa
    await campo.fill(segredo);
    await page.context().clearCookies();
    await entrar(page, amb.site, 'anadev@exemplo.com');
    assert.ok(!(await guardado(page)).includes(segredo), 'o texto continua guardado com outra conta conectada');
    await page.goto(`${amb.site}/p/1`);
    await temTexto(campo, '', 'outra pessoa');
  });

  test('sair em outra aba apaga o rascunho desta', async (t) => {
    const { page } = await pessoaNoFeed(t, 'aba');
    await page.goto(`${amb.site}/p/1`);
    const campo = page.locator('.comentar-caixa__campo');
    await campo.fill('Escrito numa aba, com a conta saindo na outra.');
    assert.ok((await guardado(page)).includes('Escrito numa aba'), 'guardado enquanto escreve');
    const outra = await page.context().newPage();
    await outra.goto(`${amb.site}/feed`);
    await sair(outra);
    await page.waitForFunction(() => !JSON.stringify({ ...sessionStorage }).includes('Escrito numa aba'));
    await campo.pressSequentially(' mais');
    assert.ok(!(await guardado(page)).includes('Escrito numa aba'), 'voltou a guardar sem conta');
  });

  test('primeiro post do Cadastro: a sessão vence, a pessoa entra de novo e o texto está no Postar', async (t) => {
    const page = await abrirAba(amb, t, CELULAR);
    page.setDefaultTimeout(8_000);
    const p = pessoaNova('cad');
    await criarConta(page, amb.site, p);
    const link = `https://dev.to/${p.usuario}/meu-primeiro-post`;
    await page.locator('#cad-post-link').fill(link);
    await page.locator('#cad-post-titulo').fill('Meu primeiro post');
    await page.locator('#cad-post-descricao').fill('O que aprendi na primeira semana.');
    await page.context().clearCookies();
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.waitForURL('**/entrar?sessao=vencida');
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL('**/postar');
    await temTexto(page.getByLabel('Link do post'), link, 'o link');
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await temTexto(page.getByRole('textbox', { name: /^Título/ }), 'Meu primeiro post', 'o título');
    await temTexto(page.getByRole('textbox', { name: /^Descrição/ }), 'O que aprendi na primeira semana.', 'a descrição');
  });

  test('primeiro post do Cadastro: publicado, não fica nada no Postar', async (t) => {
    const page = await abrirAba(amb, t, CELULAR);
    page.setDefaultTimeout(8_000);
    const p = pessoaNova('cadp');
    await criarConta(page, amb.site, p);
    await page.locator('#cad-post-link').fill(`https://dev.to/${p.usuario}/publicado-no-cadastro`);
    await page.locator('#cad-post-titulo').fill('Publicado no cadastro');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.waitForURL('**/feed');
    await visivel(page.locator('.post').first());
    await menu(page, 'Postar').click();
    await temTexto(page.getByLabel('Link do post'), '', 'publicado');
  });
});

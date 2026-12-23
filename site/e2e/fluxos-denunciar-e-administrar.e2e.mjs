// Fluxos no navegador: denunciar post e telas de administrador (denúncias, prêmios e resgates).
// Contra a API de verdade e um banco descartável só deste arquivo; cada teste abre um contexto novo (sem cookie) e cria as
// próprias contas. Quem administra é a Ana, da semeadura do ambiente (ADMIN_EMAILS em ambiente.mjs). Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abaDosFluxos, ambienteDoArquivo, criarContaNoFeed, entrar, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const abrir = abaDosFluxos(amb);
const aviso = (page, texto) => visivel(page.getByRole('status').filter({ hasText: texto }).first());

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

  test('prêmio de destaque: sem post leva a Postar; com post, a pessoa escolhe e ele vai para os destaques do feed', async (t) => {
    const admin = await abrir(t);
    await entrar(admin, amb.site, 'anadev@exemplo.com');
    const nome = `Destaque ${HASH}`;
    const premio = { nome, descricao: 'Seu post no topo.', custo: 1, estoque: null, tipo: 'destaque', diasDestaque: 2, ativo: true };
    assert.equal((await admin.request.post(`${amb.site}/api/admin/premios`, { data: premio })).status(), 201);

    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('dest'));
    assert.ok((await page.request.post(`${amb.site}/api/posts/1/curtida`)).ok()); // 1 ponto: o custo do prêmio
    const dialogo = page.getByRole('dialog');
    const abrirResgate = async () => {
      await page.goto(`${amb.site}/premios`);
      await page.getByLabel('Buscar prêmio').fill(nome);
      await page.getByRole('button', { name: /^Resgatar/ }).click();
    };
    await abrirResgate();
    await visivel(dialogo.getByText(/você ainda não postou nenhum/));
    await dialogo.getByRole('link', { name: 'Postar link' }).click();
    await page.waitForURL('**/postar');

    const titulos = ['um', 'dois'].map((n) => `Post ${n} do destaque ${HASH}`);
    for (const [i, titulo] of titulos.entries()) {
      assert.equal((await page.request.post(`${amb.site}/api/posts`, { data: { url: `https://dev.to/destaque/${HASH}-${i}`, titulo, descricao: '' } })).status(), 201);
    }
    await abrirResgate();
    await dialogo.getByLabel(titulos[0]).waitFor();
    await dialogo.getByRole('button', { name: 'Confirmar resgate' }).click();
    await visivel(dialogo.getByText('Escolha qual dos seus posts vai ficar em destaque.'));
    await dialogo.getByLabel(titulos[0]).check();
    await dialogo.getByRole('button', { name: 'Confirmar resgate' }).click();
    await visivel(page.getByRole('dialog', { name: 'Resgate confirmado' }).getByText(titulos[0]));
    const { destaques } = await (await page.request.get(`${amb.site}/api/posts`)).json();
    assert.ok(destaques.some((p) => p.titulo === titulos[0]));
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
    // o número da aba foi buscado de novo ao salvar, sem recarregar a página
    await admin.getByRole('navigation', { name: 'Seções do Admin' }).getByRole('link', { name: 'Resgates (2)' }).click();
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

// O caminho inteiro de quem chega sem conta, com a API real: página inicial, Criar conta, os 3 passos, sair, Entrar,
// Esqueci a senha e Criar senha nova. E quem já tem sessão vai da raiz direto ao Feed.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, linkDoEmail, pessoaNova, sair, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const TELAS = [['computador', { viewport: { width: 1440, height: 900 } }], ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]];

describe('Da página inicial à senha nova', () => {
  for (const [nome, tela] of TELAS) {
    test(`no ${nome}`, async (t) => {
      const page = await abrirAba(amb, t, tela);
      const p = pessoaNova('caminho');
      const topo = page.locator('.topo--publico');

      await page.goto(`${amb.site}/`);
      await page.getByRole('link', { name: 'Criar conta' }).first().click();
      await page.waitForURL('**/cadastro');

      // passo 1
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();

      // passo 2: só o @usuário. A conta ainda não existe, então o caminho para Entrar continua no topo
      await visivel(page.getByRole('heading', { name: 'Escolha seu @usuário' }));
      assert.equal(await page.locator('.form-entrada input').count(), 1, 'o passo 2 só pede o que o servidor guarda');
      assert.equal(await page.locator('.form-entrada .chip').count(), 0);
      assert.equal(await topo.getByRole('link', { name: 'Entrar' }).count(), 1);
      await page.getByLabel('Seu @usuário', { exact: true }).fill(p.usuario);
      const pedido = page.waitForRequest((r) => r.method() === 'POST' && /cadastr/.test(r.url()));
      await page.getByRole('button', { name: 'Criar conta' }).click();
      assert.deepEqual(Object.keys((await pedido).postDataJSON()).sort(), ['aceitouTermos', 'email', 'nome', 'senha', 'usuario']);

      // passo 3: a conta existe
      await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
      assert.equal(await topo.getByRole('link', { name: 'Entrar' }).count(), 0);
      await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
      await page.waitForURL('**/feed');

      // com sessão, a raiz vai direto ao Feed, sem mostrar a página inicial
      await page.goto(`${amb.site}/`);
      await page.waitForURL('**/feed');
      await page.locator('#conteudo:not([aria-busy])').waitFor();
      await sair(page);

      // Entrar
      await page.goto(`${amb.site}/`);
      await topo.getByRole('link', { name: 'Entrar' }).click();
      await page.waitForURL('**/entrar');
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL('**/feed');
      await page.locator('#conteudo:not([aria-busy])').waitFor();
      await sair(page);

      // Esqueci a senha e Criar senha nova
      await page.getByRole('link', { name: 'Esqueci a senha' }).click();
      await page.waitForURL('**/esqueci-senha');
      await page.getByLabel('E-mail da conta').fill(p.email);
      await page.getByRole('button', { name: 'Mandar o link' }).click();
      await page.goto(await linkDoEmail(amb, p.email, '/redefinir-senha'));
      await page.getByLabel('Senha nova', { exact: true }).fill('senha-do-caminho-456');
      await page.getByLabel('Repita a senha nova').fill('senha-do-caminho-456');
      await page.getByRole('button', { name: 'Criar senha nova' }).click();
      await visivel(page.getByRole('heading', { name: 'Senha nova criada' }));
      await page.goto(`${amb.site}/entrar`);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill('senha-do-caminho-456');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL('**/feed');
    });
  }
});

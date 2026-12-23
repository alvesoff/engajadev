// Testes de acessibilidade de quem está logada (conta comum e admin). Cada tamanho de tela roda no próprio arquivo
// (acessibilidade-logadas-desktop e -celular), para os dois andarem em paralelo.
// No modo api, contra a API real local e um banco descartável só deste arquivo. Uso: npm run e2e
import { describe, test } from 'node:test';
import { abrirTela, assentar, irPara, verificar } from './acessibilidade.mjs';
import { ambienteDoArquivo, criarContaNoFeed, entrar, pessoaNova } from './ajuda.mjs';

const LOGADAS = ['/feed', '/feed/p/1', '/p/1', '/postar', '/u/ana_dev', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/padrao', '/admin/regras'];

export function testarLogadas(tela) {
  const amb = ambienteDoArquivo();
  describe(`acessibilidade no modo api (${tela.nome}): com sessão`, () => {
    test('rotas logadas (conta comum e admin), Minha conta e Excluir conta', async (t) => {
      const page = await abrirTela(amb, t, tela);
      await criarContaNoFeed(page, amb.site, pessoaNova('logada'));
      for (const rota of LOGADAS) {
        await irPara(page, amb.site + rota);
        await verificar(page, `${rota} (conta comum) @${tela.nome}`);
      }
      await page.goto(`${amb.site}/conta`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Excluir minha conta' }).click();
      await page.getByRole('dialog').waitFor();
      await assentar(page); // a animação de entrada do modal termina antes de medir o contraste
      await verificar(page, `modal Excluir conta @${tela.nome}`);
      await page.keyboard.press('Escape');
      await page.context().clearCookies();
      await entrar(page, amb.site, 'anadev@exemplo.com');
      for (const rota of ['/admin/regras', '/conta', '/feed']) {
        await irPara(page, amb.site + rota);
        await verificar(page, `${rota} (admin) @${tela.nome}`);
      }
    });

    test('estados: postar passo 2 e com erro, Minha conta com erros, resgate de prêmio e painel do sino', async (t) => {
      const page = await abrirTela(amb, t, tela);
      const p = pessoaNova('est');
      await criarContaNoFeed(page, amb.site, p);
      await page.goto(`${amb.site}/postar`);
      await page.getByLabel('Link do post').fill(`https://dev.to/${p.usuario}/estados-a11y`);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).waitFor();
      await page.waitForTimeout(400);
      await verificar(page, `postar passo 2 @${tela.nome}`);
      await page.goto(`${amb.site}/conta`, { waitUntil: 'networkidle' });
      for (const nome of ['Trocar e-mail', 'Trocar senha']) await page.getByRole('button', { name: nome }).click(); // abre os campos
      for (const nome of ['Salvar perfil', 'Enviar link ao e-mail novo', 'Trocar senha']) await page.getByRole('button', { name: nome }).click();
      await page.waitForTimeout(400);
      await verificar(page, `Minha conta com erros @${tela.nome}`);
      // conta de exemplo com pontos: o resgate abre o modal de confirmação
      await page.context().clearCookies();
      await entrar(page, amb.site, 'anadev@exemplo.com');
      await page.goto(`${amb.site}/premios`, { waitUntil: 'networkidle' });
      const resgatar = page.locator('.grade-premios button:not([disabled])').first();
      if (await resgatar.count()) {
        await resgatar.click();
        await page.getByRole('dialog').waitFor();
        await assentar(page);
        await verificar(page, `modal de resgate @${tela.nome}`);
        await page.keyboard.press('Escape');
      }
      if (!tela.toque) {
        await page.goto(`${amb.site}/carteira`, { waitUntil: 'networkidle' });
        await page.locator('.sino__botao').click();
        await page.locator('.painel-notif').waitFor();
        await page.waitForTimeout(500);
        await verificar(page, `painel do sino @${tela.nome}`);
      }
    });

    test('post aberto (gaveta no celular, painel no desktop), notificações e resgate de prêmio', async (t) => {
      const page = await abrirTela(amb, t, tela);
      await criarContaNoFeed(page, amb.site, pessoaNova('gav'));
      await page.goto(`${amb.site}/feed`, { waitUntil: 'networkidle' });
      await page.locator('.linha-post a').first().click();
      await page.waitForURL('**/feed/p/*');
      await page.locator('.gaveta, .leitura .engajar').first().waitFor();
      await page.waitForTimeout(500);
      await verificar(page, `post aberto @${tela.nome}`);
    });
  });
}

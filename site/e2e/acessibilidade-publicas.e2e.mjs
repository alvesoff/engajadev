// Acessibilidade das rotas públicas, do cadastro e do login com erro, em desktop (1280 px) e celular (390 px).
// No modo api, contra a API real local e um banco descartável só deste arquivo. Uso: npm run e2e
import { describe, test } from 'node:test';
import { CELULAR, DESKTOP, abrirTela, irPara, verificar } from './acessibilidade.mjs';
import { ambienteDoArquivo, pessoaNova } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const PUBLICAS = ['/', '/entrar', '/cadastro', '/termos', '/privacidade', '/esqueci-senha', '/redefinir-senha#token=abc', '/confirmar-email#token=abc', '/pagina-que-nao-existe'];

for (const tela of [DESKTOP, CELULAR]) {
  describe(`acessibilidade no modo api (${tela.nome}): sem sessão`, () => {
    test('rotas públicas', async (t) => {
      const page = await abrirTela(amb, t, tela);
      for (const rota of PUBLICAS) {
        await irPara(page, amb.site + rota);
        await verificar(page, `${rota} @${tela.nome}`);
      }
    });

    test('cadastro: as 3 etapas, com erros', async (t) => {
      const page = await abrirTela(amb, t, tela);
      await page.goto(`${amb.site}/cadastro`);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await verificar(page, `cadastro etapa 1 com erros @${tela.nome}`);
      const p = pessoaNova('a11y');
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('heading', { name: 'Escolha seu @usuário' }).waitFor();
      await verificar(page, `cadastro etapa 2 @${tela.nome}`);
      await page.getByLabel('Seu @usuário', { exact: true }).fill(p.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      await page.getByRole('heading', { name: 'Seu primeiro post' }).waitFor();
      await verificar(page, `cadastro etapa 3 @${tela.nome}`);
    });

    test('entrar com erro', async (t) => {
      const page = await abrirTela(amb, t, tela);
      await page.goto(`${amb.site}/entrar`);
      await page.getByLabel('E-mail').fill('anadev@exemplo.com');
      await page.getByLabel('Senha', { exact: true }).fill('senha-errada-999');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByRole('alert').first().waitFor();
      await verificar(page, `entrar com erro @${tela.nome}`);
    });
  });
}

// Cadastro quando o servidor faz e a resposta se perde, no navegador e contra a API de
// verdade. Quando só a conexão cai, o navegador reenvia sozinho, e a resposta que chega é a recusa do segundo pedido. Nos casos
// em que a rede não volta logo, nem conferir dá na hora. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirAba, ambienteDoArquivo, pessoaNova, visivel } from './ajuda.mjs';
import { intermediarioDoArquivo } from './intermediario.mjs';

const amb = ambienteDoArquivo();
const inter = intermediarioDoArquivo(amb);
const TELAS = {
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const SEM_CONEXAO = 'Sem conexão com o servidor. Confira sua internet e tente de novo.';
const entra = async (p, senha) => (await fetch(`${amb.api}/api/auth/entrar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: p.email, senha }) })).status;

describe('Conta: o servidor fez e a resposta se perdeu', () => {
  for (const tela of Object.keys(TELAS)) {
    for (const [como, nome] of [['some', 'segue para o primeiro post, sem mostrar erro'], ['cai', 'e a rede não volta logo: tentar de novo segue para o primeiro post']]) test(`${tela}: criar conta: ${nome}`, async (t) => {
      const page = await abrirAba(amb, t, TELAS[tela]);
      const p = pessoaNova('perde');
      await page.goto(`${inter.site}/cadastro`);
      await page.getByLabel('Nome', { exact: true }).fill(p.nome);
      await page.getByLabel('E-mail').fill(p.email);
      await page.getByLabel('Senha', { exact: true }).fill(p.senha);
      await page.getByLabel('Confirmar senha').fill(p.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByLabel('Seu @usuario').fill(p.usuario);
      inter.estragar.set('POST /api/auth/cadastro', como);
      const criar = page.getByRole('button', { name: 'Criar conta' });
      await criar.click();
      if (como === 'cai') {
        await visivel(page.getByText('Não deu para criar a conta: a conexão falhou.'));
        assert.equal(await entra(p, p.senha), 200, 'a conta já existe');
        inter.semRede = false;
        await criar.click();
      }
      await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
      await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
      await page.waitForURL('**/feed');
    });

  }
});

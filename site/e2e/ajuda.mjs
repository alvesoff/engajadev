// Passos que os testes repetem: criar conta, entrar, sair. Tudo pela tela, como uma pessoa faria.
import { SENHA_EXEMPLO } from './ambiente.mjs';

let contador = 0;
/** Dados únicos de uma pessoa nova (o banco é compartilhado entre os testes do arquivo). */
export function pessoaNova(prefixo = 'teste') {
  contador += 1;
  const sufixo = `${Date.now().toString(36).slice(-4)}${contador}`;
  return { nome: `Pessoa ${prefixo} ${sufixo}`, usuario: `${prefixo}_${sufixo}`.slice(0, 20), email: `${prefixo}.${sufixo}@teste.com`, senha: 'senha-teste-123' };
}

/** Cadastro pela tela, até a conta existir (etapas 1 e 2). Termina na etapa do primeiro post. */
export async function criarConta(page, site, p, { aceitar = true } = {}) {
  await page.goto(`${site}/cadastro`);
  await page.getByLabel('Nome', { exact: true }).fill(p.nome);
  await page.getByLabel('E-mail').fill(p.email);
  await page.getByLabel('Senha', { exact: true }).fill(p.senha);
  await page.getByLabel('Confirmar senha').fill(p.senha);
  if (aceitar) await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  if (!aceitar) return;
  await page.getByLabel('Seu @usuario').fill(p.usuario);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('heading', { name: 'Seu primeiro post' }).waitFor();
}

/** Cria a conta e pula o primeiro post: termina no feed, logada. */
export async function criarContaNoFeed(page, site, p) {
  await criarConta(page, site, p);
  await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
  await page.waitForURL('**/feed');
}

export async function entrar(page, site, email, senha = SENHA_EXEMPLO) {
  await page.goto(`${site}/entrar`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/feed');
}

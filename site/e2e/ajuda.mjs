// Passos que os testes repetem: criar conta, entrar, sair. Tudo pela tela, como uma pessoa faria.
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { SENHA_EXEMPLO, subir } from './ambiente.mjs';

/** Sobe um ambiente só para o arquivo de teste (antes do primeiro teste) e derruba no fim. Use amb.* só dentro dos testes. */
export function ambienteDoArquivo() {
  const amb = {};
  before(async () => {
    Object.assign(amb, await subir());
  });
  after(async () => {
    await amb.parar?.();
  });
  return amb;
}

/** Abre uma aba nova num contexto sem cookie; falha o teste se a página lançar erro de JS. */
export async function abrirAba(amb, t, opcoes) {
  const contexto = await amb.navegador.newContext({ locale: 'pt-BR', ...opcoes });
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

/** A aba dos testes de fluxo: desktop. */
export const abaDosFluxos = (amb) => (t) => abrirAba(amb, t, { viewport: { width: 1280, height: 900 } });

export const visivel = (locator) => locator.waitFor({ state: 'visible' });
export const titulo = (page, texto) => page.locator('.card-post__link', { hasText: texto });
export const saldo = (page) => page.getByText(/^Saldo \d+/).first();

let contador = 0;
/** Dados únicos de uma pessoa nova (o banco é compartilhado entre os testes do arquivo). */
export function pessoaNova(prefixo = 'teste') {
  contador += 1;
  const sufixo = `${Date.now().toString(36).slice(-4)}${contador}`;
  return { nome: `Pessoa ${prefixo} ${sufixo}`, usuario: `${prefixo}_${sufixo}`.slice(0, 20), email: `${prefixo}.${sufixo}@teste.com`, senha: 'senha-teste-123' };
}

/** A casca de abertura (aria-busy, menus inertes) já deu lugar à tela de verdade. */
const telaPronta = (page) => page.locator('#conteudo:not([aria-busy])').waitFor();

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
  await telaPronta(page);
}

export async function entrar(page, site, email, senha = SENHA_EXEMPLO) {
  await page.goto(`${site}/entrar`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  // vai ao feed, ou à tela em que a sessão desta conta venceu
  await page.waitForURL((u) => u.pathname !== '/entrar');
  await telaPronta(page);
}

/** Sai da conta como uma pessoa faria, de qualquer tela logada: abre o próprio Perfil pelo menu (avatar no computador, barra de
 *  baixo no celular) e toca em Sair no menu da conta. Termina no login. */
export async function sair(page) {
  await page.getByRole('link', { name: /^(Meu perfil|Perfil$)/ }).filter({ visible: true }).first().click();
  await page.waitForURL('**/u/*');
  await page.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
  await page.waitForURL('**/entrar');
}

/** Espera o backend "mandar" o e-mail (transporte de log) e devolve o link dele. */
export async function linkDoEmail(amb, para, caminho) {
  for (let i = 0; i < 50; i++) {
    const link = amb.linkDoEmail(para, caminho);
    if (link) return link;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`o e-mail para ${para} (${caminho}) não chegou ao log do backend`);
}

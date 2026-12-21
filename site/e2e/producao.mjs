// Teste de navegador no site PUBLICADO (Vercel + Render). Uso: npm run e2e:producao -- https://<endereço-do-site>
// Percorre o fluxo real pela tela: cadastro de uma conta de teste, sair, entrar, feed, postar um link, placar, carteira e
// sair. A única entrada é a URL (argumento); a senha é gerada na hora e nunca é impressa, nem o e-mail. Sai com código 0
// se tudo passou, 1 se algum passo falhou e 2 se faltou a URL. Só em falha tira screenshot, na pasta E2E_SAIDA
// (padrão: site/e2e-saida). Navegador: E2E_CANAL=chrome|msedge|chromium (padrão: tenta Chrome, Edge e Chromium do Playwright).
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = path.resolve(process.env.E2E_SAIDA || path.join(SITE_DIR, 'e2e-saida'));
const TIMEOUT = Number(process.env.E2E_TIMEOUT_MS) || 90_000; // a API grátis da Render dorme: o primeiro pedido demora

let base;
try {
  const u = new URL(process.argv[2] ?? '');
  if (!/^https?:$/.test(u.protocol)) throw new Error('protocolo');
  base = u.origin;
} catch {
  console.error('Uso: npm run e2e:producao -- https://<endereço-do-site>');
  process.exit(2);
}

const sufixo = randomBytes(4).toString('hex');
const conta = {
  nome: `Teste E2E ${sufixo}`,
  usuario: `e2e_${sufixo}`,
  email: `e2e-${sufixo}@engajadev.invalid`, // domínio reservado: nunca recebe mensagem
  senha: `${randomBytes(12).toString('base64url')}-9a`,
};
const tituloPost = `Teste de navegador ${sufixo}`;

async function abrirNavegador() {
  const pedido = process.env.E2E_CANAL;
  const canais = pedido ? [pedido] : ['chrome', 'msedge', undefined];
  let ultimo;
  for (const channel of canais) {
    try {
      return await chromium.launch({ headless: true, ...(channel && channel !== 'chromium' ? { channel } : {}) });
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`Nenhum navegador encontrado (${ultimo?.message?.split('\n')[0]}). Instale o Chrome ou o Edge, ou rode "npx playwright-core install chromium".`);
}

const visivel = (l) => l.waitFor({ state: 'visible' });
const resultados = [];
let page;

async function passo(nome, fn) {
  const ini = Date.now();
  try {
    await fn();
    resultados.push({ nome, ok: true, ms: Date.now() - ini });
    console.log(`  ok      ${nome} (${Date.now() - ini} ms)`);
  } catch (e) {
    resultados.push({ nome, ok: false, ms: Date.now() - ini });
    console.log(`  FALHOU  ${nome} (${Date.now() - ini} ms)`);
    // só a primeira linha do erro, sem o texto digitado: o relatório não leva e-mail nem senha
    const msg = String(e?.message ?? e).split('\n')[0].split(conta.senha).join('***').split(conta.email).join('***');
    console.log(`          ${msg}`);
    try {
      mkdirSync(SAIDA, { recursive: true });
      const arq = path.join(SAIDA, `falha-${String(resultados.length).padStart(2, '0')}-${nome.replace(/\W+/g, '-').toLowerCase()}.png`);
      await page.screenshot({ path: arq, fullPage: true });
      console.log(`          screenshot: ${arq}`);
    } catch {
      /* sem screenshot */
    }
    throw e;
  }
}

async function main() {
  console.log(`E2E de produção em ${base}`);
  const navegador = await abrirNavegador();
  try {
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
    page = await contexto.newPage();
    page.setDefaultTimeout(TIMEOUT);
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));

    await passo('cadastro', async () => {
      await page.goto(`${base}/cadastro`);
      await page.getByLabel('Nome', { exact: true }).fill(conta.nome);
      await page.getByLabel('E-mail').fill(conta.email);
      await page.getByLabel('Senha', { exact: true }).fill(conta.senha);
      await page.getByLabel('Confirmar senha').fill(conta.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByLabel('Seu @usuario').fill(conta.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
      await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
      await page.waitForURL('**/feed');
    });

    await passo('sair', async () => {
      await page.getByRole('link', { name: 'Sair' }).click();
      await page.waitForURL('**/entrar');
    });

    await passo('login', async () => {
      await page.getByLabel('E-mail').fill(conta.email);
      await page.getByLabel('Senha', { exact: true }).fill(conta.senha);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL('**/feed');
    });

    await passo('feed', async () => {
      await visivel(page.getByRole('heading', { name: 'O que a comunidade está postando' }));
      await page.reload(); // a sessão (cookie) sobrevive a recarregar
      await visivel(page.getByRole('heading', { name: 'O que a comunidade está postando' }));
    });

    await passo('postar link', async () => {
      await page.getByRole('link', { name: 'Postar link' }).first().click();
      await page.waitForURL('**/postar');
      await page.getByLabel('Link do post').fill(`https://dev.to/${conta.usuario}/teste-de-navegador`);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).fill(tituloPost);
      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
      await page.getByRole('link', { name: /feed/i }).first().click();
      await page.waitForURL('**/feed');
      await visivel(page.locator('.card-post__link', { hasText: tituloPost }));
    });

    await passo('placar', async () => {
      await page.goto(`${base}/placar`);
      await visivel(page.getByRole('heading', { name: 'Placar', level: 1 }));
    });

    await passo('carteira', async () => {
      await page.goto(`${base}/carteira`);
      await visivel(page.getByRole('heading', { name: 'Carteira de pontos' }));
      await visivel(page.getByText(/^Saldo \d+/).first());
    });

    await passo('sair (fim)', async () => {
      await page.getByRole('link', { name: 'Sair' }).click();
      await page.waitForURL('**/entrar');
      await page.goto(`${base}/carteira`); // sem sessão, a tela fechada manda para o login
      await page.waitForURL('**/entrar');
    });

    await passo('sem erro de JavaScript na página', async () => {
      if (erros.length) throw new Error(`${erros.length} erro(s) de JavaScript na página`);
    });
  } finally {
    await navegador.close().catch(() => {});
  }
}

let falhou = false;
try {
  await main();
} catch (e) {
  falhou = true;
  if (!resultados.some((r) => !r.ok)) console.log(`  FALHOU  ${String(e?.message ?? e).split('\n')[0]}`);
}
const ok = resultados.filter((r) => r.ok).length;
console.log(`\n${falhou ? 'FALHOU' : 'OK'}: ${ok}/${resultados.length} passos`);
if (!falhou) console.log(`Conta de teste @${conta.usuario} (e-mail @engajadev.invalid) fica no banco; veja docs/deploy.md.`);
process.exit(falhou ? 1 : 0);

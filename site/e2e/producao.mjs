// Teste de navegador no site PUBLICADO (Vercel + Render). Uso: npm run e2e:producao -- https://<endereço-do-site>
// Percorre o fluxo real pela tela: cadastro de uma conta de teste, sair, entrar, feed, postar um link, placar, carteira e
// todas as telas, 404, sair e excluir a conta. Falha também com erro no console, resposta 4xx/5xx inesperada ou rolagem
// lateral. Tamanho da tela: E2E_TELA=390x844 (padrão 1280x900; até 600 de largura imita um celular, com toque).
// A única entrada é a URL (argumento); a senha é gerada na hora e nunca é impressa, nem o e-mail. Sai com código 0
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

const [largura, altura] = (/^(\d{3,4})x(\d{3,4})$/.exec(process.env.E2E_TELA || '1280x900') ?? []).slice(1).map(Number);
if (!largura) {
  console.error('E2E_TELA deve ser LARGURAxALTURA, por exemplo 390x844.');
  process.exit(2);
}
const celular = largura <= 600;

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
// pelo próprio Perfil, na barra de baixo; o Sair fica no menu da conta
const sair = async (p) => {
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Perfil', exact: true }).click();
  await p.waitForURL('**/u/*');
  await p.getByRole('button', { name: 'Menu da conta', exact: true }).click();
  await p.getByRole('dialog', { name: 'Menu da conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
  await p.waitForURL('**/entrar');
};
const semRolagemLateral = async (onde) => {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (sobra > 0) throw new Error(`${onde}: a página rola ${sobra}px para o lado`);
};
const resultados = [];
let contaCriada = false;
let contaExcluida = false;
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
  console.log(`E2E de produção em ${base} (${largura}x${altura})`);
  const navegador = await abrirNavegador();
  try {
    const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, isMobile: celular, hasTouch: celular, locale: 'pt-BR' });
    page = await contexto.newPage();
    page.setDefaultTimeout(TIMEOUT);
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    // Sem sessão, /api/auth/eu responde 401 e o navegador registra isso no console: é o esperado.
    page.on('console', (m) => {
      if (m.type() === 'error' && !/status of 401/.test(m.text())) erros.push(`console: ${m.text()}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && r.status() !== 401) erros.push(`${r.status()} em ${new URL(r.url()).pathname}`);
    });

    await passo('cadastro', async () => {
      await page.goto(`${base}/cadastro`);
      await page.getByLabel('Nome', { exact: true }).fill(conta.nome);
      await page.getByLabel('E-mail').fill(conta.email);
      await page.getByLabel('Senha', { exact: true }).fill(conta.senha);
      await page.getByLabel('Confirmar senha').fill(conta.senha);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByLabel('Seu @usuário', { exact: true }).fill(conta.usuario);
      await page.getByRole('button', { name: 'Criar conta' }).click();
      contaCriada = true; // a partir daqui a conta pode existir: a limpeza do fim tenta excluir
      await visivel(page.getByRole('heading', { name: 'Seu primeiro post' }));
      await page.getByRole('button', { name: 'Pular e ir para o feed' }).click();
      await page.waitForURL('**/feed');
    });

    await passo('sair', async () => {
      await sair(page);
    });

    await passo('login', async () => {
      await page.getByLabel('E-mail').fill(conta.email);
      await page.getByLabel('Senha', { exact: true }).fill(conta.senha);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL('**/feed');
    });

    await passo('feed', async () => {
      await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
      await page.reload(); // a sessão (cookie) sobrevive a recarregar
      await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
    });

    await passo('postar link', async () => {
      await page.getByRole('link', { name: 'Postar', exact: true }).filter({ visible: true }).first().click();
      await page.waitForURL('**/postar');
      await page.getByLabel('Link do post').fill(`https://dev.to/${conta.usuario}/teste-de-navegador`);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).fill(tituloPost);
      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
      await page.getByRole('link', { name: /feed/i }).first().click();
      await page.waitForURL('**/feed');
      await visivel(page.getByRole('article', { name: tituloPost }));
    });

    await passo('placar', async () => {
      await page.goto(`${base}/placar`);
      await visivel(page.getByRole('heading', { name: 'Placar', level: 1 }));
    });

    await passo('carteira', async () => {
      await page.goto(`${base}/carteira`);
      await visivel(page.getByRole('heading', { name: 'Carteira de pontos' }));
      await visivel(page.getByText('para trocar por prêmios'));
    });

    await passo('todas as telas abrem, sem rolagem lateral', async () => {
      for (const tela of ['/feed', '/postar', '/placar', '/premios', '/carteira', '/notificacoes', '/como-pontuar', '/conta', `/u/${conta.usuario}`, '/termos', '/privacidade']) {
        await page.goto(base + tela);
        await page.locator('h1').first().waitFor({ state: 'attached' });
        await page.waitForLoadState('networkidle');
        if (new URL(page.url()).pathname !== tela) throw new Error(`${tela} foi parar em ${new URL(page.url()).pathname}`);
        await semRolagemLateral(tela);
      }
    });

    await passo('página que não existe', async () => {
      await page.goto(`${base}/pagina-que-nao-existe`);
      await visivel(page.getByRole('heading', { name: 'Essa página não existe' }));
      await semRolagemLateral('404');
      await page.locator('#conteudo').getByRole('link', { name: 'Ir para o feed' }).click();
      await page.waitForURL('**/feed');
    });

    await passo('sair (fim)', async () => {
      await sair(page);
      await page.goto(`${base}/carteira`); // sem sessão, a tela fechada manda para o login
      await page.waitForURL('**/entrar');
    });

    await passo('excluir a conta', async () => {
      await page.getByLabel('E-mail').fill(conta.email);
      await page.getByLabel('Senha', { exact: true }).fill(conta.senha);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL((u) => u.pathname !== '/entrar'); // volta para a Carteira, a tela que pediu o login
      await page.goto(`${base}/conta`);
      await page.getByRole('button', { name: 'Excluir minha conta' }).click();
      const dialogo = page.getByRole('dialog');
      await dialogo.getByLabel('Confirme com sua senha').fill(conta.senha);
      await dialogo.getByRole('button', { name: 'Excluir minha conta' }).click();
      await page.waitForURL('**/entrar?conta=excluida');
      await visivel(page.getByText('Sua conta foi excluída'));
      contaExcluida = true;
    });

    await passo('sem erro no console nem resposta inesperada', async () => {
      if (erros.length) throw new Error(`${erros.length} erro(s): ${[...new Set(erros)].join(' | ').replace(/\s+/g, ' ').slice(0, 600)}`);
    });
  } finally {
    // Um passo falhou no meio: exclui a conta pela API, para o teste não deixar conta nem post no site.
    if (contaCriada && !contaExcluida && page) {
      const pedidos = page.context().request;
      const entrou = await pedidos.post(`${base}/api/auth/entrar`, { data: { email: conta.email, senha: conta.senha }, timeout: TIMEOUT }).catch(() => null);
      const saiu = entrou?.ok() && (await pedidos.delete(`${base}/api/conta`, { data: { senha: conta.senha }, timeout: TIMEOUT }).catch(() => null));
      contaExcluida = !!saiu && saiu.status() === 204;
    }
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
if (contaCriada) console.log(`Conta de teste @${conta.usuario}: ${contaExcluida ? 'criada e excluída' : 'ficou no banco; veja docs/operacao.md, "Limpar as contas de teste"'}.`);
process.exit(falhou ? 1 : 0);

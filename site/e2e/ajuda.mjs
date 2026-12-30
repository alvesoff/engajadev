// Passos que os testes repetem: criar conta, entrar, sair. Tudo pela tela, como uma pessoa faria.
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { SENHA_EXEMPLO, subir } from './ambiente.mjs';

/** Sobe um ambiente só para o arquivo de teste (antes do primeiro teste) e derruba no fim. Use amb.* só dentro dos testes. */
export function ambienteDoArquivo(opcoes) {
  const amb = {};
  before(async () => {
    Object.assign(amb, await subir(opcoes));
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
/** Entrar com a senha errada: a frase aparece no campo da senha, e o foco volta a ele apontando para a frase, que é como o leitor de tela a diz. */
export async function senhaRecusada(page) {
  await visivel(page.getByText('E-mail ou senha incorretos.', { exact: true }));
  const campo = page.getByLabel('Senha', { exact: true });
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-invalid') === 'true');
  const dito = await campo.evaluate((c) => ({
    foco: document.activeElement === c,
    invalido: c.getAttribute('aria-invalid'),
    frase: (c.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' '),
  }));
  assert.deepEqual(dito, { foco: true, invalido: 'true', frase: 'E-mail ou senha incorretos.' });
}
/** O post no Feed. O título pode estar na capa ou embaixo dela; o nome do artigo sempre o diz. */
export const titulo = (page, texto) => page.getByRole('article', { name: texto });
/** Espera o saldo da conta chegar a `quanto`, no servidor (o cabeçalho não mostra mais o saldo). Sem `quanto`, basta o servidor responder um número. */
export async function esperarSaldo(page, quanto) {
  let ultimo;
  for (let i = 0; i < 25; i += 1) {
    const r = await page.request.get(new URL('/api/carteira', page.url()).href);
    ultimo = r.ok() ? (await r.json()).saldo : `erro ${r.status()}`;
    if (quanto === undefined ? typeof ultimo === 'number' : ultimo === quanto) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`saldo esperado ${quanto}, no servidor ${ultimo}`);
}

/** O JSON que a página baixou. Lido pelo próprio navegador: o da bateria fica em outro processo, e o caminho do arquivo é só dele. */
export async function lerBaixado(baixado) {
  const partes = await (await baixado.createReadStream()).toArray();
  return JSON.parse(Buffer.concat(partes).toString('utf8'));
}

let contador = 0;
/** Dados únicos de uma pessoa nova (o banco é compartilhado entre os testes do arquivo). */
export function pessoaNova(prefixo = 'teste') {
  contador += 1;
  const sufixo = `${Date.now().toString(36).slice(-4)}${contador}`;
  return { nome: `Pessoa ${prefixo} ${sufixo}`, usuario: `${prefixo}_${sufixo}`.slice(0, 20), email: `${prefixo}.${sufixo}@teste.com`, senha: 'senha-teste-123' };
}

/** A casca de abertura (aria-busy, menus inertes) já deu lugar à tela de verdade. */
const telaPronta = (page) => page.locator('#conteudo:not([aria-busy])').waitFor();

/**
 * As caixas (x, y, width, height) de vários elementos, lidas no mesmo instante e só com a tela parada: a casca de abertura e o
 * lugar da tela que carrega já saíram, as fontes chegaram e nada mudou de lugar em três quadros seguidos. Com uma leitura de
 * cada vez, num PC ocupado, o cabeçalho podia ser o da casca e o título o da tela que entrou depois.
 */
export const caixas = (page, ...seletores) =>
  page.evaluate(async (lista) => {
    const ler = () => {
      if (document.fonts.status !== 'loaded' || document.querySelector('#conteudo[aria-busy], .tela-carregando')) return null;
      const lidas = lista.map((s) => {
        const e = document.querySelector(s);
        if (!e?.checkVisibility({ visibilityProperty: true })) return null;
        const { x, y, width, height } = e.getBoundingClientRect();
        return width && height ? { x, y, width, height } : null;
      });
      return lidas.every(Boolean) ? lidas : null;
    };
    let iguais = 0;
    let anterior = null;
    for (const fim = performance.now() + 15_000; performance.now() < fim; await new Promise(requestAnimationFrame)) {
      const lidas = ler();
      iguais = lidas && JSON.stringify(lidas) === JSON.stringify(anterior) ? iguais + 1 : 0;
      anterior = lidas;
      if (iguais === 2) return lidas;
    }
    throw new Error(`a tela não ficou parada com ${lista.join(' e ')} em 15 s`);
  }, seletores);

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
  await page.getByLabel('Seu @usuário', { exact: true }).fill(p.usuario);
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

/** De qualquer tela logada, abre o próprio Perfil pela barra de baixo e toca num item do menu da conta (Minha conta, Admin, Sair...). */
export async function irPeloMenuDaConta(page, item) {
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Perfil', exact: true }).click();
  await page.waitForURL('**/u/*');
  await page.getByRole('button', { name: 'Menu da conta', exact: true }).click();
  await page.getByRole('dialog', { name: 'Menu da conta' }).getByRole('link', { name: item, exact: true }).click();
}

/** Sai da conta como uma pessoa faria, pelo menu do próprio Perfil. Termina no login. */
export async function sair(page) {
  await irPeloMenuDaConta(page, 'Sair');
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

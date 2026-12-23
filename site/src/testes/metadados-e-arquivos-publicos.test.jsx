// Marca na aba e nos buscadores: favicon, ícones, manifest, robots, sitemap e metadados por rota.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { PAGINAS_PUBLICAS, aplicarMetadados, indexavel } from '../metadados.js';
import { ENDERECO_PADRAO, MARCADOR, enderecoPublico } from '../../endereco-do-site.js';

const raiz = path.resolve(__dirname, '../..');
const ler = (...p) => fs.readFileSync(path.join(raiz, ...p), 'utf8');
const existe = (...p) => fs.existsSync(path.join(raiz, ...p));
const html = ler('index.html');
const vercel = JSON.parse(ler('vercel.json'));

afterEach(cleanup);

async function abrir(rota) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  await screen.findAllByRole('heading', {}, { timeout: 3000 });
}
const conteudo = (seletor) => document.head.querySelector(seletor)?.getAttribute('content');

describe('index.html', () => {
  it('traz título, descrição, theme-color e Open Graph do site', () => {
    for (const trecho of ['<title>EngajaDev</title>', 'name="description"', 'name="theme-color" content="#123c7a"', 'property="og:title"', 'property="og:description"', 'property="og:image"', 'property="og:type"', 'name="twitter:card"']) {
      expect(html).toContain(trecho);
    }
  });

  it('o favicon e os ícones apontam para arquivos que existem', () => {
    for (const href of [...html.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)" href="\/([^"]+)"/g)].map((m) => m[1])) {
      expect(existe('public', href), href).toBe(true);
    }
    expect(html).toContain('/favicon.ico');
  });

  it('a imagem do Open Graph é um arquivo do site, com endereço completo', () => {
    const url = html.match(/property="og:image" content="([^"]+)"/)[1];
    expect(url.startsWith(`${MARCADOR}/`)).toBe(true);
    expect(existe('public', url.slice(MARCADOR.length + 1))).toBe(true);
  });

  it('não ganha script embutido novo (o site não afrouxa a política de conteúdo)', () => {
    expect(html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || []).toHaveLength(0);
    expect(JSON.stringify(vercel)).not.toMatch(/unsafe-inline|unsafe-eval/);
  });
});

describe('manifest, robots, sitemap e favicon.ico', () => {
  it('o manifest tem nome, início, cores e ícones que existem', () => {
    const m = JSON.parse(ler('public', 'manifest.webmanifest'));
    expect(m.name).toBe('EngajaDev');
    expect(m.start_url).toBe('/feed');
    expect(m.theme_color).toBe('#123c7a');
    for (const i of m.icons) expect(existe('public', i.src.slice(1)), i.src).toBe(true);
    expect(m.icons.some((i) => i.sizes === '192x192')).toBe(true);
    expect(m.icons.some((i) => i.sizes === '512x512')).toBe(true);
  });

  it('o robots libera o site, bloqueia /api e aponta o sitemap', () => {
    const r = ler('public', 'robots.txt');
    expect(r).toMatch(/User-agent: \*/);
    expect(r).toMatch(/Disallow: \/api\//);
    expect(r).toContain(`Sitemap: ${MARCADOR}/sitemap.xml`);
  });

  it('o sitemap lista só o início, os Termos e a Privacidade', () => {
    const urls = [...ler('public', 'sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(MARCADOR, ''));
    expect(urls).toEqual(['/', '/termos', '/privacidade']);
    for (const u of urls) expect(u === '/' || PAGINAS_PUBLICAS.includes(u), u).toBe(true);
  });

  it('o favicon.ico é um ICO válido', () => {
    const b = fs.readFileSync(path.join(raiz, 'public', 'favicon.ico'));
    expect([b.readUInt16LE(0), b.readUInt16LE(2), b.readUInt16LE(4)]).toEqual([0, 1, 1]);
    expect(b.subarray(b.readUInt32LE(18), b.readUInt32LE(18) + 4).toString('latin1')).toBe('\x89PNG');
  });
});

describe('metadados por rota', () => {
  it('Página pública: título e descrição próprios, na raiz, com indexação liberada', async () => {
    await abrir('/');
    expect(document.title).toBe('Divulgue seus posts de tecnologia · EngajaDev');
    expect(conteudo('meta[name="description"]')).toMatch(/comunidade AceleraDev divulga posts/);
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toMatch(/[^/]\/$/);
    expect(conteudo('meta[name="robots"]')).toBe('index,follow');
  });

  it('Termos: título, descrição própria, endereço e indexação liberada', async () => {
    await abrir('/termos');
    expect(document.title).toBe('Termos de uso · EngajaDev');
    expect(conteudo('meta[name="description"]')).toMatch(/Termos de uso/);
    expect(conteudo('meta[property="og:title"]')).toBe('Termos de uso · EngajaDev');
    expect(conteudo('meta[property="og:url"]')).toMatch(/\/termos$/);
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toMatch(/\/termos$/);
    expect(conteudo('meta[name="robots"]')).toBe('index,follow');
  });

  it('Feed (tela com conta): descrição própria e fora dos buscadores', async () => {
    await abrir('/feed');
    expect(document.title).toBe('Feed · EngajaDev');
    expect(conteudo('meta[name="description"]')).toMatch(/posts de tecnologia da comunidade/);
    expect(conteudo('meta[name="robots"]')).toBe('noindex,nofollow');
  });

  it('página que não existe sai dos buscadores e usa a descrição do site', async () => {
    await abrir('/nada-aqui');
    expect(document.title).toBe('Página não encontrada · EngajaDev');
    expect(conteudo('meta[name="robots"]')).toBe('noindex,nofollow');
    expect(conteudo('meta[name="description"]')).toMatch(/^EngajaDev: divulgue/);
  });

  it('só as páginas públicas são indexáveis', () => {
    expect(['/', '/entrar', '/cadastro', '/termos', '/privacidade'].every(indexavel)).toBe(true);
    expect(['/feed', '/conta', '/admin/regras', '/p/1'].some(indexavel)).toBe(false);
  });
});

describe('o domínio do site vem de variável de ambiente, com um endereço padrão', () => {
  // Sem nada herdado de quem roda o teste (na Vercel essas variáveis existem).
  const LIMPO = { VITE_SITE_URL: '', VITE_CONTATO_EMAIL: '', VERCEL: '', VERCEL_PROJECT_PRODUCTION_URL: '' };
  const rodarBuild = (dir, extra) =>
    spawnSync(process.execPath, [path.join(raiz, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dir, '--emptyOutDir'], { cwd: raiz, env: { ...process.env, ...LIMPO, ...extra }, encoding: 'utf8' });
  const construir = (extra) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engajadev-site-'));
    try {
      const { status, stderr } = rodarBuild(dir, extra);
      if (status !== 0) throw new Error(stderr);
      const js = fs.readdirSync(path.join(dir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dir, 'assets', f), 'utf8')).join('\n');
      return { js, ...Object.fromEntries(['index.html', 'robots.txt', 'sitemap.xml'].map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])) };
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };

  const BUILD = { command: 'build', mode: 'production', porta: 5410 };
  const SERVIDOR = { command: 'serve', mode: 'development', porta: 5410 };

  it('VITE_SITE_URL vale antes do domínio da Vercel, com ou sem barra no fim', () => {
    const env = { VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'projeto.exemplo' };
    expect(enderecoPublico({ ...env, VITE_SITE_URL: ' https://exemplo.com.br/ ' }, BUILD)).toBe('https://exemplo.com.br');
    expect(enderecoPublico({ VITE_SITE_URL: 'https://exemplo.com.br' }, BUILD)).toBe('https://exemplo.com.br');
    expect(enderecoPublico(env, BUILD)).toBe('https://projeto.exemplo');
  });

  it('sem nenhuma variável o build usa o endereço de produção atual, na Vercel ou fora dela e em qualquer modo', () => {
    expect(ENDERECO_PADRAO).toBe('https://engajadev.vercel.app');
    for (const env of [{}, { VITE_SITE_URL: ' ', VERCEL_PROJECT_PRODUCTION_URL: '' }, { VERCEL: '1' }]) {
      for (const mode of ['production', 'staging', 'development', 'test']) {
        expect(enderecoPublico(env, { ...BUILD, mode }), mode).toBe(ENDERECO_PADRAO);
      }
    }
  });

  it('valor da Vercel que não serve conta como ausente: não para o build nem publica localhost', () => {
    for (const ruim of ['localhost', 'localhost:3000', '127.0.0.1', 'https://projeto.exemplo', 'projeto.exemplo/blog', 'servidor']) {
      expect(enderecoPublico({ VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: ruim }, BUILD), ruim).toBe(ENDERECO_PADRAO);
    }
  });

  it('VITE_SITE_URL errada para o build mesmo com o domínio da Vercel certo', () => {
    expect(() => enderecoPublico({ VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'projeto.exemplo', VITE_SITE_URL: 'http://exemplo.com.br' }, BUILD)).toThrow(/Build parado: VITE_SITE_URL/);
  });

  it('VITE_SITE_URL malformada, http, localhost ou IP para o build', () => {
    for (const ruim of ['exemplo.com.br', 'https://', 'https://exemplo.com.br/blog', 'https://exemplo.com.br?a=1', 'https://a@exemplo.com.br']) {
      expect(() => enderecoPublico({ VITE_SITE_URL: ruim }, BUILD), ruim).toThrow(/Build parado: VITE_SITE_URL precisa ser um endereço/);
    }
    for (const mode of ['production', 'staging']) {
      for (const ruim of ['http://exemplo.com.br', 'http://localhost:5410']) {
        expect(() => enderecoPublico({ VITE_SITE_URL: ruim }, { ...BUILD, mode }), ruim).toThrow(/precisa começar com https/);
      }
      for (const ruim of ['https://localhost', 'https://localhost:5410', 'https://site.localhost', 'https://127.0.0.1', 'https://[::1]', 'https://servidor']) {
        expect(() => enderecoPublico({ VITE_SITE_URL: ruim }, { ...BUILD, mode }), ruim).toThrow(/não localhost nem IP/);
      }
    }
  });

  it('o erro da VITE_SITE_URL diz o nome da variável e o formato, sem mostrar o valor', () => {
    for (const ruim of ['re_chave_colada', 'http://chave-colada.example', 'https://chave-colada']) {
      let erro;
      try {
        enderecoPublico({ VITE_SITE_URL: ruim }, BUILD);
      } catch (e) {
        erro = e.message;
      }
      expect(erro, ruim).toMatch(/VITE_SITE_URL.*https:\/\/seu-dominio\.com\.br/);
      expect(erro, ruim).not.toMatch(/chave.colada/);
    }
  });

  it('localhost só no servidor local e no build de desenvolvimento ou teste que o define, nunca na Vercel', () => {
    expect(enderecoPublico({}, SERVIDOR)).toBe('http://localhost:5410');
    expect(enderecoPublico({}, { ...SERVIDOR, mode: 'test' })).toBe('http://localhost:5410');
    for (const mode of ['development', 'test']) {
      const local = { VITE_SITE_URL: 'http://localhost:5410' };
      expect(enderecoPublico(local, { ...BUILD, mode })).toBe('http://localhost:5410');
      expect(() => enderecoPublico({ ...local, VERCEL: '1' }, { ...BUILD, mode })).toThrow(/https/);
    }
  });

  it('com VITE_SITE_URL errada o vite build de verdade sai com erro, mostra o motivo e não gera arquivo', { timeout: 120000 }, () => {
    for (const [extra, motivo] of [
      [{ VITE_SITE_URL: 'exemplo.com.br' }, /Build parado: VITE_SITE_URL precisa ser um endereço/],
      [{ VITE_SITE_URL: 'http://localhost:5410' }, /Build parado: VITE_SITE_URL precisa começar com https/],
      [{ VITE_SITE_URL: 'http://exemplo.com.br' }, /Build parado: VITE_SITE_URL precisa começar com https/],
      [{ VITE_SITE_URL: 'https://localhost' }, /Build parado: VITE_SITE_URL precisa ser um domínio público/],
      [{ VITE_CONTATO_EMAIL: 'contato' }, /VITE_CONTATO_EMAIL precisa ser só um e-mail/],
    ]) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engajadev-site-'));
      try {
        const { status, stdout, stderr } = rodarBuild(dir, extra);
        expect(status, JSON.stringify(extra)).toBe(1);
        expect(stdout + stderr).toMatch(motivo);
        expect(fs.readdirSync(dir)).toEqual([]);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('o build leva o domínio para a imagem de compartilhamento, o sitemap, o robots e o canonical', { timeout: 120000 }, () => {
    for (const [extra, endereco] of [
      [{ VITE_SITE_URL: 'https://exemplo.com.br/', VITE_CONTATO_EMAIL: 'contato@example.com' }, 'https://exemplo.com.br'],
      [{ VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'projeto.exemplo' }, 'https://projeto.exemplo'],
      [{}, ENDERECO_PADRAO],
      [{ VERCEL: '1' }, ENDERECO_PADRAO],
    ]) {
      const saida = construir(extra);
      expect(saida['index.html']).toContain(`property="og:image" content="${endereco}/icone-512.png"`);
      expect(saida['robots.txt']).toContain(`Sitemap: ${endereco}/sitemap.xml`);
      expect([...saida['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([`${endereco}/`, `${endereco}/termos`, `${endereco}/privacidade`]);
      expect(saida.js).toContain(endereco); // o canonical e o og:url são montados pelo app
      expect(saida.js.includes('contato@example.com')).toBe(Boolean(extra.VITE_CONTATO_EMAIL));
      expect(Object.values(saida).join('\n')).not.toMatch(/__SITE_URL__|__CONTATO_EMAIL__/);
      for (const f of ['index.html', 'robots.txt', 'sitemap.xml']) expect(saida[f], f).not.toContain('localhost');
    }
  });

  it('canonical e og:url usam o endereço configurado, não o da aba', () => {
    const doc = document.implementation.createHTMLDocument('');
    aplicarMetadados('Termos de uso', '/termos', doc, 'https://exemplo.com.br');
    expect(doc.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://exemplo.com.br/termos');
    expect(doc.head.querySelector('meta[property="og:url"]').getAttribute('content')).toBe('https://exemplo.com.br/termos');
  });

  it('o domínio publicado só está escrito uma vez, no ENDERECO_PADRAO de site/endereco-do-site.js', () => {
    const repo = path.resolve(raiz, '..');
    const arquivos = execFileSync('git', ['ls-files', 'site', 'backend', 'render.yaml'], { cwd: repo, encoding: 'utf8' })
      .split('\n')
      .filter((f) => /\.(jsx?|mjs|json|html|txt|xml|ya?ml|webmanifest|css|example)$/.test(f) && !/package-lock|\/testes?\/|\/test\//.test(f));
    expect(arquivos).toContain('site/index.html');
    expect(arquivos).toContain('backend/src/emails.js');
    const dominio = /[\w-]+\.(vercel\.app|onrender\.com)|https?:\/\/(www\.)?engajadev\.(com|dev|app|tech|io)/;
    const comDominio = arquivos
      .filter((f) => fs.existsSync(path.join(repo, f)))
      .flatMap((f) => fs.readFileSync(path.join(repo, f), 'utf8').split(/\r?\n/).filter((linha) => dominio.test(linha)).map((linha) => `${f}: ${linha.trim()}`));
    expect(comDominio).toEqual([`site/endereco-do-site.js: export const ENDERECO_PADRAO = '${ENDERECO_PADRAO}';`]);
  });
});

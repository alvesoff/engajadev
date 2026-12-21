// Marca na aba e nos buscadores: favicon, ícones, manifest, robots, sitemap e metadados por rota.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { PAGINAS_PUBLICAS, indexavel } from '../metadados.js';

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
    expect(url).toMatch(/^https:\/\//);
    expect(existe('public', new URL(url).pathname.slice(1))).toBe(true);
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
    expect(r).toMatch(/Sitemap: https:\/\/\S+\/sitemap\.xml/);
  });

  it('o sitemap lista só o início, os Termos e a Privacidade', () => {
    const urls = [...ler('public', 'sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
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
    expect(['/entrar', '/cadastro', '/termos', '/privacidade'].every(indexavel)).toBe(true);
    expect(['/feed', '/conta', '/admin/regras', '/p/1'].some(indexavel)).toBe(false);
  });
});

describe('endereço público do site vem do build', () => {
  const rodar = (extra) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engajadev-site-'));
    execFileSync(process.execPath, [path.resolve(__dirname, '../../node_modules/vite/bin/vite.js'), 'build', '--outDir', dir, '--emptyOutDir'], { cwd: path.resolve(__dirname, '../..'), env: { ...process.env, ...extra }, stdio: 'pipe' });
    return (arq) => fs.readFileSync(path.join(dir, arq), 'utf8');
  };
  it('VITE_SITE_URL troca og:image, sitemap e robots; sem ela fica o endereço padrão', { timeout: 120000 }, () => {
    const lido = rodar({ VITE_SITE_URL: 'https://exemplo.com.br/' });
    expect(lido('index.html')).toContain('content="https://exemplo.com.br/icone-512.png"');
    expect(lido('index.html')).not.toContain('engajadev.vercel.app');
    expect(lido('robots.txt')).toContain('Sitemap: https://exemplo.com.br/sitemap.xml');
    expect(lido('sitemap.xml')).toContain('<loc>https://exemplo.com.br/termos</loc>');
    const padrao = rodar({ VITE_SITE_URL: '' });
    expect(padrao('index.html')).toContain('https://engajadev.vercel.app/icone-512.png');
    expect(padrao('sitemap.xml')).toContain('<loc>https://engajadev.vercel.app/</loc>');
  });
});

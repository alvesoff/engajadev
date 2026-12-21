// Publicação na Vercel: o middleware repassa /api para a API (ENGAJADEV_API_URL) e o vercel.json manda as outras rotas para o index.html.
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import middleware, { config } from '../../middleware.js';

const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8'));
const antes = process.env.ENGAJADEV_API_URL;
afterEach(() => {
  if (antes === undefined) delete process.env.ENGAJADEV_API_URL;
  else process.env.ENGAJADEV_API_URL = antes;
});

describe('Vercel: /api vai para a API', () => {
  it('repassa caminho e query para o endereço da variável, com ou sem barra no fim', () => {
    for (const base of ['https://engajadev-api.onrender.com', 'https://engajadev-api.onrender.com/']) {
      process.env.ENGAJADEV_API_URL = base;
      const r = middleware(new Request('https://engajadev.vercel.app/api/posts?antes=10&rede=devto'));
      expect(r.headers.get('x-middleware-rewrite')).toBe('https://engajadev-api.onrender.com/api/posts?antes=10&rede=devto');
    }
  });

  it('sem a variável, responde 503 com a mensagem em português', async () => {
    delete process.env.ENGAJADEV_API_URL;
    const r = middleware(new Request('https://engajadev.vercel.app/api/auth/eu'));
    expect(r.status).toBe(503);
    expect((await r.json()).erro).toMatch(/ENGAJADEV_API_URL/);
  });

  it('o middleware só pega /api', () => {
    expect(config.matcher).toBe('/api/:path*');
  });
});

describe('Vercel: telas do site', () => {
  const regra = new RegExp(`^${vercel.rewrites[0].source}$`);
  it('toda rota do site cai no index.html; /api não', () => {
    for (const rota of ['/', '/feed', '/feed/p/12', '/u/ana_dev', '/admin/regras']) expect(regra.test(rota)).toBe(true);
    expect(regra.test('/api/posts')).toBe(false);
    expect(vercel.rewrites[0].destination).toBe('/index.html');
  });

  it('o build da Vercel é o do modo api', () => {
    expect(vercel.buildCommand).toBe('npm run build:api');
    expect(vercel.outputDirectory).toBe('dist');
  });
});

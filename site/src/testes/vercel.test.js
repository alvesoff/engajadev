// Publicação na Vercel: o middleware repassa /api para a API (ENGAJADEV_API_URL) e o vercel.json manda as outras rotas para o index.html.
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import middleware, { config, CABECALHO_PROXY } from '../../middleware.js';

const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8'));
const VARIAVEIS = ['ENGAJADEV_API_URL', 'ENGAJADEV_PROXY_SEGREDO'];
const antes = Object.fromEntries(VARIAVEIS.map((v) => [v, process.env[v]]));
const SEGREDO = 's'.repeat(40);
beforeEach(() => {
  process.env.ENGAJADEV_API_URL = 'https://engajadev-api.onrender.com';
  process.env.ENGAJADEV_PROXY_SEGREDO = SEGREDO;
});
afterEach(() => {
  for (const v of VARIAVEIS) {
    if (antes[v] === undefined) delete process.env[v];
    else process.env[v] = antes[v];
  }
});

describe('Vercel: /api vai para a API', () => {
  it('repassa caminho e query para o endereço da variável, com ou sem barra no fim', () => {
    for (const base of ['https://engajadev-api.onrender.com', 'https://engajadev-api.onrender.com/']) {
      process.env.ENGAJADEV_API_URL = base;
      const r = middleware(new Request('https://engajadev.vercel.app/api/posts?antes=10&rede=devto'));
      expect(r.headers.get('x-middleware-rewrite')).toBe('https://engajadev-api.onrender.com/api/posts?antes=10&rede=devto');
    }
  });

  it('trocar o domínio do site não muda o repasse: o destino sai só da variável', () => {
    process.env.ENGAJADEV_API_URL = 'https://api.exemplo';
    for (const site of ['https://exemplo.com.br', 'https://www.exemplo.com.br', 'https://outro.exemplo']) {
      const r = middleware(new Request(`${site}/api/regras`));
      expect(r.headers.get('x-middleware-rewrite'), site).toBe('https://api.exemplo/api/regras');
    }
  });

  it('sem a variável, responde 503 com a mensagem em português', async () => {
    delete process.env.ENGAJADEV_API_URL;
    const r = middleware(new Request('https://engajadev.vercel.app/api/auth/eu'));
    expect(r.status).toBe(503);
    expect((await r.json()).erro).toMatch(/ENGAJADEV_API_URL/);
  });

  it('sem o segredo, responde 503 e não repassa', async () => {
    delete process.env.ENGAJADEV_PROXY_SEGREDO;
    const r = middleware(new Request('https://engajadev.vercel.app/api/auth/eu'));
    expect(r.status).toBe(503);
    expect(r.headers.get('x-middleware-rewrite')).toBeNull();
    expect((await r.json()).erro).toMatch(/ENGAJADEV_PROXY_SEGREDO/);
  });

  it('o pedido repassado leva os cabeçalhos do navegador e o segredo; um segredo inventado é trocado', () => {
    const r = middleware(
      new Request('https://engajadev.vercel.app/api/auth/entrar', {
        method: 'POST',
        headers: { cookie: 'engajadev_sessao=abc', 'content-type': 'application/json', [CABECALHO_PROXY]: 'inventado' },
      }),
    );
    const lista = r.headers.get('x-middleware-override-headers').split(',');
    expect(lista).toContain('cookie');
    expect(lista).toContain('content-type');
    expect(lista.filter((n) => n === CABECALHO_PROXY)).toHaveLength(1);
    expect(r.headers.get('x-middleware-request-cookie')).toBe('engajadev_sessao=abc');
    expect(r.headers.get(`x-middleware-request-${CABECALHO_PROXY}`)).toBe(SEGREDO);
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

describe('Vercel: cabeçalhos de segurança do site', () => {
  const doSite = vercel.headers.find((h) => h.source === '/((?!api/).*)').headers;
  const valor = (chave) => doSite.find((h) => h.key === chave)?.value;
  const csp = Object.fromEntries(
    valor('Content-Security-Policy')
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .map(([nome, ...fontes]) => [nome, fontes]),
  );

  it('manda os cabeçalhos básicos em todas as telas', () => {
    expect(valor('X-Content-Type-Options')).toBe('nosniff');
    expect(valor('X-Frame-Options')).toBe('DENY');
    expect(valor('Referrer-Policy')).toBeTruthy();
    expect(valor('Strict-Transport-Security')).toMatch(/max-age=\d{8,}/);
    expect(valor('Permissions-Policy')).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    expect(valor('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(valor('Permissions-Policy')).not.toContain('interest-cohort'); // o FLoC acabou: o navegador avisa no console
  });

  it('a CSP só aceita o que o site usa: nada de fora, nada de script inline, ninguém põe o site num quadro', () => {
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['script-src']).toEqual(["'self'"]); // sem 'unsafe-inline' e sem 'unsafe-eval'
    expect(csp['style-src']).toEqual(["'self'"]);
    expect(csp['style-src-attr']).toBeUndefined(); // o style={{ }} do React vai pelo CSSOM, que a CSP não bloqueia: não precisa de 'unsafe-inline'
    expect(csp['connect-src']).toEqual(["'self'"]); // /api passa pela Vercel: o navegador só fala com o próprio site
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['form-action']).toEqual(["'self'"]);
    for (const fontes of Object.values(csp)) expect(fontes.join(' ')).not.toMatch(/https?:|\*(?!\S)|unsafe-eval/);
  });

  it('a CSP não vale para /api (a resposta da API traz a dela) e os arquivos de /assets seguem em cache longo', () => {
    expect(new RegExp(`^${vercel.headers.find((h) => h.headers.some((x) => x.key === 'Content-Security-Policy')).source}$`).test('/api/posts')).toBe(false);
    expect(vercel.headers.find((h) => h.source === '/assets/(.*)').headers[0].value).toMatch(/immutable/);
  });

  it('o HTML não tem script nem estilo inline (a CSP bloquearia): index.html e o script que o build injeta', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/<style\b|\son[a-z]+=|style=/);
    const vite = fs.readFileSync(path.resolve(__dirname, '../../vite.config.js'), 'utf8');
    expect(vite).toMatch(/emitFile/);
    expect(vite).not.toMatch(/`<script>/);
  });
});

describe('guia de deploy', () => {
  const guia = fs.readFileSync(path.resolve(__dirname, '../../../docs/deploy.md'), 'utf8');
  it('explica os cabeçalhos, o limite de tentativas e o backup com a restauração', () => {
    for (const trecho of ['## Cabeçalhos de segurança do site', 'Content-Security-Policy', 'Strict-Transport-Security', '## Limite de tentativas', '## Backup do banco', 'scripts/backup-banco.sh', 'scripts/restaurar-banco.sh', 'CONFIRMO_APAGAR=sim']) {
      expect(guia).toContain(trecho);
    }
  });
  it('o guia não traz endereço de banco com senha', () => {
    expect(guia).not.toMatch(/postgres(ql)?:\/\/[^<\s'"]+:[^<\s'"@]+@/);
  });
});

describe('Vercel: rotas privadas não saem indexáveis', () => {
  const regra = vercel.headers.find((h) => h.headers.some((x) => x.key === 'X-Robots-Tag'));
  const casa = (rota) => new RegExp(`^${regra.source}$`).test(rota);
  it('manda noindex nas telas que exigem conta, antes de qualquer JS', () => {
    expect(regra.headers.find((x) => x.key === 'X-Robots-Tag').value).toBe('noindex, nofollow');
    for (const rota of ['/feed', '/feed/p/12', '/p/3', '/postar', '/u/ana_dev', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/padrao', '/admin/regras', '/confirmar-email', '/esqueci-senha', '/redefinir-senha', '/qualquer-coisa']) expect(casa(rota), rota).toBe(true);
  });
  it('não pega as páginas públicas, /api, os arquivos de /assets, as fontes e os arquivos da raiz', () => {
    for (const rota of ['/', '/entrar', '/cadastro', '/termos', '/privacidade', '/api/posts', '/assets/index-abc.js', '/fonts/Barlow-400.woff2', '/robots.txt', '/sitemap.xml', '/icone-512.png']) expect(casa(rota), rota).toBe(false);
  });
  it('não afrouxa a política de conteúdo e não é a regra que a auditoria de acessibilidade usa', () => {
    expect(regra.source.startsWith('/((?!api/)')).toBe(false);
    expect(regra.headers.map((x) => x.key)).toEqual(['X-Robots-Tag']);
  });
});

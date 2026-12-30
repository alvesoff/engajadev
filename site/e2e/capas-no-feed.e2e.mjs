// As capas dos posts no Feed, com a API de verdade: quem está conectado vê a imagem; o mesmo endereço, sem conta, não abre.
// Uso: npm run e2e
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOTOS } from '../../backend/test/fotos-de-teste.js';
import { abrirAba, ambienteDoArquivo, entrar, sair, titulo, visivel } from './ajuda.mjs';

const POST = 'SQLite nativo no Node 22: vale a pena?';
const CAPA = `/api/previa/imagens/${'c'.repeat(22)}.jpg`;
// Nos testes o servidor não busca a prévia na internet: a capa entra direto no banco, com a largura que o Feed aceita.
const amb = ambienteDoArquivo({
  arrumarBanco: async (db) => {
    const { id } = await db.get('SELECT id FROM posts WHERE titulo = ?', [POST]);
    await db.run('INSERT INTO previas (post_id, titulo, buscada_em) VALUES (?, ?, ?)', [id, POST, Date.now()]);
    await db.run('INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES (?, ?, ?, 1280, 720)', [CAPA.split('/').pop(), id, Buffer.from(FOTOS[320], 'base64')]);
  },
});

for (const [nome, tela] of Object.entries({
  'computador, 1440': { viewport: { width: 1440, height: 900 } },
  'celular, 390': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
})) {
  test(`${nome}: o Feed mostra a capa a quem entrou, e depois de sair o endereço dela responde 401`, async (t) => {
    const page = await abrirAba(amb, t, tela);
    const respostas = [];
    page.on('response', (r) => r.url().includes('/api/previa/imagens/') && respostas.push(r.status()));
    assert.equal((await page.request.get(amb.site + CAPA)).status(), 401, 'antes de entrar');
    await entrar(page, amb.site, 'brunolima@exemplo.com');
    await page.goto(`${amb.site}/feed`);
    const imagem = titulo(page, POST).locator('img.capa__imagem');
    await imagem.scrollIntoViewIfNeeded();
    await visivel(imagem);
    assert.equal(new URL(await imagem.getAttribute('src'), amb.site).pathname, CAPA);
    await page.waitForFunction((img) => img.complete && img.naturalWidth === 320, await imagem.elementHandle());
    assert.deepEqual([...new Set(respostas)], [200]);
    await sair(page);
    assert.equal((await page.request.get(amb.site + CAPA)).status(), 401, 'depois de sair');
  });
}

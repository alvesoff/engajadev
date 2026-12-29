// Quanto das capas e das fotos sai da API quando a Vercel fica no meio. A Render cobra por essa saída: a capa pode ficar
// guardada no caminho e sair uma vez só; a foto não, porque precisa sumir na hora em que a pessoa a remove.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';

const CAPA = Buffer.from(FOTOS[320], 'base64');
const devto = async (endereco) =>
  String(endereco).includes('/api/articles/')
    ? Response.json({ title: 'Artigo', description: 'Resumo', cover_image: 'https://media2.dev.to/dynamic/image/width=1000/https%3A%2F%2Fa.com%2Fx.png' })
    : new Response(CAPA, { headers: { 'content-type': 'image/jpeg' } });

/**
 * O cache da Vercel, pelas regras publicadas (vercel.com/docs/caching/cdn-cache, "Cacheable response criteria"): guarda pelo
 * tempo do s-maxage o que não é private, no-cache nem no-store e não traz cookie. `saiu` conta as respostas e os bytes da API.
 */
function vercel(base) {
  const guardadas = new Map();
  const saiu = { vezes: 0, bytes: 0 };
  return {
    saiu,
    async ver(caminho, { cookie = '', agora = 0 } = {}) {
      const g = guardadas.get(caminho);
      if (g && agora < g.ate) return { status: g.status, dados: g.dados };
      const r = await fetch(base + caminho, { headers: { cookie } });
      const dados = Buffer.from(await r.arrayBuffer());
      saiu.vezes += 1;
      saiu.bytes += dados.length;
      const regra = r.headers.get('cache-control') ?? '';
      const segundos = Number(/s-maxage=(\d+)/.exec(regra)?.[1] ?? 0);
      if (segundos && !/private|no-cache|no-store/.test(regra) && !r.headers.get('set-cookie') && [200, 404].includes(r.status)) {
        guardadas.set(caminho, { status: r.status, dados, ate: agora + segundos * 1000 });
      }
      return { status: r.status, dados };
    },
  };
}

async function com(fn) {
  const amb = await criarAmbiente({ previa: { buscar: devto } });
  try {
    await fn(amb, vercel(amb.base));
  } finally {
    await amb.fechar();
  }
}

test('capa: vinte pessoas veem, conectadas ou não, e ela sai da API uma vez a cada meia hora', () =>
  com(async (amb, cdn) => {
    const ana = await amb.pessoa('ana');
    const id = await amb.postar(ana);
    let capa;
    for (let i = 0; i < 200 && !capa; i += 1) {
      capa = (await ana.get(`/api/posts/${id}`)).body.post.previa?.imagem;
      if (!capa) await new Promise((ok) => setTimeout(ok, 20));
    }
    assert.ok(capa, 'a capa não chegou');
    for (let i = 0; i < 20; i += 1) {
      const r = await cdn.ver(capa, { cookie: i % 2 ? ana.cookie : '' });
      assert.equal(r.status, 200);
      assert.ok(r.dados.equals(CAPA));
    }
    assert.deepEqual(cdn.saiu, { vezes: 1, bytes: CAPA.length });

    // Os tempos somam: o navegador pode receber a cópia da Vercel no último instante dela. Juntos, dão no máximo uma hora.
    const regra = (await fetch(amb.base + capa)).headers.get('cache-control');
    assert.equal(regra, 'public, max-age=1800, s-maxage=1800, immutable');
    const [noNavegador, noCaminho] = [/ max-age=(\d+)/, /s-maxage=(\d+)/].map((r) => Number(r.exec(regra)[1]));
    assert.ok(noNavegador + noCaminho <= 3600, `${noNavegador} + ${noCaminho}`);

    // O post sai do ar: quem pede direto à API já não acha, e o que ficou guardado no caminho acaba em meia hora.
    await ana.del(`/api/posts/${id}`);
    assert.equal((await fetch(amb.base + capa)).status, 404);
    assert.equal((await cdn.ver(capa, { agora: 1_800_000 - 1 })).status, 200);
    assert.equal((await cdn.ver(capa, { agora: 1_800_000 })).status, 404);
  }));

test('capa que não existe: o 404 não fica guardado', () =>
  com(async (amb, cdn) => {
    const nada = `/api/previa/imagens/${'a'.repeat(22)}.jpg`;
    for (let i = 0; i < 2; i += 1) assert.equal((await cdn.ver(nada)).status, 404);
    assert.equal(cdn.saiu.vezes, 2);
  }));

test('foto de perfil: não fica guardada no caminho, e some para todo mundo na hora em que a pessoa a remove', () =>
  com(async (amb, cdn) => {
    const ana = await amb.pessoa('ana');
    const { foto, fotoGrande } = (await ana.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] })).body;
    for (const endereco of [foto, fotoGrande]) assert.equal((await cdn.ver(endereco)).status, 200);
    await ana.del('/api/conta/foto');
    for (const endereco of [foto, fotoGrande]) assert.equal((await cdn.ver(endereco)).status, 404);
  }));

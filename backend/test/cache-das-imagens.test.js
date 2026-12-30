// O que a Vercel, que fica no meio, pode guardar das capas e das fotos: nada. A capa pede sessão, e uma cópia no caminho
// sairia sem ela; a foto precisa sumir na hora em que a pessoa a remove.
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

/** Um post da Ana já com a capa: { ana, id, capa }. */
async function comCapa(amb) {
  const ana = await amb.pessoa('ana');
  const id = await amb.postar(ana);
  for (let i = 0; i < 200; i += 1) {
    const capa = (await ana.get(`/api/posts/${id}`)).body.post.previa?.imagem;
    if (capa) return { ana, id, capa };
    await new Promise((ok) => setTimeout(ok, 20));
  }
  throw new Error('a capa não chegou');
}
const NAO_EXISTE = `/api/previa/imagens/${'a'.repeat(22)}.jpg`;

test('capa: abre para quem está conectado, fica só no navegador e, com o post fora do ar, some na hora', () =>
  com(async (amb, cdn) => {
    const { ana, id, capa } = await comCapa(amb);
    const bia = await amb.pessoa('bia');
    for (const { cookie } of [ana, bia, ana]) {
      const r = await cdn.ver(capa, { cookie });
      assert.equal(r.status, 200);
      assert.ok(r.dados.equals(CAPA));
    }
    assert.equal(cdn.saiu.vezes, 3, 'cada pedido chega à API, que confere a sessão');
    const r = await fetch(amb.base + capa, { headers: { cookie: ana.cookie } });
    assert.equal(r.headers.get('cache-control'), 'private, max-age=1800, immutable');

    // Passada a meia hora, o navegador pergunta de novo e não baixa a imagem outra vez; sem sessão, nem isso ele fica sabendo.
    // (O fetch do Node põe no-cache quando há if-none-match, e aí o Express manda tudo: daí o cache-control escrito aqui.)
    const denovo = { 'if-none-match': r.headers.get('etag'), 'cache-control': 'max-age=0' };
    assert.equal((await fetch(amb.base + capa, { headers: { ...denovo, cookie: ana.cookie } })).status, 304);
    assert.equal((await fetch(amb.base + capa, { headers: denovo })).status, 401);

    await ana.del(`/api/posts/${id}`);
    for (const cookie of [ana.cookie, bia.cookie]) assert.equal((await cdn.ver(capa, { cookie })).status, 404);
  }));

test('capa sem sessão válida: o mesmo 401 para a que existe e a que não existe, e ele nunca fica guardado', () =>
  com(async (amb, cdn) => {
    const { ana, capa } = await comCapa(amb);
    const [saiu, excluida, vencida] = [await amb.pessoa('saiu'), await amb.pessoa('excluida'), await amb.pessoa('vencida')];
    const cookies = { 'sem conta': '', 'cookie inventado': `engajadev_sessao=${'x'.repeat(43)}`, 'saiu da conta': saiu.cookie, 'conta excluída': excluida.cookie, 'sessão vencida': vencida.cookie };
    for (const quem of [saiu, excluida, vencida]) assert.equal((await cdn.ver(capa, { cookie: quem.cookie })).status, 200);
    await saiu.post('/api/auth/sair', {});
    // Só a marca, com a sessão ainda no banco: é a conferência da conta que precisa recusar.
    await amb.db.run("UPDATE usuarios SET excluido_em = 1 WHERE usuario = 'excluida'");
    await amb.db.run("UPDATE sessoes SET expira_em = ? WHERE usuario_id = (SELECT id FROM usuarios WHERE usuario = 'vencida')", [amb.relogio.agora]);

    const resposta = async (caminho, cookie) => {
      const r = await fetch(amb.base + caminho, { headers: { cookie } });
      const cabecalhos = Object.fromEntries([...r.headers].filter(([k]) => !['date', 'x-request-id'].includes(k)));
      return { status: r.status, cabecalhos, corpo: await r.text() };
    };
    const esperada = await resposta(NAO_EXISTE, '');
    assert.equal(esperada.status, 401);
    assert.equal(esperada.cabecalhos['cache-control'], 'no-store');
    assert.match(esperada.corpo, /Entre para continuar/);
    for (const [caso, cookie] of Object.entries(cookies)) {
      for (const caminho of [capa, NAO_EXISTE, '/api/previa/imagens/x.jpg']) assert.deepEqual(await resposta(caminho, cookie), esperada, `${caso}: ${caminho}`);
      const antes = cdn.saiu.vezes;
      for (let i = 0; i < 2; i += 1) assert.equal((await cdn.ver(capa, { cookie })).status, 401, caso);
      assert.equal(cdn.saiu.vezes, antes + 2, `${caso}: não ficou guardado`);
    }
    assert.equal((await cdn.ver(capa, { cookie: ana.cookie })).status, 200, 'o 401 de quem não entrou não atrapalha quem entrou');
    assert.equal((await cdn.ver(capa)).status, 401, 'nem a capa de quem entrou sobra para quem não entrou');
  }));

test('capa: a sessão e a imagem saem numa ida só ao banco, e quem não tem cookie não chega a ele', () =>
  com(async (amb) => {
    const { ana, capa } = await comCapa(amb);
    const { get } = amb.db;
    let idas = 0;
    amb.db.get = (...a) => {
      idas += 1;
      return get.apply(amb.db, a);
    };
    const contar = async (caminho, cookie) => {
      idas = 0;
      const { status } = await fetch(amb.base + caminho, { headers: { cookie } });
      return [status, idas];
    };
    assert.deepEqual(await contar(capa, ana.cookie), [200, 1]);
    assert.deepEqual(await contar(NAO_EXISTE, ana.cookie), [404, 1]);
    assert.deepEqual(await contar(capa, ''), [401, 0]);
  }));

test('foto de perfil: não fica guardada no caminho, e some para todo mundo na hora em que a pessoa a remove', () =>
  com(async (amb, cdn) => {
    const ana = await amb.pessoa('ana');
    const { foto, fotoGrande } = (await ana.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] })).body;
    for (const endereco of [foto, fotoGrande]) assert.equal((await cdn.ver(endereco, ana)).status, 200);
    for (const endereco of [foto, fotoGrande]) assert.equal((await cdn.ver(endereco)).status, 401, 'sem conta, nem a que alguém acabou de ver');
    await ana.del('/api/conta/foto');
    for (const endereco of [foto, fotoGrande]) assert.equal((await cdn.ver(endereco, ana)).status, 404);
  }));

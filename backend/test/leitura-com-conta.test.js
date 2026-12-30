// Posts, perfis, placar e imagens são só para quem tem conta. A API nasce fechada: aqui todas as rotas dela são percorridas sem
// sessão, e só as de ABERTAS podem responder. Rota nova fora da lista e sem pedir sessão faz o primeiro teste falhar.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { criarAmbiente } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';

const ABERTAS = [
  'GET /api/regras',
  'GET /api/saude',
  'GET /api/termos',
  'POST /api/auth/cadastro',
  'POST /api/auth/confirmar-email',
  'POST /api/auth/entrar',
  'POST /api/auth/esqueci-senha',
  'POST /api/auth/redefinir-senha',
  'POST /api/auth/sair',
];
const RECUSA = { erro: 'Você não está conectado. Entre para continuar.' };

let amb;
let rotas; // 'GET /api/posts/:id'
let ana;
let post;
let foto;
const CAPA = `/api/previa/imagens/${'c'.repeat(22)}.jpg`;

before(async () => {
  // O Express não guarda o começo do endereço de cada grupo de rotas: ele é anotado aqui, enquanto a API é montada.
  const { use } = express.application;
  const grupos = [];
  express.application.use = function (...args) {
    if (typeof args[0] === 'string') for (const r of args.slice(1)) if (r.stack) grupos.push([args[0], r]);
    return use.apply(this, args);
  };
  try {
    amb = await criarAmbiente({ previaNoAr: true, seguirNoAr: true, limitesApi: { leiturasPorMin: 10_000, escritasPorMin: 10_000 } });
  } finally {
    express.application.use = use;
  }
  const de = (comeco, pilha) => pilha.filter((c) => c.route).flatMap((c) => Object.keys(c.route.methods).map((m) => `${m.toUpperCase()} ${comeco}${c.route.path}`.replace(/\/$/, '')));
  rotas = [...de('', amb.app.router.stack), ...grupos.flatMap(([comeco, r]) => de(comeco, r.stack))];

  ana = await amb.pessoa('ana');
  post = await amb.postar(ana);
  ({ foto } = (await ana.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] })).body);
  await amb.db.run('INSERT INTO previas (post_id, buscada_em) VALUES (?, 1) ON CONFLICT DO NOTHING', [post]);
  await amb.db.run('INSERT INTO previa_imagens (nome, post_id, dados, largura, altura) VALUES (?, ?, ?, 1280, 720)', [CAPA.split('/').pop(), post, Buffer.from(FOTOS[320], 'base64')]);
});
after(() => amb.fechar());

const pedir = async (metodo, caminho, cookie = '') => {
  const r = await fetch(amb.base + caminho, { method: metodo, headers: { cookie } });
  return { status: r.status, cache: r.headers.get('cache-control'), corpo: await r.text() };
};
const recusado = (r, caso) => {
  assert.deepEqual({ status: r.status, cache: r.cache }, { status: 401, cache: 'no-store' }, caso);
  assert.deepEqual(JSON.parse(r.corpo), RECUSA, caso);
};
const comValor = (rota) => rota.replace(/:(\w+)/g, (_, nome) => (nome === 'usuario' ? 'ana' : nome === 'id' || nome === 'postId' ? post : '1'));

test('sem conta, só as rotas da lista curta respondem; todas as outras dão o mesmo 401', async () => {
  for (const conhecida of [...ABERTAS, 'GET /api/posts', 'GET /api/fotos/:arquivo', 'GET /api/previa/imagens/:nome', 'GET /api/usuarios/:usuario/seguidores', 'PUT /api/admin/regras']) {
    assert.ok(rotas.includes(conhecida), `${conhecida} não foi encontrada\n${rotas.join('\n')}`);
  }
  const abertas = [];
  for (const rota of rotas) {
    const [metodo, caminho] = comValor(rota).split(' ');
    const r = await pedir(metodo, caminho);
    if (r.status === 401 && r.corpo === JSON.stringify(RECUSA)) recusado(r, rota);
    else abertas.push(rota);
  }
  assert.deepEqual(abertas.sort(), ABERTAS);
});

test('endereço que não existe, barra no fim, maiúsculas e HEAD não abrem nada', async () => {
  for (const caminho of ['/api/nada', '/api/posts/', '/api/POSTS', '/api//posts', '/api/regras/../posts', '/api/rankings?periodo=semana&tipo=engajador', `/api/fotos/${'0'.repeat(32)}.png`]) recusado(await pedir('GET', caminho), caminho);
  assert.equal((await pedir('HEAD', '/api/posts')).status, 401);
  assert.equal((await pedir('HEAD', '/api/regras')).status, 200);
});

test('cookie inventado, sessão vencida, quem saiu e conta excluída: 401 em tudo que se lê, inclusive nas imagens', async () => {
  const [vencida, saiu, excluida] = [await amb.pessoa('vencida'), await amb.pessoa('saiu'), await amb.pessoa('excluida')];
  for (const quem of [vencida, saiu, excluida]) assert.equal((await quem.get('/api/posts')).status, 200);
  const cookies = { inventado: `engajadev_sessao=${'x'.repeat(43)}`, vencida: vencida.cookie, saiu: saiu.cookie, excluida: excluida.cookie };
  await saiu.post('/api/auth/sair');
  await amb.db.run("UPDATE usuarios SET excluido_em = 1 WHERE usuario = 'excluida'"); // a sessão fica: quem recusa é a conta
  await amb.db.run("UPDATE sessoes SET expira_em = ? WHERE usuario_id = (SELECT id FROM usuarios WHERE usuario = 'vencida')", [amb.relogio.agora]);
  const leituras = rotas.filter((r) => r.startsWith('GET ') && !ABERTAS.includes(r)).map((r) => comValor(r).split(' ')[1]);
  for (const [caso, cookie] of Object.entries(cookies)) {
    for (const caminho of [...leituras, foto, foto.replace('.jpg', '-grande.jpg'), CAPA]) recusado(await pedir('GET', caminho, cookie), `${caso}: ${caminho}`);
  }
});

test('o 401 não diz se o post, a pessoa ou a imagem existe', async () => {
  const pares = [
    [`/api/posts/${post}`, '/api/posts/999999'],
    [`/api/posts/${post}/comentarios`, '/api/posts/999999/comentarios'],
    ['/api/usuarios/ana', '/api/usuarios/ninguem'],
    ['/api/usuarios/ana/seguidores', '/api/usuarios/ninguem/seguidores'],
    [foto, `/api/fotos/${'0'.repeat(32)}.jpg`],
    [CAPA, `/api/previa/imagens/${'z'.repeat(22)}.jpg`],
  ];
  for (const [existe, nao] of pares) {
    assert.deepEqual(await pedir('GET', existe), await pedir('GET', nao), existe);
    assert.deepEqual([(await pedir('GET', existe, ana.cookie)).status, (await pedir('GET', nao, ana.cookie)).status], [200, 404], `com conta: ${existe}`);
  }
});

test('conta nova, sem confirmar o e-mail, lê tudo', async () => {
  const nova = await amb.pessoa('nova');
  for (const caminho of ['/api/posts', '/api/posts/destaque', `/api/posts/${post}`, `/api/posts/${post}/comentarios`, '/api/rankings?periodo=semana&tipo=engajador', '/api/usuarios/ana', '/api/usuarios/ana/seguidores', '/api/usuarios/ana/seguindo', '/api/premios', '/api/denuncias/motivos', foto, CAPA]) {
    const r = await pedir('GET', caminho, nova.cookie);
    assert.equal(r.status, 200, `${caminho}: ${r.corpo.slice(0, 200)}`);
  }
  for (const imagem of [foto, CAPA]) assert.match((await pedir('GET', imagem, nova.cookie)).cache, /^private, /);
});

test('foto: a sessão e a imagem saem numa ida só ao banco, e quem não tem cookie não chega a ele', async () => {
  const { get } = amb.db;
  let idas = 0;
  amb.db.get = (...a) => {
    idas += 1;
    return get.apply(amb.db, a);
  };
  try {
    assert.deepEqual([(await pedir('GET', foto, ana.cookie)).status, idas], [200, 1]);
    assert.deepEqual([(await pedir('GET', foto)).status, idas], [401, 1]);
  } finally {
    amb.db.get = get;
  }
});

// Foto de perfil: o que o servidor aceita, o que ele tira do arquivo, onde ela aparece e quando ela some.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { criarAmbiente, HORA } from './ajuda.js';
import { abrirBanco, POSTGRES_REAL } from './postgres.js';
import { FOTOS } from './fotos-de-teste.js';
import { refazerJpeg } from '../src/jpeg.js';
import { TAMANHOS } from '../src/fotos.js';
import { criarApp } from '../src/app.js';
import { migrar, MIGRACOES } from '../src/migracoes.js';
import { limparContasDeTeste } from '../scripts/limpar-contas-de-teste.js';

const SENHA = 'senha-forte-123';
const bytes = (chave) => Buffer.from(FOTOS[chave], 'base64');
const SEM = { foto: null, fotoGrande: null };
const parte = (marcador, conteudo) => {
  const c = Buffer.from(conteudo, 'latin1');
  const cabeca = Buffer.from([0xff, marcador, 0, 0]);
  cabeca.writeUInt16BE(c.length + 2, 2);
  return Buffer.concat([cabeca, c]);
};
/** A mesma imagem com EXIF (com GPS), XMP, comentário e bytes depois do fim. */
const comMetadados = (b) =>
  Buffer.concat([
    b.subarray(0, 2),
    parte(0xe1, 'Exif\0\0MM\0*SEGREDO-GPS -23.5505 -46.6333'),
    parte(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x>SEGREDO-XMP</x>'),
    parte(0xfe, 'SEGREDO-COMENTARIO'),
    b.subarray(2),
    Buffer.from('<script>SEGREDO-DEPOIS-DO-FIM</script>'),
  ]);

async function com(fn, opcoes) {
  const amb = await criarAmbiente({ admins: ['chefe@exemplo.com'], ...opcoes });
  try {
    const p = {};
    for (const n of ['chefe', 'ana', 'bia']) p[n] = await amb.pessoa(n);
    await fn({
      amb,
      ...p,
      ver: async (endereco, cabecalhos) => fetch(amb.base + endereco, { headers: { cookie: await amb.cookieDeLeitor(), ...cabecalhos } }),
      linhas: async () => (await amb.db.get('SELECT COUNT(*) AS n FROM fotos_perfil')).n,
    });
  } finally {
    await amb.fechar();
  }
}
const enviar = (c, corpo = { pequena: FOTOS[192], grande: FOTOS[320] }, o) => c.put('/api/conta/foto', corpo, o);

describe('o arquivo', () => {
  test('é refeito só com a imagem: sem EXIF, GPS, XMP, comentário nem o que vem depois do fim', () => {
    const limpa = refazerJpeg(comMetadados(bytes(192)));
    assert.deepEqual([limpa.largura, limpa.altura], [192, 192]);
    assert.doesNotMatch(limpa.dados.toString('latin1'), /SEGREDO|Exif|script/);
    assert.deepEqual(limpa.dados, refazerJpeg(bytes(192)).dados, 'a imagem em si não muda');
    assert.deepEqual(refazerJpeg(limpa.dados).dados, limpa.dados);
  });

  test('cortado em qualquer ponto, trocado ou de outro tipo não passa, e nada derruba a leitura', () => {
    const b = bytes(100);
    for (let n = 0; n < b.length; n += 1) assert.equal(refazerJpeg(b.subarray(0, n)), null, `cortado em ${n}`);
    assert.equal(refazerJpeg(bytes('png')), null);
    for (const texto of ['', 'GIF89a', '<svg onload=alert(1)>', '\xff\xd8\xff\xd9', '\xff\xd8\xff\xe0\0\0']) assert.equal(refazerJpeg(Buffer.from(texto, 'latin1')), null);
    // Um byte errado em cada lugar: ou recusa, ou devolve um arquivo que ainda se lê. Nunca lança erro.
    for (let i = 0; i < b.length; i += 1) {
      for (const v of [0, 0xff]) {
        const ruim = Buffer.from(b);
        ruim[i] = v;
        const r = refazerJpeg(ruim);
        if (r) assert.ok(refazerJpeg(r.dados));
      }
    }
  });
});

describe('enviar, trocar e remover', () => {
  test('enviar devolve os dois endereços, e a imagem sai com o tipo certo, cache e sem metadados', () =>
    com(async ({ amb, ana, ver }) => {
      assert.deepEqual([(await ana.get('/api/auth/eu')).body.foto, (await ana.get('/api/auth/eu')).body.fotoGrande], [null, null]);
      const r = await enviar(ana, { pequena: comMetadados(bytes(192)).toString('base64'), grande: comMetadados(bytes(320)).toString('base64') });
      assert.equal(r.status, 200, r.texto);
      assert.match(r.body.foto, /^\/api\/fotos\/[0-9a-f]{32}\.jpg$/);
      assert.equal(r.body.fotoGrande, r.body.foto.replace('.jpg', '-grande.jpg'));
      for (const [endereco, lado] of [[r.body.foto, 192], [r.body.fotoGrande, 320]]) {
        const img = await ver(endereco);
        assert.equal(img.status, 200);
        assert.equal(img.headers.get('content-type'), 'image/jpeg');
        assert.equal(img.headers.get('cache-control'), 'private, max-age=86400, immutable');
        assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
        const dados = Buffer.from(await img.arrayBuffer());
        assert.equal(refazerJpeg(dados).largura, lado);
        assert.doesNotMatch(dados.toString('latin1'), /SEGREDO/);
        // Pelo http: o fetch do Node põe "no-cache" quando há if-none-match, e um navegador não.
        const deNovo = await new Promise((ok) => get(amb.base + endereco, { headers: { cookie: ana.cookie, 'if-none-match': img.headers.get('etag') } }, (res) => ok(res.resume().statusCode)));
        assert.equal(deNovo, 304);
      }
      const guardado = await amb.db.get("SELECT encode(pequena, 'escape') || encode(grande, 'escape') AS t FROM fotos_perfil");
      assert.doesNotMatch(guardado.t, /SEGREDO/);
    }));

  test('original pequena: só a do avatar, e fotoGrande é null', () =>
    com(async ({ ana, ver }) => {
      const { body } = await enviar(ana, { pequena: FOTOS[100] });
      assert.equal(body.fotoGrande, null);
      assert.equal((await ver(body.foto.replace('.jpg', '-grande.jpg'))).status, 404);
    }));

  test('trocar dá endereço novo e o antigo deixa de existir; remover volta para as iniciais', () =>
    com(async ({ ana, ver, linhas }) => {
      const um = (await enviar(ana)).body;
      const dois = (await enviar(ana, { pequena: FOTOS[100], grande: null })).body;
      assert.notEqual(um.foto, dois.foto);
      assert.equal(await linhas(), 1);
      assert.deepEqual([(await ver(um.foto)).status, (await ver(um.fotoGrande)).status, (await ver(dois.foto)).status], [404, 404, 200]);
      assert.deepEqual((await ana.del('/api/conta/foto')).body, SEM);
      assert.deepEqual((await ana.del('/api/conta/foto')).body, SEM, 'remover de novo não é erro');
      assert.equal((await ver(dois.foto)).status, 404);
      assert.equal(await linhas(), 0);
    }));

  test('recusa o que não é imagem, outro tipo, fora do tamanho, pesada demais, sem login e de outro site; a foto que havia fica', () =>
    com(async ({ amb, ana, ver }) => {
      const { foto } = (await enviar(ana)).body;
      const pesada = Buffer.concat([bytes(192).subarray(0, 2), parte(0xfe, 'x'.repeat(TAMANHOS.pequena.bytesMax)), bytes(192).subarray(2)]).toString('base64');
      const ruins = [undefined, null, 5, '', 'não é base64', { a: 1 }, 'data:image/jpeg;base64,AAAA', Buffer.from('<svg/>').toString('base64'), FOTOS.png, FOTOS.retangulo, FOTOS[320], pesada];
      for (const pequena of ruins) {
        const r = await enviar(ana, { pequena });
        assert.deepEqual([r.status, r.body.campo], [400, 'foto'], String(pequena).slice(0, 30));
      }
      for (const grande of [FOTOS[192], FOTOS[721], FOTOS.png, 5]) assert.equal((await enviar(ana, { pequena: FOTOS[192], grande })).status, 400);
      assert.equal((await enviar(amb.cliente())).status, 401);
      assert.equal((await enviar(ana, undefined, { cabecalhos: { 'sec-fetch-site': 'cross-site' } })).status, 403);
      assert.equal((await enviar(ana, undefined, { cabecalhos: { 'x-conta': '9999' } })).status, 409);
      assert.equal((await ana.get('/api/auth/eu')).body.foto, foto);
      assert.equal((await ver(foto)).status, 200);
    }, { limitesFotos: { enviosPorHora: 100 } }));

  test('corpo gigante é recusado antes de ser lido; o resto da API continua com o limite de 10 KB', () =>
    com(async ({ ana }) => {
      assert.equal((await enviar(ana, { pequena: 'A'.repeat(400_000) })).status, 413);
      assert.equal((await ana.put('/api/auth/perfil', { nome: 'Ana', bio: 'x'.repeat(20_000) })).status, 413);
    }));

  test('limite de envios por hora, por pessoa', () =>
    com(async ({ amb, ana, bia }) => {
      for (let i = 0; i < 10; i += 1) assert.equal((await enviar(ana)).status, 200);
      const r = await enviar(ana);
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('retry-after')) > 0);
      assert.equal((await ana.del('/api/conta/foto')).status, 200, 'remover não depende do limite');
      assert.equal((await enviar(bia)).status, 200);
      amb.relogio.avancar(HORA);
      assert.equal((await enviar(ana)).status, 200);
    }));

  test('as fotos têm um teto próprio por rede e não gastam o limite de leituras', () =>
    com(
      async ({ ana, ver }) => {
        const { foto } = (await enviar(ana)).body;
        const vistas = [];
        for (let i = 0; i < 41; i += 1) vistas.push((await ver(foto)).status);
        assert.deepEqual([vistas.filter((s) => s === 200).length, vistas.at(-1)], [40, 429]);
        assert.equal((await ana.get('/api/auth/eu')).status, 200);
        for (const ruim of ['x.jpg', `${'a'.repeat(32)}.png`, '..%2F..%2Fetc%2Fpasswd']) assert.ok([404, 429].includes((await ver(`/api/fotos/${ruim}`)).status));
      },
      { limitesFotos: { fotosPorMin: 40 }, limitesApi: { leiturasPorMin: 5 } },
    ));
});

describe('onde ela aparece e quando some', () => {
  /** Tudo o que a Ana vê da Bia, em cada tela. */
  async function emTodaTela({ amb, ana, bia }) {
    const post = await amb.postar(bia);
    const daAna = await amb.postar(ana);
    const comentado = await bia.post(`/api/posts/${daAna}/comentarios`, { texto: 'Comentário caprichado sobre o post, com detalhes.' });
    await bia.post(`/api/posts/${daAna}/curtida`);
    await bia.post('/api/usuarios/ana/seguir');
    await ana.post('/api/usuarios/bia/seguir');
    await amb.avisos();
    return async () => {
      const g = async (c) => (await ana.get(c)).body;
      const h = await g('/api/historico');
      const pessoas = {
        feed: (await g('/api/posts')).posts.find((p) => p.id === post).autor,
        post: (await g(`/api/posts/${post}`)).post.autor,
        postComComentarios: (await g(`/api/posts/${daAna}`)).comentarios[0].autor,
        comentarios: (await g(`/api/posts/${daAna}/comentarios`)).comentarios[0].autor,
        aoComentar: comentado.body.comentario.autor,
        perfil: (await g('/api/usuarios/bia')).usuario,
        seguidores: (await g('/api/usuarios/ana/seguidores')).pessoas[0],
        seguindo: (await g('/api/usuarios/ana/seguindo')).pessoas[0],
        semana: (await g('/api/rankings?periodo=semana&tipo=engajador')).pessoas.find((x) => x.usuario === 'bia'),
        geral: (await g('/api/rankings?periodo=geral&tipo=engajador')).pessoas.find((x) => x.usuario === 'bia'),
        total: (await g('/api/rankings?periodo=geral&tipo=total')).pessoas.find((x) => x.usuario === 'bia'),
        sino: (await g('/api/notificacoes')).notificacoes[0].quem,
        historicoSeguidor: h.seguidores[0].quem,
        historicoCurtida: h.posts[0].curtidas.quem[0],
        historicoComentario: h.posts[0].comentarios[0].quem,
      };
      return Object.fromEntries(Object.entries(pessoas).map(([k, p]) => [k, { foto: p.foto, fotoGrande: p.fotoGrande }]));
    };
  }
  const regras = { limites: { comentarioMinCaracteres: 5 }, ranking: { limiarTopGeral: 1 } };

  test('em toda tela que mostra a pessoa, e some de todas ao remover (também do placar guardado)', () =>
    com(async ({ amb, ana, bia, ver }) => {
      const fotos = (await enviar(bia)).body;
      const telas = await emTodaTela({ amb, ana, bia });
      const com = await telas();
      for (const [tela, f] of Object.entries(com)) assert.deepEqual(f, fotos, tela);
      await bia.del('/api/conta/foto');
      const { aoComentar: _, ...sem } = await telas();
      for (const [tela, f] of Object.entries(sem)) assert.deepEqual(f, SEM, tela);
      assert.equal((await ver(fotos.foto)).status, 404);
    }, { regras }));

  test('excluir a conta apaga a foto na hora', () =>
    com(async ({ ana, bia, ver, linhas }) => {
      const { foto, fotoGrande } = (await enviar(bia)).body;
      await enviar(ana);
      assert.equal((await bia.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) })).status, 204);
      assert.deepEqual([(await ver(foto)).status, (await ver(fotoGrande)).status, await linhas()], [404, 404, 1]);
    }));

  test('enviar e excluir a conta ao mesmo tempo não deixa foto para trás', () =>
    com(async ({ bia, linhas }) => {
      const r = await Promise.all([enviar(bia), bia.del('/api/conta', { cru: JSON.stringify({ senha: SENHA }) }), enviar(bia)]);
      assert.equal(r[1].status, 204);
      for (const x of [r[0], r[2]]) assert.ok([200, 401].includes(x.status), x.texto);
      assert.equal(await linhas(), 0);
    }));

  test('ao subir, a API apaga a foto de quem excluiu a conta numa versão sem fotos', () =>
    com(async ({ amb, ana, bia, linhas }) => {
      await enviar(ana);
      await enviar(bia);
      await amb.db.run('UPDATE usuarios SET excluido_em = 1 WHERE id = ?', [bia.id]);
      await criarApp({ db: amb.db, agora: () => amb.relogio.agora });
      assert.equal(await linhas(), 1);
    }));

  test('limpar as contas de teste leva a foto delas', () =>
    com(async ({ amb, ana, linhas }) => {
      await enviar(ana);
      await enviar(await amb.pessoa('e2e_foto', { email: 'e2e_foto@teste.invalid' }));
      const { totais } = await limparContasDeTeste(amb.db, { confirmar: true });
      assert.deepEqual([totais.fotos_perfil, await linhas()], [1, 1]);
    }));
});

describe('moderação', () => {
  const denunciar = (c) => c.post('/api/usuarios/bia/denuncias', { motivo: 'nome_ofensivo' });

  test('a fila mostra a foto; "remover-foto" tira só ela, avisa quem denunciou e fica na auditoria', () =>
    com(async ({ amb, ana, bia, chefe, ver }) => {
      const fotos = (await enviar(bia)).body;
      await bia.put('/api/auth/perfil', { nome: 'Bia Ramos', bio: 'Minha bio' });
      await denunciar(ana);
      const [item] = (await chefe.get('/api/admin/denuncias')).body.perfis;
      assert.deepEqual({ foto: item.perfil.foto, fotoGrande: item.perfil.fotoGrande }, fotos);
      const rota = `/api/admin/denuncias/perfis/${bia.id}/remover-foto`;
      assert.equal((await ana.post(rota)).status, 403);
      assert.deepEqual((await chefe.post(rota)).body, { fechadas: 1 });
      assert.equal((await ver(fotos.foto)).status, 404);
      const { usuario } = (await ana.get('/api/usuarios/bia')).body;
      assert.deepEqual([usuario.nome, usuario.bio, usuario.foto], ['Bia Ramos', 'Minha bio', null]);
      assert.equal((await chefe.post(rota)).status, 404, 'sem denúncia aberta');
      await amb.avisos();
      assert.equal((await ana.get('/api/notificacoes')).body.notificacoes[0].tipo, 'denuncia_com_remocao');
      assert.deepEqual((await chefe.get('/api/admin/auditoria')).body.acoes.map((a) => [a.acao, a.alvo]), [['foto_removida', { tipo: 'perfil', id: bia.id }]]);
      assert.equal((await enviar(bia, { pequena: FOTOS[100] })).status, 200, 'ela pode pôr outra');
    }));

  test('perfil denunciado que já não tem foto: não decide nada, e a denúncia continua na fila', () =>
    com(async ({ ana, bia, chefe }) => {
      await denunciar(ana);
      const r = await chefe.post(`/api/admin/denuncias/perfis/${bia.id}/remover-foto`);
      assert.deepEqual([r.status, r.body.erro], [404, 'Este perfil não tem mais foto.']);
      assert.equal((await chefe.get('/api/admin/denuncias')).body.perfis.length, 1);
    }));

  test('limpar o perfil tira também a foto; manter deixa', () =>
    com(async ({ amb, ana, bia, chefe, linhas }) => {
      await enviar(bia);
      await denunciar(ana);
      await chefe.post(`/api/admin/denuncias/perfis/${bia.id}/manter`);
      assert.equal(await linhas(), 1);
      amb.relogio.avancar(HORA);
      await denunciar(ana);
      await chefe.post(`/api/admin/denuncias/perfis/${bia.id}/limpar`);
      assert.equal(await linhas(), 0);
    }));
});

test('a migration 23 entra num banco que já existe, pode voltar e entrar de novo', async () => {
  const db = await abrirBanco({ migrar: false });
  try {
    const m = MIGRACOES.find((x) => x.versao === 23);
    await migrar(db, MIGRACOES.filter((x) => x !== m));
    assert.deepEqual(await migrar(db), [23]);
    await db.exec(m.volta);
    assert.equal((await db.get("SELECT to_regclass('fotos_perfil') AS t")).t, null);
    assert.deepEqual(await migrar(db), [23]);
    assert.deepEqual(await migrar(db), []);
  } finally {
    await db.fechar();
  }
});
if (POSTGRES_REAL) test('no Postgres os bytes voltam iguais', () => com(async ({ ana, ver }) => {
  const { foto } = (await enviar(ana)).body;
  assert.deepEqual(Buffer.from(await (await ver(foto)).arrayBuffer()), refazerJpeg(bytes(192)).dados);
}));

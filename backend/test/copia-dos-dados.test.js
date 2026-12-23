import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, bancoDeTeste, devolverBanco, MIN, HORA } from './ajuda.js';
import { FOTOS } from './fotos-de-teste.js';
import { TABELAS, FORA_DA_COPIA, dataLegivel } from '../src/copia-dos-dados.js';
import { refazerJpeg } from '../src/jpeg.js';

const SENHA = 'senha-forte-123';
const BRASILIA = -180;
const baixar = (c, corpo = { senha: SENHA }, o) => c.post('/api/conta/copia', corpo, o);
const motivoEscrito = (m) => typeof m === 'string' && m.trim().length >= 20;

/** O que o banco tem e o mapa da cópia não explica (ou o contrário). Vazio = tudo decidido. */
async function semDecisao(db) {
  const colunas = await db.all("SELECT table_name AS tabela, column_name AS coluna FROM information_schema.columns WHERE table_schema = 'public'");
  const banco = new Map();
  for (const { tabela, coluna } of colunas) banco.set(tabela, [...(banco.get(tabela) ?? []), coluna]);
  const falta = [];
  for (const [tabela, cols] of banco) {
    const naCopia = Object.hasOwn(TABELAS, tabela);
    if (naCopia === Object.hasOwn(FORA_DA_COPIA, tabela)) falta.push(tabela);
    if (!naCopia) continue;
    const { copia, fora } = TABELAS[tabela];
    for (const c of cols) if (Object.hasOwn(copia, c) === Object.hasOwn(fora, c)) falta.push(`${tabela}.${c}`);
    for (const c of [...Object.keys(copia), ...Object.keys(fora)]) if (!cols.includes(c)) falta.push(`${tabela}.${c} não existe mais`);
  }
  for (const t of [...Object.keys(TABELAS), ...Object.keys(FORA_DA_COPIA)]) if (!banco.has(t)) falta.push(`${t} não existe mais`);
  return falta;
}

describe('toda tabela e toda coluna do banco estão na cópia ou têm o motivo de não estar', () => {
  let db;
  before(async () => (db = await bancoDeTeste()));
  after(() => devolverBanco(db));

  test('nada no banco ficou sem decisão (tabela ou coluna nova: ponha em src/copia-dos-dados.js)', async () => {
    assert.deepEqual(await semDecisao(db), []);
  });

  test('tudo o que fica de fora tem o motivo escrito', () => {
    for (const [t, motivo] of Object.entries(FORA_DA_COPIA)) assert.ok(motivoEscrito(motivo), t);
    for (const [t, { fora }] of Object.entries(TABELAS)) for (const [c, motivo] of Object.entries(fora)) assert.ok(motivoEscrito(motivo), `${t}.${c}`);
  });

  test('a conferência pega mesmo uma tabela nova e uma coluna nova', async () => {
    // Sem chave estrangeira, como algumas migrations fazem: a conferência não depende dela.
    await db.exec('CREATE TABLE telefones (usuario_id INTEGER, numero TEXT); ALTER TABLE usuarios ADD COLUMN cidade TEXT;');
    assert.deepEqual((await semDecisao(db)).sort(), ['telefones', 'usuarios.cidade']);
  });
});

/**
 * Ana tem uma linha em cada tabela da cópia e é admin. Bia interage com ela e a denuncia.
 * Tudo o que é da Bia leva "SEGREDO-DA-BIA", para procurar no arquivo da Ana.
 */
async function montar(opcoes = {}) {
  const amb = await criarAmbiente({ admins: ['ana@exemplo.com', 'chefe@exemplo.com'], seguirNoAr: true, ...opcoes });
  const chefe = await amb.pessoa('chefe', { nome: 'Chefe SEGREDO-DO-CHEFE' });
  const ana = await amb.pessoa('ana');
  const bia = await amb.pessoa('bia', { nome: 'Bia SEGREDO-DA-BIA' });
  const ok = async (promessa, status = 200) => {
    const r = await promessa;
    assert.equal(r.status, status, r.texto);
    amb.relogio.avancar(61_000); // cada coisa num horário diferente, para dar para achar cada data no arquivo
    return r.body;
  };
  await ok(ana.put('/api/auth/perfil', { nome: 'Ana', bio: 'Bio da Ana' }));
  await ok(ana.put('/api/conta/foto', { pequena: FOTOS[192], grande: FOTOS[320] }));
  await ok(bia.put('/api/conta/foto', { pequena: FOTOS[100] }));
  const postAna = await amb.postar(ana, { titulo: 'Post da Ana', descricao: 'Descrição da Ana' });
  const removido = await amb.postar(ana, { titulo: 'Post tirado do ar' });
  const postBia = await amb.postar(bia, { titulo: 'Título público da Bia', descricao: 'Descrição SEGREDO-DA-BIA', url: 'https://dev.to/SEGREDO-DA-BIA/post' });
  const outroBia = await amb.postar(bia, { titulo: 'Outro título da Bia' });
  await amb.db.run(
    `INSERT INTO previas (post_id, titulo, descricao, repositorio, tentativas, buscada_em)
     VALUES (?, 'Prévia da Ana', 'O que a rede informou', '{"nome":"ana/fila"}', 1, ?), (?, 'Prévia SEGREDO-DA-BIA', NULL, NULL, 1, ?)`,
    [postAna, amb.relogio.agora, postBia, amb.relogio.agora],
  );
  amb.relogio.avancar(61_000);
  await ok(ana.put(`/api/posts/${postAna}`, { titulo: 'Post da Ana editado', descricao: 'Descrição da Ana' }));
  await ok(ana.post(`/api/posts/${postBia}/curtida`));
  await ok(ana.post(`/api/posts/${outroBia}/curtida`));
  await ok(ana.del(`/api/posts/${outroBia}/curtida`));
  await ok(ana.post(`/api/posts/${postBia}/comentarios`, { texto: 'Comentário da Ana, com vários detalhes.' }), 201);
  const { id: apagado } = (await ok(ana.post(`/api/posts/${outroBia}/comentarios`, { texto: 'Comentário que a Ana apagou depois.' }), 201)).comentario;
  await ok(ana.del(`/api/posts/${outroBia}/comentarios/${apagado}`));
  await ok(ana.post(`/api/posts/${postBia}/denuncias`, { motivo: 'outro', detalhe: 'Detalhe que a Ana escreveu' }), 201);
  await ok(bia.post(`/api/posts/${postAna}/curtida`));
  const { id: daBia } = (await ok(bia.post(`/api/posts/${postAna}/comentarios`, { texto: 'Comentário SEGREDO-DA-BIA bem comprido.' }), 201)).comentario;
  await ok(ana.post(`/api/posts/${postAna}/comentarios/${daBia}/denuncias`, { motivo: 'outro', detalhe: 'Detalhe sobre o comentário' }), 201);
  await ok(chefe.post(`/api/admin/denuncias/comentarios/${daBia}/manter`));
  await ok(bia.post(`/api/posts/${removido}/curtida`)); // os pontos desta curtida ficam guardados quando o post sai do ar
  await ok(bia.post(`/api/posts/${postAna}/denuncias`, { motivo: 'outro', detalhe: 'Denúncia SEGREDO-DA-BIA' }), 201);
  await ok(chefe.post(`/api/admin/denuncias/${postBia}/manter`));
  await ok(chefe.del(`/api/posts/${removido}`));
  await ok(ana.post('/api/usuarios/bia/denuncias', { motivo: 'outro', detalhe: 'Detalhe sobre o perfil' }), 201);
  await ok(chefe.post(`/api/admin/denuncias/perfis/${bia.id}/manter`));
  await ok(bia.post('/api/usuarios/ana/denuncias', { motivo: 'outro', detalhe: 'Perfil SEGREDO-DA-BIA' }), 201);
  // Ana segue a Bia e deixou de seguir o chefe. A Bia segue a Ana, e o chefe deixou de segui-la.
  await ok(ana.post('/api/usuarios/bia/seguir'));
  await ok(ana.post('/api/usuarios/chefe/seguir'));
  await ok(ana.del('/api/usuarios/chefe/seguir'));
  await ok(bia.post('/api/usuarios/ana/seguir'));
  await ok(chefe.post('/api/usuarios/ana/seguir'));
  await ok(chefe.del('/api/usuarios/ana/seguir'));
  const premio = await ok(ana.post('/api/admin/premios', { nome: 'Destaque no feed', custo: 1, estoque: 5, tipo: 'destaque', diasDestaque: 3 }), 201);
  await ok(ana.post(`/api/premios/${premio.id}/resgatar`, { postId: postAna }), 201);
  await ok(ana.put('/api/admin/regras', { 'pontos.curtir': 2 }));
  // Um pedido de troca de e-mail e um link de senha nova já usado.
  await ok(ana.post('/api/auth/mudar-email', { senhaAtual: SENHA, emailNovo: 'ana.nova@exemplo.com' }));
  await amb.db.run("INSERT INTO tokens_conta (token_hash, usuario_id, tipo, criado_em, expira_em, usado_em) VALUES ('hash-de-link-usado', ?, 'senha', ?, ?, ?)", [
    ana.id,
    amb.relogio.agora - 5 * MIN,
    amb.relogio.agora + 55 * MIN,
    amb.relogio.agora - 3 * MIN,
  ]);
  await ok(amb.cliente().post('/api/auth/entrar', { email: 'ana@exemplo.com', senha: SENHA })); // outro aparelho
  await amb.emails();
  await amb.avisos();
  const { notificacoes } = await ok(ana.get('/api/notificacoes'));
  await ok(ana.post('/api/notificacoes/lidas', { ate: notificacoes[0].id }));
  return { amb, chefe, ana, bia, postAna, postBia };
}

describe('o que vai no arquivo', () => {
  let m;
  let r;
  before(async () => {
    m = await montar();
    r = await baixar(m.ana);
    assert.equal(r.status, 200, r.texto);
  });
  after(() => m.amb.fechar());

  test('cada valor que o banco guarda da Ana, em toda coluna da cópia, aparece no arquivo', async () => {
    for (const [tabela, { onde, copia }] of Object.entries(TABELAS)) {
      const linhas = await m.amb.db.all(`SELECT t.* FROM ${tabela} t WHERE ${onde}`, { id: m.ana.id, email: 'ana@exemplo.com' });
      assert.ok(linhas.length > 0, `o teste precisa de uma linha da Ana em ${tabela}`);
      for (const [coluna, saida] of Object.entries(copia)) {
        const valores = linhas.map((l) => l[coluna]).filter((v) => v !== null);
        assert.ok(valores.length > 0, `o teste precisa de um valor em ${tabela}.${coluna}`);
        const nome = Array.isArray(saida) ? saida[0] : saida;
        for (const v of valores) {
          if (Array.isArray(saida)) assert.ok(r.texto.includes(`"${nome}": `), `${tabela}.${coluna}`);
          else assert.ok(r.texto.includes(`": ${JSON.stringify(/_(em|ate)$/.test(coluna) ? dataLegivel(v, BRASILIA) : v)}`), `${tabela}.${coluna} = ${v}`);
        }
      }
    }
  });

  test('perfil, e-mail, aceite dos termos, posts, comentários, curtidas, pontos, resgates, denúncias e sessões', () => {
    const c = r.body;
    assert.deepEqual([c.perfil.nome, c.perfil.usuario, c.perfil.bio, c.email], ['Ana', 'ana', 'Bio da Ana', 'ana@exemplo.com']);
    assert.match(c.aceiteDosTermos.versao, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(c.aceiteDosTermos.aceitoEm);
    assert.deepEqual(c.posts.map((p) => [p.titulo, p.removidoPor]), [['Post tirado do ar', 'moderacao'], ['Post da Ana editado', null]]);
    assert.deepEqual(c.comentarios.map((x) => [x.texto, x.post]), [['Comentário da Ana, com vários detalhes.', 'Título público da Bia']]);
    assert.deepEqual(c.curtidas.map((x) => [x.post, x.valendo]), [['Outro título da Bia', false], ['Título público da Bia', true]]);
    assert.equal(c.pontos.ganhos, c.pontos.lancamentos.reduce((s, l) => s + l.pontos, 0));
    assert.deepEqual([c.pontos.trocados, c.pontos.saldo], [1, c.pontos.ganhos - 1]);
    assert.deepEqual(c.resgates.map((x) => [x.premio, x.post, x.custo, x.status]), [['Destaque no feed', 'Post da Ana editado', 1, 'entregue']]);
    assert.deepEqual(c.denunciasQueVoceFez.posts.map((x) => [x.post, x.detalhe, x.resultado]), [['Título público da Bia', 'Detalhe que a Ana escreveu', 'mantido']]);
    assert.deepEqual(c.denunciasQueVoceFez.comentarios.map((x) => [x.post, x.detalhe, x.resultado]), [['Post da Ana editado', 'Detalhe sobre o comentário', 'mantido']]);
    assert.deepEqual(c.denunciasQueVoceFez.perfis.map((x) => [x.motivo, x.detalhe, x.resultado]), [['outro', 'Detalhe sobre o perfil', 'mantido']]);
    assert.deepEqual(c.comentariosApagados.map((x) => [x.post, x.pontuou]), [['Outro título da Bia', true]]);
    assert.ok(!r.texto.includes('Comentário que a Ana apagou'));
    const [guardado] = c.pontos.guardadosDePostsRemovidos;
    assert.equal(guardado.post, 'Post tirado do ar');
    assert.deepEqual(guardado.pontos.map((l) => [Object.keys(l), l.tipo, l.pontos]), [[['id', 'tipo', 'papel', 'pontos', 'ganhosEm'], 'curtida_recebida', 1]]);
    assert.match(guardado.pontos[0].ganhosEm, /^2026-11-19T/);
    assert.deepEqual([...new Set(c.notificacoes.map((n) => n.tipo))].sort(), ['comentario', 'curtida', 'denuncia_sem_remocao', 'post_removido', 'seguidor']);
    assert.equal(c.sessoes.length, 2);
    assert.ok(c.sessoes.every((s) => s.aberta));
    assert.equal(c.sessoes.filter((s) => s.esteAparelho).length, 1);
    assert.deepEqual(c.linksPedidosPorEmail.map((x) => [x.para, x.emailNovo]).sort(), [['email', 'ana.nova@exemplo.com'], ['senha', null]]);
  });

  test('seguir: os números do perfil e quando a Ana seguiu alguém, sem dizer quem, nem que alguém deixou de segui-la', async () => {
    const { seguidores, seguindo, vocePassouASeguir, ...resto } = r.body.seguir;
    assert.deepEqual([seguidores, seguindo, resto], [1, 1, {}]);
    assert.deepEqual(vocePassouASeguir.map((x) => [Object.keys(x), x.valendo]), [[['seguiuEm', 'valendo'], false], [['seguiuEm', 'valendo'], true]]);
    assert.ok(vocePassouASeguir.every((x) => /^2026-11-19T.*-03:00$/.test(x.seguiuEm)));
    // O aviso do chefe, que desfez, continua no banco. No arquivo, como no sino, só o da Bia.
    const { n } = await m.amb.db.get("SELECT COUNT(*) AS n FROM notificacoes WHERE usuario_id = ? AND tipo = 'seguidor'", [m.ana.id]);
    assert.equal(n, 2);
    assert.equal(r.body.notificacoes.filter((x) => x.tipo === 'seguidor').length, 1);
  });

  test('a foto vai inteira, pronta para abrir, e só a da Ana', async () => {
    const { pequena, grande, enviadaEm } = r.body.foto;
    for (const [url, lado] of [[pequena, 192], [grande, 320]]) {
      assert.match(url, /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/);
      const { largura, altura } = refazerJpeg(Buffer.from(url.split(',')[1], 'base64'));
      assert.deepEqual([largura, altura], [lado, lado]);
    }
    assert.match(enviadaEm, /^2026-11-19T/);
    assert.equal(r.texto.match(/data:image/g).length, 2);
    const { nome } = await m.amb.db.get('SELECT nome FROM fotos_perfil WHERE usuario_id = ?', [m.ana.id]);
    assert.ok(!r.texto.includes(nome));
  });

  test('o saldo do arquivo é o mesmo da Carteira', async () => {
    const carteira = (await m.ana.get('/api/carteira')).body;
    assert.deepEqual([r.body.pontos.ganhos, r.body.pontos.trocados, r.body.pontos.saldo], [carteira.totalGanho, carteira.resgatado, carteira.saldo]);
  });

  test('nada da Bia nem do chefe além do título do post, e nenhuma pista de que a Bia denunciou', () => {
    assert.doesNotMatch(r.texto, /SEGREDO|bia@|chefe@|"bia"|"chefe"/);
    assert.deepEqual(Object.values(r.body.denunciasQueVoceFez).map((l) => l.length), [1, 1, 1]);
  });

  test('nenhum segredo: senha, sessão, links e chaves', async () => {
    const { senha_hash: hash } = await m.amb.db.get('SELECT senha_hash FROM usuarios WHERE id = ?', [m.ana.id]);
    const hashes = (await m.amb.db.all('SELECT token_hash FROM sessoes UNION ALL SELECT token_hash FROM tokens_conta')).map((l) => l.token_hash);
    assert.ok(hashes.length >= 4);
    for (const s of [hash, SENHA, m.ana.cookie.split('=')[1], ...hashes]) assert.ok(!r.texto.includes(s));
    assert.doesNotMatch(r.texto, /scrypt|token|hash|127\.0\.0\.1/i);
  });

  test('vem como anexo JSON legível, com acentos, sem cache e com data no nome', () => {
    assert.equal(r.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.match(r.headers.get('content-disposition'), /^attachment; filename="?engajadev-meus-dados-2026-11-19\.json"?$/);
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.match(r.texto, /^\{\n {2}"sobre": \{\n/);
    assert.match(r.texto, /"geradaEm": "2026-11-19T1\d:\d{2}:\d{2}-03:00"/);
    assert.ok(r.texto.includes('Comentário da Ana'));
  });

  test('conta nova, sem nada: as listas vêm vazias', async () => {
    const nova = await m.amb.pessoa('novata');
    const { body } = await baixar(nova);
    for (const lista of ['posts', 'comentarios', 'curtidas', 'comentariosApagados', 'resgates', 'notificacoes', 'linksPedidosPorEmail']) assert.deepEqual(body[lista], [], lista);
    assert.deepEqual(body.pontos, { ganhos: 0, trocados: 0, saldo: 0, lancamentos: [], guardadosDePostsRemovidos: [] });
    assert.deepEqual(body.denunciasQueVoceFez, { posts: [], comentarios: [], perfis: [] });
    assert.deepEqual(body.seguir, { seguidores: 0, seguindo: 0, vocePassouASeguir: [] });
    assert.deepEqual(body.administracao, { acesso: [], listaDeAdmins: [], acoes: [], regrasMudadas: [] });
  });
});

describe('quem pode baixar', () => {
  let m;
  before(async () => (m = await montar({ limites: { exclusao: { copiasPorDia: 0 } } }))); // 0 = sem limite de cópias
  after(() => m.amb.fechar());

  test('sem login: 401, mesmo com a senha certa', async () => {
    const r = await baixar(m.amb.cliente(), { senha: SENHA, email: 'ana@exemplo.com' });
    assert.equal(r.status, 401);
    assert.equal(r.headers.get('content-disposition'), null);
  });

  test('sem senha, com senha errada ou de outro tipo: 400 no campo da senha, sem arquivo', async () => {
    for (const corpo of [{}, { senha: '' }, { senha: 'senha-errada-999' }, { senha: [SENHA] }, { senha: 'x'.repeat(5000) }]) {
      const r = await baixar(m.bia, corpo);
      assert.equal(r.status, 400);
      assert.equal(r.body.campo, 'senha');
      assert.equal(r.headers.get('content-disposition'), null);
      assert.equal((await baixar(m.bia)).status, 200); // a senha certa zera a contagem de erros
    }
  });

  test('não dá para pedir a cópia de outra pessoa, nem sendo admin', async () => {
    const alvo = { id: m.bia.id, usuarioId: m.bia.id, usuario: 'bia', email: 'bia@exemplo.com' };
    const r = await baixar(m.chefe, { senha: SENHA, ...alvo });
    assert.equal(r.status, 200);
    assert.equal(r.body.perfil.usuario, 'chefe');
    assert.doesNotMatch(r.texto, /SEGREDO-DA-BIA|bia@/);
    const q = await m.chefe.post(`/api/conta/copia?id=${m.bia.id}&usuario=bia`, { senha: SENHA });
    assert.equal(q.body.perfil.usuario, 'chefe');
    assert.equal((await m.chefe.post(`/api/conta/${m.bia.id}/copia`, { senha: SENHA })).status, 404);
  });

  test('outra aba entrou com outra conta: 409, sem o arquivo da conta nova', async () => {
    const r = await baixar(m.bia, { senha: SENHA }, { cabecalhos: { 'x-conta': String(m.ana.id) } });
    assert.equal(r.status, 409);
    assert.equal(r.body.outraConta, true);
    assert.equal(r.headers.get('content-disposition'), null);
    assert.equal((await baixar(m.bia, { senha: SENHA }, { cabecalhos: { 'x-conta': String(m.bia.id) } })).status, 200);
  });

  test('não existe por GET (a senha nunca vai no endereço) e pedido vindo de outro site é barrado', async () => {
    assert.equal((await m.ana.get(`/api/conta/copia?senha=${SENHA}`)).status, 404);
    for (const site of ['cross-site', 'same-site']) assert.equal((await baixar(m.ana, { senha: SENHA }, { cabecalhos: { 'sec-fetch-site': site } })).status, 403);
  });

  test('e-mail na lista de admins, mas de quem não administra: o arquivo não conta que ele está lá', async () => {
    await m.amb.db.run("INSERT INTO admin_emails_vistos (email, visto_em) VALUES ('bia@exemplo.com', 1)");
    assert.deepEqual((await baixar(m.bia)).body.administracao, { acesso: [], listaDeAdmins: [], acoes: [], regrasMudadas: [] });
  });

  test('senha trocada ou sessão encerrada enquanto o pedido andava: 401, sem arquivo', async () => {
    const { transacao } = m.amb.db;
    const antesDeLer = (fazer) => {
      m.amb.db.transacao = async (fn) => {
        m.amb.db.transacao = transacao;
        await fazer();
        return m.amb.db.transacao(fn);
      };
    };
    const { senha_hash: certa } = await m.amb.db.get('SELECT senha_hash FROM usuarios WHERE id = ?', [m.bia.id]);
    const outro = m.amb.cliente();
    await outro.post('/api/auth/entrar', { email: 'bia@exemplo.com', senha: SENHA });
    for (const fazer of [
      () => m.amb.db.run("UPDATE usuarios SET senha_hash = 'outra' WHERE id = ?", [m.bia.id]),
      () => m.amb.db.run('DELETE FROM sessoes WHERE usuario_id = ? AND criado_em = (SELECT MAX(criado_em) FROM sessoes WHERE usuario_id = ?)', [m.bia.id, m.bia.id]),
    ]) {
      antesDeLer(fazer);
      const r = await baixar(outro);
      assert.equal(r.status, 401);
      assert.equal(r.headers.get('content-disposition'), null);
      await m.amb.db.run('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [certa, m.bia.id]);
    }
    assert.equal((await baixar(m.bia)).status, 200);
  });

  test('sessão encerrada ou vencida não baixa mais', async () => {
    const outro = m.amb.cliente();
    await outro.post('/api/auth/entrar', { email: 'bia@exemplo.com', senha: SENHA });
    assert.equal((await baixar(outro)).status, 200);
    await m.bia.post('/api/auth/sair-dos-outros');
    assert.equal((await baixar(outro)).status, 401);
    m.amb.relogio.avancar(31 * 24 * HORA);
    assert.equal((await baixar(m.bia)).status, 401);
  });
});

describe('limites', () => {
  test('5 senhas erradas bloqueiam por 15 minutos, inclusive a certa, e contam junto com as da exclusão', async () => {
    const amb = await criarAmbiente();
    try {
      const ana = await amb.pessoa('ana');
      for (let i = 0; i < 3; i++) assert.equal((await baixar(ana, { senha: 'errada-errada-1' })).status, 400);
      for (let i = 0; i < 2; i++) assert.equal((await ana.del('/api/conta', { cru: JSON.stringify({ senha: 'errada-errada-1' }) })).status, 400);
      const r = await baixar(ana);
      assert.equal(r.status, 429);
      assert.ok(Number(r.headers.get('retry-after')) > 0);
      amb.relogio.avancar(16 * MIN);
      assert.equal((await baixar(ana)).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('3 cópias em 24 horas por pessoa, mesmo pedindo juntas; a de outra pessoa não conta', async () => {
    const amb = await criarAmbiente();
    try {
      const [ana, bia] = [await amb.pessoa('ana'), await amb.pessoa('bia')];
      const juntas = await Promise.all(Array.from({ length: 4 }, () => baixar(ana)));
      assert.deepEqual(juntas.map((r) => r.status).sort(), [200, 200, 200, 429]);
      const bloqueada = juntas.find((r) => r.status === 429);
      assert.match(bloqueada.body.erro, /Você já baixou 3 cópias nas últimas 24 horas\. Espere 24 horas/);
      assert.ok(bloqueada.body.esperarSegundos > 0);
      assert.equal((await baixar(bia)).status, 200);
      amb.relogio.avancar(24 * HORA + MIN);
      assert.equal((await baixar(ana)).status, 200);
    } finally {
      await amb.fechar();
    }
  });

  test('falha do servidor não gasta a vez', async () => {
    const amb = await criarAmbiente({ limites: { exclusao: { copiasPorDia: 1 } } });
    try {
      const ana = await amb.pessoa('ana');
      const { transacao } = amb.db;
      const { error } = console;
      amb.db.transacao = async () => {
        throw new Error('o banco falhou');
      };
      console.error = () => {};
      try {
        const r = await baixar(ana);
        assert.equal(r.status, 500);
        assert.equal(r.headers.get('content-disposition'), null);
      } finally {
        amb.db.transacao = transacao;
        console.error = error;
      }
      assert.equal((await baixar(ana)).status, 200);
      assert.equal((await baixar(ana)).status, 429);
    } finally {
      await amb.fechar();
    }
  });
});

test('conta com muitos dados: vem tudo, sem cortar, e só o que é dela', async () => {
  const amb = await criarAmbiente();
  try {
    const [ana, bia] = [await amb.pessoa('ana'), await amb.pessoa('bia')];
    const t0 = amb.relogio.agora - 400 * 24 * HORA;
    const POSTS = 1500;
    const INTERACOES = 5000;
    const PONTOS = 20_000;
    // Carga em massa: sem os gatilhos dos resumos (placar e contadores), que somam linha a linha e não entram na cópia.
    const gatilhos = (como) => amb.db.exec(['lancamentos', 'curtidas', 'comentarios'].map((t) => `ALTER TABLE ${t} ${como} TRIGGER USER;`).join(' '));
    await gatilhos('DISABLE');
    // Metade dos posts é da Bia. As curtidas, os comentários e os pontos também se dividem entre as duas.
    await amb.db.run(
      `INSERT INTO posts (usuario_id, url, titulo, descricao, rede, criado_em)
       SELECT CASE WHEN g <= @n THEN @ana::int ELSE @bia::int END, 'https://dev.to/x/' || g, 'Título ' || g, repeat('d', 400), 'devto', @t0::bigint + g FROM generate_series(1, @n * 2) g`,
      { n: POSTS, ana: ana.id, bia: bia.id, t0 },
    );
    const { menor } = await amb.db.get('SELECT MIN(id) AS menor FROM posts');
    await amb.db.run(
      `INSERT INTO comentarios (post_id, usuario_id, texto, criado_em)
       SELECT @menor::int + g % @p, CASE WHEN g % 2 = 0 THEN @ana::int ELSE @bia::int END, CASE WHEN g % 2 = 0 THEN 'da-ana ' ELSE 'da-bia ' END || repeat('ç', 900), @t0::bigint + g
       FROM generate_series(1, @n * 2) g`,
      { menor, p: POSTS * 2, n: INTERACOES, ana: ana.id, bia: bia.id, t0 },
    );
    await amb.db.run('INSERT INTO curtidas (post_id, usuario_id, criado_em) SELECT id, ?, criado_em FROM posts', [ana.id]);
    await amb.db.run(
      `INSERT INTO lancamentos (usuario_id, tipo, papel, pontos, post_id, criado_em)
       SELECT CASE WHEN g % 2 = 0 THEN @ana::int ELSE @bia::int END, 'curtir', 'engajador', 1, @menor::int + g % @p, @t0::bigint + g FROM generate_series(1, @n * 2) g`,
      { menor, p: POSTS * 2, n: PONTOS, ana: ana.id, bia: bia.id, t0 },
    );
    await gatilhos('ENABLE');
    const inicio = performance.now();
    const [r, enquanto] = await Promise.all([baixar(ana), bia.get('/api/auth/eu')]);
    const ms = performance.now() - inicio;
    assert.equal(r.status, 200);
    assert.equal(enquanto.status, 200);
    assert.deepEqual(
      [r.body.posts.length, r.body.comentarios.length, r.body.curtidas.length, r.body.pontos.lancamentos.length, r.body.pontos.saldo],
      [POSTS, INTERACOES, POSTS * 2, PONTOS, PONTOS],
    );
    assert.ok(!r.texto.includes('da-bia'));
    assert.ok(r.body.curtidas.every((c) => c.post.startsWith('Título ')));
    assert.ok(ms < 20_000, `demorou ${Math.round(ms)} ms`);
    console.log(`arquivo de ${(Buffer.byteLength(r.texto) / 1e6).toFixed(1)} MB em ${Math.round(ms)} ms`);
  } finally {
    await amb.fechar();
  }
});

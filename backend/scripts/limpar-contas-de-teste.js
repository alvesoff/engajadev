// Apaga do banco as contas de teste (@fumaca_..., @e2e_..., @print_...) e tudo que depende delas.
// Uso:  DATABASE_URL='<endereço do banco>' node scripts/limpar-contas-de-teste.js              só lista (igual a --dry-run)
//       DATABASE_URL='<endereço do banco>' node scripts/limpar-contas-de-teste.js --confirmar  apaga de verdade
// Conta com e-mail fora de .invalid pode ser de uma pessoa: fica, a não ser que o @usuário dela seja escrito em
//       --incluir-emails-reais=usuario1,usuario2
// Nunca apaga conta fora dos prefixos nem conta de quem administra. Tudo numa transação: se algo falhar, nada muda.
// Não aplica migrations e nunca mostra o endereço do banco nem o e-mail das contas. Detalhes em docs/operacao.md.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { abrirBanco, transacao, TRABALHO_LONGO } from '../src/db.js';
import { apagarResgates } from '../src/premios.js';
import { limparTexto } from '../src/registro.js';

export const PREFIXOS = ['fumaca_', 'e2e_', 'print_'];

const USO = `Uso: DATABASE_URL='<endereço do banco>' node scripts/limpar-contas-de-teste.js [--dry-run | --confirmar] [--incluir-emails-reais=usuario1,usuario2]
  --dry-run    só lista o que seria apagado (padrão)
  --confirmar  apaga de verdade
  --incluir-emails-reais=usuario1,usuario2
               inclui também estas contas, uma a uma, mesmo com e-mail fora de .invalid (sem isto, elas ficam)`;

// starts_with em vez de LIKE: no LIKE o "_" vale qualquer letra, e "e2e_" pegaria também @e2eX.
const NOS_PREFIXOS = `(${PREFIXOS.map(() => 'starts_with(lower(u.usuario), ?)').join(' OR ')})`;

// O que sai, na ordem de apagar. O que não está aqui (e venha a ser criado) sai pelo ON DELETE CASCADE de usuarios.
// notificacoes não tem chave estrangeira: as destas contas param de aparecer e a API apaga em até 30 dias.
const DOS_POSTS = 'post_id IN (SELECT id FROM posts WHERE usuario_id = ANY(@ids::int[]))';
const DA_PESSOA = 'usuario_id = ANY(@ids::int[])';
const DEPENDENTES = [
  ['curtidas', `${DA_PESSOA} OR ${DOS_POSTS}`],
  ['denuncias_comentarios', `${DA_PESSOA} OR comentario_id IN (SELECT id FROM comentarios WHERE ${DA_PESSOA} OR ${DOS_POSTS})`],
  ['comentarios', `${DA_PESSOA} OR ${DOS_POSTS}`],
  ['comentarios_apagados', `${DA_PESSOA} OR ${DOS_POSTS}`],
  ['denuncias', `${DA_PESSOA} OR ${DOS_POSTS}`],
  ['denuncias_perfis', `${DA_PESSOA} OR perfil_id = ANY(@ids::int[])`],
  ['resgates', DA_PESSOA],
  ['lancamentos', DA_PESSOA],
  ['seguidores', 'seguidor_id = ANY(@ids::int[]) OR seguido_id = ANY(@ids::int[])'],
  ['seguir_numeros', DA_PESSOA],
  ['fotos_perfil', DA_PESSOA],
  ['posts_removidos', DA_PESSOA],
  ['tokens_conta', DA_PESSOA],
  ['sessoes', DA_PESSOA],
  ['posts', DA_PESSOA],
];

/**
 * Lista (padrão) ou apaga (confirmar: true) as contas de teste.
 * Conta com e-mail fora de .invalid só entra se o @usuário estiver em incluirEmailsReais.
 * Devolve { contas, protegidas, emailsReais, totais }: as três primeiras são [{ id, usuario, emailDeTeste }]
 * (o que sai, quem administra e quem ficou pelo e-mail), totais é { tabela: linhas }.
 */
export async function limparContasDeTeste(db, { confirmar = false, incluirEmailsReais = [] } = {}) {
  const incluidas = new Set(incluirEmailsReais.map((u) => u.toLowerCase()));
  return transacao(db, async (tx) => {
    // Só listando, o próprio Postgres recusa qualquer escrita.
    if (!confirmar) await tx.exec('SET TRANSACTION READ ONLY');
    // Ao apagar, trava as contas antes de ver quem é admin: uma concessão feita ao mesmo tempo espera ou já aparece aqui.
    const achadas = await tx.all(
      `SELECT u.id, u.usuario, lower(u.email) AS email FROM usuarios u WHERE ${NOS_PREFIXOS} ORDER BY u.id${confirmar ? ' FOR UPDATE' : ''}`,
      PREFIXOS,
    );
    // Admin: quem tem a concessão e também quem está na última lista ADMIN_EMAILS que a API leu.
    const concedidos = new Set((await tx.all('SELECT usuario_id FROM admins_concedidos')).map((a) => a.usuario_id));
    const naLista = new Set((await tx.all('SELECT lower(email) AS email FROM admin_emails_vistos')).map((a) => a.email));
    const contas = [];
    const protegidas = [];
    const emailsReais = [];
    for (const { id, usuario, email } of achadas) {
      const admin = concedidos.has(id) || naLista.has(email);
      const emailDeTeste = email.endsWith('.invalid');
      const destino = admin ? protegidas : emailDeTeste || incluidas.has(usuario.toLowerCase()) ? contas : emailsReais;
      destino.push({ id, usuario, emailDeTeste });
    }
    // Nome pedido que não vai sair (erro de digitação, fora dos prefixos ou admin): para tudo em vez de apagar o resto.
    const saem = new Set(contas.map((c) => c.usuario.toLowerCase()));
    const faltam = [...incluidas].filter((u) => !saem.has(u));
    if (faltam.length) {
      throw new Error(`em --incluir-emails-reais, não é conta de teste que possa ser apagada (não existe, está fora dos prefixos ou administra o site): ${faltam.join(', ')}`);
    }

    const params = { ids: contas.map((c) => c.id) };
    const totais = {};
    for (const [tabela, onde] of DEPENDENTES) {
      // Prêmio pendente não vai ser entregue a ninguém: o estoque volta (como em excluir conta).
      if (confirmar && tabela === 'resgates') totais[tabela] = await apagarResgates(tx, params.ids);
      else totais[tabela] = confirmar
        ? (await tx.run(`DELETE FROM ${tabela} WHERE ${onde}`, params)).changes
        : (await tx.get(`SELECT COUNT(*) AS n FROM ${tabela} WHERE ${onde}`, params)).n;
    }
    if (confirmar && contas.length) {
      const { changes } = await tx.run('DELETE FROM usuarios WHERE id = ANY(@ids::int[])', params);
      if (changes !== contas.length) throw new Error(`Era para apagar ${contas.length} contas, mas seriam ${changes}. Nada foi apagado.`);
    }
    return { contas, protegidas, emailsReais, totais };
  }, TRABALHO_LONGO);
}

const ROTULOS = {
  posts: 'posts',
  curtidas: 'curtidas (feitas por elas ou nos posts delas)',
  comentarios: 'comentários (feitos por elas ou nos posts delas)',
  comentarios_apagados: 'registros de comentários apagados (delas ou nos posts delas)',
  denuncias: 'denúncias (feitas por elas ou nos posts delas)',
  denuncias_comentarios: 'denúncias de comentários (feitas por elas ou dos comentários que saem)',
  denuncias_perfis: 'denúncias de perfis (feitas por elas ou dos perfis delas)',
  resgates: 'resgates de prêmios',
  lancamentos: 'lançamentos de pontos',
  seguidores: 'linhas de seguir (quem elas seguem e quem segue elas)',
  fotos_perfil: 'fotos de perfil',
  posts_removidos: 'registros de pontos guardados de posts removidos',
  tokens_conta: 'links de conta por e-mail',
  sessoes: 'sessões',
};

export function relatorio({ contas, protegidas, emailsReais, totais }, confirmar) {
  const linhas = [
    ...protegidas.map((c) => `Mantida (administra o site): @${c.usuario} (id ${c.id})`),
    ...emailsReais.map((c) => `Mantida (o e-mail não é de teste, pode ser uma pessoa): @${c.usuario} (id ${c.id})`),
  ];
  if (!contas.length) return [...linhas, 'Nenhuma conta de teste para apagar.'].join('\n');
  linhas.push(`${confirmar ? 'Contas de teste apagadas' : 'Contas de teste que seriam apagadas'}: ${contas.length}`);
  for (const c of contas) linhas.push(`  @${c.usuario} (id ${c.id})${c.emailDeTeste ? '' : '  <- ATENÇÃO: o e-mail não é de teste (.invalid); incluída por --incluir-emails-reais'}`);
  linhas.push(confirmar ? 'Saiu junto:' : 'Sairia junto:');
  for (const [tabela, rotulo] of Object.entries(ROTULOS)) linhas.push(`  ${totais[tabela]} ${rotulo}`);
  linhas.push(confirmar ? 'Pronto.' : 'Nada foi apagado. Confira a lista e rode o mesmo comando com --confirmar para apagar.');
  return linhas.join('\n');
}

/** Roda o comando. Devolve { codigo, mensagem }: 0 = ok, 1 = falhou, 2 = uso errado. */
export async function executar({ args = [], env = process.env } = {}) {
  const INCLUIR = '--incluir-emails-reais';
  const estranho = args.find((a) => a !== '--dry-run' && a !== '--confirmar' && a !== INCLUIR && !a.startsWith(`${INCLUIR}=`));
  if (estranho) return { codigo: 2, mensagem: `Opção desconhecida. Nada foi apagado.\n${USO}` };
  const confirmar = args.includes('--confirmar');
  if (confirmar && args.includes('--dry-run')) return { codigo: 2, mensagem: `Use --dry-run ou --confirmar, não os dois. Nada foi apagado.\n${USO}` };
  const nomes = args.filter((a) => a.startsWith(INCLUIR)).map((a) => a.slice(INCLUIR.length + 1).split(',').map((u) => u.trim().replace(/^@/, '')));
  // Sem os nomes a opção não vale: "todas" apagaria pessoas que ninguém conferiu.
  if (nomes.flat().some((u) => !/^\w+$/.test(u))) {
    return { codigo: 2, mensagem: `Escreva os @usuários um a um: ${INCLUIR}=usuario1,usuario2. Nada foi apagado.\n${USO}` };
  }
  if (!env.DATABASE_URL) return { codigo: 2, mensagem: `Falta o DATABASE_URL (o endereço do banco).\n${USO}` };
  let db;
  try {
    db = await abrirBanco({ url: env.DATABASE_URL, migrar: false });
    return { codigo: 0, mensagem: relatorio(await limparContasDeTeste(db, { confirmar, incluirEmailsReais: nomes.flat() }), confirmar) };
  } catch (e) {
    return { codigo: 1, mensagem: `Falhou, nada foi apagado: ${limparTexto(e.message || e.code || 'sem mensagem')}` };
  } finally {
    await db?.fechar();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = await executar({ args: process.argv.slice(2) });
  (r.codigo === 0 ? console.log : console.error)(r.mensagem);
  process.exitCode = r.codigo;
}

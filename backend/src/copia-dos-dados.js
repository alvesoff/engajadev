/**
 * Cópia dos próprios dados: tudo o que o banco guarda de uma pessoa, num objeto que vira um arquivo JSON legível.
 *
 * TABELAS e FORA_DA_COPIA cobrem o banco inteiro, coluna por coluna. O que está em `copia` sai no arquivo; o que não sai
 * tem o motivo escrito. test/copia-dos-dados.test.js compara com o banco e falha quando uma migration cria tabela ou
 * coluna que não está aqui: decida se ela entra na cópia ou explique por que não.
 */
import { transacao } from './db.js';
import { erro } from './erros.js';

// De um post de outra pessoa sai só o título: nem o id, nem o link, nem quem postou.
const TITULO_DO_POST = '(SELECT p.titulo FROM posts p WHERE p.id = t.post_id)';
// O comentário denunciado pode já ter sido apagado: aí o post dele está em comentarios_apagados.
const TITULO_DO_POST_DO_COMENTARIO = `(SELECT p.titulo FROM posts p WHERE p.id = COALESCE(
  (SELECT c.post_id FROM comentarios c WHERE c.id = t.comentario_id), (SELECT a.post_id FROM comentarios_apagados a WHERE a.comentario_id = t.comentario_id)))`;
const imagem = (base64) => base64 && `data:image/jpeg;base64,${base64.replace(/\s/g, '')}`;
const E_A_PESSOA = 'É a própria pessoa: diz só de quem é a linha.';

/**
 * Tabela -> { onde, ordem, copia, fora }.
 * onde: quais linhas são da pessoa (@id, @email). copia: coluna -> nome no arquivo, ou [nome, SQL, arrumar] quando o valor muda.
 * Coluna que termina em _em ou _ate é data e sai por extenso.
 */
export const TABELAS = {
  usuarios: {
    onde: 't.id = @id',
    copia: {
      id: 'id',
      nome: 'nome',
      usuario: 'usuario',
      email: 'email',
      bio: 'bio',
      criado_em: 'contaCriadaEm',
      termos_versao: 'termosVersao',
      termos_aceitos_em: 'termosAceitosEm',
    },
    fora: {
      senha_hash: 'É segredo: nem embaralhada a senha sai do servidor.',
      excluido_em: 'Só existe em conta excluída, que não consegue entrar para pedir a cópia.',
    },
  },
  // As imagens vão dentro do arquivo, prontas para abrir: basta colar o texto na barra de endereço do navegador.
  fotos_perfil: {
    onde: 't.usuario_id = @id',
    copia: {
      pequena: ['pequena', "encode(t.pequena, 'base64')", imagem],
      grande: ['grande', "encode(t.grande, 'base64')", imagem],
      enviada_em: 'enviadaEm',
    },
    fora: { usuario_id: E_A_PESSOA, nome: 'É só o endereço da imagem no site. A própria imagem vai na cópia.' },
  },
  posts: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: {
      id: 'id',
      titulo: 'titulo',
      descricao: 'descricao',
      url: 'endereco',
      rede: 'rede',
      criado_em: 'publicadoEm',
      editado_em: 'editadoEm',
      removido_em: 'removidoEm',
      removido_motivo: 'removidoPor',
      n_curtidas: 'curtidasRecebidas',
      n_comentarios: 'comentariosRecebidos',
    },
    fora: { usuario_id: E_A_PESSOA, removido_por: 'Aponta para quem da equipe removeu. O arquivo diz só se foi a pessoa ou a moderação.' },
  },
  // O que a rede informou sobre os posts da pessoa: título, descrição e, no GitHub, os dados do repositório.
  previas: {
    onde: 'EXISTS (SELECT 1 FROM posts p WHERE p.id = t.post_id AND p.usuario_id = @id)',
    ordem: 't.post_id DESC',
    copia: { post_id: ['post', TITULO_DO_POST], titulo: 'titulo', descricao: 'descricao', repositorio: ['repositorio', 't.repositorio'], buscada_em: 'buscadaEm' },
    fora: { tentativas: 'Controle interno: quantas vezes o servidor tentou buscar a prévia.' },
  },
  comentarios: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: { id: 'id', texto: 'texto', post_id: ['post', TITULO_DO_POST], criado_em: 'comentadoEm' },
    fora: { usuario_id: E_A_PESSOA },
  },
  // O texto do comentário apagado saiu do banco: resta só isto.
  comentarios_apagados: {
    onde: 't.usuario_id = @id',
    ordem: 't.comentario_id DESC',
    copia: { comentario_id: 'id', post_id: ['post', TITULO_DO_POST], pontuou: ['pontuou', 't.pontuou = 1'], criado_em: 'comentadoEm', apagado_em: 'apagadoEm' },
    fora: { usuario_id: E_A_PESSOA },
  },
  curtidas: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: { id: 'id', post_id: ['post', TITULO_DO_POST], ativa: ['valendo', 't.ativa = 1'], criado_em: 'curtidoEm' },
    fora: { usuario_id: E_A_PESSOA },
  },
  lancamentos: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: { id: 'id', tipo: 'tipo', papel: 'papel', pontos: 'pontos', post_id: ['post', TITULO_DO_POST], criado_em: 'ganhosEm' },
    fora: {
      usuario_id: E_A_PESSOA,
      ref_tipo: 'Controle interno para estornar os pontos. O `tipo` já diz de onde eles vieram.',
      ref_id: 'Aponta para a curtida ou o comentário que deu os pontos, que pode ser de outra pessoa.',
    },
  },
  // Pontos que saíram de lancamentos quando a moderação removeu o post, e que voltam se ele voltar.
  posts_removidos: {
    onde: 't.usuario_id = @id',
    ordem: 't.removido_em DESC, t.post_id DESC',
    copia: {
      post_id: ['post', TITULO_DO_POST],
      removido_em: 'removidoEm',
      // Só os campos que também saem em lancamentos: a linha guardada aponta para a curtida ou o comentário de outra pessoa.
      lancamentos: [
        'pontos',
        't.lancamentos',
        (linhas, data) => linhas.map((l) => ({ id: l.id, tipo: l.tipo, papel: l.papel, pontos: l.pontos, ganhosEm: data(l.criado_em) })),
      ],
    },
    fora: { usuario_id: E_A_PESSOA },
  },
  resgates: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: {
      id: 'id',
      premio_id: ['premio', '(SELECT p.nome FROM premios p WHERE p.id = t.premio_id)'],
      custo: 'custo',
      status: 'status',
      post_id: ['post', TITULO_DO_POST],
      destaque_ate: 'destaqueAte',
      criado_em: 'pedidoEm',
      atualizado_em: 'atualizadoEm',
    },
    fora: { usuario_id: E_A_PESSOA, chave: 'Código técnico do pedido, só para não cobrar duas vezes quando a conexão cai.' },
  },
  // Só as que a pessoa fez. As feitas contra os posts dela não entram: ver NAO_ENTRA.
  denuncias: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: {
      id: 'id',
      post_id: ['post', TITULO_DO_POST],
      motivo: 'motivo',
      detalhe: 'detalhe',
      criado_em: 'denunciadoEm',
      resolvida_em: 'analisadaEm',
      resultado: 'resultado',
    },
    fora: { usuario_id: E_A_PESSOA, resolvida_por: 'Aponta para quem da equipe analisou.' },
  },
  denuncias_comentarios: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: {
      id: 'id',
      motivo: 'motivo',
      detalhe: 'detalhe',
      criado_em: 'denunciadoEm',
      resolvida_em: 'analisadaEm',
      resultado: 'resultado',
    },
    fora: {
      usuario_id: E_A_PESSOA,
      comentario_id: 'Aponta para o comentário de outra pessoa. No lugar dele sai o título do post em que ele estava.',
      resolvida_por: 'Aponta para quem da equipe analisou.',
    },
  },
  denuncias_perfis: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: {
      id: 'id',
      motivo: 'motivo',
      detalhe: 'detalhe',
      criado_em: 'denunciadoEm',
      resolvida_em: 'analisadaEm',
      resultado: 'resultado',
    },
    fora: {
      usuario_id: E_A_PESSOA,
      perfil_id: 'Aponta para outra pessoa. O arquivo diz que houve a denúncia, mas não de quem era o perfil.',
      resolvida_por: 'Aponta para quem da equipe analisou.',
    },
  },
  // Só o que a pessoa fez. De quem a segue sai só o número: a linha desligada contaria que alguém deixou de segui-la.
  seguidores: {
    onde: 't.seguidor_id = @id',
    ordem: 't.id DESC',
    copia: { criado_em: 'seguiuEm', ativa: ['valendo', 't.ativa = 1'] },
    fora: {
      id: 'Número interno, só para ordenar as listas. A data já diz a ordem.',
      seguidor_id: E_A_PESSOA,
      seguido_id: 'Aponta para outra pessoa. O arquivo diz quando a pessoa seguiu alguém, mas não quem.',
    },
  },
  seguir_numeros: { onde: 't.usuario_id = @id', copia: { seguidores: 'seguidores', seguindo: 'seguindo' }, fora: { usuario_id: E_A_PESSOA } },
  // Aviso de quem seguiu e depois desfez fica no banco, mas não aparece no sino nem aqui: contaria que alguém deixou de seguir.
  // LIMIT 1 em vez de EXISTS, como em src/seguir.js: com EXISTS o Postgres podia ler os seguidores do site inteiro.
  notificacoes: {
    onde: `t.usuario_id = @id AND (t.tipo <> 'seguidor'
      OR (SELECT 1 FROM seguidores s WHERE s.seguidor_id = t.ref_id AND s.seguido_id = t.usuario_id AND s.ativa = 1 LIMIT 1) IS NOT NULL)`,
    ordem: 't.id DESC',
    copia: { id: 'id', tipo: 'tipo', post_id: ['post', TITULO_DO_POST], criado_em: 'recebidaEm', lida_ate: 'lidaAte' },
    fora: { usuario_id: E_A_PESSOA, ref_id: 'Aponta para outra pessoa, para o comentário dela ou para o resgate, que já está em resgates.' },
  },
  sessoes: {
    onde: 't.usuario_id = @id',
    ordem: 't.criado_em DESC',
    copia: { criado_em: 'entrouEm', expira_em: 'valeAte' },
    fora: { usuario_id: E_A_PESSOA, token_hash: 'É segredo: o código da sessão, mesmo embaralhado. Serve só para marcar qual é este aparelho.' },
  },
  tokens_conta: {
    onde: 't.usuario_id = @id',
    ordem: 't.criado_em DESC',
    copia: { tipo: 'para', email_novo: 'emailNovo', criado_em: 'pedidoEm', expira_em: 'valeAte', usado_em: 'encerradoEm' },
    fora: { usuario_id: E_A_PESSOA, token_hash: 'É segredo: o código do link, mesmo embaralhado.' },
  },
  admins_concedidos: { onde: 't.usuario_id = @id', copia: { concedido_em: 'desde' }, fora: { usuario_id: E_A_PESSOA } },
  // Só para quem administra: o cadastro não confirma o e-mail, e sem isto alguém descobriria se um endereço está na lista.
  admin_emails_vistos: {
    onde: 'lower(t.email) = lower(@email) AND EXISTS (SELECT 1 FROM admins_concedidos a WHERE a.usuario_id = @id)',
    copia: { visto_em: 'emailNaListaDesde' },
    fora: { email: 'É o e-mail da conta, que já está no começo do arquivo.' },
  },
  admin_acoes: {
    onde: 't.admin_id = @id',
    ordem: 't.id DESC',
    copia: { id: 'id', acao: 'acao', campos: 'campos', criado_em: 'feitaEm' },
    fora: { admin_id: E_A_PESSOA, alvo_id: 'É o número do registro mexido, que pode ser de outra pessoa.' },
  },
  regras_override: {
    onde: 't.alterado_por = @id',
    ordem: 't.chave',
    copia: { chave: 'regra', valor: 'valor', alterado_em: 'mudadaEm' },
    fora: { alterado_por: E_A_PESSOA },
  },
};

/** Tabelas que não entram na cópia, com o motivo. */
export const FORA_DA_COPIA = {
  previa_imagens: 'É a capa que a própria rede mostra para qualquer pessoa. O endereço do post, que leva a ela, já vai em posts.',
  premios: 'É o catálogo, igual para todo mundo. O nome do prêmio que a pessoa trocou vai em resgates.',
  placar_geral: 'É um resumo calculado de lancamentos, que vai inteiro na cópia.',
  placar_semana: 'É um resumo calculado de lancamentos, que vai inteiro na cópia.',
  placar_semana_janela: 'Guarda só o começo e o fim da semana do placar: nenhum dado de pessoa.',
  migracoes: 'Controle das mudanças do banco: nenhum dado de pessoa.',
};

/** O que fica de fora, dito para quem abre o arquivo. */
const NAO_ENTRA = [
  'A sua senha e os códigos de acesso, por segurança. O site guarda só versões embaralhadas deles.',
  'O seu endereço IP, porque o site não o grava no banco de dados.',
  'Dados de outras pessoas. Dos posts em que você interagiu, sai só o título. De quem você segue, de quem segue você e dos perfis que você denunciou, não sai o nome.',
  'Denúncias que outras pessoas fizeram do seu perfil, dos seus posts e dos seus comentários, para proteger quem denunciou.',
  'Avisos de quem seguiu você e depois deixou de seguir. Eles também não aparecem no sino.',
  'Os e-mails trocados com a equipe e os registros técnicos das empresas de hospedagem. Peça pelo contato da página de Privacidade.',
];

const E_DATA = /_(em|ate)$/;

/** Data legível e que outro programa também lê: 2026-11-19T12:00:00-03:00, no horário do site. */
export function dataLegivel(ms, fusoMin) {
  if (ms === null || ms === undefined) return null;
  const doisDigitos = (n) => String(n).padStart(2, '0');
  const fuso = Math.abs(fusoMin);
  const local = new Date(ms + fusoMin * 60_000).toISOString().slice(0, 19);
  return `${local}${fusoMin < 0 ? '-' : '+'}${doisDigitos(Math.floor(fuso / 60))}:${doisDigitos(fuso % 60)}`;
}

/**
 * Tudo o que o site guarda de `usuario`. `sessaoHash` é o código da sessão deste pedido, só para marcar "esteAparelho".
 * Se a senha mudou, a sessão acabou ou a conta foi excluída depois de a senha ser conferida, o pedido não vale (401).
 * Lê tudo do mesmo instante do banco: o que mudar no meio do caminho não deixa o arquivo pela metade.
 */
export async function copiaDosDados(ctx, usuario, sessaoHash) {
  const fuso = ctx.regras().periodo.fusoHorarioMinutos;
  const data = (ms) => dataLegivel(ms, fuso);
  const params = { id: usuario.id, email: usuario.email, sessao: sessaoHash, agora: ctx.agora() };

  return transacao(ctx.db, async (tx) => {
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const ainda = await tx.get(
      `SELECT u.senha_hash FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = @sessao AND u.id = @id AND s.expira_em > @agora AND u.excluido_em IS NULL`,
      params,
    );
    if (ainda?.senha_hash !== usuario.senha_hash) throw erro(401, 'Sua sessão mudou enquanto o pedido era feito. Entre de novo e tente outra vez.');

    const ler = async (tabela, extras = {}) => {
      const { onde, ordem, copia } = TABELAS[tabela];
      const colunas = Object.entries(copia).map(([coluna, saida]) => {
        const [nome, sql, arrumar] = Array.isArray(saida) ? saida : [saida, `t.${coluna}`];
        return { nome, sql, arrumar: arrumar ?? (E_DATA.test(coluna) ? data : null) };
      });
      for (const [nome, sql] of Object.entries(extras)) colunas.push({ nome, sql });
      const linhas = await tx.all(
        `SELECT ${colunas.map((c) => `${c.sql} AS "${c.nome}"`).join(', ')} FROM ${tabela} t WHERE ${onde}${ordem ? ` ORDER BY ${ordem}` : ''}`,
        params,
      );
      const mudam = colunas.filter((c) => c.arrumar);
      for (const l of linhas) for (const c of mudam) l[c.nome] = c.arrumar(l[c.nome], data);
      return linhas;
    };

    const [{ email, termosVersao, termosAceitosEm, ...perfil }] = await ler('usuarios');
    const lancamentos = await ler('lancamentos');
    const resgates = await ler('resgates');
    const somar = (linhas, campo) => linhas.reduce((s, l) => s + l[campo], 0);
    const ganhos = somar(lancamentos, 'pontos');
    const trocados = somar(resgates.filter((r) => r.status !== 'cancelado'), 'custo');

    return {
      sobre: {
        oQueE: 'Cópia de tudo o que o EngajaDev guarda sobre você.',
        geradaEm: data(params.agora),
        oQueNaoEntra: NAO_ENTRA,
      },
      perfil,
      foto: (await ler('fotos_perfil'))[0] ?? null,
      email,
      aceiteDosTermos: { versao: termosVersao, aceitoEm: termosAceitosEm },
      posts: await ler('posts'),
      previasDosPosts: await ler('previas'),
      comentarios: await ler('comentarios'),
      comentariosApagados: await ler('comentarios_apagados'),
      curtidas: await ler('curtidas'),
      pontos: { ganhos, trocados, saldo: ganhos - trocados, lancamentos, guardadosDePostsRemovidos: await ler('posts_removidos') },
      resgates,
      denunciasQueVoceFez: {
        posts: await ler('denuncias'),
        comentarios: await ler('denuncias_comentarios', { post: TITULO_DO_POST_DO_COMENTARIO }),
        perfis: await ler('denuncias_perfis'),
      },
      // Sem linha em seguir_numeros, a pessoa nunca seguiu nem foi seguida.
      seguir: { ...((await ler('seguir_numeros'))[0] ?? { seguidores: 0, seguindo: 0 }), vocePassouASeguir: await ler('seguidores') },
      notificacoes: await ler('notificacoes'),
      sessoes: await ler('sessoes', { aberta: 't.expira_em > @agora::bigint', esteAparelho: 't.token_hash = @sessao' }),
      linksPedidosPorEmail: await ler('tokens_conta'),
      administracao: {
        acesso: await ler('admins_concedidos'),
        listaDeAdmins: await ler('admin_emails_vistos'),
        acoes: await ler('admin_acoes'),
        regrasMudadas: await ler('regras_override'),
      },
    };
  });
}

/**
 * Cópia dos próprios dados: tudo o que o banco guarda de uma pessoa, num objeto que vira um arquivo JSON legível.
 *
 * TABELAS e FORA_DA_COPIA cobrem o banco inteiro, coluna por coluna. O que está em `copia` sai no arquivo; o que não sai
 * tem o motivo escrito. test/copia-dos-dados.test.js compara com o banco e falha quando uma migration cria tabela ou
 * coluna que não está aqui: decida se ela entra na cópia ou explique por que não.
 */
import { transacao } from './db.js';

// De um post de outra pessoa sai só o título: nem o id, nem o link, nem quem postou.
const TITULO_DO_POST = '(SELECT p.titulo FROM posts p WHERE p.id = t.post_id)';
const E_A_PESSOA = 'É a própria pessoa: diz só de quem é a linha.';

/**
 * Tabela -> { onde, ordem, copia, fora }.
 * onde: quais linhas são da pessoa (@id, @email). copia: coluna -> nome no arquivo, ou [nome, SQL] quando o valor muda.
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
  comentarios: {
    onde: 't.usuario_id = @id',
    ordem: 't.id DESC',
    copia: { id: 'id', texto: 'texto', post_id: ['post', TITULO_DO_POST], criado_em: 'comentadoEm' },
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
    fora: { usuario_id: E_A_PESSOA },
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
  admin_emails_vistos: {
    onde: 'lower(t.email) = lower(@email)',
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
  'Dados de outras pessoas. Dos posts em que você interagiu, sai só o título.',
  'Denúncias que outras pessoas fizeram dos seus posts, para proteger quem denunciou.',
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
 * Lê tudo do mesmo instante do banco: o que mudar no meio do caminho não deixa o arquivo pela metade.
 */
export async function copiaDosDados(ctx, usuario, sessaoHash) {
  const fuso = ctx.regras().periodo.fusoHorarioMinutos;
  const params = { id: usuario.id, email: usuario.email, sessao: sessaoHash, agora: ctx.agora() };

  return transacao(ctx.db, async (tx) => {
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const ler = async (tabela, extras = {}) => {
      const { onde, ordem, copia } = TABELAS[tabela];
      const colunas = Object.entries(copia).map(([coluna, saida]) => {
        const [nome, sql] = Array.isArray(saida) ? saida : [saida, `t.${coluna}`];
        return { nome, sql, data: E_DATA.test(coluna) };
      });
      for (const [nome, sql] of Object.entries(extras)) colunas.push({ nome, sql });
      const linhas = await tx.all(
        `SELECT ${colunas.map((c) => `${c.sql} AS "${c.nome}"`).join(', ')} FROM ${tabela} t WHERE ${onde}${ordem ? ` ORDER BY ${ordem}` : ''}`,
        params,
      );
      const datas = colunas.filter((c) => c.data).map((c) => c.nome);
      for (const l of linhas) for (const nome of datas) l[nome] = dataLegivel(l[nome], fuso);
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
        geradaEm: dataLegivel(params.agora, fuso),
        oQueNaoEntra: NAO_ENTRA,
      },
      perfil,
      email,
      aceiteDosTermos: { versao: termosVersao, aceitoEm: termosAceitosEm },
      posts: await ler('posts'),
      comentarios: await ler('comentarios'),
      curtidas: await ler('curtidas'),
      pontos: { ganhos, trocados, saldo: ganhos - trocados, lancamentos },
      resgates,
      denunciasQueVoceFez: await ler('denuncias'),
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

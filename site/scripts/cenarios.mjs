// Telas e estados que as auditorias abrem (estouro e acessibilidade): [nome, rota, ação opcional, só a partir de (px)]
export const clicar = (seletor) => async (p) => {
  await p.locator(seletor).first().click();
  await p.waitForTimeout(250);
};
export const preencher = (pares, enviar) => async (p) => {
  for (const [sel, valor] of pares) await p.fill(sel, valor);
  if (enviar) await p.locator(enviar).first().click();
  await p.waitForTimeout(250);
};
// espera a rede simulada responder (?rede=falha: REDE_NORMAL ms) ou passar do aviso de conexão lenta (?rede=lenta: DEMORA ms)
export const depois = (acao, ms) => async (p) => {
  await acao(p);
  await p.waitForTimeout(ms);
};
const COMENTARIO = 'Usei o cache remoto do Turborepo e caiu de 9 para 3 minutos.';
const comentarPagina = preencher([['#coment-build-monorepo-texto', COMENTARIO]], '.comentar-caixa button[type=submit]');
const comentarGaveta = preencher([['#coment-build-monorepo-texto', COMENTARIO]], ':is(.comentar-barra, .engajar) button[type=submit]');
const resgatar = async (p) => {
  await clicar('.premios__lista button:not([disabled])')(p);
  await clicar('button:has-text("Confirmar resgate")')(p);
};

export const CENARIOS = [
  ['inicio', '/'],
  ['login', '/entrar'],
  ['login-erros', '/entrar', clicar('form button[type=submit]')],
  ['cadastro-1', '/cadastro'],
  ['cadastro-1-erros', '/cadastro', clicar('form button[type=submit]')],
  ['cadastro-2', '/cadastro?etapa=2'],
  ['cadastro-2-erros', '/cadastro?etapa=2', preencher([['#cad-usuario', 'biaramos']], 'form button[type=submit]')],
  ['cadastro-3', '/cadastro?etapa=3'],
  ['cadastro-3-erros', '/cadastro?etapa=3', preencher([['#cad-post-link', 'https://exemplo.com/post'], ['#cad-post-descricao', 'x'.repeat(600)]], 'form button[type=submit]')],
  ['cadastro-3-previa', '/cadastro?etapa=3', preencher([['#cad-post-link', 'https://dev.to/ana/internationalization-accessibility-typescript'], ['#cad-post-titulo', 'Understanding internationalization-ready accessibility patterns for enterprise TypeScript libraries']])],
  ['confirmar-email', '/confirmar-email#token=abc', depois(async () => {}, 900)],
  ['confirmar-email-vencido', '/confirmar-email?token=expirado', depois(async () => {}, 900)],
  ['confirmar-email-sem-link', '/confirmar-email'],
  ['conta-email-erros', '/conta', async (p) => {
    await clicar('button:has-text("Trocar e-mail")')(p);
    await clicar('button:has-text("Enviar link ao e-mail novo")')(p);
  }],
  ['conta-senha-erros', '/conta', async (p) => {
    await clicar('button:has-text("Trocar senha")')(p);
    await clicar('form button:has-text("Trocar senha")')(p);
  }],
  ['feed', '/feed'],
  ['feed-carregando', '/feed?estado=carregando'],
  ['feed-vazio', '/feed?estado=vazio'],
  ['feed-erro', '/feed?estado=erro'],
  ['feed-aviso', '/p/build-monorepo', clicar('.acao-pts')],
  ['gaveta-post', '/feed/p/build-monorepo'],
  ['detalhe', '/p/build-monorepo'],
  ['detalhe-carregando', '/p/build-monorepo?estado=carregando'],
  ['detalhe-erro', '/p/build-monorepo?estado=erro'],
  ['detalhe-vazio', '/p/build-monorepo?estado=vazio'],
  ['detalhe-comentarios-carregando', '/p/build-monorepo?comentarios=carregando'],
  ['detalhe-comentarios-erro', '/p/build-monorepo?comentarios=erro'],
  ['detalhe-ver-mais', '/p/build-monorepo', depois(clicar('button:has-text("Ver mais comentários")'), 500)],
  ['detalhe-ver-mais-lenta', '/p/build-monorepo?rede=lenta', clicar('button:has-text("Ver mais comentários")')],
  ['detalhe-ver-mais-falha', '/p/build-monorepo?rede=falha', depois(clicar('button:has-text("Ver mais comentários")'), 1200)],
  ['gaveta-ver-mais-falha', '/feed/p/build-monorepo?rede=falha', depois(clicar('button:has-text("Ver mais comentários")'), 1200)],
  ['postar', '/postar'],
  ['postar-conferir', '/postar?estado=conferir'],
  ['postar-limite', '/postar?estado=limite'],
  ['postar-link', '/postar', preencher([['#postar-link, input[type=url]', 'https://www.linkedin.com/posts/internationalization-accessibility-typescript-libraries']])],
  ['perfil', '/u/biaramos'],
  ['perfil-vazio', '/u/biaramos?estado=vazio'],
  ['meu-perfil-vazio', '/u/anasouza?estado=vazio'],
  ['meu-perfil', '/u/anasouza'],
  ['meu-perfil-atividade', '/u/anasouza', clicar('#perfil-aba-atividade')],
  ['perfil-carregando', '/u/biaramos?estado=carregando'],
  ['perfil-erro', '/u/biaramos?estado=erro'],
  ['perfil-seguidores', '/u/biaramos/seguidores'],
  ['perfil-seguidores-ver-mais', '/u/biaramos/seguidores', depois(clicar('button:has-text("Ver mais pessoas")'), 500)],
  ['perfil-seguidores-ver-mais-falha', '/u/biaramos/seguidores?rede=falha', depois(clicar('button:has-text("Ver mais pessoas")'), 1200)],
  ['perfil-seguidores-carregando', '/u/biaramos/seguidores?lista=carregando'],
  ['perfil-seguidores-erro', '/u/biaramos/seguidores?lista=erro'],
  ['perfil-seguidores-vazio', '/u/pedrocosta/seguidores'],
  ['meu-perfil-seguindo', '/u/anasouza/seguindo'],
  ['meu-perfil-seguindo-vazio', '/u/anasouza/seguindo?lista=vazio'],
  ['placar', '/placar'],
  ['placar-erro', '/placar?estado=erro'],
  ['placar-vazio', '/placar?estado=vazio'],
  ['placar-geral-vazio', '/placar?estado=vazio', clicar('[role="tab"]:has-text("Geral") >> visible=true')],
  ['placar-criador', '/placar', clicar('button:has-text("Criador") >> visible=true')],
  ['placar-geral', '/placar', clicar('[role="tab"]:has-text("Geral") >> visible=true')],
  ['placar-lider', '/placar?placar=lider'],
  ['premios', '/premios'],
  ['premios-vazio', '/premios?estado=vazio'],
  ['premios-sem-catalogo', '/premios?estado=sem-premios'],
  ['premios-sem-resgates', '/premios?estado=sem-premios', clicar('button:has-text("Meus resgates") >> visible=true')],
  ['premios-meus-resgates', '/premios', clicar('[role="tab"]:has-text("Meus resgates")')],
  ['premios-carregando', '/premios?estado=carregando'],
  ['premios-erro', '/premios?estado=erro'],
  ['premios-modal', '/premios', clicar('.premios__lista button:not([disabled])')],
  ['carteira', '/carteira'],
  ['carteira-carregando', '/carteira?estado=carregando'],
  ['carteira-vazio', '/carteira?estado=vazio'],
  ['carteira-erro', '/carteira?estado=erro'],
  ['como-pontuar', '/como-pontuar'],
  ['conta', '/conta'],
  ['notificacoes', '/notificacoes'],
  ['notificacoes-vazio', '/notificacoes?estado=vazio'],
  ['notificacoes-erro', '/notificacoes?estado=erro'],
  ['historico-painel', '/carteira', clicar('.coracao__botao'), 768],
  ['historico-painel-feed', '/feed', clicar('.coracao__botao'), 768],
  ['historico-painel-vazio', '/como-pontuar?estado=vazio', clicar('.coracao__botao'), 768],
  ['historico-painel-erro', '/como-pontuar?estado=erro', clicar('.coracao__botao'), 768],
  ['admin', '/admin/regras'],
  ['admin-erros', '/admin/regras', preencher([['[id="regra-pontos.comentar"]', '0'], ['[id="regra-periodo.inicioSemanaHora"]', '25']])],
  ['admin-confirmar', '/admin/regras', preencher([['[id="regra-limites.postsPorDia"]', '6']], 'button:has-text("Revisar e aplicar")')],
  ['admin-resgates', '/admin/resgates'],
  ['admin-resgates-carregando', '/admin/resgates?estado=carregando'],
  ['admin-resgates-vazio', '/admin/resgates?estado=vazio'],
  ['admin-resgates-erro', '/admin/resgates?estado=erro'],
  ['admin-resgates-entregues', '/admin/resgates', clicar('.chips button:nth-child(2)')],
  ['admin-resgates-confirmar', '/admin/resgates', clicar('button[aria-label^="Cancelar o resgate"]')],
  ['admin-resgates-falha', '/admin/resgates?rede=falha', depois(async (p) => {
    await clicar('button[aria-label^="Marcar como entregue"]')(p);
    await clicar('.modal .btn--primario')(p);
  }, 1200)],
  ['admin-denuncias', '/admin/denuncias'],
  ['admin-denuncias-vazio', '/admin/denuncias?estado=vazio'],
  ['admin-denuncias-erro', '/admin/denuncias?estado=erro'],
  ['admin-denuncias-remover', '/admin/denuncias', clicar('button[aria-label^="Remover post"]')],
  ['admin-denuncias-remover-comentario', '/admin/denuncias', clicar('button[aria-label^="Remover comentário"]')],
  ['admin-posts-removidos', '/admin/denuncias', clicar('.chips button:nth-child(2)')],
  ['admin-posts-removidos-devolver', '/admin/denuncias', async (p) => {
    await clicar('.chips button:nth-child(2)')(p);
    await clicar('button[aria-label^="Devolver ao feed"]')(p);
  }],
  ['admin-denuncias-limpar-perfil', '/admin/denuncias', clicar('button[aria-label^="Limpar perfil"]')],
  ['admin-premios', '/admin/premios'],
  ['admin-premios-vazio', '/admin/premios?estado=vazio'],
  ['admin-premios-erro', '/admin/premios?estado=erro'],
  ['admin-premios-editar', '/admin/premios', clicar('button[aria-label^="Editar"]')],
  ['admin-premios-criar-erros', '/admin/premios', async (p) => {
    await clicar('button:has-text("Criar prêmio")')(p);
    await clicar('.gaveta button:has-text("Post em destaque")')(p);
    await clicar('.gaveta .btn--primario')(p);
  }],
  // quem administra: o botão Admin no topo e "Remover post" no post
  ['feed-de-quem-administra', '/feed?admin'],
  ['detalhe-de-quem-administra', '/p/build-monorepo?admin'],
  ['denunciar', '/p/build-monorepo', clicar('button:has-text("Denunciar")')],
  ['denunciar-erros', '/p/build-monorepo', async (p) => {
    await clicar('button:has-text("Denunciar")')(p);
    await clicar('.modal .btn--primario')(p);
  }],
  ['denunciar-perfil', '/u/biaramos', clicar('button:has-text("Denunciar")')],
  ['denunciar-na-gaveta', '/feed/p/build-monorepo', clicar('button:has-text("Denunciar") >> visible=true')],
  ['apagar-comentario', '/p/open-source-sem-medo', clicar('button[aria-label="Apagar seu comentário"]')],
  ['denunciar-comentario', '/p/open-source-sem-medo', clicar('button[aria-label^="Denunciar o comentário"]')],
  ['remover-post', '/p/build-monorepo?admin', clicar('button:has-text("Remover post")')],
  ['padrao', '/padrao'],
  ['nao-encontrada', '/essa-pagina-nao-existe'],
  ['termos', '/termos'],
  ['privacidade', '/privacidade'],
  ['esqueci-senha', '/esqueci-senha'],
  ['esqueci-senha-erros', '/esqueci-senha', clicar('form button[type=submit]')],
  ['esqueci-senha-enviado', '/esqueci-senha', depois(preencher([['#esqueci-email', 'ana@exemplo.com']], 'form button[type=submit]'), 900)],
  ['redefinir-senha', '/redefinir-senha#token=exemplo'],
  ['redefinir-senha-erros', '/redefinir-senha#token=exemplo', preencher([['#redefinir-senha', 'senha-nova-1'], ['#redefinir-confirmar', 'outra']], 'form button[type=submit]')],
  ['redefinir-senha-sem-link', '/redefinir-senha'],
  // ?token (e não #token): só o # mudando, o navegador não recarrega e a tela ficaria no estado do cenário anterior
  ['redefinir-senha-pronta', '/redefinir-senha?token=exemplo', depois(preencher([['#redefinir-senha', 'senha-nova-1'], ['#redefinir-confirmar', 'senha-nova-1']], 'form button[type=submit]'), 900)],
  ['redefinir-senha-vencido', '/redefinir-senha?token=expirado', depois(preencher([['#redefinir-senha', 'senha-nova-1'], ['#redefinir-confirmar', 'senha-nova-1']], 'form button[type=submit]'), 900)],
  // Lote 20: envio com rede lenta e com falha (o texto fica, o botão vira "Tentar de novo")
  ['comentar-lenta', '/p/build-monorepo?rede=lenta', depois(comentarPagina, 1800)],
  ['gaveta-comentar-lenta', '/feed/p/build-monorepo?rede=lenta', depois(comentarGaveta, 1800)],
  ['comentar-falha', '/p/build-monorepo?rede=falha', depois(comentarPagina, 1200)],
  ['gaveta-comentar-falha', '/feed/p/build-monorepo?rede=falha', depois(comentarGaveta, 1200)],
  ['curtir-falha', '/p/build-monorepo?rede=falha', depois(clicar('.acao-pts[aria-pressed="false"]'), 1200)],
  ['postar-lenta', '/postar?estado=conferir&rede=lenta', depois(clicar('button:has-text("Publicar")'), 1800)],
  ['postar-falha', '/postar?estado=conferir&rede=falha', depois(clicar('button:has-text("Publicar")'), 1200)],
  ['cadastro-3-falha', '/cadastro?etapa=3&rede=falha', depois(preencher([['#cad-post-link', 'https://dev.to/ana/filas-no-node'], ['#cad-post-titulo', 'Filas no Node sem dor de cabeça']], 'form button[type=submit]'), 1200)],
  ['premios-lenta', '/premios?rede=lenta', depois(resgatar, 1800)],
  ['premios-falha', '/premios?rede=falha', depois(resgatar, 1200)],
];

// Coerência dos vazios: nenhum número da tela contradiz o estado. Para cada vazio, o que NÃO pode aparecer
// (no texto visível e nos nomes dos botões). A auditoria de estouro confere em todas as larguras.
export const COERENCIA_VAZIO = {
  'feed-vazio': [[/Você engajou em/, 'progresso do dia num feed sem posts'], [/[1-9]\d* comentários?/, 'contagem de comentários sem post']],
  'detalhe-vazio': [[/Comentar, [1-9]\d* comentários?/, 'balão com comentários e "Ninguém comentou ainda"'], [/[1-9]\d* comentários?\b/, 'comentários contados no vazio'], [/[1-9]\d*\s*×\s*3 pts/, 'pontos de comentário no vazio']],
  'perfil-vazio': [[/Posts\s+[1-9]/, 'posts no número e "ainda não postou"'], [/Criador\s+\d+º/, 'posição de criador sem post'], [/Postou “/, 'atividade de post sem post']],
  'meu-perfil-vazio': [[/Posts\s+[1-9]/, 'posts no número e "ainda não postou"'], [/Criador\s+\d+º/, 'posição de criador sem post'], [/Postou “/, 'atividade de post sem post']],
  'placar-vazio': [[/\d+º(?!\s*lugar)/, 'posição num placar vazio'], [/\d+º\s*lugar[:,]\s*(?!\s|ninguém ainda|Pode ser você)/, 'pessoa no pódio de um placar vazio'], [/Faltam \d+/, '"faltam X pts" num placar vazio']],
  'premios-vazio': [[/^Busca: $/m, '"Nenhum prêmio encontrado" com a busca vazia']],
  'carteira-vazio': [[/\b[1-9]\d*\/20\b/, 'curtidas de hoje com extrato vazio'], [/\b[1-9]\d*\/10\b/, 'comentários de hoje com extrato vazio'], [/\+[1-9][\d.]* hoje/, 'ganho de hoje com extrato vazio'], [/\+[1-9][\d.]* de \+/, 'pontos de hoje com extrato vazio'], [/Saldo [1-9]/, 'saldo com extrato vazio'], [/^[1-9][\d.]*\s*pts$/m, 'saldo com extrato vazio']],
  'admin-resgates-vazio': [[/[1-9]\d* ?resgates? por atender/, 'total por atender com a fila vazia']],
  'admin-denuncias-vazio': [[/[1-9]\d* ?ite(m|ns) para conferir/, 'total para conferir com a fila vazia']],
  'admin-premios-vazio': [[/[1-9]\d* prêmios? no catálogo/, 'prêmios contados no vazio']],
  'notificacoes-vazio': [[/Começaram a seguir você/, 'seguidores com o histórico vazio'], [/Nos seus posts/, 'posts com o histórico vazio']],
};

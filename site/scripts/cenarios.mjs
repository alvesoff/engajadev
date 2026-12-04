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

export const CENARIOS = [
  ['login', '/entrar'],
  ['login-erros', '/entrar', clicar('form button[type=submit]')],
  ['cadastro-1', '/cadastro'],
  ['cadastro-1-erros', '/cadastro', clicar('form button[type=submit]')],
  ['cadastro-2', '/cadastro?etapa=2'],
  ['cadastro-2-erros', '/cadastro?etapa=2', preencher([['#cad-usuario', 'biaramos'], ['#cad-rede-linkedin', 'instagram.com/nao-e-linkedin']], 'form button[type=submit]')],
  ['cadastro-3', '/cadastro?etapa=3'],
  ['cadastro-3-erros', '/cadastro?etapa=3', preencher([['#cad-post-link', 'https://exemplo.com/post'], ['#cad-post-descricao', 'x'.repeat(200)]], 'form button[type=submit]')],
  ['cadastro-3-previa', '/cadastro?etapa=3', preencher([['#cad-post-link', 'https://dev.to/ana/internationalization-accessibility-typescript'], ['#cad-post-titulo', 'Understanding internationalization-ready accessibility patterns for enterprise TypeScript libraries']])],
  ['feed', '/feed'],
  ['feed-carregando', '/feed?estado=carregando'],
  ['feed-vazio', '/feed?estado=vazio'],
  ['feed-erro', '/feed?estado=erro'],
  ['feed-aviso', '/feed', clicar('.acao-pts')],
  ['gaveta-post', '/feed/p/build-monorepo'],
  ['detalhe', '/p/build-monorepo'],
  ['detalhe-carregando', '/p/build-monorepo?estado=carregando'],
  ['detalhe-erro', '/p/build-monorepo?estado=erro'],
  ['detalhe-vazio', '/p/build-monorepo?estado=vazio'],
  ['postar', '/postar'],
  ['postar-conferir', '/postar?estado=conferir'],
  ['postar-limite', '/postar?estado=limite'],
  ['postar-espera', '/postar?estado=cooldown'],
  ['postar-primeiro', '/postar?estado=primeiro'],
  ['postar-link', '/postar', preencher([['#postar-link, input[type=url]', 'https://www.linkedin.com/posts/internationalization-accessibility-typescript-libraries']])],
  ['perfil', '/u/biaramos'],
  ['perfil-vazio', '/u/biaramos?estado=vazio'],
  ['meu-perfil', '/u/anasouza'],
  ['placar', '/placar'],
  ['placar-erro', '/placar?estado=erro'],
  ['placar-vazio', '/placar?estado=vazio'],
  ['placar-criador', '/placar', clicar('button:has-text("Criador") >> visible=true')],
  ['premios', '/premios'],
  ['premios-vazio', '/premios?estado=vazio'],
  ['premios-modal', '/premios', clicar('.grade-premios button:not([disabled])')],
  ['carteira', '/carteira'],
  ['carteira-carregando', '/carteira?estado=carregando'],
  ['carteira-vazio', '/carteira?estado=vazio'],
  ['carteira-erro', '/carteira?estado=erro'],
  ['notificacoes', '/notificacoes'],
  ['notificacoes-vazio', '/notificacoes?estado=vazio'],
  ['notificacoes-erro', '/notificacoes?estado=erro'],
  ['sino-painel', '/carteira', clicar('.sino__botao'), 1080],
  ['admin', '/admin/regras'],
  ['admin-erros', '/admin/regras', preencher([['[id="regra-pontos.comentar"]', '99'], ['[id="regra-reset.diario"]', '25:99']])],
  ['admin-confirmar', '/admin/regras', preencher([['[id="regra-limites.curtidas"]', '25']], 'button:has-text("Revisar e aplicar")')],
  ['padrao', '/padrao'],
  ['nao-encontrada', '/essa-pagina-nao-existe'],
];

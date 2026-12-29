/** Lê uma lista separada por vírgulas (ADMIN_EMAILS). */
export const lista = (valor) =>
  String(valor ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

const limpo = (valor) => String(valor ?? '').trim();
const EMAIL = /^[^\s@<>"',;:()]+@([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i;
/**
 * O e-mail de quem cria a conta ou troca de e-mail: a regra de cima, mais o que existe em endereço de verdade (o apóstrofo
 * de o'brien e letras de qualquer escrita, antes e depois do @). Fora ficam os sinais que fariam dele uma lista ou um
 * "Nome <endereço>", letra invisível e domínio que não existe (dois pontos seguidos, ponto no fim, hífen na ponta).
 */
export const emailDeConta = (v) => /^[^\s\p{C}@<>",;:()[\]\\]+@(?:[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?\.)+\p{L}(?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?$/u.test(v);
// "nome@dominio" ou "Nome <nome@dominio>", os dois formatos que o Resend aceita.
const remetenteValido = (v) => EMAIL.test(v) || EMAIL.test(v.match(/^[^<>]+<([^<>]+)>$/)?.[1] ?? '');

/**
 * Domínio próprio do site, sem o www: é o que se verifica no Resend. Nulo sem SITE_URL, no servidor local e nos
 * endereços emprestados da hospedagem (*.vercel.app), de onde ninguém manda e-mail.
 */
function dominioProprio(siteUrl) {
  const nome = URL.canParse(siteUrl) ? new URL(siteUrl).hostname.replace(/^www\./, '') : '';
  return /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(nome) && !/\.(vercel\.app|onrender\.com|localhost|local)$/.test(nome) ? nome : null;
}

/**
 * Os valores de domínio e e-mail da API, num lugar só. Quem publica preenche SITE_URL e CONTATO_EMAIL; o remetente sai
 * do domínio de SITE_URL (nao-responda@dominio), a não ser que EMAIL_REMETENTE diga outro. Vazio quando não há valor:
 * nada é inventado. Espaço ou quebra de linha colados junto não contam.
 */
export function identidadeDoAmbiente(env) {
  const siteUrl = limpo(env.SITE_URL);
  const dominio = dominioProprio(siteUrl);
  const contato = limpo(env.CONTATO_EMAIL);
  return {
    siteUrl,
    remetente: limpo(env.EMAIL_REMETENTE) || (dominio ? `EngajaDev <nao-responda@${dominio}>` : ''),
    contato: EMAIL.test(contato) ? contato : '',
    chaveResend: limpo(env.RESEND_API_KEY),
  };
}

/**
 * Confere as variáveis de ambiente antes de subir. Em produção, falta de configuração
 * para o servidor com uma mensagem clara, em vez de subir de um jeito inseguro.
 * Devolve a lista de problemas (vazia = tudo certo).
 */
export function problemasDoAmbiente(env) {
  const { siteUrl } = identidadeDoAmbiente(env);
  const problemas = [];
  if (env.NODE_ENV === 'production') {
    if (!env.DATABASE_URL) problemas.push('DATABASE_URL não foi definida: em produção o banco precisa ser um Postgres.');
    if (!env.TRUST_PROXY) problemas.push('TRUST_PROXY não foi definida: sem ela os limites por IP valem para o site inteiro.');
    if (!env.PROXY_SEGREDO) {
      problemas.push('PROXY_SEGREDO não foi definida: sem ela qualquer um chama a API direto e inventa o IP (burla os limites por IP).');
    }
  }
  if (env.PROXY_SEGREDO && env.PROXY_SEGREDO.length < 32) problemas.push('PROXY_SEGREDO precisa ter pelo menos 32 caracteres.');
  if (env.DATABASE_URL && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
    problemas.push('DATABASE_URL precisa começar com postgres:// ou postgresql://.');
  }
  const transporte = env.EMAIL_TRANSPORTE || (env.NODE_ENV === 'production' ? 'resend' : 'console');
  if (!['resend', 'console'].includes(transporte)) problemas.push('EMAIL_TRANSPORTE aceita só "resend" ou "console".');
  if (env.NODE_ENV === 'production' && transporte === 'console') {
    problemas.push('EMAIL_TRANSPORTE=console em produção: os e-mails, com os links de senha nova, iriam para o log. Use resend.');
  }
  if (siteUrl && !/^https?:\/\/[^/]+\/?$/.test(siteUrl)) problemas.push('SITE_URL precisa ser um endereço como https://site.com.');
  if (env.NODE_ENV === 'production' && /^http:\/\//.test(siteUrl)) {
    problemas.push('SITE_URL em produção precisa ser https (os links dos e-mails e o cookie da sessão dependem disso).');
  }
  return problemas;
}

/**
 * O que falta para o e-mail funcionar. Não impede a API de subir (o resto do site funciona),
 * mas os links de senha nova não chegam enquanto faltar.
 */
export function avisosDoAmbiente(env) {
  const avisos = [];
  const { siteUrl, remetente, contato, chaveResend } = identidadeDoAmbiente(env);
  const transporte = env.EMAIL_TRANSPORTE || (env.NODE_ENV === 'production' ? 'resend' : 'console');
  if (transporte === 'resend' && !chaveResend) avisos.push('RESEND_API_KEY não foi definida: os e-mails (senha nova e confirmação de e-mail novo) não vão ser enviados.');
  if (transporte === 'resend' && !remetente) avisos.push('os e-mails estão sem remetente: preencha SITE_URL com o domínio próprio (o remetente sai dele) ou defina EMAIL_REMETENTE.');
  // Os dois avisos abaixo não mostram o valor: pode ser uma chave colada no campo errado.
  if (transporte === 'resend' && remetente && !remetenteValido(remetente)) avisos.push('EMAIL_REMETENTE não parece um remetente (ex.: EngajaDev <nao-responda@seu-dominio>): o Resend vai recusar os e-mails.');
  if (limpo(env.CONTATO_EMAIL) && !contato) avisos.push('CONTATO_EMAIL não parece um e-mail e foi ignorado: os avisos por e-mail saem sem o contato.');
  if (env.NODE_ENV === 'production' && !siteUrl) avisos.push('SITE_URL não foi definida: nenhum e-mail com link é enviado até ela existir (para não mandar link para localhost).');
  // Os limites de tentativas (entrar, senha, e-mail) ficam na memória do processo: com mais de um, cada um conta
  // sozinho e quem ataca ganha N vezes mais tentativas.
  const processos = Number(env.WEB_CONCURRENCY || 1);
  if (processos > 1) avisos.push(`WEB_CONCURRENCY=${env.WEB_CONCURRENCY}: os limites de tentativas ficam na memória de cada processo e valem por ${processos}. Rode a API com 1 processo e 1 instância (docs/deploy.md).`);
  return avisos;
}

export function conferirAmbiente(env) {
  for (const a of avisosDoAmbiente(env)) console.warn(`[configuração] ${a}`);
  const problemas = problemasDoAmbiente(env);
  if (!problemas.length) return;
  for (const p of problemas) console.error(`[configuração] ${p}`);
  process.exit(1);
}

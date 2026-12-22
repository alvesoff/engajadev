/** Lê uma lista separada por vírgulas (ADMIN_EMAILS). */
export const lista = (valor) =>
  String(valor ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

/**
 * Confere as variáveis de ambiente antes de subir. Em produção, falta de configuração
 * para o servidor com uma mensagem clara, em vez de subir de um jeito inseguro.
 * Devolve a lista de problemas (vazia = tudo certo).
 */
export function problemasDoAmbiente(env) {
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
  if (env.SITE_URL && !/^https?:\/\/[^/]+\/?$/.test(env.SITE_URL)) problemas.push('SITE_URL precisa ser um endereço como https://site.com.');
  if (env.NODE_ENV === 'production' && env.SITE_URL && /^http:\/\//.test(env.SITE_URL)) {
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
  const transporte = env.EMAIL_TRANSPORTE || (env.NODE_ENV === 'production' ? 'resend' : 'console');
  if (transporte === 'resend' && !env.RESEND_API_KEY) avisos.push('RESEND_API_KEY não foi definida: os e-mails (senha nova e confirmação de e-mail novo) não vão ser enviados.');
  if (transporte === 'resend' && !env.EMAIL_REMETENTE) avisos.push('EMAIL_REMETENTE não foi definido (ex.: EngajaDev <nao-responda@seu-dominio>).');
  if (env.NODE_ENV === 'production' && !env.SITE_URL) avisos.push('SITE_URL não foi definida: nenhum e-mail com link é enviado até ela existir (para não mandar link para localhost).');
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

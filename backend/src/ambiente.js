/** Lê uma lista separada por vírgulas (ADMIN_EMAILS, CORS_ORIGENS). */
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
  }
  if (env.DATABASE_URL && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
    problemas.push('DATABASE_URL precisa começar com postgres:// ou postgresql://.');
  }
  for (const origem of lista(env.CORS_ORIGENS)) {
    if (!/^https?:\/\/[^/]+$/.test(origem.replace(/\/$/, ''))) problemas.push(`CORS_ORIGENS: "${origem}" não é um endereço como https://site.com.`);
  }
  if (env.COOKIE_SAMESITE && !['lax', 'none'].includes(env.COOKIE_SAMESITE)) {
    problemas.push('COOKIE_SAMESITE aceita só "lax" ou "none".');
  }
  if (env.COOKIE_SAMESITE === 'none' && env.NODE_ENV !== 'production') {
    problemas.push('COOKIE_SAMESITE=none só funciona com NODE_ENV=production (o cookie precisa sair com Secure).');
  }
  return problemas;
}

export function conferirAmbiente(env) {
  const problemas = problemasDoAmbiente(env);
  if (!problemas.length) return;
  for (const p of problemas) console.error(`[configuração] ${p}`);
  process.exit(1);
}

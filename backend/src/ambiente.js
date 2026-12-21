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
  return problemas;
}

export function conferirAmbiente(env) {
  const problemas = problemasDoAmbiente(env);
  if (!problemas.length) return;
  for (const p of problemas) console.error(`[configuração] ${p}`);
  process.exit(1);
}

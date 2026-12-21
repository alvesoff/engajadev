/**
 * Versão em vigor dos Termos de uso e da Política de privacidade (a data da última mudança, como no site).
 * Ao mudar o texto no site, mude aqui também: quem aceitou uma versão anterior passa a ter o aceite pendente.
 */
export const TERMOS_VERSAO = '2026-12-18';

/** O aceite de uma pessoa, como a própria pessoa vê. */
export const aceiteDosTermos = (u) => ({
  versao: u.termos_versao ?? null,
  aceitoEm: u.termos_aceitos_em ?? null,
  pendente: u.termos_versao !== TERMOS_VERSAO,
});

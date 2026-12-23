import { isIP } from 'node:net';

/**
 * Finais de nome que só existem dentro de uma rede (ou que não existem na internet, por norma): um link assim não
 * abre para quem vê o post e, no servidor, apontaria para a rede interna.
 */
const FINAIS_INTERNOS = ['localhost', 'localdomain', 'local', 'internal', 'intranet', 'private', 'corp', 'home', 'lan', 'home.arpa', 'test', 'invalid', 'onion'];

/**
 * Diz se o host de um link (já lido por `new URL`) é um IP escrito ou um nome de rede interna.
 * O `new URL` já troca as formas disfarçadas de IPv4 (http://2130706433, 0x7f.1, 0177.0.0.1) pela forma comum.
 * Só olha o texto, sem DNS: um nome público que aponta para um IP interno passa aqui, e quem for abrir o link
 * precisa conferir o IP na hora de conectar.
 */
export function hostInterno(hostname) {
  const host = String(hostname).toLowerCase().replace(/\.+$/, '');
  if (isIP(host.replace(/^\[|\]$/g, ''))) return true;
  return FINAIS_INTERNOS.some((fim) => host === fim || host.endsWith(`.${fim}`));
}

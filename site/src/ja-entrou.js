// Sinal de que alguém já entrou neste navegador. A raiz (/) precisa saber antes de a API responder (na Render ela dorme e
// leva perto de um minuto): com o sinal, espera a sessão; sem ele, a página pública abre na hora. É só um "1", sem nome,
// conta nem token, e não dá acesso a nada: quem diz se há sessão continua sendo o servidor.
export const CHAVE_JA_ENTROU = 'engajadev:ja-entrou';

export function jaEntrouAqui() {
  try {
    return localStorage.getItem(CHAVE_JA_ENTROU) === '1';
  } catch {
    return false; // navegador que bloqueia o armazenamento: vale a página pública
  }
}

export function lembrarEntrada(entrou) {
  try {
    if (entrou) localStorage.setItem(CHAVE_JA_ENTROU, '1');
    else localStorage.removeItem(CHAVE_JA_ENTROU);
  } catch {
    // sem armazenamento, sem sinal
  }
}

// A tela que está para abrir neste endereço: na raiz, quem já entrou aqui espera o Feed.
export const telaEsperada = (pathname) => (pathname === '/' && jaEntrouAqui() ? '/feed' : pathname);

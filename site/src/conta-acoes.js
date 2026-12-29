// Ações de troca de e-mail (a recuperação de senha é a tela RecuperarSenha). No modo api vão ao backend (servidor, de fonte-api.js); no modo
// exemplo são simuladas aqui, só na memória da página, com os mesmos erros que o servidor devolveria:
// token "expirado" (ou "usado") é link vencido; o e-mail "ocupado@exemplo.com" já tem conta.
import { EU } from './dados.js';
import { API, servidor } from './fonte.js';

const espera = (ms = 500) => new Promise((r) => setTimeout(r, ms));
const falha = (message, extra = {}) => Object.assign(new Error(message), extra);
const LINK_VENCIDO = 'Este link não vale mais: ele expirou ou já foi usado. Peça a troca do e-mail de novo.';
const tokenRuim = (token) => !token || /^(expirado|usado)$/i.test(token);

const simulado = {
  async mudarEmail({ senhaAtual, emailNovo }) {
    await espera();
    if (EU.email && emailNovo.toLowerCase() === EU.email.toLowerCase()) throw falha('Este já é o seu e-mail.', { status: 400, campo: 'emailNovo' });
    if (emailNovo.toLowerCase() === 'ocupado@exemplo.com') throw falha('Já existe uma conta com este e-mail.', { status: 409, campo: 'email' });
    if (!senhaAtual) throw falha('Informe sua senha atual.', { status: 400, campo: 'senhaAtual' });
    EU.emailPendente = emailNovo;
    return { emailNovo };
  },
  async cancelarTrocaEmail() {
    await espera();
    EU.emailPendente = null;
  },
  async confirmarEmail({ token }) {
    await espera();
    if (tokenRuim(token)) throw falha(LINK_VENCIDO, { status: 400, campo: 'token' });
    return { email: 'novo@exemplo.com' };
  },
};

export const acoesConta = () => (API ? servidor : simulado);

/**
 * Os e-mails que o EngajaDev manda, um por função. Cada uma devolve { para, assunto, texto, html }.
 * Os links usam o endereço do site (SITE_URL, que chega aqui como `siteUrl`); o token vai no #fragmento,
 * que o navegador não manda ao servidor do site (não cai nos logs). Nenhum e-mail leva dado além do
 * necessário: nome de quem recebe, @usuario e, quando precisa, o e-mail novo.
 */
import { mensagemComLink } from './email.js';

// O que fazer se não foi a pessoa: com CONTATO_EMAIL, o endereço certo; sem ele, a frase geral (nunca um e-mail inventado).
const naoFoiVoce = (contato) =>
  contato
    ? `Não foi você? Escreva o quanto antes para ${contato}. Este endereço não recebe respostas.`
    : 'Não foi você? Fale com quem administra o EngajaDev o quanto antes. Este endereço não recebe respostas.';

const primeiroNome = (nome) => String(nome).trim().split(/\s+/)[0] || String(nome);

export function emailSenhaNova({ para, nome, siteUrl, token }) {
  return mensagemComLink({
    para,
    assunto: 'Crie uma senha nova no EngajaDev',
    previa: 'O link vale por 1 hora.',
    saudacao: `Oi, ${primeiroNome(nome)}.`,
    paragrafos: [
      'Recebemos um pedido para criar uma senha nova na sua conta do EngajaDev.',
      'Para continuar, use o botão abaixo. O link vale por 1 hora e só funciona uma vez.',
    ],
    rotuloLink: 'Criar senha nova',
    link: `${siteUrl}/redefinir-senha#token=${token}`,
    rodape: 'Não foi você? Ignore este e-mail: sua senha continua a mesma.',
  });
}

export function emailConfirmarEmailNovo({ para, nome, usuario, siteUrl, token }) {
  return mensagemComLink({
    para,
    assunto: 'Confirme seu e-mail novo no EngajaDev',
    previa: `Confirme para usar este endereço na conta @${usuario}. O link vale por 24 horas.`,
    saudacao: `Oi, ${primeiroNome(nome)}.`,
    paragrafos: [
      `Pediram para usar este endereço como e-mail da conta @${usuario} no EngajaDev.`,
      'Para confirmar a troca, use o botão abaixo. O link vale por 24 horas e só funciona uma vez.',
    ],
    rotuloLink: 'Confirmar e-mail novo',
    link: `${siteUrl}/confirmar-email#token=${token}`,
    rodape: 'Não foi você? Ignore este e-mail: nada muda na conta.',
  });
}

export function emailAvisoTrocaPedida({ para, nome, usuario, emailNovo, siteUrl }) {
  return mensagemComLink({
    para,
    assunto: 'Pediram para trocar o e-mail da sua conta no EngajaDev',
    previa: `Pedido de troca para ${emailNovo}. Se não foi você, troque a senha.`,
    saudacao: `Oi, ${primeiroNome(nome)}.`,
    paragrafos: [
      `Alguém conectado na conta @${usuario} pediu para trocar o e-mail dela para ${emailNovo}. A troca só vale se esse endereço confirmar.`,
      'Não foi você? Entre na conta e troque a senha agora: isso cancela a troca e desconecta os outros aparelhos. Em Minha conta também dá para cancelar só a troca.',
    ],
    rotuloLink: 'Abrir Minha conta',
    link: `${siteUrl}/conta`,
    rodape: 'Foi você? Não precisa fazer nada neste e-mail: falta só confirmar no endereço novo.',
  });
}

export function emailAvisoEmailMudou({ para, nome, usuario, emailNovo, siteUrl, contato }) {
  return mensagemComLink({
    para,
    assunto: 'O e-mail da sua conta no EngajaDev mudou',
    previa: `A conta @${usuario} agora usa ${emailNovo}.`,
    saudacao: `Oi, ${primeiroNome(nome)}.`,
    paragrafos: [
      `O e-mail da conta @${usuario} no EngajaDev agora é ${emailNovo}. Daqui em diante, entre com ele.`,
      naoFoiVoce(contato),
    ],
    rotuloLink: 'Abrir o EngajaDev',
    link: `${siteUrl}/entrar`,
    rodape: 'Foi você? Não precisa fazer nada: este aviso só confirma a troca.',
  });
}

export function emailContaExcluida({ para, nome, usuario, siteUrl, contato }) {
  return mensagemComLink({
    para,
    assunto: 'Sua conta no EngajaDev foi excluída',
    previa: `A conta @${usuario} foi excluída e seus dados pessoais foram apagados.`,
    saudacao: `Oi, ${primeiroNome(nome)}.`,
    paragrafos: [
      `A conta @${usuario} no EngajaDev foi excluída a pedido de quem estava conectado nela. Seu nome, @usuário, e-mail, bio, senha, comentários, curtidas e pontos foram apagados, e seus posts saíram do ar.`,
      `As cópias de segurança ainda podem ter esses dados por até 30 dias, e o endereço dos links que você postou continua guardado. Os detalhes estão na Política de privacidade: ${siteUrl}/privacidade`,
      naoFoiVoce(contato),
    ],
    rotuloLink: 'Abrir o EngajaDev',
    link: `${siteUrl}/entrar`,
    rodape: 'Foi você? Não precisa fazer nada: este aviso só confirma a exclusão. Para voltar, é só criar uma conta nova.',
  });
}

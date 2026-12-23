/** Os cinco e-mails com dados de exemplo (para a prévia e para os testes). Nada aqui é de gente de verdade. */
import { emailSenhaNova, emailConfirmarEmailNovo, emailAvisoTrocaPedida, emailAvisoEmailMudou, emailContaExcluida } from './emails.js';

const base = { nome: 'Ana Souza', usuario: 'ana', siteUrl: 'https://engajadev.exemplo' };
const token = 'TOKEN_DE_EXEMPLO_abcdefghijklmnopqrstuvwxyz0123456789';

export function emailsDeExemplo() {
  return {
    'senha-nova': emailSenhaNova({ ...base, para: 'ana@exemplo.com', token }),
    'confirmar-email-novo': emailConfirmarEmailNovo({ ...base, para: 'ana.nova@exemplo.com', token }),
    'aviso-troca-pedida': emailAvisoTrocaPedida({ ...base, para: 'ana@exemplo.com', emailNovo: 'ana.nova@exemplo.com' }),
    'aviso-email-mudou': emailAvisoEmailMudou({ ...base, para: 'ana@exemplo.com', emailNovo: 'ana.nova@exemplo.com' }),
    'conta-excluida': emailContaExcluida({ ...base, para: 'ana@exemplo.com' }),
  };
}

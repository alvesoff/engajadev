# Segurança

## Quem administra (`ADMIN_EMAILS`)

O cadastro não confirma o e-mail. Por isso a lista `ADMIN_EMAILS` sozinha não dá admin: se valesse só pelo e-mail, quem cadastrasse o endereço da dona antes dela (com a lista já posta) viraria admin.

Como a API trata isso:

- Ao subir, ela grava no banco (tabelas `admins_concedidos` e `admin_emails_vistos`, migration 5) a concessão de admin **só para contas que já existiam** quando o e-mail apareceu na lista pela primeira vez.
- Admin = concessão gravada **e** e-mail da conta ainda na lista. Tirar da lista (ou trocar o e-mail da conta) revoga no próximo boot, ou na hora para quem trocou de e-mail.
- E-mail da lista sem conta fica pendente: não concede nada a quem se cadastrar depois. A API escreve uma linha no log de boot, com o e-mail mascarado, pedindo para criar a conta primeiro e reiniciar (Deploy).
- Fluxo seguro: a dona cria a conta, depois põe `ADMIN_EMAILS` e faz o Deploy. Detalhes em [deploy.md](deploy.md#quem-administra-admin_emails).

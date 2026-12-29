# Excluir a própria conta

Direito da pessoa: em **Minha conta > Excluir conta** (só no modo api) ela exclui a conta e os dados pessoais saem do banco. A API é `DELETE /api/conta` com `{ "senha": "..." }` (`backend/src/rotas/conta.js`).

## Proteções

- **Senha**: sem a senha certa nada acontece (400, campo `senha`). Quem pegou um aparelho já conectado não exclui a conta sem saber a senha.
- **Limite de tentativas**: 5 senhas erradas por conta em 15 minutos, depois 429 com `Retry-After`. A tentativa é contada antes do hash da senha, então pedidos simultâneos não passam do limite; a senha certa limpa a contagem.
- **CSRF**: a rota passa pelo `protegerApi` como toda rota que muda dados (pedido com `Sec-Fetch-Site` `cross-site` ou `same-site` leva 403) e o cookie é `SameSite=Lax`.
- **Aviso por e-mail**: depois da exclusão sai um e-mail para o endereço antigo ("Sua conta no EngajaDev foi excluída"), para quem não pediu perceber.

## O que acontece com cada dado

A linha da pessoa em `usuarios` **fica**, mas sem nada pessoal: é uma conta "excluída" (`excluido_em` preenchido, migration 9). Ela é necessária porque os posts removidos (que bloqueiam o link) e os pontos que outras pessoas ganharam continuam apontando para ela.

| Dado | O que acontece |
|---|---|
| Nome, @usuário, e-mail, bio, senha, aceite dos termos | Trocados por valores neutros: `Conta excluída`, `excluida-<id>`, `excluida-<id>-<parte sorteada>@excluida.invalid`, bio vazia, senha invalidada (`!`), termos vazios. O @usuário e o e-mail antigos ficam livres para outra pessoa |
| Sessões (todos os aparelhos), links de e-mail pendentes, concessão de admin | Apagados. O cookie é limpo na resposta |
| E-mail em `admin_emails_vistos` (só de quem está no `ADMIN_EMAILS`) | Apagado. Fica um resumo com a hora em que ele entrou na lista, para uma conta nova com o mesmo e-mail não contar como a antiga. O resumo é feito com uma chave derivada do `PROXY_SEGREDO`: quem lê o banco não descobre o e-mail testando endereços. Ele some quando o e-mail sai do `ADMIN_EMAILS`, e trocar o `PROXY_SEGREDO` invalida os resumos antigos |
| Posts | Saem do ar como quando a pessoa remove um post (`removido_motivo = 'autor'`), sem título nem descrição. **O link continua bloqueado**: repostar o mesmo link faria todo mundo pontuar de novo pelo mesmo post. As denúncias abertas desses posts são fechadas. A prévia do link (título, descrição e imagem buscados na rede) é apagada na hora |
| Comentários e curtidas feitos por ela | Apagados, junto com o registro dos comentários que ela já tinha apagado (só ids e horas) |
| Denúncias que ela fez | Apagadas, de posts e de comentários. As abertas contra os comentários dela são fechadas |
| Notificações que ela recebeu | Apagadas |
| Foto de perfil | Apagada na hora. O endereço da imagem passa a dar 404 |
| Quem ela segue e quem a segue | Apagado dos dois lados, junto com os avisos de que ela começou a seguir alguém. Ela sai das listas e os números das outras pessoas diminuem na hora |
| Notificações que outras pessoas receberam por curtida ou comentário dela | Somem na hora: a notificação não guarda quem agiu. Se outras pessoas também curtiram, a linha fica só com elas |
| Pontos dela (livro-razão e Top Geral) | Apagados, junto com os guardados de um post que a moderação removeu. Ela sai de todos os placares |
| Carteira e resgates | Resgates pendentes são cancelados e **o estoque do prêmio volta**; todos os resgates dela são apagados junto com a carteira. Prêmio já entregue não tem como ser devolvido |
| Pontos que **outras pessoas** ganharam com ela (curtida ou comentário dela em post alheio, curtida ou comentário em post dela) | **Ficam.** Foram ganhos de verdade e o saldo de ninguém muda por causa da saída de outra pessoa |
| Perfil público `/api/usuarios/<@usuário>` | 404 |
| Entrar e "Esqueci a senha" | A conta excluída não entra (401) e não recebe e-mail de recuperação |

## Cópias de segurança

A exclusão tira os dados do banco na hora, mas não das cópias já feitas. Para eles saírem também de lá, há duas tarefas em `docs/operacao.md`: [apagar as cópias antigas](operacao.md#apagar-as-cópias-antigas), toda semana, e [repetir as exclusões](operacao.md#repetir-as-exclusões-depois-de-restaurar), sempre que uma cópia for restaurada. Nenhuma roda sozinha.

Para saber quem excluir de novo, o backup guarda fora do banco uma lista com o número da conta e as datas em que ela foi criada e excluída. Sem nome, @usuário nem e-mail.

## Quem é admin

Pode excluir a própria conta como qualquer pessoa, e a concessão de admin é apagada junto.

> **Atenção: o único admin não consegue excluir a conta.** A API recusa (409, "Você é a única pessoa admin…") e nada muda. Isso evita deixar o sistema sem admin. Para sair, primeiro dê o acesso a outra pessoa: ela cria a conta, o e-mail e o @ dela entram no `ADMIN_EMAILS` (Render) e o operador faz o **Deploy**; só então o primeiro admin exclui a conta.
>
> Se mesmo assim ficar sem admin (por exemplo, a conta foi excluída direto no banco, ou o e-mail saiu do `ADMIN_EMAILS`), o sistema fica **sem admin até o operador recriar a conta, pôr o e-mail e o @ dela no `ADMIN_EMAILS` e fazer Deploy**. A concessão só vale para a conta com esse e-mail e esse @, que já existia quando o e-mail entrou na lista (veja `docs/deploy.md`, "Quem administra").

## No site

O botão "Excluir minha conta" abre um diálogo (foco na senha, Esc e "Cancelar" fecham) que lista o que será apagado e pede a senha. Se der certo, a página recarrega em `/entrar?conta=excluida`, com o aviso de que a conta foi excluída. Se falhar, a mensagem do servidor aparece no campo da senha; no 429 o botão fica desligado pelo tempo de espera. No modo exemplo (sem servidor) o cartão não aparece.

A mensagem do 409 aparece no campo da senha do diálogo. Testes: `backend/test/excluir-conta.test.js` e `site/src/testes/excluir-conta.test.jsx`.

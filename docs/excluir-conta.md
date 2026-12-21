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
| Nome, @usuário, e-mail, bio, senha, aceite dos termos | Trocados por valores neutros: `Conta excluída`, `excluida_<id>`, `excluida-<id>@excluida.invalid`, bio vazia, senha invalidada (`!`), termos vazios. O @usuário e o e-mail antigos ficam livres para outra pessoa |
| Sessões (todos os aparelhos), links de e-mail pendentes, concessão de admin | Apagados. O cookie é limpo na resposta |
| Posts | Saem do ar como quando a pessoa remove um post (`removido_motivo = 'autor'`), sem título nem descrição. **O link continua bloqueado**: repostar o mesmo link faria todo mundo pontuar de novo pelo mesmo post. As denúncias abertas desses posts são fechadas |
| Comentários e curtidas feitos por ela | Apagados |
| Denúncias que ela fez | Apagadas |
| Pontos dela (livro-razão e Top Geral) | Apagados. Ela sai de todos os placares |
| Carteira e resgates | Resgates pendentes são cancelados e **o estoque do prêmio volta**; todos os resgates dela são apagados junto com a carteira. Prêmio já entregue não tem como ser devolvido |
| Pontos que **outras pessoas** ganharam com ela (curtida ou comentário dela em post alheio, curtida ou comentário em post dela) | **Ficam.** Foram ganhos de verdade e o saldo de ninguém muda por causa da saída de outra pessoa |
| Perfil público `/api/usuarios/<@usuário>` | 404 |
| Entrar e "Esqueci a senha" | A conta excluída não entra (401) e não recebe e-mail de recuperação |

## Quem é admin

Pode excluir a própria conta como qualquer pessoa. A concessão de admin é apagada junto.

## No site

O botão "Excluir minha conta" abre um diálogo (foco na senha, Esc e "Cancelar" fecham) que lista o que será apagado e pede a senha. Se der certo, a página recarrega em `/entrar?conta=excluida`, com o aviso de que a conta foi excluída. Se falhar, a mensagem do servidor aparece no campo da senha; no 429 o botão fica desligado pelo tempo de espera. No modo exemplo (sem servidor) o cartão não aparece.

Testes: `backend/test/excluir-conta.test.js` e `site/src/testes/excluir-conta.test.jsx`.

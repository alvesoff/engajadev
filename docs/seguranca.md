# Segurança: o que foi verificado

Auditoria do backend (Render) e do site (Vercel). Os testes que seguram cada item estão em `backend/test/auditoria.test.js`, `seguranca.test.js` e `producao.test.js`.

## Verificado e corrigido

| Item | Situação |
|---|---|
| `npm audit` (backend e site) | 0 vulnerabilidades |
| Cookie da sessão | `HttpOnly`, `SameSite=Lax`, `Path=/`, sem `Domain`, `Secure` em produção. **Novo:** em produção o nome ganha o prefixo `__Host-`. Quem já estava conectada continua (o nome antigo ainda é lido e é apagado ao sair) |
| CSRF | Toda rota que muda dados passa por `protegerApi`: pedido com `Sec-Fetch-Site` `cross-site`/`same-site` leva 403; somado ao `SameSite=Lax` |
| Entrada | JSON com limite de 10 KB; JSON quebrado 400, grande 413, codificação estranha 415; todo campo é conferido por tipo e tamanho (corpo com lista/objeto/número vira 400, não 500). **Novo:** link do post com no máximo 2048 caracteres |
| Erros | A resposta de erro nunca leva pilha nem SQL. **Novo:** erros 4xx de leitura do pedido não viram 500; o log de erro 500 não imprime os detalhes do banco (que podem trazer e-mail) |
| Rate limit | Já havia: entrar, cadastro, esqueci/redefinir senha, trocar senha/e-mail, confirmar e-mail, cooldown, limites diários de posts e denúncias. **Novo:** limite geral em toda a API (300 leituras e 90 escritas por minuto por pessoa conectada, ou por IP de quem não entrou; o IP inteiro tem teto de 5 vezes isso, conferido antes de olhar a sessão) e limite de respostas "já existe" no cadastro (20 por hora por rede) |
| Enumeração de contas | Entrar: mesma mensagem e mesmo custo de tempo para e-mail inexistente. Esqueci a senha: resposta idêntica, o envio sai depois. Cadastro: diz que o e-mail/@usuário já existe (necessário para a pessoa corrigir), mas agora só 20 vezes por hora por rede |
| Cabeçalhos da API | `Cache-Control: no-store`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, CSP `default-src 'none'`. **Novo:** `Strict-Transport-Security` e `Cross-Origin-Resource-Policy: same-origin`. O site já tem CSP, HSTS, Permissions-Policy e COOP no `vercel.json` |
| Logs | Uma linha por pedido: método, caminho sem query, status e tempo. Sem corpo, cookie, e-mail nem token (os links de e-mail levam o token no `#fragmento`) |
| Segredos | Só por variável de ambiente (`DATABASE_URL`, `PROXY_SEGREDO`, `RESEND_API_KEY`, `ADMIN_EMAILS`...); em produção a API não sobe sem `DATABASE_URL`, `TRUST_PROXY` e `PROXY_SEGREDO` (32+ caracteres). Tokens de sessão e de link ficam no banco só como sha256 |
| Admin | `ADMIN_EMAILS` (sem diferenciar maiúsculas) só dá acesso novo à conta já existente que tem o e-mail e o @ da lista (ver abaixo); as rotas `/api/admin/*` e a remoção por moderação exigem login e admin (403 para as outras pessoas) |
| Leitura | Toda a API pede sessão, menos a lista curta de `SEM_CONTA` (`backend/src/app.js`); fotos e capas também, conferidas na mesma consulta que lê a imagem. O 401 vem antes de procurar o post ou a pessoa. `backend/test/leitura-com-conta.test.js` percorre todas as rotas |
| XSS | O site é React (sem `dangerouslySetInnerHTML`/`innerHTML`); título, bio e comentário são texto e só saem em JSON. CSP do site: `script-src 'self'` |
| Link do post | Só `http:`/`https:` (o resto, como `javascript:` e `data:`, é recusado na API); o site ainda monta o link como `https://` + endereço sem esquema. Link com IP escrito (em qualquer forma) ou nome de rede interna (`.local`, `.internal`...) também é recusado |
| SSRF | A API **nunca abre o link do post**. A prévia (`backend/src/previas.js`) tira do link o código do post, confere o formato e monta um endereço fixo da API pública da rede (só `www.youtube.com`, `dev.to`, `api.github.com` e `www.tabnews.com.br`; as capas, só de `i.ytimg.com` e `media2.dev.to`). LinkedIn, `lnkd.in` e Instagram nunca são lidos. Não segue redirecionamento, não manda cookie nem dado de quem pediu, lê até 512 KB já descompactados (600 KB na capa) em até 4 s por pedido, e tem limite por pessoa, por rede e de pedidos ao mesmo tempo. O texto recebido vira texto puro com tamanho limitado, a capa só é guardada se for mesmo um JPEG e sai com `nosniff` do nosso endereço (o navegador de quem vê o feed não fala com a rede), e o log guarda só a rede e o resultado. `PREVIA_BUSCA=0` desliga |

## Riscos que ficaram (não corrigidos aqui)

1. **Admin por e-mail sem confirmação do e-mail.** Mitigado: `ADMIN_EMAILS` só concede admin à conta que tem o e-mail **e** o @ indicados e que já existia quando o e-mail entrou na lista (ver "Quem administra"). Correção de verdade: confirmar o e-mail no cadastro.
2. **Cadastro sem confirmar o e-mail**: dá para criar contas com e-mails de outras pessoas (limitado a 10 contas por IP por hora).
3. **CSRF sem `Sec-Fetch-Site`**: navegadores muito antigos não mandam o cabeçalho; ficam só com o `SameSite=Lax`.
4. **Limites em memória** (por instância): valem para uma instância só; com mais de uma, cada uma conta separado.
5. **Sessão de 30 dias sem renovação nem lista de aparelhos** (só "sair dos outros aparelhos").
6. **`/api/saude` fica aberta** (a Render chama direto); só diz se o banco responde.

## Quem administra (`ADMIN_EMAILS`)

O cadastro não confirma o e-mail. Por isso o e-mail sozinho não dá admin: cada item da lista `ADMIN_EMAILS` traz também o @ da conta (`dona@exemplo.com=@dona`), que a pessoa confere já dentro da própria conta.

Como a API trata isso:

- Ao subir, ela grava no banco (tabelas `admins_concedidos` e `admin_emails_vistos`, migration 5) a concessão de admin **só para a conta com o e-mail e o @ do item**, e só se ela já existia quando o e-mail apareceu na lista pela primeira vez.
- Quem já tem a concessão continua admin enquanto o e-mail da conta estiver na lista, mesmo que o item não tenha o @.
- Admin = concessão gravada **e** e-mail da conta ainda na lista. Tirar da lista (ou trocar o e-mail da conta) revoga no próximo boot, ou na hora para quem trocou de e-mail.
- Item que não confere (sem conta, sem o @, com o @ de outra conta) fica pendente e não concede nada, nem a quem se cadastrar depois. A API escreve uma linha no log de boot com a posição do item na lista e o motivo, sem e-mail nem @.
- A permissão é conferida em todo pedido às rotas `/api/admin/...` (`exigirAdmin`, em `backend/src/rotas/auth.js`): sem sessão, 401; sem ser admin, 403. `backend/test/admin-rotas.test.js` lê as rotas do código e confere todas, inclusive as que forem criadas depois.
- O que cada admin muda fica na tabela `admin_acoes` (só ids, nomes de campo e hora), gravado na mesma transação da mudança.
- Fluxo seguro: a dona cria a conta, depois põe o e-mail e o @ dela em `ADMIN_EMAILS` e faz o Deploy. Detalhes em [deploy.md](deploy.md#quem-administra-admin_emails).

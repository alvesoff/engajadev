# Publicar o EngajaDev

> **Atenção:** o `render.yaml` cria o banco no plano grátis, que **é apagado depois de 30 dias** (mais 14 de carência). Antes de ter dados que importam, troque o banco para `basic-256mb` (veja [Planos e custos](#planos-e-custos)).

O site (`site/`) fica na **Vercel** e a API (`backend/`) com o banco Postgres fica na **Render**.

```
navegador ──> Vercel (site)  ──/api/*──>  Render (API)  ──>  Postgres da Render
```

O navegador só fala com o endereço da Vercel. O que começa com `/api/` a Vercel repassa para a Render (`site/middleware.js`). Assim o cookie da sessão é do próprio site, sem cookie de terceiros (que os navegadores bloqueiam), e a API não tem CORS nem cookie de outro domínio: o cookie é `SameSite=Lax` e pedido que muda dados vindo de outro site é recusado.

A API não pode ser usada direto pelo endereço da Render: todo pedido repassado pela Vercel leva o segredo `PROXY_SEGREDO`, e sem ele a API responde 403 (só `/api/saude` fica aberta, para a Render saber se a API está no ar). Isso impede que alguém invente o IP no `X-Forwarded-For` e burle os limites por IP. O banco também não aceita conexão de fora da Render.

## 1. API e banco na Render

1. Na Render: **New > Blueprint**, escolha o repositório `alvesoff/engajadev` e a branch que vai para produção. A Render lê o [`render.yaml`](../render.yaml) e cria:
   - `engajadev-banco`: o Postgres;
   - `engajadev-api`: a API, já com `DATABASE_URL` apontando para o banco.
2. Quando pedir, preencha `ADMIN_EMAILS` (e-mails de quem administra, separados por vírgula). `PROXY_SEGREDO` a Render gera sozinha. `SITE_URL`, `RESEND_API_KEY` e `EMAIL_REMETENTE` podem ficar vazias agora (veja o passo 3 da Vercel e [E-mail](#e-mail-resend)).
3. Espere o primeiro deploy. As migrations rodam sozinhas quando a API sobe. Confira: `https://<endereço-da-api>/api/saude` responde `{"ok":true}`.
4. Em `engajadev-api` > **Environment**, copie o valor de `PROXY_SEGREDO`: ele vai para a Vercel no passo seguinte.

## 2. Site na Vercel

1. Na Vercel: **Add New > Project**, escolha o repositório e, em **Root Directory**, a pasta `site`. O resto vem do [`site/vercel.json`](../site/vercel.json) (build `npm run build:api`, saída `dist`).
2. Em **Environment Variables**, crie:
   - `ENGAJADEV_API_URL` com o endereço da API na Render (ex.: `https://engajadev-api.onrender.com`), sem barra no fim;
   - `ENGAJADEV_PROXY_SEGREDO` com o valor de `PROXY_SEGREDO` copiado da Render.
3. Deploy. Confira: `https://<endereço-do-site>/api/regras` responde as regras (a Vercel repassou com o segredo). O mesmo caminho direto na Render responde 403.

Depois que a Vercel der o endereço do site, volte à Render (`engajadev-api` > **Environment**) e preencha `SITE_URL` com ele: é o endereço dos links dos e-mails.

Se um dia trocar o `PROXY_SEGREDO` na Render, troque também na Vercel e faça um novo deploy do site.

## Variáveis de ambiente

Nenhuma vai para o repositório: `DATABASE_URL` e `PROXY_SEGREDO` a Render cria sozinha, e os segredos ficam só nos painéis.

O `DATABASE_URL` da Render é o endereço interno e não precisa de SSL. Se um dia usar um Postgres de outro lugar (ou o endereço externo), ponha `?sslmode=require` no fim da URL: sem isso a conexão sai sem criptografia.

### API (Render)

| Variável | Valor em produção | Quem preenche |
| --- | --- | --- |
| `NODE_ENV` | `production` | `render.yaml` |
| `NODE_VERSION` | `22` | `render.yaml` |
| `DATABASE_URL` | endereço interno do Postgres | a Render, pelo `render.yaml` |
| `TRUST_PROXY` | `2` (Vercel + balanceador da Render) | `render.yaml` |
| `PROXY_SEGREDO` | gerado pela Render (segredo) | a Render, pelo `render.yaml` |
| `ADMIN_EMAILS` | e-mails de quem administra | você, no painel da Render |
| `SITE_URL` | endereço do site na Vercel | você, no painel da Render |
| `RESEND_API_KEY` | chave da API do Resend (segredo) | você, no painel da Render |
| `EMAIL_REMETENTE` | `EngajaDev <nao-responda@seu-dominio>` (domínio verificado no Resend) | você, no painel da Render |
| `EMAIL_TRANSPORTE` | vazia (`resend`) | opcional (`console` escreve os e-mails no log) |
| `PORT` | definida pela Render | a Render |
| `DATABASE_POOL_MAX` | vazia (`10`) | opcional |
| `LOG_PEDIDOS` | vazia (ligado) | opcional (`0` desliga) |
| `REGRAS_PATH` | vazia (`./config/regras.json`) | opcional |

A API não sobe em produção sem `DATABASE_URL`, `TRUST_PROXY` e `PROXY_SEGREDO`, e diz no log o que falta. Sem `RESEND_API_KEY`, `EMAIL_REMETENTE` ou `SITE_URL` ela sobe, avisa no log, e os e-mails (senha nova e confirmação de e-mail novo) não chegam.

### Site (Vercel)

| Variável | Valor | Para que serve |
| --- | --- | --- |
| `ENGAJADEV_API_URL` | `https://engajadev-api.onrender.com` (o endereço que a Render der) | Para onde `/api/*` é repassado |
| `ENGAJADEV_PROXY_SEGREDO` | o mesmo valor de `PROXY_SEGREDO` da Render (segredo) | Prova para a API que o pedido veio do site |

## E-mail (Resend)

1. Crie a conta em resend.com e verifique o domínio do remetente (registros DNS que o Resend mostra).
2. Crie uma chave de API (só envio) e cole em `RESEND_API_KEY` no painel da Render. Nunca no git.
3. Preencha `EMAIL_REMETENTE` com um endereço desse domínio.

## Planos e custos

- **Postgres grátis da Render some depois de 30 dias** (mais 14 dias de carência; depois disso os dados são apagados). Para manter, troque o plano do banco para `basic-256mb` (a partir de US$ 6/mês, mais US$ 0,30 por GB por mês) no painel ou no `render.yaml`.
- **API grátis da Render dorme** depois de 15 minutos sem uso; o primeiro acesso depois leva perto de um minuto. O plano `starter` (US$ 7/mês) fica sempre ligado.
- A Vercel no plano Hobby é grátis para projeto pessoal.

## Logs

- API: painel da Render > `engajadev-api` > Logs. Uma linha por pedido (`POST /api/posts 201 35ms`), sem query, corpo, cookie ou e-mail. Erros inesperados aparecem com o detalhe.
- Site: painel da Vercel > projeto > Logs (inclui os repasses de `/api`).

## Depois de publicar

Teste o fluxo inteiro no endereço da Vercel: cadastro, entrar, feed, postar link, curtir e comentar, placar, prêmios e resgate, carteira, Esqueci a senha (o link chega e cria a senha nova) e, com uma conta de `ADMIN_EMAILS`, o admin de regras.

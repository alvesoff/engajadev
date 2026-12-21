# Publicar o EngajaDev

O site (`site/`) fica na **Vercel** e a API (`backend/`) com o banco Postgres fica na **Render**.

```
navegador ──> Vercel (site)  ──/api/*──>  Render (API)  ──>  Postgres da Render
```

O navegador só fala com o endereço da Vercel. O que começa com `/api/` a Vercel repassa para a Render (`site/middleware.js`). Assim o cookie da sessão é do próprio site, sem cookie de terceiros (que os navegadores bloqueiam), e a API não tem CORS nem cookie de outro domínio: o cookie é `SameSite=Lax` e pedido que muda dados vindo de outro site é recusado.

## 1. API e banco na Render

1. Na Render: **New > Blueprint**, escolha o repositório `alvesoff/engajadev` e a branch que vai para produção. A Render lê o [`render.yaml`](../render.yaml) e cria:
   - `engajadev-banco`: o Postgres;
   - `engajadev-api`: a API, já com `DATABASE_URL` apontando para o banco.
2. Quando pedir, preencha `ADMIN_EMAILS` (e-mails de quem administra, separados por vírgula).
3. Espere o primeiro deploy. As migrations rodam sozinhas quando a API sobe. Confira: `https://<endereço-da-api>/api/saude` responde `{"ok":true}`.

## 2. Site na Vercel

1. Na Vercel: **Add New > Project**, escolha o repositório e, em **Root Directory**, a pasta `site`. O resto vem do [`site/vercel.json`](../site/vercel.json) (build `npm run build:api`, saída `dist`).
2. Em **Environment Variables**, crie `ENGAJADEV_API_URL` com o endereço da API na Render (ex.: `https://engajadev-api.onrender.com`), sem barra no fim.
3. Deploy. Confira: `https://<endereço-do-site>/api/saude` responde `{"ok":true}` (a Vercel repassou para a Render).

## Variáveis de ambiente

Nenhuma delas é segredo para guardar no repositório: `DATABASE_URL` a Render cria e preenche sozinha.

### API (Render)

| Variável | Valor em produção | Quem preenche |
| --- | --- | --- |
| `NODE_ENV` | `production` | `render.yaml` |
| `NODE_VERSION` | `22` | `render.yaml` |
| `DATABASE_URL` | endereço interno do Postgres | a Render, pelo `render.yaml` |
| `TRUST_PROXY` | `2` (Vercel + balanceador da Render) | `render.yaml` |
| `ADMIN_EMAILS` | e-mails de quem administra | você, no painel da Render |
| `SITE_URL` | endereço do site na Vercel | você, no painel da Render |
| `RESEND_API_KEY` | chave da API do Resend (segredo) | você, no painel da Render |
| `EMAIL_REMETENTE` | `EngajaDev <nao-responda@seu-dominio>` (domínio verificado no Resend) | você, no painel da Render |
| `EMAIL_TRANSPORTE` | vazia (`resend`) | opcional (`console` escreve os e-mails no log) |
| `PORT` | definida pela Render | a Render |
| `DATABASE_POOL_MAX` | vazia (`10`) | opcional |
| `LOG_PEDIDOS` | vazia (ligado) | opcional (`0` desliga) |
| `REGRAS_PATH` | vazia (`./config/regras.json`) | opcional |

A API não sobe em produção sem `DATABASE_URL` e `TRUST_PROXY`, e diz no log o que falta. Sem `RESEND_API_KEY`, `EMAIL_REMETENTE` ou `SITE_URL` ela sobe, avisa no log, e os e-mails (senha nova) não chegam.

## E-mail (Resend)

1. Crie a conta em resend.com e verifique o domínio do remetente (registros DNS que o Resend mostra).
2. Crie uma chave de API (só envio) e cole em `RESEND_API_KEY` no painel da Render. Nunca no git.
3. Preencha `EMAIL_REMETENTE` com um endereço desse domínio.

### Site (Vercel)

| Variável | Valor | Para que serve |
| --- | --- | --- |
| `ENGAJADEV_API_URL` | `https://engajadev-api.onrender.com` (o endereço que a Render der) | Para onde `/api/*` é repassado |

## Planos e custos

- **Postgres grátis da Render some depois de 30 dias** (mais 14 dias de carência; depois disso os dados são apagados). Para manter, troque o plano do banco para `basic-256mb` (a partir de US$ 6/mês, mais US$ 0,30 por GB por mês) no painel ou no `render.yaml`.
- **API grátis da Render dorme** depois de 15 minutos sem uso; o primeiro acesso depois leva perto de um minuto. O plano `starter` (US$ 7/mês) fica sempre ligado.
- A Vercel no plano Hobby é grátis para projeto pessoal.

## Logs

- API: painel da Render > `engajadev-api` > Logs. Uma linha por pedido (`POST /api/posts 201 35ms`), sem query, corpo, cookie ou e-mail. Erros inesperados aparecem com o detalhe.
- Site: painel da Vercel > projeto > Logs (inclui os repasses de `/api`).

## Depois de publicar

Teste o fluxo inteiro no endereço da Vercel: cadastro, entrar, feed, postar link, curtir e comentar, placar, prêmios e resgate, carteira e, com uma conta de `ADMIN_EMAILS`, o admin de regras.

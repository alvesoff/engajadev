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
2. Deixe `ADMIN_EMAILS` vazio por enquanto: o admin só vale para conta que já existe (veja [Quem administra](#quem-administra-admin_emails)). `PROXY_SEGREDO` a Render gera sozinha. `SITE_URL`, `RESEND_API_KEY` e `EMAIL_REMETENTE` podem ficar vazias agora (veja o passo 3 da Vercel e [E-mail](#e-mail-resend)).
3. Espere o primeiro deploy. As migrations rodam sozinhas quando a API sobe. Confira: `https://<endereço-da-api>/api/saude` responde `{"ok":true,"versao":"…"}`, com os 7 primeiros caracteres do commit no ar.

   A Render só faz deploy quando o push muda algo dentro de `backend/` (o `rootDir`): um push que só mexe no site não gera deploy da API, e o `versao` continua no commit anterior.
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
| `ADMIN_EMAILS` | e-mails de quem administra, depois de criarem a conta | você, no painel da Render |
| `SITE_URL` | endereço principal do site, com `https://` (ex.: `https://seu-dominio.com.br`) | você, no painel da Render |
| `RESEND_API_KEY` | chave da API do Resend (segredo) | você, no painel da Render |
| `EMAIL_REMETENTE` | `EngajaDev <nao-responda@seu-dominio>` (domínio verificado no Resend) | você, no painel da Render |
| `CONTATO_EMAIL` | e-mail de quem administra, citado no aviso de e-mail trocado | opcional, no painel da Render |
| `EMAIL_TRANSPORTE` | vazia (`resend`) | opcional (`console` escreve os e-mails no log) |
| `PORT` | definida pela Render | a Render |
| `DATABASE_POOL_MAX` | vazia (`10`) | opcional |
| `RANKING_CACHE_SEGUNDOS` | vazia (`10`) | opcional (`0` desliga o cache do placar) |
| `LOG_PEDIDOS` | vazia (ligado) | opcional (`0` desliga) |
| `REGRAS_PATH` | vazia (`./config/regras.json`) | opcional |

A API não sobe em produção sem `DATABASE_URL`, `TRUST_PROXY` e `PROXY_SEGREDO`, e diz no log o que falta. Sem `RESEND_API_KEY`, `EMAIL_REMETENTE` ou `SITE_URL` ela sobe, avisa no log, e os e-mails (senha nova e confirmação de e-mail novo) não chegam: sem `SITE_URL` nenhum e-mail com link é enviado (a API não manda link para localhost). Quem pede "Esqueci a senha" recebe a resposta de sempre (a tela não revela se o e-mail existe) e o motivo da falha aparece no log da Render (`[e-mail] não deu para enviar...`, com o motivo do Resend, como domínio não verificado, e nunca a chave); em "Mudar e-mail" a pessoa vê "Não deu para enviar o e-mail agora" (502) e o pedido é desfeito. O Resend tem 10 s para responder. Em produção `SITE_URL` precisa ser `https://`.

No primeiro deploy a API pode subir antes de o Postgres aceitar conexão: ela tenta de novo por até 1 minuto (log `[banco] ainda não aceita conexão`) e só então desiste; erro de migration ou de senha para na hora. Cada consulta espera no máximo 10 s por uma conexão do banco; passado isso a tela mostra o erro amigável de servidor (500), nunca fica pendurada.

### Site (Vercel)

| Variável | Valor | Para que serve |
| --- | --- | --- |
| `ENGAJADEV_API_URL` | `https://engajadev-api.onrender.com` (o endereço que a Render der) | Para onde `/api/*` é repassado |
| `ENGAJADEV_PROXY_SEGREDO` | o mesmo valor de `PROXY_SEGREDO` da Render (segredo) | Prova para a API que o pedido veio do site |
| `VITE_SITE_URL` (recomendada; obrigatória com domínio próprio) | o endereço principal do site, com `https://` e sem caminho (ex.: `https://seu-dominio.com.br`) | Endereço do `og:image`, do `canonical`, do `og:url`, do `sitemap.xml` e do `robots.txt`. É lida **na hora do build**: depois de mudar, faça um novo deploy. Sem ela vale o domínio de produção que a Vercel informa ao build (`VERCEL_PROJECT_PRODUCTION_URL`). Preenchida em **Production** e **Preview**, o build não depende das variáveis de sistema da Vercel. Com valor inválido (`http://`, `localhost`, IP ou caminho no fim), ou sem nenhum dos dois, o build para com o motivo no log, em qualquer máquina, e o site publicado continua o anterior |

### Trocar de domínio

Nenhum domínio fica escrito no código: a troca é só nas variáveis, sem commit.

1. Adicione o domínio na Vercel ([passo 3 do lançamento](lancamento.md#3-domínio-próprio)).
2. Na Vercel, preencha `VITE_SITE_URL` com o endereço principal e faça um **Redeploy**: mudam o `canonical`, o `og:url`, a imagem de compartilhamento, o `sitemap.xml` e o `robots.txt`.
3. Na Render, preencha `SITE_URL` com o mesmo endereço e faça o deploy: mudam os links dos e-mails.

`ENGAJADEV_API_URL` não muda: o repasse de `/api` ([`site/middleware.js`](../site/middleware.js)) funciona em qualquer domínio do site. O valor de `VITE_SITE_URL` é explícito porque, com o domínio e o `www` cadastrados, a Vercel pode informar o que só redireciona.

### Quem pode aparecer nos buscadores

Só `/entrar`, `/cadastro`, `/termos` e `/privacidade` (e o início). Todas as outras telas (feed, postar, placar, conta, admin etc.) saem da Vercel com o cabeçalho `X-Robots-Tag: noindex, nofollow` (regra em `site/vercel.json`), ou seja, já antes de o JavaScript rodar. O `index.html` segue com `index,follow` porque é o das páginas públicas; ao trocar de tela o app ajusta o `<meta name="robots">`.

## Quem administra (`ADMIN_EMAILS`)

O admin só vale para conta que **já existia** quando o e-mail entrou na lista. Se a lista fosse definida antes da conta, quem cadastrasse aquele e-mail primeiro viraria admin; por isso a API não concede nada a e-mail sem conta. O fluxo é este:

1. Quem vai administrar **cria a conta** no site (cadastro normal).
2. Na Render, em `engajadev-api` > **Environment**, põe o e-mail em `ADMIN_EMAILS` (vários, separados por vírgula) e faz o **Deploy**. Ao subir, a API grava no banco a concessão de admin para cada conta que tem um e-mail da lista.
3. **Tirar** um e-mail da lista e fazer o Deploy revoga o admin daquela conta. O admin também some se a conta trocar de e-mail para fora da lista.

Se a API subir com e-mail da lista sem conta, ela escreve **uma linha** no log: `ADMIN_EMAILS tem e-mail sem conta: cadastre-se primeiro e reinicie a API (Deploy)`, com os e-mails mascarados (`d***@e***.com`). Quem se cadastrar com esse e-mail depois **não** vira admin, nem em deploys seguintes. Se isso aconteceu (conta criada com a lista já posta), tire o e-mail da lista, faça o Deploy, confira que a conta é de quem deve ser e ponha o e-mail de volta com outro Deploy.

## E-mail (Resend)

1. Crie a conta em resend.com e verifique o domínio do remetente (registros DNS que o Resend mostra).
2. Crie uma chave de API (só envio) e cole em `RESEND_API_KEY` no painel da Render. Nunca no git.
3. Preencha `EMAIL_REMETENTE` com um endereço desse domínio.

## Planos e custos

- **Postgres grátis da Render some depois de 30 dias** (mais 14 dias de carência; depois disso os dados são apagados). Para manter, troque o plano do banco para `basic-256mb` (a partir de US$ 6/mês, mais US$ 0,30 por GB por mês) no painel ou no `render.yaml`.
- **API grátis da Render dorme** depois de 15 minutos sem uso; o primeiro acesso depois leva perto de um minuto. O plano `starter` (US$ 7/mês) fica sempre ligado.
- A Vercel no plano Hobby é grátis para projeto pessoal.

## Logs

- API: painel da Render > `engajadev-api` > Logs. **Uma linha JSON por pedido** (`{"ts":…,"nivel":"info","evento":"pedido","id":"…","metodo":"POST","rota":"/api/posts","status":201,"ms":35}`), sem query, corpo, cookie, token, IP ou e-mail. Toda resposta traz o mesmo `id` no cabeçalho `X-Request-Id`. Erros 5xx viram uma linha `"nivel":"erro"` com a pilha, já sem e-mails e endereços de banco, mas não cole esse trecho em lugar público.
- Site: painel da Vercel > projeto > Logs (inclui os repasses de `/api`).
- Para desligar as linhas de pedido: `LOG_PEDIDOS=0` (as de erro continuam). Como ler os logs e o que fazer quando algo quebra: [operacao.md](operacao.md).

## Cabeçalhos de segurança do site

A Vercel manda, em toda tela (menos `/api`, que traz os da própria API), o que está em [`site/vercel.json`](../site/vercel.json):

| Cabeçalho | Para que serve |
| --- | --- |
| `Content-Security-Policy` | O navegador só carrega script, estilo, fonte, imagem e conexão do próprio site (`'self'`); nada de script inline, nada de `eval`, nada de domínio de fora. Os estilos do React (`style={{ }}`, como as barras de progresso) funcionam sem exceção, porque vão pelo CSSOM. `frame-ancestors 'none'` impede pôr o site dentro de outro. |
| `Strict-Transport-Security` | Depois da primeira visita, o navegador só abre o site por HTTPS (1 ano), inclusive nos subdomínios (`includeSubDomains`): num domínio próprio, todo subdomínio dele precisa ter HTTPS antes de publicar. O `*.vercel.app` já é HSTS por padrão. |
| `X-Content-Type-Options: nosniff` | O navegador não "adivinha" o tipo de um arquivo. |
| `X-Frame-Options: DENY` | O mesmo do `frame-ancestors`, para navegador antigo. |
| `Referrer-Policy: same-origin` | O endereço do site não vai para outros sites. |
| `Permissions-Policy` | Câmera, microfone, localização, pagamento e USB desligados. |
| `Cross-Origin-Opener-Policy: same-origin` | Janela aberta por outro site não enxerga a do EngajaDev. |

Nos deploys de **Preview** a Vercel injeta o Vercel Toolbar (script de `vercel.live`), que a CSP bloqueia e deixa um erro no console; em produção isso não acontece. Para o console do Preview ficar limpo, desligue o Toolbar no projeto (Settings > Vercel Toolbar).

Se um dia o site precisar de algo de fora (imagem de outro domínio, fonte do Google, analytics), a CSP precisa ganhar esse endereço de propósito: sem isso o navegador bloqueia e o console mostra `Refused to ...`. `npm run acessibilidade` (em `site/`) abre todas as telas com esses mesmos cabeçalhos e falha se alguma violar a CSP. Para conferir no ar: `curl -sI https://<endereço-do-site>/ | grep -i -E "content-security|strict-transport"`.

## Limite de tentativas

Os limites ficam na memória do processo da API e zeram quando ela reinicia. Por isso a API **tem de rodar com 1 instância e 1 processo**: com duas, cada uma conta sozinha e quem tenta adivinhar uma senha ganha o dobro de tentativas. O `render.yaml` fixa `numInstances: 1`; não ligue o escalonamento automático da Render nem defina `WEB_CONCURRENCY` maior que 1 (se definir, a API avisa no log ao subir). Para ter mais de uma instância, os limites precisam ir antes para um lugar comum (o Postgres ou um Redis).


| Rota | Limite |
| --- | --- |
| Toda a API | 300 leituras e 90 escritas por minuto por pessoa conectada (ou por rede, para quem não entrou); a rede inteira, 5 vezes isso |
| Entrar | 5 erros por e-mail (50 por rede) bloqueiam por 15 minutos |
| Trocar senha | 5 erros bloqueiam por 15 minutos |
| Criar conta | 10 por rede, por hora (`cadastrosPorIpHora` em `backend/config/regras.json`) |
| Esqueci a senha | 3 por e-mail e 20 por rede, por hora |
| Criar senha nova (link do e-mail) | 20 por rede, por hora |
| Mudar e-mail | 5 pedidos por conta, por hora; a senha atual errada conta no limite de trocar senha |
| Confirmar e-mail novo | 20 por rede, por hora |

Os pedidos chegam à API pela Vercel, que manda o IP verdadeiro (`TRUST_PROXY=2`, veja acima).

## Backup do banco

O banco grátis da Render **não tem backup** e some em 30 dias. Em plano pago (`basic-256mb` ou maior) a Render guarda cópias automáticas e permite voltar a um ponto no tempo (painel > `engajadev-banco` > **Recovery**; confira no painel por quantos dias). Mesmo assim, guarde uma cópia sua, fora da Render:

1. **Liberar o seu IP por pouco tempo.** O banco não aceita conexão de fora (`ipAllowList: []`). No painel: `engajadev-banco` > **Networking > Access Control**, adicione o seu IP e copie o **External Database URL** (em **Connections**). Depois do backup, tire o seu IP da lista.
2. **Gerar o backup** (precisa do `pg_dump` e do `pg_restore`, pacote `postgresql-client`, de versão igual ou mais nova que a do banco; a versão do banco aparece no painel da Render, em `engajadev-banco` > **Info**):

   ```sh
   DATABASE_URL='<External Database URL>' scripts/backup-banco.sh
   ```

   Em qualquer sistema (inclusive Windows), com Node 22 e o `pg_dump` instalado, dá para usar o equivalente em Node, que lê o `DATABASE_URL` da variável e também não mostra o endereço:

   ```sh
   cd backend
   DATABASE_URL='<External Database URL>' node scripts/backup.js     # ou: npm run backup
   ```

   Sem o `pg_dump` no computador, o `backup.js` não faz nada e mostra o caminho pela Render: painel > `engajadev-banco` > **Recovery** > **Export** > criar a exportação e baixar o arquivo quando ficar pronto (opção dos planos pagos; os nomes dos botões podem mudar, confira no painel). No banco grátis só vale instalar o `postgresql-client`.

   Sai `backups/engajadev-AAAAMMDD-HHMMSS.dump` (a pasta `backups/` fica fora do git). O script confere se o arquivo abre, não mostra o endereço do banco e passa a senha ao `pg_dump` por variável de ambiente (`PGPASSWORD`), nunca na linha de comando; o arquivo nasce só com permissão do dono. Rode todo dia (cron, agendador de tarefas) e guarde as cópias em outro lugar. O arquivo tem e-mails e dados das contas: trate como segredo.
3. **Restaurar** (sempre teste primeiro num banco novo e vazio; crie um na Render ou use um Postgres local):

   ```sh
   CONFIRMO_APAGAR=sim DATABASE_URL='<URL do banco de destino>' scripts/restaurar-banco.sh backups/engajadev-AAAAMMDD-HHMMSS.dump
   ```

   Substitui no destino as tabelas que estão no backup (tabelas que o backup não tem ficam como estão), tudo numa transação: se der erro, o destino fica como estava. Para voltar o banco de produção, depois de restaurar reinicie a API (Manual Deploy > Restart) e confira `/api/saude`. As migrations já vêm no backup; a API só aplica as que faltarem.

## Antes de publicar: testar num Postgres de verdade

`npm test` usa o PGlite, que tem **uma conexão só**: nele duas ações nunca acontecem ao mesmo tempo, e problema de trava ou de corrida não aparece. Antes de um deploy que mexe em migration, em SQL ou em transação, rode a mesma suíte num Postgres de verdade:

```sh
cd backend
npm ci
npm run test:postgres            # Postgres 18
npm run test:postgres -- 16      # outra versão: 16, 18 ou 19
npm run test:postgres -- 18 test/postgres-real.test.js     # só as migrations, a fumaça e as corridas
```

- Não precisa de Docker nem de instalar o Postgres: o comando baixa o binário (pacote `embedded-postgres`, perto de 100 MB) para uma pasta temporária, sobe o servidor numa porta livre do próprio computador e, no fim, para o servidor e apaga a pasta. Se for interrompido à força, pode sobrar uma pasta `engajadev-postgres-*` na pasta temporária do sistema: pode apagar.
- **Nunca usa o `DATABASE_URL`**: não toca no banco de produção. Use a mesma versão principal do banco da Render (painel > `engajadev-banco` > **Info**).
- Não roda no CI: o CI usa só o PGlite.

O que `test/postgres-real.test.js` confere, com a API subindo como em produção (`NODE_ENV=production`) e a fumaça inteira passando em cada caso:

| Banco antes do deploy | O que a API aplica ao subir |
| --- | --- |
| vazio | da 1 à 10 |
| com 1 a 9, a 8 aplicada depois da 9 | só a 10 |
| com 1 a 7 e a 9, sem a 8 | a 8 e a 10 |

Nos três o esquema final é idêntico (colunas, índices, restrições, gatilhos e funções), os dados antigos continuam e os contadores batem: a ordem em que a 8 e a 9 entraram não importa. Quatro instâncias subindo juntas num banco vazio também funcionam: uma aplica e as outras esperam.

As migrations não precisaram mudar. O que só aparecia no Postgres de verdade era ação ao mesmo tempo, já corrigido e com teste:

| Situação | O que acontecia | Correção |
| --- | --- | --- |
| Alguém curte ou comenta enquanto o placar da semana é refeito (virada da semana ou mudança no dia/hora da semana) | `deadlock detected`: um dos dois recebia erro 500; com muita gente, os outros esperavam e estouravam os 10 s por conexão | `travarPessoas` usa `FOR NO KEY UPDATE` |
| Admin remove um post enquanto o autor ganha pontos em outro | O total do autor no Top Geral perdia pontos | A remoção trava o autor |
| Dois "Esqueci a senha" juntos para a mesma conta | Os dois links valiam | O pedido trava a pessoa: só um vale |
| Usar o link do e-mail enquanto a conta troca a senha ou sai dos outros aparelhos | `deadlock detected` (erro 500) | O link trava a pessoa antes, na mesma ordem dos outros |

Regra para código novo: trave primeiro a pessoa (`travarPessoas`) e só depois mexa em links, posts e pontos.

## Depois de publicar

### Teste de fumaça (rode depois de cada deploy)

O script [`backend/scripts/fumaca.js`](../backend/scripts/fumaca.js) faz o fluxo real contra o endereço no ar: `/api/saude` (e confere que mostra a versão), cadastro de uma conta de teste, sair e entrar, ler o feed, postar um link, placar, carteira, remover o post e sair. Precisa só do Node 22 (não instala nada).

```sh
cd backend
node scripts/fumaca.js https://<endereço-do-site>      # o fluxo completo, pelo site (Vercel)
```

- Sai com código `0` se todos os passos passaram e `1` se algum falhou (código `2` se faltou a URL). Dá para usar em CI ou logo depois do deploy: `node scripts/fumaca.js https://... && echo no ar`.
- Para conferir que o **commit certo** subiu, passe os 7 primeiros caracteres: `FUMACA_VERSAO_ESPERADA=abc1234 node scripts/fumaca.js https://...`. Lembre que a Render só faz deploy quando muda algo em `backend/`.
- Direto na Render (sem passar pela Vercel) a API responde 403, menos o `/api/saude`. Para testar o endereço da Render, passe o segredo por variável de ambiente: `FUMACA_PROXY_SEGREDO='<PROXY_SEGREDO>' node scripts/fumaca.js https://engajadev-api.onrender.com`. Pelo site da Vercel isso não é necessário.
- A API grátis da Render dorme: o primeiro pedido pode levar perto de um minuto. Cada pedido espera até 90 s (`FUMACA_TIMEOUT_MS` muda isso).
- O relatório mostra só o nome de cada passo, o resultado e o tempo. Nunca imprime senha, cookie, segredo, e-mail ou corpo de resposta.
- Cada rodada cria **uma conta nova** (`@fumaca_xxxxxxxx`, e-mail `...@engajadev.invalid`, que nunca recebe mensagem) e **um post**, que o script remove no fim. A API não tem rota para apagar conta, então a conta fica no banco (conta contra o limite de 10 cadastros por rede por hora). Para apagar as contas de teste do banco, veja [Limpar as contas de teste](operacao.md#limpar-as-contas-de-teste). Se o passo de remover o post falhar, o relatório mostra `FALHOU` e o post fica no feed: quem administra remove por lá.
- Se o `PROXY_SEGREDO` tiver sido trocado só de um lado, a fumaça pelo site falha já no cadastro (a saúde é aberta): veja [Site na Vercel](#2-site-na-vercel).

### Teste de navegador (e2e de produção)

Depois da fumaça, o [`site/e2e/producao.mjs`](../site/e2e/producao.mjs) abre o site publicado num navegador de verdade (Playwright) e percorre a tela como uma pessoa: cadastro de uma conta de teste, sair, entrar, feed, postar um link, placar, carteira e sair. Também falha se a página lançar erro de JavaScript.

```sh
cd site
npm ci                                                 # só na primeira vez
npm run e2e:producao -- https://<endereço-do-site>
```

- Só lê a URL pelo argumento. Precisa do Chrome ou do Edge instalado (ou `E2E_CANAL=chromium` com `npx playwright-core install chromium`).
- Sai com código `0` se todos os passos passaram, `1` se algum falhou e `2` se faltou a URL.
- Só quando um passo falha tira um screenshot, na pasta `site/e2e-saida/` (mude com `E2E_SAIDA=<pasta>`; ela está no `.gitignore`).
- Nunca imprime senha, cookie ou e-mail: a senha é gerada na hora e o relatório mostra só o nome de cada passo, o resultado e o tempo.
- Cada rodada cria **uma conta** (`@e2e_xxxxxxxx`, e-mail `...@engajadev.invalid`) e **um post**. A conta dá para apagar pela tela (Minha conta > Excluir minha conta), mas o teste não guarda a senha; para limpar no banco, veja [Limpar as contas de teste](operacao.md#limpar-as-contas-de-teste). Conta contra o limite de cadastros por rede por hora.
- A API grátis da Render dorme: cada espera é de até 90 s (`E2E_TIMEOUT_MS` muda isso).

### Conferência manual

O script não cobre o que depende de e-mail ou de administração. Teste à mão no endereço da Vercel: curtir e comentar, prêmios e resgate, Esqueci a senha (o link chega e cria a senha nova), Minha conta (trocar a senha, sair dos outros aparelhos e mudar o e-mail: o link chega no endereço novo, o antigo recebe o aviso, e depois de confirmar é preciso entrar de novo) e, com uma conta de `ADMIN_EMAILS`, o admin de regras.

# Lançamento: checklist para pôr o EngajaDev no ar de verdade

Siga **na ordem**: cada passo usa o que o anterior deixou pronto. Só marque um item depois de ver o resultado em **Confira**.

Ponto de partida: a API (`engajadev-api`) e o banco (`engajadev-banco`) já estão na Render, e o site já está na Vercel, no endereço `*.vercel.app`. Se ainda não estão, comece por [deploy.md](deploy.md). Este arquivo diz o que fazer e quando; os detalhes ficam em [deploy.md](deploy.md) e [operacao.md](operacao.md).

Nos exemplos, troque `seu-dominio.com.br` pelo domínio escolhido. Senhas, chaves e o endereço do banco ficam só nos painéis: nunca em commit, issue, chat ou print.

## Resumo

| Ordem | Passo | Onde | Prazo |
| --- | --- | --- | --- |
| 1 | [Banco pago](#1-banco-pago-na-render) | Render | **antes de 20/01/2027** (aproximado) |
| 2 | [API com 1 instância](#2-api-com-1-instância) | Render | antes de abrir |
| 3 | [Domínio próprio](#3-domínio-próprio) | Vercel e DNS | antes do passo 4 |
| 4 | [Endereços do site e da API](#4-endereços-do-site-e-da-api) | Render e Vercel | logo depois do domínio |
| 5 | [E-mail pelo Resend](#5-e-mail-pelo-resend) | Resend, DNS e Render | antes de abrir |
| 6 | [Textos legais](#6-termos-e-privacidade) | código | antes de abrir |
| 7 | [Quem administra](#7-quem-administra-admin_emails) | site e Render | antes de abrir |
| 8 | [Backup](#8-backup) | seu computador | antes do passo 10 |
| 9 | [Testes de produção](#9-testes-de-produção) | seu computador | antes de abrir |
| 10 | [Limpar as contas de teste](#10-limpar-as-contas-de-teste) | seu computador | por último, antes de abrir |

## 1. Banco pago na Render

O banco grátis **expira 30 dias depois de criado**. A data prevista é por volta de **20/01/2027**; a exata depende do dia da criação, que aparece no painel. Depois de expirar ele fica inacessível, e 14 dias mais tarde a Render apaga tudo. No plano grátis não há backup da Render.

- [ ] No painel, abra `engajadev-banco`, veja a data de criação ou de expiração e ponha um lembrete na agenda da equipe.
- [ ] Troque o plano para `basic-256mb`: `engajadev-banco` > **Settings** > **Instance Type**. Não crie outro banco: na troca de plano os dados ficam. Faça num horário calmo, porque o banco pode ficar fora do ar durante a troca.
- [ ] Troque também em [`render.yaml`](../render.yaml), no bloco `databases`: `plan: free` vira `plan: basic-256mb`. Assim o arquivo e o painel dizem a mesma coisa quando a Render ler o Blueprint de novo.

**Confira:** o painel mostra o plano pago e nenhum aviso de expiração, e `https://<endereço-da-api>/api/saude` responde `"ok":true`.

Preços: [Planos e custos](deploy.md#planos-e-custos). Se o banco já expirou: [Se o Postgres grátis expirar](operacao.md#se-o-postgres-grátis-expirar).

## 2. API com 1 instância

Os limites de tentativas (entrar, senha, cadastro) ficam na memória da API. Com duas instâncias, cada uma conta sozinha e o limite na prática dobra.

- [ ] Mantenha `numInstances: 1` no `render.yaml`.
- [ ] No painel, em `engajadev-api`, confira que há 1 instância e que o escalonamento automático está desligado.
- [ ] Em **Environment**, confira que não existe `WEB_CONCURRENCY` maior que 1.
- [ ] Decida se a API sai do plano grátis. No `free` ela dorme depois de 15 minutos sem uso, e o primeiro acesso leva perto de um minuto. O `starter` fica sempre ligado. Se trocar, mude no painel e no `plan:` do serviço em `render.yaml`.

**Confira:** o log da última subida não tem aviso `[configuração] WEB_CONCURRENCY=...`.

## 3. Domínio próprio

- [ ] Escolha **um** endereço principal: `seu-dominio.com.br` ou `www.seu-dominio.com.br`. O outro só redireciona para ele.
- [ ] Confira se todos os subdomínios que já existem nesse domínio têm HTTPS. O site manda o navegador exigir HTTPS por 1 ano, com `includeSubDomains` ([`site/vercel.json`](../site/vercel.json)).
- [ ] Na Vercel, abra o projeto > **Settings** > **Domains**, adicione os dois endereços e configure o redirecionamento para o principal.
- [ ] No painel de DNS do domínio, crie os registros **com os valores que a Vercel mostrar**: em geral um `A` para o domínio sem `www` e um `CNAME` para o `www`. Tire registros `A` ou `CNAME` antigos desses mesmos nomes. Não mexa nos registros `MX` e `TXT` do e-mail da equipe.
- [ ] Se o DNS for da Cloudflare, deixe esses registros como **DNS only**, sem o proxy. A API conta exatamente dois proxies na frente dela (`TRUST_PROXY=2`: Vercel e Render) para saber o IP de quem acessa.
- [ ] Espere a Vercel marcar o domínio como válido. O certificado HTTPS ela emite sozinha.

**Confira:** `https://seu-dominio.com.br` abre o site com cadeado, o outro endereço leva ao principal, e `https://seu-dominio.com.br/api/regras` responde as regras.

> A sessão vale para um endereço só: quem estava dentro pelo `*.vercel.app` precisa entrar de novo no domínio novo. A conta é a mesma.

> O plano Hobby da Vercel é para uso pessoal. Se houver uso comercial, confira nas regras da Vercel se é preciso o plano Pro antes de abrir.

## 4. Endereços do site e da API

São três variáveis, em dois painéis. Todas com `https://`, sem caminho e sem barra no fim:

| Variável | Painel | Valor |
| --- | --- | --- |
| `SITE_URL` | Render > `engajadev-api` > **Environment** | o endereço **principal** do site: `https://seu-dominio.com.br` |
| `VITE_SITE_URL` | Vercel > **Settings** > **Environment Variables** | o mesmo endereço principal |
| `ENGAJADEV_API_URL` | Vercel > **Settings** > **Environment Variables** | o endereço da **API na Render**, como `https://engajadev-api.onrender.com` |

- [ ] Preencha `SITE_URL`, salve e faça o deploy da API. Ela monta os links dos e-mails. Sem ela nenhum e-mail com link sai; com `http://`, com caminho no fim ou sem o `https://`, a API não sobe.
- [ ] Preencha `VITE_SITE_URL`. Marque os ambientes **Production** e **Preview**. Ela é lida na hora do build e define `canonical`, `sitemap.xml`, `robots.txt` e a imagem de compartilhamento. Sem `https://`, com `localhost` ou com caminho no fim, o build para com o motivo no log e o site publicado continua o anterior. Vazia, o build não para: vale o domínio que a Vercel informa ou, sem ele, o endereço atual do site (`ENDERECO_PADRAO` em [`site/endereco-do-site.js`](../site/endereco-do-site.js)). Não é preciso commit ([Trocar de domínio](deploy.md#trocar-de-domínio)).
- [ ] Confira `ENGAJADEV_API_URL`. **Ela não muda com o domínio próprio**: continua apontando para a Render, nunca para o endereço do site.
- [ ] Confira que `ENGAJADEV_PROXY_SEGREDO` (Vercel) tem o mesmo valor de `PROXY_SEGREDO` (Render).
- [ ] Faça um **Redeploy** do site na Vercel: variável nova só vale em deploy novo.

**Confira:**

- `https://seu-dominio.com.br/api/saude` responde `{"ok":true,"versao":"..."}`.
- `https://seu-dominio.com.br/robots.txt` mostra o domínio novo na linha `Sitemap:`.
- `https://<endereço-da-api>/api/regras`, direto na Render, responde **403**. Está certo: a API só atende pelo site.

Erro 503 "O site está sem..." é variável faltando na Vercel. Erro 403 pelo site é segredo diferente nos dois lados: [Trocar o PROXY_SEGREDO](operacao.md#trocar-o-proxy_segredo).

## 5. E-mail pelo Resend

Sem este passo, "Esqueci a senha" e a troca de e-mail não funcionam.

- [ ] Crie a conta em resend.com com um **e-mail de trabalho** da equipe, não um pessoal, para o acesso não depender de uma pessoa só.
- [ ] No Resend, adicione o domínio e copie os registros que ele mostrar para o DNS, exatamente como estão. Na Cloudflare, use **DNS only**. A propagação pode demorar algumas horas.
- [ ] Espere o domínio aparecer como **verificado**. Antes disso o Resend recusa o envio.
- [ ] Crie uma chave de API com permissão **só de envio** (*Sending access*).
- [ ] Na Render, em `engajadev-api` > **Environment**, preencha:
  - `RESEND_API_KEY`: a chave;
  - `CONTATO_EMAIL` (opcional, recomendado): um e-mail que a equipe lê. Ele aparece nos avisos de e-mail trocado e de conta excluída, para quem não pediu.
- [ ] Na Vercel, preencha `VITE_CONTATO_EMAIL` com o mesmo e-mail e faça um **Redeploy**: ele aparece nos Termos e na Privacidade.
- [ ] Deixe `EMAIL_REMETENTE` vazia: o remetente é `EngajaDev <nao-responda@seu-dominio.com.br>`, com o domínio de `SITE_URL` sem o `www`, que tem de ser o verificado no Resend. Preencha só se verificar outro domínio.
- [ ] Não defina `EMAIL_TRANSPORTE=console`: em produção a API não sobe com esse valor.
- [ ] Salve e faça o deploy da API.

**Confira:** o log da subida não tem `[configuração]` falando de `RESEND_API_KEY`, `EMAIL_REMETENTE`, `CONTATO_EMAIL`, `SITE_URL` ou remetente. O teste do envio fica no passo 9.

## 6. Termos e privacidade

As páginas `/termos` e `/privacidade` ainda mostram "Texto provisório" e trechos "(a definir)". Isso precisa sair antes de abrir o cadastro ao público.

O texto das duas páginas, os pontos em aberto e a data ficam num arquivo só, [`site/src/textos-legais.js`](../site/src/textos-legais.js). Cada valor entra no meio de uma frase pronta (o comentário acima dele mostra qual). Troque o texto entre aspas inteiro, com os parênteses, e sem ponto final.

| Nome no arquivo | O que escrever | Onde aparece |
| --- | --- | --- |
| `IDADE_MINIMA` | nada: 16 anos, já aprovada | Termos, "Quem pode usar"; Privacidade, "Se você tem 16 ou 17 anos" |
| `CANAL_DE_CONTATO` | nada: o e-mail vem de `VITE_CONTATO_EMAIL`, na Vercel (passo 5) | Termos, "Contato"; Privacidade, "Seus direitos" |
| `RESPONSAVEL_PELOS_DADOS` | nome da pessoa ou empresa que responde pelo site e pelos dados | Termos, "O que é o EngajaDev"; Privacidade, "Quem cuida dos seus dados" |
| `DOCUMENTO_DO_RESPONSAVEL` | CNPJ ou CPF, com a sigla antes do número | junto do responsável, nas duas páginas |
| `ENDERECO_DO_RESPONSAVEL` | endereço | junto do responsável, nas duas páginas |
| `ENCARREGADO` | encarregado pelos dados (DPO) | Privacidade, "Quem cuida dos seus dados" |
| `FORO` | cidade e estado do foro | Termos, "Lei e foro" |
| `PRAZO_DE_EXCLUSAO` | nada: até 30 dias, já aprovado. Só vale com a [limpeza semanal das cópias](operacao.md#apagar-as-cópias-antigas), que é feita à mão | Privacidade, "Por quanto tempo" |
| `PRAZO_DOS_EMAILS` | prazo para apagar os e-mails trocados com a equipe, com o endereço de entrega dos brindes | Privacidade, "Por quanto tempo" |
| `PRAZO_DOS_DOCUMENTOS` | prazo para apagar a prova de idade ou de responsável | Privacidade, "Por quanto tempo" |
| `ATUALIZADO` | data da mudança, como `18 de dezembro de 2026` | fim das duas páginas |

- [ ] Preencha os outros pontos em aberto em [`site/src/textos-legais.js`](../site/src/textos-legais.js).
- [ ] Defina o serviço do e-mail de contato, onde ficam as cópias do banco e quem entrega os brindes, e cite os três na Privacidade, em "Com quem compartilhamos".
- [ ] Defina quem [apaga os e-mails e documentos](operacao.md#apagar-e-mails-e-documentos) toda semana.
- [ ] Se alguma das [duas branches abaixo](#texto-que-entra-junto-com-outras-branches) já entrou, confira se o texto dela entrou junto.
- [ ] Passe o texto por uma revisão jurídica. O texto fica no mesmo arquivo, nas listas `TERMOS` e `PRIVACIDADE`, e só promete o que o código cumpre: ao mudar uma frase, confira se o site faz o que ela diz.
- [ ] Só depois da revisão, tire o aviso: a linha `<Alerta tipo="aviso">Texto provisório...` em `Legal.jsx` e a conferência dela em [`site/src/testes/termos-e-marca.test.jsx`](../site/src/testes/termos-e-marca.test.jsx).
- [ ] **No mesmo commit que leva o texto ao ar, mude as duas datas:** `ATUALIZADO` e, com o mesmo dia, `TERMOS_VERSAO` em [`backend/src/termos.js`](../backend/src/termos.js) (formato `2026-12-18`; um teste do site falha se as duas forem diferentes). Depois rode `npm run termos -- --registrar` na pasta `site`. Quem aceitou a versão anterior passa a ter o aceite pendente.

  > **Atenção:** o texto novo ainda está com a data antiga (18/12/2026), de propósito, porque não foi publicado. Se ele entrar na branch de produção assim, quem aceitou o texto antigo aparece como se tivesse aceitado o novo, sem aviso. `npm run termos`, na pasta `site`, reprova nesse caso. O CI roda o mesmo em todo pull request. Quem junta sem pull request precisa rodar à mão, antes do push.

- [ ] Rode `npm test` na pasta `site` e na pasta `backend`.

**Confira:** as duas páginas no ar não têm mais "(a definir)" nem "Texto provisório", e `npm run termos` passa.

### Texto que entra junto com outras branches

Estas duas branches mudam o que o site faz. O texto de hoje fica errado quando elas entrarem: faça a troca em [`site/src/textos-legais.js`](../site/src/textos-legais.js) **no mesmo merge**, com a data nova.

**`feat/apagar-e-denunciar-comentario-e-devolver-post-removido`**

| Onde | Sai | Entra |
| --- | --- | --- |
| Termos, "O que você posta" | O site ainda não tem botão para editar um post, nem para editar ou apagar um comentário: o comentário some quando você exclui a conta. | Você também pode apagar os seus comentários, e todos mantêm os pontos. Se o comentário já deu pontos, comentar de novo no mesmo post não dá outra vez. O site ainda não tem botão para editar post nem comentário. |
| Termos, "Denúncia e moderação", 1º parágrafo | Quem tem conta pode denunciar o post de outra pessoa, no botão Denunciar. A denúncia não tira o post do ar sozinha | Quem tem conta pode denunciar o post ou o comentário de outra pessoa, no botão Denunciar. A denúncia não tira nada do ar sozinha |
| Termos, "Denúncia e moderação", 2º parágrafo | (acrescentar no fim) | A equipe também pode remover um comentário. Quem comentou perde os pontos que ganhou com ele, e quem postou mantém os seus. |
| Termos, "Denúncia e moderação", 3º parágrafo | pedir uma nova análise ou denunciar um comentário, um perfil, algo contra a lei | pedir uma nova análise ou denunciar um perfil, algo contra a lei |
| Termos, "Denúncia e moderação", 3º parágrafo | O site ainda não tem como devolver um post ao ar: se a equipe errou, ela combina a solução com você. | Se a equipe removeu um post por engano, ela pode devolver o post ao ar. Os pontos de quem postou voltam, até o limite do dia em que foram ganhos. Post removido antes de o site guardar esses pontos volta sem eles. |
| Privacidade, "Quais dados guardamos e para quê" | Denúncias que você faz: o post, o motivo e o detalhe que escrever. Servem para a moderação. | Denúncias que você faz: o post ou comentário, o motivo e o detalhe que escrever. Servem para a moderação. |
| Privacidade, "Quais dados guardamos e para quê" | (parágrafo novo, depois das denúncias) | Comentário apagado: o texto sai na hora do banco de dados. Fica o registro de que ele existiu (números do comentário, do post e da conta, datas e se deu pontos), para ninguém pontuar duas vezes. Post removido pela equipe: os pontos de quem postou ficam guardados, para voltarem se o post voltar. |
| Privacidade, "Por quanto tempo", o que sai ao excluir a conta | denúncias que você fez, pontos e prêmios. | denúncias que você fez, registro de comentários apagados, pontos (inclusive os guardados de posts removidos) e prêmios. |
| Privacidade, "Por quanto tempo", lista do que continua | as denúncias que outras pessoas fizeram desses posts | as denúncias que outras pessoas fizeram desses posts e dos seus comentários, sem o texto do comentário |

**`feat/sino-avisa-curtida-comentario-e-brinde`**

| Onde | Sai | Entra |
| --- | --- | --- |
| Termos, "Denúncia e moderação", 3º parágrafo | O site ainda não avisa quem postou nem quem denunciou sobre a decisão. | Se a equipe remover o seu post, o sino do site avisa você, sem dizer o motivo. O site ainda não avisa quem denunciou. |
| Privacidade, "Quais dados guardamos e para quê" | (parágrafo novo, depois das denúncias) | Avisos do sino: qual foi o aviso (curtida, comentário, prêmio ou post removido), o post ou pedido, a data e até quando você leu. Servem para avisar você do que aconteceu. |
| Privacidade, "Por que podemos usar", 1º parágrafo | Conta, acesso, perfil, posts, pontos, prêmios e respostas ao seu contato | Conta, acesso, perfil, posts, pontos, prêmios, avisos do sino e respostas ao seu contato |
| Privacidade, "Por quanto tempo", 1º parágrafo | (acrescentar no fim) | Os avisos do sino aparecem por 30 dias e depois são apagados numa limpeza que roda quando alguém usa o site. |
| Privacidade, "Por quanto tempo", o que sai ao excluir a conta | denúncias que você fez, | denúncias que você fez, avisos que você recebeu, |

Se as duas entrarem, as trocas do 3º parágrafo de "Denúncia e moderação" valem juntas: cada linha troca uma frase diferente.

## 7. Quem administra (`ADMIN_EMAILS`)

**Primeiro a conta, depois a lista.** Um e-mail posto na lista antes de ter conta não dá admin a ninguém, nem depois do cadastro.

- [ ] Quem vai administrar cria a conta pelo site, em `/cadastro`, com o e-mail que vai para a lista. O cadastro não confirma o e-mail: confira se foi digitado certo e se a conta é mesmo da pessoa.
- [ ] Na Render, preencha `ADMIN_EMAILS` com esses e-mails, separados por vírgula. O ideal são **pelo menos duas pessoas**.
- [ ] Salve e faça o deploy da API: a lista só é lida quando ela sobe.
- [ ] Entre com a conta de admin, abra **Admin** > **Regras** e revise as regras de pontos.
- [ ] Combine quem cuida de **prêmios e moderação**. Pelo botão **Admin** do topo: `/admin/premios` (criar e editar prêmio), `/admin/resgates` (marcar entregue ou cancelar) e `/admin/denuncias` (manter ou remover o post). Qualquer pessoa conectada denuncia pelo próprio post.
- [ ] Não rode `npm run semear` em produção: ele cria contas de exemplo com senha pública.

**Confira:** `/admin/regras` abre e salva para essas contas, e o log **não** tem `ADMIN_EMAILS tem e-mail sem conta`. Se tiver, tire o e-mail da lista, faça o deploy, confira a conta, ponha o e-mail de volta e faça outro deploy ([Quem administra](deploy.md#quem-administra-admin_emails)).

## 8. Backup

No plano pago a Render permite voltar a um ponto dos últimos dias (`engajadev-banco` > **Recovery**). Tenha também uma cópia fora da Render. Os comandos estão em [Backup e restauração](operacao.md#backup-e-restauração).

- [ ] Instale o cliente do Postgres, na mesma versão principal do banco.
- [ ] [Faça um backup](operacao.md#fazer-um-backup) e anote a linha `No banco:`.
- [ ] [Guarde o arquivo](operacao.md#onde-guardar) fora deste computador, em pasta de acesso restrito. Ele tem e-mails e dados das contas.
- [ ] [Restaure](operacao.md#restaurar-um-backup) num banco **novo e vazio**, nunca no de produção.
- [ ] Defina quem faz a cópia, em que dia e onde guarda. O recomendado é todo dia.
- [ ] Defina quem [apaga as cópias antigas](operacao.md#apagar-as-cópias-antigas) toda semana. Nada faz isso sozinho, e a Política de privacidade diz que os dados de uma conta excluída saem das cópias em até 30 dias.
- [ ] Gere a [lista de contas excluídas](operacao.md#repetir-as-exclusões-depois-de-restaurar) junto com cada cópia.
- [ ] Tire o seu IP da lista de acesso do banco.

**Confira:** a restauração termina com `Backup restaurado.` e os mesmos números da linha `No banco:`.

## 9. Testes de produção

Use sempre o endereço **principal**. A fumaça não segue redirecionamento e falha no endereço que só redireciona.

- [ ] **Fumaça**, que testa a API pelo site. Precisa só do Node 22:

  ```sh
  cd backend
  node scripts/fumaca.js https://seu-dominio.com.br
  ```

- [ ] **Navegador (e2e de produção)**, que usa as telas como uma pessoa. Precisa do Chrome ou do Edge:

  ```sh
  cd site
  npm ci
  npm run e2e:producao -- https://seu-dominio.com.br
  E2E_TELA=390x844 npm run e2e:producao -- https://seu-dominio.com.br   # em tamanho de celular
  ```

  Não confunda com `npm run e2e`, que testa uma cópia local.

- [ ] **À mão**, o que os scripts não cobrem:
  - [ ] "Esqueci a senha" com um e-mail de verdade: a mensagem chega (veja também o spam), o link abre no domínio novo e a senha nova funciona;
  - [ ] "Mudar e-mail": o link chega no endereço novo e o aviso chega no antigo;
  - [ ] curtir e comentar com duas contas, e os pontos aparecem na carteira e no placar;
  - [ ] em `/admin/regras`, mudar um valor, salvar, conferir e voltar ao que era;
  - [ ] resgatar um prêmio em `/premios`, se já houver algum cadastrado (passo 7);
  - [ ] abrir o site num celular.

**Confira:** os dois scripts saem com código `0`. O código `1` é passo que falhou (o relatório diz qual) e o `2` é endereço faltando.

Cada rodada de cada script cria uma conta de teste, e o limite é de 10 cadastros por rede por hora. Os dois excluem a conta e o post no fim; se a última linha disser que a conta **ficou no banco**, ela sai no passo 10. Se o e-mail não chegar, procure `[e-mail] não deu para enviar` no log da API: o motivo está na linha.

## 10. Limpar as contas de teste

O script só lista, a não ser que receba `--confirmar`. Ele nunca apaga quem administra nem contas fora dos prefixos `fumaca_`, `e2e_` e `print_`. Conta com um desses prefixos mas com e-mail que não termina em `.invalid` também fica, porque pode ser de uma pessoa.

- [ ] Faça um backup novo (passo 8): o que for apagado só volta por ele.
- [ ] Libere o seu IP no banco, como no passo 8.
- [ ] **Liste** e confira conta por conta:

  ```sh
  cd backend
  npm ci
  DATABASE_URL='<External Database URL>?sslmode=require' node scripts/limpar-contas-de-teste.js
  ```

- [ ] **Apague**, com o mesmo comando e `--confirmar` no fim:

  ```sh
  DATABASE_URL='<External Database URL>?sslmode=require' node scripts/limpar-contas-de-teste.js --confirmar
  ```

- [ ] Contas que você criou à mão no passo 9 não entram na limpeza: exclua pela tela, em Minha conta > Excluir minha conta.
- [ ] Tire o seu IP da lista de acesso.

**Confira:** rodar a listagem de novo mostra `Nenhuma conta de teste para apagar.` e o feed não tem post de teste. Para contas que aparecem como `Mantida`: [Limpar as contas de teste](operacao.md#limpar-as-contas-de-teste).

**Pronto para abrir** quando os 10 passos estiverem marcados.

## Depois de cada deploy

A Render publica sozinha todo push na branch de produção que mude algo em `backend/`. Push que só mexe no site não publica a API, e a `versao` dela continua a anterior.

- [ ] O deploy terminou sem erro na Vercel e, se `backend/` mudou, na Render.
- [ ] `https://seu-dominio.com.br/api/saude` responde `"ok":true`. Se a API mudou, `versao` são os 7 primeiros caracteres do commit publicado.
- [ ] A fumaça passa. Se a API mudou, confira também o commit:

  ```sh
  cd backend
  FUMACA_VERSAO_ESPERADA=abc1234 node scripts/fumaca.js https://seu-dominio.com.br
  ```

- [ ] Se mudou alguma tela, o e2e de produção passa.
- [ ] O log da API não tem `[configuração]` nem `"nivel":"erro"` novos.
- [ ] Se mudou algo de e-mail, `SITE_URL` ou Resend, faça um "Esqueci a senha" de verdade.
- [ ] Se mudou `ADMIN_EMAILS`, uma conta de admin ainda abre `/admin/regras`.
- [ ] As contas de teste foram limpas (passo 10). Só é preciso se algum script disse que a conta ficou no banco.

Antes de um deploy com migration nova, faça um backup. Se algo quebrou: [Se a API não sobe](operacao.md#se-a-api-não-sobe), que inclui o **Rollback** na Render.

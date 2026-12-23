# Operação em produção (runbook)

Guia rápido para quem cuida do EngajaDev no ar: onde olhar quando algo quebra e o que fazer. A publicação em si está em [deploy.md](deploy.md).

```
navegador ──> Vercel (site) ──/api/*──> Render (API) ──> Postgres da Render
```

## Logs

A API escreve **uma linha JSON por pedido** na saída padrão, que a Render guarda:

```json
{"ts":"2026-12-21T14:03:11.402Z","nivel":"info","evento":"pedido","id":"7c1e…","metodo":"POST","rota":"/api/posts","status":201,"ms":35}
```

| Campo | O que é |
| --- | --- |
| `ts` | Hora (UTC) em que o pedido terminou |
| `nivel` | `info` (pedido) ou `erro` (erro inesperado, status 5xx) |
| `id` | Id do pedido. A resposta devolve o mesmo valor no cabeçalho **`X-Request-Id`** |
| `metodo`, `rota`, `status`, `ms` | Método, rota, status HTTP e duração em milissegundos |

- A `rota` é o **padrão** da rota (`/api/posts/:id`), nunca o endereço de verdade, e a query (`?...`) nunca é gravada.
- **Nunca entram** senha, cookie, token, e-mail, IP nem corpo do pedido ou da resposta.
- Erro inesperado (5xx) ganha uma linha `"evento":"erro"` com o mesmo `id`, o nome do erro e a **pilha** (`pilha`). E-mails, endereços de banco (`postgres://usuário:senha@…`) e valores longos que parecem token são trocados por `[e-mail-removido]`, `[endereço-removido]` e `[valor-removido]`. Mesmo assim, não cole a pilha em lugar público.
- Se a hospedagem já mandou um `X-Request-Id` simples (letras, números, `.`, `_`, `-`, de 8 a 64 caracteres), a API o aproveita; senão cria um novo.
- Cada ação de admin que muda algo ganha uma linha `"evento":"admin"` com o `id` do pedido e a `acao` (ex.: `resgate_entregue`). Quem fez e em que registro ficam só no banco, na tabela `admin_acoes`, e aparecem em `GET /api/admin/auditoria`.
- `LOG_PEDIDOS=0` desliga as linhas de pedido e de admin (as de erro continuam).

### Ver os logs na Render

1. Painel da Render > `engajadev-api` > **Logs**.
2. Filtre por texto: `"nivel":"erro"` mostra só os erros; `"status":500` ou `"status":429` filtram por status; um `id` mostra tudo do mesmo pedido.
3. Para investigar uma reclamação: peça à pessoa o horário aproximado, procure os `"nivel":"erro"` daquela hora e abra a pilha. Se ela tiver o `X-Request-Id` (aba Rede do navegador, nos cabeçalhos da resposta), procure por ele.
4. Pedidos lentos: procure `"ms":` com valores altos. No plano grátis o primeiro pedido depois de a API dormir leva perto de um minuto; isso não é erro.
5. Logs do site (repasse de `/api`): painel da Vercel > projeto > **Logs**.

Retenção da Render é curta (algumas horas ou dias, conforme o plano): se precisar de um problema depois, copie as linhas relevantes logo.

## Se a API não sobe

Sintoma: `https://<site>/api/saude` não responde ou dá erro 5xx; deploy marcado como **Failed** na Render.

1. Render > `engajadev-api` > **Events** (qual deploy falhou) e **Logs** (a causa).
2. Procure a mensagem:
   - `[configuração] …`: falta variável. Em produção a API exige `DATABASE_URL`, `TRUST_PROXY` e `PROXY_SEGREDO` (com pelo menos 32 caracteres). Corrija em **Environment** e faça **Manual Deploy**.
   - `Não deu para aplicar as migrations` ou erro de SQL: veja [Se a migration falha](#se-a-migration-falha).
   - Erro de conexão com o banco (`ECONNREFUSED`, `password authentication failed`, `ENOTFOUND`): confira se `engajadev-banco` está **Available** e se `DATABASE_URL` ainda é a do banco (veja [Se o Postgres grátis expirar](#se-o-postgres-grátis-expirar)).
   - `npm ci` falhou no build: o `package-lock.json` não bate com o `package.json`; corrija no repositório.
3. Se foi o último deploy que quebrou e a causa não é óbvia: **Events** > deploy anterior que funcionava > **Rollback**. Depois corrija no código com calma.
4. Depois de subir: abra `/api/saude` (deve responder `{"ok":true,"versao":"…"}` com o commit esperado) e rode a [fumaça](#rodar-a-fumaça).
5. `/api/saude` responde `503` com "Sem conexão com o banco": a API está de pé, mas o Postgres não. Veja o painel do banco.
6. Site responde 403 em `/api/...` mas a API está ok: o `PROXY_SEGREDO` está diferente nos dois lados ([trocar o PROXY_SEGREDO](#trocar-o-proxy_segredo)).
7. API grátis "fora do ar" logo depois de ficar parada: ela dorme; espere até um minuto no primeiro acesso.

## Se a migration falha

As migrations rodam sozinhas quando a API sobe (com trava, então duas subidas não rodam juntas) e todas as pendentes rodam juntas numa única transação: se uma falhar, **nenhuma fica aplicada** e a API não sobe. Assim o banco continua consistente.

1. Leia no log a migration que falhou e a mensagem do Postgres (`Não deu para aplicar as migrations: …`).
2. Reproduza fora da produção: rode `npm run migrar` (em `backend/`) contra um banco de teste novo (`PGLITE_DIR` vazio, sem `DATABASE_URL`) e depois contra uma cópia restaurada do backup (veja [Restaurar um backup](#restaurar-um-backup)).
3. Corrija **criando uma migration nova** ou ajustando a que ainda não foi aplicada em produção. Nunca edite uma migration que já rodou em produção.
4. Faça push; o deploy tenta de novo. Se precisar voltar o código, use **Rollback** na Render: o banco continua no estado anterior às migrations pendentes.
   - Mensagem `O banco tem a migration N "x", mas o código espera "y"`: o banco foi criado por outra versão do código (ordem diferente). Confira se o deploy é da branch certa; não mexa na tabela `migracoes` sem um backup.
5. Se a migration falhou **depois de aplicada** (dados errados, não erro): restaure o último backup num banco novo, confira, e só então decida (veja [Restaurar um backup](#restaurar-um-backup)).
6. Antes de qualquer migration arriscada, [faça um backup](#fazer-um-backup).

## Se o Postgres grátis expirar

O banco do plano grátis da Render **é suspenso 30 dias depois de criado e apagado 14 dias depois disso** (30 + 14). Não tem backup automático.

- **Antes dos 30 dias:** troque o plano de `engajadev-banco` para `basic-256mb` (painel > banco > **Settings** > **Instance Type**, ou `plan:` no `render.yaml`). Sem recriar nada: os dados ficam. Anote a data de criação do banco e ponha um lembrete antes dos 30 dias.
- **Nos 14 dias de carência (banco suspenso):** a API passa a dar erro de banco. Faça o upgrade de plano no painel: o banco volta com os dados. Faça também um backup assim que voltar.
- **Depois dos 14 dias (banco apagado):** os dados se foram. Para voltar ao ar:
  1. Crie um banco novo (plano pago) na Render, ou **New > Blueprint** de novo.
  2. Se houver backup, restaure ([abaixo](#restaurar-um-backup)).
  3. Confira que `DATABASE_URL` da `engajadev-api` aponta para o banco novo, faça **Manual Deploy** (as migrations recriam o esquema) e rode a fumaça.
  4. Cadastre-se de novo e refaça o `ADMIN_EMAILS` (conta primeiro, depois o e-mail na lista e Deploy: veja [deploy.md](deploy.md#quem-administra-admin_emails)).

## Trocar o PROXY_SEGREDO

Troque quando o segredo vazar (apareceu em log, chat, print) ou quando alguém que o conhecia sair. O segredo precisa ser **igual nos dois lados**: `PROXY_SEGREDO` na Render e `ENGAJADEV_PROXY_SEGREDO` na Vercel.

1. Gere um valor novo com pelo menos 32 caracteres, por exemplo: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Não cole em chat nem commit.
2. Render > `engajadev-api` > **Environment** > `PROXY_SEGREDO` = valor novo > **Save** (a Render reinicia a API).
3. Vercel > projeto > **Settings** > **Environment Variables** > `ENGAJADEV_PROXY_SEGREDO` = o mesmo valor > **Redeploy** do site (a variável só vale num deploy novo).
4. Entre os passos 2 e 3 o site responde 403 nas chamadas à API. Faça os dois em sequência rápida, de preferência num horário calmo.
5. Confira: `https://<site>/api/regras` responde as regras, e a [fumaça](#rodar-a-fumaça) passa. Se a fumaça falhar já no cadastro (e `/api/saude` estiver ok), os dois lados ainda estão diferentes.

## Rodar a fumaça

O teste de fumaça faz o fluxo real (saúde, cadastro, entrar, feed, postar, placar, carteira, remover, sair) contra o site no ar. Rode depois de **todo deploy** e depois de trocar segredo ou restaurar backup.

```sh
cd backend
node scripts/fumaca.js https://<endereço-do-site>
# conferir também o commit no ar (7 primeiros caracteres):
FUMACA_VERSAO_ESPERADA=abc1234 node scripts/fumaca.js https://<endereço-do-site>
```

- Código de saída `0` = tudo passou; `1` = algum passo falhou (o relatório diz qual); `2` = faltou a URL.
- A API grátis dorme: o primeiro pedido pode levar perto de um minuto (cada pedido espera até 90 s).
- Cria uma conta de teste (`…@engajadev.invalid`) a cada rodada e a exclui no fim; se ela ficar no banco, veja [Limpar as contas de teste](#limpar-as-contas-de-teste).
- Se falhar, pegue o horário, procure `"nivel":"erro"` nos logs da Render e siga [Se a API não sobe](#se-a-api-não-sobe).

## Limpar as contas de teste

A fumaça e o teste de navegador excluem a conta que criam, mas ela pode ficar no banco se a rodada for interrompida (e as rodadas antigas não excluíam). O [`backend/scripts/limpar-contas-de-teste.js`](../backend/scripts/limpar-contas-de-teste.js) apaga as contas cujo @usuário **começa com** `fumaca_`, `e2e_` ou `print_` (maiúsculas ou minúsculas) **e** cujo e-mail termina em `.invalid` (o dos testes), com tudo que depende delas.

1. Faça um backup ([abaixo](#fazer-um-backup)): o que for apagado só volta por ele.
2. Libere o seu IP no banco e copie o **External Database URL** ([Fazer um backup](#fazer-um-backup)), com `?sslmode=require` no fim.
3. **Liste** (padrão, igual a `--dry-run`; não muda nada):

   ```sh
   cd backend
   DATABASE_URL='<External Database URL>?sslmode=require' node scripts/limpar-contas-de-teste.js
   ```

4. **Confira a lista, conta por conta.** O @usuário é livre no cadastro: uma pessoa de verdade pode ter escolhido `@print_maria`. Por isso a conta cujo e-mail não termina em `.invalid` **não é apagada pelo `--confirmar`**: aparece como `Mantida (o e-mail não é de teste, pode ser uma pessoa)`.
5. **Apague:** o mesmo comando com `--confirmar` no fim.
   - Só se tiver certeza de que uma conta `Mantida` pelo e-mail é de teste, escreva o @usuário dela: `--incluir-emails-reais=print_ab12,e2e_cd34`. Liste primeiro, sem `--confirmar`: ela aparece com `ATENÇÃO`. Não existe opção para incluir todas, e um nome errado, fora dos prefixos ou de quem administra cancela tudo.
6. Tire o seu IP da lista de acesso do banco.

- **Sai:** a conta, sessões, links de e-mail, posts, curtidas, comentários e denúncias (os feitos por ela e os de qualquer pessoa nos posts dela), pontos, lugar no placar e resgates. O estoque de resgate pendente volta. Notificações não têm tabela no banco. O link de um post apagado pode ser divulgado de novo.
- **Fica:** os pontos que pessoas de verdade ganharam com as contas de teste, como em [excluir conta](excluir-conta.md).
- **Nunca apaga** conta fora dos prefixos nem de quem administra (com a concessão de admin ou com o e-mail na última lista `ADMIN_EMAILS` que a API leu); essas aparecem como `Mantida`.
- Tudo numa transação: se algo falhar, nada é apagado. O script não aplica migrations e não mostra o endereço do banco nem e-mails.
- Código de saída `0` = ok; `1` = falhou; `2` = uso errado (opção desconhecida, `--incluir-emails-reais` sem nomes ou sem `DATABASE_URL`).

## Backup e restauração

Os comandos rodam na pasta `backend/`, em qualquer sistema, só com o Node 22 e o cliente do Postgres (`pg_dump`, `pg_restore` e `psql`). Eles não mostram o endereço do banco.

**Uma vez só:** instale o Postgres na mesma versão principal do banco (painel > `engajadev-banco` > **Info**). No Windows, use o instalador de postgresql.org e ponha `C:\Program Files\PostgreSQL\<versão>\bin` no PATH; ele traz também um Postgres local, que serve para testar a restauração.

### Fazer um backup

1. No painel, em `engajadev-banco` > **Networking** > **Access Control**, libere o seu IP. Em **Connections**, copie o **External Database URL**.
2. Gere o arquivo:

   ```sh
   DATABASE_URL='<External Database URL>?sslmode=require' node scripts/backup.js
   ```

   No PowerShell:

   ```powershell
   $env:DATABASE_URL = '<External Database URL>?sslmode=require'
   node scripts/backup.js
   Remove-Item Env:DATABASE_URL
   ```

3. O comando termina com `Backup pronto:` e o nome do arquivo (`backups/engajadev-AAAAMMDD-HHMMSS.dump`, hora em UTC). **Anote a linha `No banco:`** junto do arquivo, com os números de contas, posts, curtidas, comentários, pontos e migration.
4. Tire o seu IP da lista de acesso.

### Onde guardar

- Fora deste computador e fora da Render, numa pasta da equipe com acesso restrito. O arquivo tem e-mails e dados das contas: trate como segredo e nunca ponha no git, em chat ou em issue.
- Faça todo dia e antes de cada deploy com migration nova. O projeto não agenda isso sozinho.
- Guarde mais de um: se o estrago só for notado depois, o último backup já pode estar estragado.
- Anote todos os lugares onde há cópia. Sem essa lista não dá para apagar as antigas.

### Apagar as cópias antigas

**Nada apaga as cópias sozinho.** O `scripts/backup.js` só cria arquivos, e o projeto não tem agendamento. A Política de privacidade diz que os dados de uma conta excluída saem das cópias em até 30 dias: isso só é verdade se alguém fizer esta limpeza **toda semana**.

1. Confira se há uma cópia desta semana e se ela abriu (`Backup pronto:`). Se não houver, faça uma antes.
2. Em cada lugar onde há cópia, ordene os arquivos por nome. A data está no nome: `engajadev-AAAAMMDD-HHMMSS.dump`.
3. Apague os que têm **mais de 14 dias** pela data do nome, não pela data do arquivo, que muda quando ele é copiado. Com a limpeza semanal, nenhuma cópia passa de 21 dias. Se uma semana falhar, o máximo é 28, ainda dentro do prazo.
4. Procure também em:
   - `backups/`, dentro de `backend/` e na raiz do projeto (o `scripts/backup-banco.sh` antigo grava na pasta de onde foi chamado), incluindo arquivos `.parcial`;
   - bancos de ensaio com dados de verdade: apague com `dropdb -U postgres ensaio`;
   - bancos antigos na Render, que ficaram depois de uma volta no tempo ou de uma restauração num banco novo.
5. Esvazie a lixeira e o histórico de versões da pasta da equipe. Arquivo na lixeira ainda é cópia.
6. Anote a data e quem fez. Se uma semana passar em branco, faça assim que notar.

As cópias da própria Render saem sozinhas: a volta no tempo guarda 3 dias (plano Hobby) ou 7 (Pro ou maior), e a cópia exportada em **Recovery**, 7 dias ([documentação da Render](https://render.com/docs/postgresql-backups)). O arquivo exportado que alguém baixou é cópia da equipe: apague como as outras.

A lista `excluidas.json`, da seção [Repetir as exclusões](#repetir-as-exclusões-depois-de-restaurar), não é cópia do banco: guarde sempre.

### Apagar e-mails e documentos

Excluir a conta não apaga a caixa de e-mail da equipe. **Nada faz isso sozinho.** Os prazos ainda não foram escolhidos: estão "(prazo a definir)" em `PRAZO_DOS_EMAILS` e `PRAZO_DOS_DOCUMENTOS`, em [`site/src/textos-legais.js`](../site/src/textos-legais.js), e aparecem na Política de privacidade. Depois de escolhidos, faça junto com a limpeza semanal das cópias:

1. Apague os e-mails trocados com as pessoas que passaram do prazo (a definir), com os anexos. Isso inclui o endereço e o telefone de entrega de brindes.
2. Apague as provas de idade e de responsável que passaram do prazo (a definir). Se alguém salvou o arquivo fora do e-mail, apague lá também.
3. Esvazie a lixeira do e-mail e das pastas.
4. Anote a data e quem fez, sem copiar dados das pessoas.

### Restaurar um backup

Teste primeiro num banco **novo e vazio**, como um no Postgres do seu computador (`createdb -U postgres ensaio`):

1. Veja o que há no destino. Este comando não muda nada:

   ```sh
   DATABASE_URL='postgres://postgres:<senha>@localhost:5432/ensaio' node scripts/restaurar.js backups/engajadev-AAAAMMDD-HHMMSS.dump
   ```

   No PowerShell, defina e apague `$env:DATABASE_URL` como no backup.
2. Se o destino é o certo, rode de novo com `--confirmar` no fim. Tudo acontece numa transação: se der erro, o destino fica como estava.

### Conferir

- O comando termina com `Backup restaurado.` e os números do banco. Eles têm de bater com a linha `No banco:` anotada no backup. Se alguém usou o site bem na hora do backup, pode haver uma diferença pequena.
- `npm ci` e depois `npm run migrar`, com o mesmo `DATABASE_URL`, respondem `O banco já está em dia.` (ou aplicam só as migrations criadas depois do backup).

O ensaio completo (criar dados, backup, estragar, restaurar e comparar todas as tabelas) roda sozinho num Postgres descartável com `node --test test/restaurar.test.js`. Se o Postgres não estiver no PATH, diga a pasta dele em `PG_BIN`; sem ele, o ensaio é pulado.

### Voltar a produção

O que foi feito no site depois do backup se perde. Em plano pago, veja antes se **Recovery** (voltar a um ponto no tempo) resolve. Ele cria um banco novo com os dados daquele momento: valem os passos 1, 2 e 4 a 8, com o endereço do banco novo. **Quem excluiu a conta depois desse momento também volta**, então repita as exclusões.

1. Suspenda a API na Render (`engajadev-api` > **Settings** > **Suspend**), para ninguém gravar no meio.
2. Faça um backup do estado atual, mesmo estragado, e atualize a [lista de contas excluídas](#repetir-as-exclusões-depois-de-restaurar).
3. Restaure com o endereço do banco de produção: primeiro sem `--confirmar`, para conferir o destino, e depois com ele.
4. Confira os números.
5. **Antes de religar a API**, [repita as exclusões](#repetir-as-exclusões-depois-de-restaurar): quem excluiu a conta depois do backup voltou inteiro com ele.
6. Religue a API (**Resume**), veja `/api/saude` e rode a [fumaça](#rodar-a-fumaça).
7. Tire o seu IP da lista de acesso e avise quem usou o site no período.
8. Se restaurou num banco novo, apague o antigo na Render quando o site estiver conferido, em até 14 dias. Ele ainda tem os dados de todas as contas.

Se o comando disser que o destino **tem tabelas que o backup não tem**, uma migration posterior criou tabelas e nada foi mudado. Restaure num banco novo da Render, troque o `DATABASE_URL` da API para ele, atualize o nome do banco no `render.yaml` e siga os passos 4 a 8.

### Repetir as exclusões depois de restaurar

O `scripts/restaurar.js` troca as tabelas pelas da cópia. Quem excluiu a conta **depois** dela volta com nome, e-mail, posts e pontos, e precisa ser excluído de novo. Nada faz isso sozinho.

Os dois comandos rodam na pasta `backend/`, depois de `npm ci`, com o `DATABASE_URL` definido como no backup. São iguais no terminal comum e no PowerShell.

**1. Guardar a lista.** Rode junto com cada backup e, se o banco ainda abrir, logo antes de restaurar. O comando junta em `backups/excluidas.json` o número, a data de criação e a data de exclusão de cada conta excluída, sem nome nem e-mail. Guarde uma cópia do arquivo junto dos backups.

```sh
node --input-type=module -e '
const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import(`node:fs`);
const { abrirBanco } = await import(`./src/db.js`);
const lista = `backups/excluidas.json`;
const db = await abrirBanco({ url: process.env.DATABASE_URL, migrar: false });
const doBanco = await db.all(`SELECT id, criado_em, excluido_em FROM usuarios WHERE excluido_em IS NOT NULL`);
await db.fechar();
const antes = existsSync(lista) ? JSON.parse(readFileSync(lista, `utf8`)) : [];
const contas = [...new Map([...antes, ...doBanco].map((c) => [`${c.id}-${c.criado_em}`, c])).values()];
mkdirSync(`backups`, { recursive: true });
writeFileSync(lista, JSON.stringify(contas, null, 1));
console.log(`Contas excluidas na lista: ${contas.length}`);
'
```

**2. Excluir de novo.** Rode depois de restaurar, com a API ainda suspensa. Se a cópia for anterior à última migration, rode `npm run migrar` antes. O comando só mexe na conta que está na lista, tem a mesma data de criação e voltou ativa. Ele usa a mesma função do botão **Excluir conta** e não manda e-mail.

```sh
node --input-type=module -e '
const { readFileSync } = await import(`node:fs`);
const { abrirBanco } = await import(`./src/db.js`);
const { excluirConta } = await import(`./src/rotas/conta.js`);
const db = await abrirBanco({ url: process.env.DATABASE_URL, migrar: false });
let feitas = 0;
for (const c of JSON.parse(readFileSync(`backups/excluidas.json`, `utf8`))) {
  const voltou = await db.get(`SELECT id FROM usuarios WHERE id = ? AND criado_em = ? AND excluido_em IS NULL`, [c.id, c.criado_em]);
  if (!voltou) continue;
  await excluirConta({ db, agora: () => c.excluido_em }, voltou);
  feitas += 1;
  console.log(`Excluida de novo: conta ${c.id}`);
}
await db.fechar();
console.log(`Total: ${feitas}`);
'
```

**Confira:** rode o segundo comando outra vez. Ele tem de responder `Total: 0`.

**Se o banco se perdeu e a lista está velha:** a Resend guarda por alguns dias os e-mails "Sua conta no EngajaDev foi excluída". Para cada um enviado depois da última lista, ache a conta pelo e-mail no banco restaurado (`SELECT id, criado_em FROM usuarios WHERE lower(email) = '...'`) e acrescente uma linha à lista, com a data do e-mail em milissegundos no lugar de `excluido_em`.

**Excluir uma conta a pedido** (menor de 16 anos ou pedido do responsável): só depois de uma pessoa da equipe conferir o caso pelo e-mail da conta. Faça um backup, acrescente a conta à lista do mesmo jeito, com a data de hoje, e rode o segundo comando. Não dá para desfazer pelo site. Avise a pessoa por e-mail, porque o comando não avisa. Não use com a única conta que administra: o comando não tem a trava que o site tem.

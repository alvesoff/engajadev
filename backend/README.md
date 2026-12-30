# EngajaDev: backend

API do EngajaDev: contas, posts, curtidas, comentários, pontos, rankings, carteira e prêmios. Node.js + Express + Postgres. No desenvolvimento e nos testes o banco é o [PGlite](https://pglite.dev), um Postgres que roda dentro do Node: não precisa instalar nada. Em produção, a API usa um Postgres de verdade (`DATABASE_URL`).

## Requisitos

- Node.js 22.13 ou mais novo

## Como rodar

```bash
cd backend
npm install
cp .env.example .env   # opcional: os valores padrão já funcionam
npm start              # API em http://localhost:4400
```

`npm run dev` reinicia sozinho quando um arquivo muda. Sem `DATABASE_URL`, o banco fica em `data/pglite` (fora do git).

Para ter dados de exemplo (6 pessoas, 8 posts, curtidas, comentários e 4 prêmios) num banco vazio: `PGLITE_DIR=./data/exemplo npm run semear` (e suba a API com o mesmo `PGLITE_DIR`). As contas de exemplo usam a senha `senha-forte-123`.

## Testes

```bash
npm test
```

Os testes usam o PGlite na memória. `test/driver-pg.test.js` roda o fluxo inteiro pelo driver `pg` (o de produção), com o PGlite servido pela rede.

O PGlite tem uma conexão só, então nele duas transações nunca se cruzam. Os testes de travas de `test/concorrencia.test.js` precisam de um Postgres desta máquina (criam e apagam um banco próprio) e são pulados sem ele:

```bash
TESTE_POSTGRES_URL=postgres://postgres@127.0.0.1:5432/postgres node --test test/concorrencia.test.js
node bench/concorrencia.js --banco=postgres://postgres@127.0.0.1:5432/postgres   # várias pessoas usando a API ao mesmo tempo
```

Os resultados estão em [`docs/desempenho.md`](../docs/desempenho.md).

`npm run test:postgres` roda a mesma suíte num Postgres de verdade (baixado para uma pasta temporária e apagado no fim), com os testes de ações ao mesmo tempo, que o PGlite não consegue fazer. Use antes de publicar mudança de migration, SQL ou transação: veja [docs/deploy.md](../docs/deploy.md#antes-de-publicar-testar-num-postgres-de-verdade). Ela também entra na bateria inteira: `npm run bateria -- --postgres`, em [`site/`](../site/README.md#bateria-inteira-e-só-o-que-mudou).

## Banco e migrations

- O esquema fica em [`src/migracoes.js`](src/migracoes.js), numa lista em ordem. Cada migration roda uma vez só e fica registrada na tabela `migracoes`.
- A API aplica as que faltam ao subir (com uma trava, para duas instâncias não aplicarem a mesma). `npm run migrar` aplica e sai, para rodar antes no deploy.
- Para mudar o esquema, acrescente uma migration no fim da lista. Nunca edite uma que já foi para produção.
- Tabela ou coluna nova também entra em [`src/copia-dos-dados.js`](src/copia-dos-dados.js): na cópia que a pessoa baixa ou na lista do que fica de fora, com o motivo. Sem isso, `test/copia-dos-dados.test.js` falha.
- Toda ação que confere um limite ou um saldo e depois grava (curtir, comentar, postar, resgatar) roda numa transação que trava a conta das pessoas envolvidas. Duas ações ao mesmo tempo esperam a vez, em vez de passar juntas do limite ou gastar os mesmos pontos. Transação nova segue a mesma ordem: `travarPessoas` antes de mexer em post, curtida, comentário ou lançamento, e só consultas ao banco dentro dela (num conflito, ela roda de novo).

## Configuração (.env)

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `PORT` | `4400` | Porta da API |
| `DATABASE_URL` | vazio | Postgres (`postgres://...`). Vazio = PGlite local. Obrigatória em produção |
| `DATABASE_POOL_MAX` | `10` | Conexões abertas com o Postgres |
| `DATABASE_ESPERA_MS` | `10000` | Quanto um pedido espera por uma conexão com o Postgres antes de responder `503` |
| `DATABASE_CONSULTA_MS` | `15000` | Quanto cada consulta pode demorar antes de a API responder `503`. Migrations (10 min), excluir conta e refazer o placar (5 min) têm prazo próprio |
| `PGLITE_DIR` | `./data/pglite` | Pasta do PGlite local (só sem `DATABASE_URL`) |
| `NODE_ENV` | `development` | Em `production` o cookie sai com `Secure` (só HTTPS) |
| `REGRAS_PATH` | `./config/regras.json` | Arquivo com as regras do jogo |
| `ADMIN_EMAILS` | vazio | E-mail e @ de quem administra (`dona@exemplo.com=@dona`), separados por vírgula. Só essas pessoas mudam as regras pela tela de admin, e só se a conta já existia quando o e-mail entrou na lista (crie a conta, ponha o e-mail e o @ na lista e reinicie a API; veja [docs/seguranca.md](../docs/seguranca.md)) |
| `TRUST_PROXY` | desligado | Número de proxies na frente da API (ex.: `1`), para os limites por IP (login e contas novas) verem o IP real. No IPv6, todo limite por IP ou por rede conta o `/64`. **Configure sempre que houver proxy** (nginx, Render, Railway...): sem isso todo mundo parece vir do mesmo IP e o limite vale para o site inteiro. Obrigatória em produção |
| `PROXY_SEGREDO` | vazia (desligado) | Segredo que o site manda no cabeçalho `x-engajadev-proxy` em todo pedido (`site/middleware.js`, variável `ENGAJADEV_PROXY_SEGREDO` na Vercel). Com ela, a API recusa (403) quem a chama direto, menos `/api/saude`. Pelo menos 32 caracteres. Obrigatória em produção |
| `SITE_URL` | `http://localhost:5410` | Endereço do site, para os links dos e-mails. O remetente dos e-mails sai deste domínio |
| `CONTATO_EMAIL` | vazio | E-mail de contato, citado nos avisos de e-mail trocado e de conta excluída (quem não pediu sabe a quem escrever). Valor que não é e-mail é ignorado, com aviso no log |
| `EMAIL_TRANSPORTE` | `resend` em produção, `console` fora | Como enviar e-mail. `console` escreve o e-mail no log, sem enviar |
| `RESEND_API_KEY` | vazio | Chave da API do Resend (segredo) |
| `EMAIL_REMETENTE` | `EngajaDev <nao-responda@domínio-de-SITE_URL>` | Só para mandar de outro endereço. Sem domínio próprio em `SITE_URL` (`localhost`, `*.vercel.app`) não há remetente padrão |
| `RANKING_CACHE_SEGUNDOS` | `10` | Por quantos segundos a API guarda o placar e a posição no placar na memória. `0` desliga (o placar atualiza na hora, mas cada visita soma de novo) |
| `PARTIDA_PRAZO_SEGUNDOS` | `50` | Prazo para a API subir (banco, migrations e porta). Passou disso, ela diz em que passo parou e sai com erro, para a hospedagem subir de novo |
| `LOG_PEDIDOS` | ligado | Uma linha JSON por pedido (id, método, rota, status e duração; sem query, corpo, cookie nem e-mail). `0` desliga. Toda resposta traz o id em `X-Request-Id` |
| `PREVIA_BUSCA` | ligada em produção, desligada fora | Busca da prévia do link: o servidor pede às APIs públicas de YouTube, Dev.to, GitHub e TabNews o título, a descrição, a capa e os dados do repositório ([src/previas.js](src/previas.js)). `0` desliga (o que já foi guardado continua aparecendo; post novo sai só com o nome do site), `1` liga |

Os textos dos e-mails (senha nova, confirmar e-mail novo, os dois avisos de troca de e-mail e o de conta excluída) ficam em `src/emails.js`. `npm run email:preview` grava cada um (HTML e texto puro) numa pasta temporária e mostra o endereço do `index.html` para abrir no navegador; não envia nada.

Em produção (`NODE_ENV=production`), a API não sobe sem `DATABASE_URL`, `TRUST_PROXY` e `PROXY_SEGREDO`, e diz o que falta.

## Termos de uso

A versão em vigor fica em [`src/termos.js`](src/termos.js) (a data da última mudança, a mesma da página no site). O cadastro só cria a conta com `aceitouTermos: true` e guarda em `usuarios` a versão aceita e quando. Ao mudar o texto, troque a versão: quem aceitou uma anterior fica com o aceite `pendente` até aceitar a nova.

## Rotas

Todas recebem e devolvem JSON. Em erro, a resposta é `{ "erro": "mensagem em português", "campo": "..." }` (o `campo` só aparece quando o erro é de um campo do formulário).

Toda rota pede sessão e, sem ela, dá `401` antes de procurar o post ou a pessoa. Só estas respondem sem conta: `/api/saude`, `/api/regras`, `/api/termos` e, em `/api/auth`, `cadastro`, `entrar`, `sair`, `esqueci-senha`, `redefinir-senha` e `confirmar-email`. Rota nova nasce fechada: para abrir uma, ponha-a em `SEM_CONTA` ([src/app.js](src/app.js)) e na lista de `test/leitura-com-conta.test.js`.

| Método | Rota | O que faz |
| --- | --- | --- |
| `GET` | `/api/saude` | A API e o banco estão no ar (`200`) ou não (`503`). Responde em até 3 s, também enquanto a API sobe. Usada pela hospedagem |
| `POST` | `/api/auth/cadastro` | Cria a conta (`nome`, `usuario`, `email`, `senha`, `aceitouTermos: true`) e já entra. Guarda a versão dos termos aceita e quando. `201` |
| `GET` | `/api/termos` | Versão em vigor dos Termos de uso e da Política de privacidade |
| `POST` | `/api/auth/termos` | Aceita a versão em vigor (`versao`). `409` se o texto mudou enquanto a pessoa lia |
| `POST` | `/api/auth/entrar` | Entra com `email` e `senha`. `200` |
| `POST` | `/api/auth/sair` | Encerra a sessão. `204` |
| `GET` | `/api/auth/eu` | Devolve quem está conectado (com `termos`: versão aceita, quando e se está `pendente`), ou `401` |
| `PUT` | `/api/auth/perfil` | Edita o próprio `nome` e a `bio` (até 160 caracteres), que aparecem no perfil. Do `nome`, aqui e no cadastro, sai o que não se vê, e link dá `400` |
| `GET` | `/api/auth/sessoes` | Em quantos outros aparelhos a conta está aberta |
| `POST` | `/api/auth/sair-dos-outros` | Encerra a conta nos outros aparelhos (este continua) e cancela a troca de e-mail pendente |
| `DELETE` | `/api/conta` | A pessoa exclui a própria conta. Corpo `{ senha }`; responde 204, apaga os dados pessoais e derruba as sessões (regras em `docs/excluir-conta.md`). Senha errada 5 vezes em 15 min: 429 |
| `POST` | `/api/conta/copia` | A pessoa baixa uma cópia dos próprios dados. Corpo `{ senha }`; responde um arquivo JSON como anexo, sem cache. O que entra e o que não entra está em `src/copia-dos-dados.js`. 5 senhas erradas em 15 min (contadas junto com as da exclusão) ou 3 cópias em 24 h: 429 |
| `POST` | `/api/auth/mudar-email` | `{ senhaAtual, emailNovo }`: manda o link de confirmação ao e-mail novo (vale 24 h) e avisa o e-mail atual. 5 pedidos por conta por hora, e 3 links por hora para um mesmo endereço, contando os de senha nova. 409 com `campo: 'email'` se outra conta usa o e-mail |
| `POST` | `/api/auth/confirmar-email` | `{ token }`, sem login: troca o e-mail, sai de todos os aparelhos e avisa o e-mail antigo. 20 tentativas por IP por hora |
| `POST` | `/api/auth/cancelar-email` | Cancela a troca de e-mail pendente. Trocar a senha (logado ou pelo link) também cancela |
| `POST` | `/api/auth/esqueci-senha` | Manda para o `email` um link de senha nova (vale 1 hora, uma vez). A resposta é a mesma com ou sem conta. 3 pedidos por e-mail e 20 por rede por hora |
| `POST` | `/api/auth/redefinir-senha` | Cria a senha nova (`token` do link, `senhaNova`) e sai de todos os aparelhos |
| `PUT` | `/api/auth/senha` | Troca a senha (`senhaAtual`, `senhaNova`) e sai dos outros aparelhos. 5 erros da senha atual bloqueiam por 15 minutos |
| `GET` | `/api/posts` | Feed, do mais novo para o mais antigo. Filtros: `rede`, `antes` (página), `limite`. Com sessão, todo post devolvido pela API traz `pontosAoComentar`: quantos pontos quem está vendo ainda ganha se comentar ali (0 no próprio post, para quem já pontuou nele e no limite do dia). É só o número, sem o motivo |
| `POST` | `/api/previa` | Prévia de um link (`url`), com sessão, para quem está escrevendo o post: `{ previa }` no formato abaixo, ou `{ previa: null }` se não deu para buscar. Responde em até 5 s. A capa só chega depois de publicar. O servidor nunca abre o link: monta o endereço da API pública da rede com o código do post ([src/previa-fontes.js](src/previa-fontes.js)) |
| `GET` | `/api/previa/imagens/:nome` | A capa guardada (JPEG), com sessão: sem ela, 401, exista a capa ou não. Fica guardada só no navegador, por 30 minutos. Fica fora do limite geral de leituras, com teto próprio de 1.500 por minuto por IP |
| `POST` | `/api/posts` | Publica um link (`url`, `titulo`, `descricao`). A rede é descoberta pelo endereço. Prévia mandada no corpo é ignorada: vale a que o servidor buscou. Todo post devolvido pela API traz `previa`: `{ site, titulo, descricao, imagem, imagemLargura, imagemAltura, duracao, repositorio }`, com `null` no que a rede não informa. `repositorio` é `{ nome, linguagem, estrelas, forks, arquivos: [{ nome, pasta }] }`, com até 6 arquivos. LinkedIn, Instagram, X, Medium e os outros sites só têm `site`. `duracao` é sempre `null`: nenhuma API sem chave a informa. O feed nunca espera a rede: o que falta é buscado depois da resposta e aparece na próxima carga |
| `GET` | `/api/posts/destaque` | Post Destaque da tela principal: `{ destaque }` com o post, `motivo` (`premio` ou `semana`) e `destaqueAte`, ou `null`. Critério: primeiro o prêmio "Post em destaque" ainda no prazo; senão, o post publicado na semana do Placar com mais curtidas + comentários de outras pessoas (empate: mais comentários de outras pessoas, depois o mais antigo). Curtida e comentário do próprio autor não contam na escolha, como nos pontos, mas continuam na contagem mostrada. Só posts no ar de contas ativas; sem nenhuma curtida ou comentário de outra pessoa na semana, não há destaque |
| `GET` | `/api/posts/:id` | Um post com os 100 comentários mais novos, do mais antigo para o mais novo. Com `?comentarios=0` vem só o post; todos saem em páginas na rota abaixo. `pontosGerados` (`curtidas` e `comentarios`) é quanto ele rendeu de verdade a quem engajou, somado do livro-razão; as listas não trazem |
| `GET` | `/api/posts/:id/comentarios` | Comentários do post em páginas, do mais novo para o mais antigo. Filtros: `antes` (cursor), `limite`. Detalhes [abaixo](#comentários-em-páginas) |
| `POST` | `/api/posts/:id/curtida` | Curte. Devolve os pontos ganhos |
| `DELETE` | `/api/posts/:id/curtida` | Descurte e devolve os pontos daquela curtida |
| `POST` | `/api/posts/:id/comentarios` | Comenta (`texto`). Devolve os pontos ganhos e `pontosAoComentar`, o que ainda dá para ganhar ali. `repetindoHa` (opcional): há quantos ms o site mandou este mesmo comentário e ficou sem resposta. Se ele já foi gravado desde então, devolve `200` com ele, os pontos que rendeu e `"repetido": true`, sem gravar outro |
| `DELETE` | `/api/posts/:id/comentarios/:comentarioId` | Apaga o próprio comentário e devolve o `post` com a contagem nova. Os pontos de todos ficam, e comentar de novo no mesmo post não pontua. `404` se ele já não existe |
| `PUT` | `/api/posts/:id` | O autor edita `titulo` e `descricao`. O link não muda, e editar não mexe em pontos |
| `POST` | `/api/posts/:id/denuncias` | Denuncia o post (`motivo`, `detalhe`). Uma vez por pessoa, nunca o próprio post |
| `POST` | `/api/posts/:id/comentarios/:comentarioId/denuncias` | Denuncia o comentário, com as mesmas regras e o mesmo limite por dia. Nunca o próprio comentário |
| `POST` | `/api/usuarios/:usuario/denuncias` | Denuncia o perfil (nome e bio), com o mesmo limite por dia. Nunca o próprio. Depois de decidida, a mesma pessoa pode denunciar outra vez |
| `GET` | `/api/denuncias/motivos` | Os motivos de denúncia de um post, com o texto de cada um. Com `?de=comentario`, os que valem para um comentário (sem o de link quebrado); com `?de=perfil`, os de um perfil |
| `GET` | `/api/admin/denuncias` | Fila da moderação: posts (`fila`), comentários (`comentarios`) e perfis (`perfis`) com denúncias abertas, os mais denunciados primeiro (só admin) |
| `POST` | `/api/admin/denuncias/:postId/manter` | Encerra as denúncias e mantém o post (só admin). `403` se o post é de quem decide. Para remover, use `DELETE /api/posts/:id` |
| `POST` | `/api/admin/denuncias/comentarios/:comentarioId/manter` | Encerra as denúncias e mantém o comentário (só admin). `403` se o comentário é de quem decide. Para remover, use `DELETE /api/posts/:id/comentarios/:comentarioId` |
| `POST` | `/api/admin/denuncias/perfis/:perfilId/manter` e `/limpar` | Encerra as denúncias do perfil (só admin). `limpar` troca o nome por "Participante" e esvazia a bio; a conta, o @, os posts e os pontos ficam. `403` se o perfil é de quem decide |
| `GET` | `/api/admin/posts-removidos` | Posts que a moderação tirou do ar, o último primeiro (`antes`, `limite`). Só admin |
| `POST` | `/api/admin/posts/:postId/devolver` | Devolve ao ar um post removido pela moderação (só admin). `403` se o post é de quem decide |
| `DELETE` | `/api/posts/:id` | Remove o post. O autor apaga o próprio post (os pontos ficam). O admin remove qualquer post (o autor perde os pontos ganhos com ele). Nos dois casos o link não pode ser divulgado de novo |
| `GET` | `/api/rankings?periodo=semana\|geral&tipo=engajador\|criador` | Top da Semana (zera toda segunda 00:00 de Brasília) ou Top Geral (só quem tem 10 pontos ou mais). No geral, `tipo=total` soma os dois papéis antes do mínimo e do limite: é o Top geral do site. Com login, `voce` traz a sua `posicao`, os seus `pontos` e até 2 `vizinhos` de cada lado, também fora da lista; sem login ou sem estar no placar, `voce` é `null` |
| `GET` | `/api/carteira` | Carteira de pontos de prêmio: saldo de sempre, pontos da semana e de hoje, posts publicados hoje (`hoje.posts`, a mesma conta do limite do dia: o removido também conta) e extrato |
| `GET` | `/api/usuarios/:usuario` | Perfil da pessoa: posts, pontos e posição nos rankings (sem e-mail). Traz `numeros.seguidores`, `numeros.seguindo` e `sigo` |
| `POST` | `/api/usuarios/:usuario/seguir` | Segue a pessoa. Detalhes [abaixo](#seguir-pessoas) |
| `DELETE` | `/api/usuarios/:usuario/seguir` | Deixa de seguir |
| `GET` | `/api/usuarios/:usuario/seguidores` | Quem segue a pessoa, em páginas (`antes`, `limite`) |
| `GET` | `/api/usuarios/:usuario/seguindo` | Quem a pessoa segue, em páginas (`antes`, `limite`) |
| `GET` | `/api/notificacoes` | Notificações de quem está conectado, em páginas (`antes`, `limite`), com `naoLidas`. Detalhes [abaixo](#notificações) |
| `GET` | `/api/notificacoes/nao-lidas` | Só a contagem: `{ naoLidas }` |
| `POST` | `/api/notificacoes/:id/lida` | Marca uma como lida. Devolve `naoLidas`. `404` se não é da pessoa |
| `POST` | `/api/notificacoes/lidas` | Marca todas como lidas até `ate` (o maior `id` que a pessoa viu na lista). O que chegou depois continua sem ler. Devolve `naoLidas` |
| `GET` | `/api/historico` | O que o coração abre, num pedido só: seguidores, e curtidas e comentários por post. Detalhes [abaixo](#histórico) |
| `PUT` | `/api/conta/foto` | Põe ou troca a foto de perfil. Detalhes [abaixo](#foto-de-perfil) |
| `DELETE` | `/api/conta/foto` | Remove a foto de perfil |
| `GET` | `/api/fotos/:arquivo` | A imagem de uma foto de perfil. Fora do limite geral de leituras, com teto próprio por IP, como a capa |
| `POST` | `/api/admin/denuncias/perfis/:perfilId/remover-foto` | Admin: tira só a foto do perfil denunciado e fecha as denúncias como `removido` |
| `GET` | `/api/regras` | Regras em vigor (pública, usada na tela "Como pontuar") |
| `GET` | `/api/admin/regras` | Cada regra com valor, faixa e de onde veio. Só admin |
| `PUT` | `/api/admin/regras` | Muda regras: `{ "pontos.curtir": 2 }`. `null` volta ao arquivo ou ao padrão. Só admin |
| `GET` | `/api/premios` | Catálogo de prêmios ativos |
| `POST` | `/api/premios/:id/resgatar` | Troca pontos da carteira por um prêmio. Destaque pede `postId` (post seu). `chave` e `custo` são opcionais (veja Prêmios) |
| `GET` | `/api/admin/premios` | Todos os prêmios, inclusive desativados. Só admin |
| `POST` | `/api/admin/premios` | Cria prêmio (`nome`, `descricao`, `custo`, `estoque`, `tipo`, `diasDestaque`, `ativo`). Só admin |
| `PUT` | `/api/admin/premios/:id` | Edita ou desativa um prêmio. Só admin |
| `GET` | `/api/admin/resgates?status=pendente` | Resgates, com o e-mail de quem resgatou para combinar a entrega. Devolve também `pendentes` (total por atender) e `proximo` (página seguinte, com `status` e `antes`). Só admin |
| `PUT` | `/api/admin/resgates/:id` | Marca `{ "status": "entregue" }` ou `"cancelado"` (devolve pontos e estoque). Só admin |
| `GET` | `/api/admin/auditoria` | O que quem administra fez, do mais novo para o mais antigo (`antes`, `limite`). Só admin |

## Mapa de telas de admin e moderação

Que rota cada tela do site chama. Todas já existem na API. No site: `/admin/premios`, `/admin/resgates`, `/admin/denuncias` e `/admin/regras`; Denunciar e Remover ficam no próprio post. Só o histórico de ações ainda não tem tela.

**Quem pode:** `GET /api/auth/eu` devolve `admin: true` ou `false`. Use só para mostrar ou esconder o menu. Quem decide é a API, em todo pedido: sem sessão, `401`; com sessão de quem não é admin, `403`. Vale para toda rota `/api/admin/...` e para remover post ou comentário de outra pessoa.

| Tela | Quem usa | Ao abrir | Ações |
| --- | --- | --- | --- |
| Criar e editar prêmio | Admin | `GET /api/admin/premios` | Criar: `POST /api/admin/premios`. Editar: `PUT /api/admin/premios/:id`, só com os campos que mudaram. Tirar do catálogo: `PUT` com `{ "ativo": false }` (`true` põe de volta) |
| Atender resgate | Admin | `GET /api/admin/resgates?status=pendente` | Entregue: `PUT /api/admin/resgates/:id` com `{ "status": "entregue" }`. Cancelar: `{ "status": "cancelado" }` |
| Denunciar post (no post e no feed) | Qualquer pessoa conectada, menos o autor | `GET /api/denuncias/motivos` | `POST /api/posts/:id/denuncias` com `{ "motivo", "detalhe" }` |
| Denunciar comentário (no pé do balão) | Qualquer pessoa conectada, menos quem comentou | `GET /api/denuncias/motivos?de=comentario` | `POST /api/posts/:id/comentarios/:comentarioId/denuncias` com `{ "motivo", "detalhe" }` |
| Denunciar perfil (no perfil da pessoa) | Qualquer pessoa conectada, menos a própria | `GET /api/denuncias/motivos?de=perfil` | `POST /api/usuarios/:usuario/denuncias` com `{ "motivo", "detalhe" }` |
| Tratar denúncias | Admin | `GET /api/admin/denuncias` | Post: manter com `POST /api/admin/denuncias/:postId/manter`, remover com `DELETE /api/posts/:id`. Comentário: manter com `POST /api/admin/denuncias/comentarios/:comentarioId/manter`, remover com `DELETE /api/posts/:id/comentarios/:comentarioId`. Remover fecha as denúncias junto |
| Devolver post removido | Admin | `GET /api/admin/posts-removidos` | `POST /api/admin/posts/:postId/devolver` |
| Remover post (no post e na fila) | Admin ou o autor | Nada além do post | `DELETE /api/posts/:id` |
| Histórico de ações | Admin | `GET /api/admin/auditoria` | Nenhuma |

### O que cada tela precisa saber

**Prêmio**
- Campos: `nome` (3 a 80 caracteres), `descricao` (até 300), `custo` (1 a 1000000), `estoque` (0 a 1000000, ou `null` para sem limite), `tipo` (`brinde` ou `destaque`), `diasDestaque` (1 a 30, só no destaque) e `ativo`.
- Campo errado: `400` com `campo`, para mostrar a mensagem ao lado dele.
- Na edição, mande `estoque` só se a pessoa mexeu nele: o número na tela pode estar velho se alguém resgatou no meio.
- Não há rota para apagar um prêmio, porque os resgates antigos apontam para ele. Desative.

**Resgate**
- A resposta é `{ resgates, proximo, pendentes }`. `pendentes` é o total por atender e serve para o aviso no menu.
- Página seguinte: repita o pedido com `antes=<proximo>`. `antes` exige `status`; sem ele, `400`. `proximo: null` é o fim.
- Cada resgate traz `usuario.email`, para combinar a entrega. Não guarde esse dado no navegador.
- Só um resgate `pendente` muda, e a mudança não tem volta: peça confirmação. Se outra pessoa já atendeu, vem `409`; recarregue a lista.
- O prêmio de destaque já nasce `entregue` e não passa por esta fila.

**Denúncia**
- `motivo` é uma das chaves de `/api/denuncias/motivos`. `detalhe` tem até 300 caracteres e é obrigatório (5 ou mais) quando o motivo é `outro`.
- `409`: a pessoa já denunciou este post, comentário ou perfil (o perfil, só enquanto a denúncia está aberta). `429`: passou do limite do dia, que soma posts, comentários e perfis. `400`: é o próprio.
- Na fila, cada item traz `post` (os de `comentarios` trazem também `comentario`, com `texto`, `autor` e `pontuou`), `total`, `motivos` (contagem por motivo) e `denuncias` (com `quem` e `detalhe`). Os de `perfis` trazem `perfil` (`nome`, `usuario`, `bio`, `criadoEm`, `posts`). Quem denunciou só aparece para admin: não mostre ao autor. No que é da própria pessoa que administra, `quem` vem `null` e `detalhe` vazio.
- Manter um post ou comentário sem denúncia aberta dá `404` (outra pessoa já tratou); recarregue a fila.
- Comentário removido pela moderação: quem comentou perde os pontos ganhos com ele e quem postou mantém os seus. O comentário denunciado de um post fora do ar não aparece na fila.

**Remover post**
- A resposta traz `motivo`: `autor` (a pessoa apagou o próprio, e os pontos ficam) ou `moderacao` (o autor perde os pontos ganhos com o post).
- O link não pode ser divulgado de novo: peça confirmação. O post que a própria pessoa apagou não volta; o que a moderação removeu pode ser devolvido.

**Devolver post** (`src/remocoes.js`)
- A resposta é `{ devolvido, pontos }`: quantos pontos voltaram para o autor, ou `null` se o post saiu do ar antes da migration 16, que passou a guardá-los.
- Os lançamentos do autor voltam com o mesmo id e a mesma hora, então contam no dia e na semana em que foram ganhos. Se depois da remoção ele ganhou mais naquele dia, volta só o que cabe no limite do dia; o resto continua guardado e entra sozinho quando abrir lugar naquele dia (outro post dele removido, uma curtida desfeita).
- Curtidas, comentários e os pontos de quem engajou nunca saíram: nada pontua de novo.
- O destaque que ainda valia na remoção ganha de volta o tempo fora do ar. As denúncias do post passam a `mantido`.
- `409`: o post já está no ar, foi apagado por quem postou ou é de uma conta excluída. Quem devolveu fica no histórico (`post_devolvido`).
- Em `posts-removidos`, a página seguinte vem com `antes=<proximo>`, um texto como `1766500000000-12`.

**Histórico**
- `{ acoes, proximo }`, e cada ação tem `acao`, `alvo` (`{ tipo, id }` ou `null`), `campos`, `adminId` e `criadoEm`. Página seguinte com `antes=<proximo>`.
- `acao` é uma destas: `premio_criado`, `premio_editado`, `resgate_entregue`, `resgate_cancelado`, `denuncias_mantidas`, `denuncias_de_comentario_mantidas`, `denuncias_de_perfil_mantidas`, `perfil_limpo`, `post_removido`, `post_devolvido`, `comentario_removido`, `regras_mudadas`.
- Guarda só ids e nomes de campo, sem nome, e-mail, título nem detalhe de denúncia. O histórico começa na migration 12: o que foi feito antes não aparece.

### Comentários em páginas

`GET /api/posts/:id/comentarios?limite=20&antes=981` é pública, como o post, e responde:

```json
{
  "comentarios": [
    { "id": 980, "texto": "Muito bom!", "criadoEm": 1795100400000, "autor": { "id": 7, "nome": "Ana Souza", "usuario": "ana_dev" } }
  ],
  "total": 134,
  "proximo": 961
}
```

- `limite`: de 1 a 50 por página. Sem ele, 20. Valor fora da faixa vai para o limite mais próximo.
- `antes`: o cursor. Sem ele vem a primeira página; para a seguinte, mande o `proximo` da resposta anterior. Cursor que não é um id dá `400`.
- `proximo`: `null` quando não há mais comentários.
- `total`: todos os comentários do post, não só os da página. É o mesmo número de `comentarios` no post.
- A ordem é pelo `id`, então é estável: comentário publicado ou apagado entre uma página e outra não repete nem pula nenhum.
- `pontuou`: só vem no comentário de quem está vendo (e na resposta do `POST`). Diz se ele rendeu pontos, para a tela saber se fala deles ao apagar.
- Post que não existe ou foi removido dá `404`.

Para a página do post: `GET /api/posts/:id?comentarios=0` e a primeira página daqui, em paralelo. O comentário devolvido pelo `POST` entra no começo da lista.

### Seguir pessoas

Seguir não dá pontos e não mexe em placar, carteira nem na ordem do feed. O código está em `src/seguir.js`.

Com `SEGUIR_NO_AR = false` (em `src/seguir.js`), as quatro rotas respondem `404` e o sino não lista nem conta aviso de seguidor. Está em `true`: só publique junto com as telas de seguir.

`POST` e `DELETE /api/usuarios/:usuario/seguir` pedem sessão e respondem `{ "seguindo": true, "numeros": { "seguidores": 12, "seguindo": 3 } }`, com os números da pessoa do endereço. Repetir o pedido dá a mesma resposta. Seguir a si mesmo: `400`. Pessoa que não existe ou excluiu a conta: `404`. Valem os limites gerais de pedidos por minuto (`429`).

`GET /api/usuarios/:usuario/seguidores?limite=20&antes=981` (e `/seguindo`) responde:

```json
{
  "pessoas": [{ "usuario": "ana_dev", "nome": "Ana Souza", "sigo": true, "eu": false }],
  "total": 134,
  "proximo": 961
}
```

- Quem começou a seguir por último vem primeiro. Deixar de seguir e seguir de novo leva a pessoa de volta ao começo.
- `sigo`: se quem está conectado segue aquela pessoa. É `null` na própria pessoa (também no perfil). `eu` marca a própria pessoa.
- `limite`, `antes` e `proximo` funcionam como nos [comentários](#comentários-em-páginas).
- Os números ficam prontos em `seguir_numeros`, mantidos pelo banco: o perfil lê uma linha, com qualquer quantidade de seguidores.

### Foto de perfil

O código está em `src/fotos.js` e `src/jpeg.js`, sem biblioteca de imagem. O navegador abre o JPEG, PNG ou WebP que a pessoa escolheu, corta no quadrado, reduz e manda dois JPEGs em base64: `{ "pequena": "...", "grande": "..." }`.

| Imagem | Lado | Peso máximo | Para quê |
| --- | --- | --- | --- |
| `pequena` | 64 a 192 px | 40 KB | Avatar, em todo lugar |
| `grande` | 320 a 720 px | 200 KB | Capa do Feed. Opcional: só vai quando a original tem 320 px ou mais no menor lado |

- O servidor não confia no navegador nem no nome do arquivo: lê o conteúdo e monta um arquivo novo só com a imagem. EXIF (com a localização), XMP, comentários e o que vier depois do fim ficam para trás. O que não é um JPEG quadrado inteiro leva `400` com `campo: "foto"`.
- Limite de 10 envios por hora por pessoa (`429`). Remover não conta.
- As duas ficam na tabela `fotos_perfil`. O endereço (`/api/fotos/<nome>.jpg` e `/api/fotos/<nome>-grande.jpg`) tem um nome sorteado a cada envio, e o antigo passa a dar `404`. O navegador guarda a imagem por um dia.
- Toda pessoa que a API devolve (autor de post e de comentário, placar, perfil, listas de seguir, sino, histórico e a própria sessão) traz `foto` e `fotoGrande`, com `null` no que não existe.
- Excluir a conta apaga a foto. A cópia dos dados leva as duas imagens. Denunciar o perfil cobre a foto: quem administra pode tirar só ela ou limpar o perfil inteiro.

### Histórico

`GET /api/historico` pede sessão e lê os mesmos avisos do sino, com os mesmos 30 dias. Datas em ms, mais novo primeiro, até 50 de cada tipo.

```json
{
  "seguidores": [{ "quem": { "id": 2, "nome": "Bia", "usuario": "bia", "foto": null, "fotoGrande": null }, "criadoEm": 1, "sigo": false, "novo": true }],
  "posts": [{
    "post": { "id": 7, "titulo": "...", "rede": "devto", "url": "..." },
    "novo": true,
    "curtidas": { "total": 4, "quem": ["até 3 pessoas"], "ultimaEm": 1, "novo": true },
    "comentarios": [{ "id": 9, "quem": {}, "texto": "...", "criadoEm": 1, "novo": true }]
  }],
  "avisos": [],
  "naoLidas": 6,
  "ate": 31
}
```

- `curtidas` é `null` quando o post só teve comentário. `total` e `quem` não contam a própria pessoa.
- `avisos` traz o resto do que a bolinha conta (prêmio, post removido, denúncia analisada), no formato de `GET /api/notificacoes`.
- Para marcar tudo como visto, mande `ate` a `POST /api/notificacoes/lidas`. O que chegar depois continua novo.

### Notificações

| `tipo` | Quando | Quem recebe | Vem preenchido |
| --- | --- | --- | --- |
| `curtida` | Outra pessoa curtiu o post. As curtidas do mesmo post dividem **uma linha**, que volta ao topo a cada curtida nova | O autor | `quem` (a mais recente), `pessoas` (quantas são), `post` |
| `comentario` | Outra pessoa comentou no post. Uma linha por comentário | O autor | `quem`, `post` |
| `seguidor` | Alguém começou a seguir a pessoa. Um aviso por seguidor, só na primeira vez | Quem foi seguido | `quem` (o link é o perfil de `quem.usuario`), com `quem.sigo`: `true` se quem recebe já segue a pessoa de volta, `false` se não. Só este tipo traz `sigo` |
| `resgate` | Quem administra marcou o pedido como entregue ou cancelado | Quem pediu | `resgate` (`status`, `premio`) |
| `post_removido` | A moderação removeu o post | O autor | `post`. Não diz quem removeu |
| `denuncia_com_remocao` | A moderação analisou uma denúncia e algo saiu do ar | Quem denunciou, menos quem decidiu | Nada: não diz o que era, de quem nem quem decidiu |
| `denuncia_sem_remocao` | A moderação analisou uma denúncia e manteve como estava | Quem denunciou, menos quem decidiu | Nada |

- Agir no que é seu não avisa. Descurtir e curtir de novo também não, nem deixar de seguir e seguir de novo: o aviso some ao desfazer e, se a pessoa volta a seguir dentro dos 30 dias, é o mesmo aviso que reaparece (lido, se já tinha sido lido).
- A tabela `notificacoes` guarda só ids e horas (na de `seguidor`, o id de quem seguiu, apagado junto com a conta). Nome, título e quem agiu são lidos na hora: curtida desfeita, conta excluída e post removido somem da lista e da contagem sem nenhum passo a mais.
- Ficam **30 dias**, e uma curtida mais antiga que isso não traz a linha de volta. As vencidas são apagadas no máximo uma vez por hora, de carona no uso (gravar ou abrir a lista), porque o servidor dorme.
- Gravar a notificação acontece depois da resposta, fora da transação: banco lento não atrasa a ação e, se falhar, a curtida, o comentário, o pedido ou a remoção valem do mesmo jeito, e sai uma linha `"evento":"notificacao"` no log.
- O `id` de uma linha de curtidas muda quando chega curtida nova. Marcar o `id` antigo dá `404`: o que chegou depois continua sem ler.

## Prêmios (2ª fase)

- O admin monta o catálogo: **brindes** (entregues pela organização) e **destaque** (o post da pessoa fica no topo do feed por alguns dias).
- Resgatar desconta da carteira na hora: `saldo = tudo o que ganhou − resgates não cancelados`. Resgatar **não** muda rankings, perfil nem o limite de pontos de hoje.
- Brinde fica `pendente` até o admin marcar `entregue`. Cancelar devolve os pontos e o estoque uma vez só, mesmo se a pessoa excluir a conta no mesmo instante. Quem mexe nos dois trava o resgate antes do prêmio.
- Saldo, estoque e resgate são conferidos e gravados juntos, então não dá para gastar os mesmos pontos duas vezes.
- `chave` é o nome único de cada tentativa (8 a 100 letras, números, `-` ou `_`). O mesmo pedido com a mesma chave devolve `200`, o resgate já feito e `"repetido": true`, sem cobrar de novo. `GET /api/carteira` traz a `chave` de cada resgate, para o site conferir se uma tentativa sem resposta foi feita.
- `GET /api/carteira` traz também `removidos`: os posts da pessoa que a moderação tirou do ar e que tinham dado pontos a ela (eles saíram do saldo e voltam se o post for devolvido).
- `custo` é o preço que a pessoa viu. Se o prêmio mudou de preço, vem `409` com o `custo` de agora e nada é cobrado.
- O feed traz os posts em destaque à parte (`destaques`), só na primeira página.

## Tudo configurável

Pontos por ação, limites diários, cooldown, limiar do Top Geral e virada da semana ficam em [`config/regras.json`](config/regras.json). Basta mudar o arquivo: vale na próxima ação, sem reiniciar e sem mexer no código. Quem está em `ADMIN_EMAILS` também pode mudar tudo pela tela de admin, que grava no banco e vale por cima do arquivo.

Ordem de prioridade: **tela de admin > arquivo > padrão do código**. Valor fora da faixa é recusado com uma mensagem clara.

## Regras contra trapaça (anti-gaming)

Valores padrão (todos mudam no arquivo de regras ou na tela de admin):


- **Limite diário de pontos:** até 30 pontos por dia como engajador e 60 como criador. Passou do limite, a ação acontece, mas não pontua.
- **Cooldown:** 10 segundos entre duas curtidas ou comentários da mesma pessoa (`429` com o tempo que falta).
- **Comentar vale mais que curtir:** 3 contra 1 para quem engaja, 2 contra 1 para o autor.
- **Sem pontos no próprio post.**
- **Comentário com menos de 20 caracteres** é publicado, mas não pontua. Só o primeiro comentário da pessoa em cada post pontua, e apagar para comentar de novo não rende outra vez.
- **Curtida pontua uma vez só:** descurtir devolve os pontos, e curtir de novo não soma de novo.
- **Até 5 posts por dia.**
- **Até 10 denúncias por pessoa por dia**, somando posts e comentários, para ninguém encher a fila da moderação.
- **Limite geral**: 300 leituras e 90 escritas por minuto em toda a API, por pessoa conectada; quem não entrou divide a conta do IP. O IP inteiro tem um teto de 5 vezes isso (`429` com `Retry-After`). Veja também [`docs/seguranca.md`](../docs/seguranca.md).
- **Até 10 contas novas por IP por hora**, para ninguém criar contas falsas em série e usá-las para pontuar os próprios posts. Passou disso, o cadastro responde `429` com o tempo de espera.

O dia vira à meia-noite de Brasília.

## Segurança

- Senha com hash **scrypt** (N=2^15, r=8, p=3, parâmetros da OWASP) e sal aleatório. A senha nunca sai do servidor.
- Sessão por cookie `httpOnly` e `SameSite=Lax`, válida por 30 dias. No banco fica só o hash do token.
- Limite de tentativas de login: em 15 minutos, 5 erros no mesmo e-mail a partir da mesma rede, 50 no mesmo e-mail somando todas as redes ou 50 por IP bloqueiam até a janela acabar (`429`). Quem erra de outra rede não impede a dona da conta de entrar. Mais de 50 pessoas da mesma rede entrando no mesmo instante, sem errar a senha, esperam só alguns segundos.
- E-mail inexistente e senha errada dão a mesma resposta, no mesmo tempo, para não revelar quem tem conta.
- Os limites de tentativas ficam na memória do servidor e não crescem sem fim: as entradas vencidas são apagadas a cada janela, e há um teto de 50 mil chaves por limite. Passou do teto, as mais antigas saem primeiro. Com mais de uma instância do backend, cada uma conta as suas tentativas.
- A API não tem CORS: o site fica no mesmo endereço (em produção, a Vercel repassa `/api` para a API).
- Pedido que muda dados (POST, PUT, DELETE) vindo de outro site é recusado com `403`. O navegador informa a origem no cabeçalho `Sec-Fetch-Site`. Isso protege contra CSRF, e a tela continua funcionando porque fica no mesmo endereço da API.
- Toda resposta da API sai com `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin` e uma `Content-Security-Policy` que não deixa a API abrir dentro de outro site.

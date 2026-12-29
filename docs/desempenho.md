# Desempenho do backend

Medido com `backend/bench/carga.js`: sobe a API num banco descartável (PGlite, um Postgres completo na memória, nada de banco de verdade), semeia **5 mil pessoas, 50 mil posts (2% removidos), 200 mil curtidas, 100 mil comentários e 560 mil lançamentos de pontos** (20% dos posts são de só 10 pessoas, para ter perfis enormes) e dispara 4 conexões ao mesmo tempo em cada rota por 3 segundos.

```
cd backend
node bench/carga.js --ate=5          # antes: só as migrations 1 a 5
node bench/carga.js --ate=7          # antes da migration 8: contadores e resumo da semana ainda não existem
node bench/carga.js                  # depois: todas (6, 7 e 8)
node bench/carga.js --cache=10000    # depois, com o placar guardado 10 s, como em produção
node bench/explicar.js "SELECT ..."  # EXPLAIN ANALYZE de uma consulta nesse mesmo banco
```

Os números absolutos são do PGlite (uma conexão só, WebAssembly) e ficam acima do que um Postgres de verdade faz; o que vale é a comparação entre antes e depois, na mesma máquina.

## Antes e depois (p50 em ms)

Primeira rodada (migrations 1 a 5 contra 1 a 7), mais a segunda (migrations 1 a 7 contra 1 a 8) logo abaixo.

| Rota | Antes | Depois | Depois, com cache de 10 s |
|---|---:|---:|---:|
| Feed, 1ª página | 6,6 | 8,0 | 7,8 |
| Feed, página funda (`antes=1000`) | 5,6 | 6,3 | 5,5 |
| Feed por rede | 6,7 | 8,0 | 7,0 |
| Placar da semana (engajador) | 33,3 | 23,5 | 1,1 |
| Placar da semana (criador) | 30,6 | 20,3 | 0,9 |
| **Top Geral (engajador)** | **568,7** | **4,8** | 0,8 |
| **Top Geral (criador)** | **524,7** | **4,5** | 0,7 |
| **Perfil público, pessoa com 4 mil posts** | **1942** | **125** | 85 |
| **Perfil público, pessoa comum** | **2077** | **53** | 12 |
| Prêmios | 2,0 | 2,0 | 1,8 |
| **Carteira + extrato, pessoa com 30 mil lançamentos** | **79,1** | **13,0** | 13,7 |
| Carteira + extrato, pessoa comum | 10,4 | 10,3 | 9,9 |
| **Extrato, página funda** | **73,9** | **11,4** | 10,2 |
| Post com comentários | 5,2 | 5,2 | 4,8 |

(O feed oscila 1 a 2 ms entre rodadas: é ruído da medição, não piora. As respostas têm o mesmo tamanho de antes.)

### Segunda rodada: contadores nos posts e resumo da semana (migration 8)

| Rota | Antes (até a 7) | Depois (com a 8) | Depois, com cache de 10 s |
|---|---:|---:|---:|
| **Placar da semana (engajador)** | **21,7** | **5,8** | 1,6 |
| **Placar da semana (criador)** | **22,5** | **5,9** | 1,9 |
| **Perfil público, pessoa com 4 mil posts** | **136,3** | **30,4** | 20,2 |
| **Perfil público, pessoa comum** | **60,1** | **29,3** | 9,1 |
| Top Geral, feed, carteira, extrato, post | sem mudança | sem mudança (oscila 1 a 2 ms) | |

## O que estava lento e o que mudou

1. **Perfil público (~2 s).** Para dizer "você é o 37º" o código montava o placar inteiro (5 mil pessoas, somando todo o livro-razão) quatro vezes por visita (semana e geral, engajador e criador) só para achar uma linha. Agora a posição é contada no banco (`posicaoNoRanking`): quantas pessoas estão à frente na mesma ordem do placar. Nenhuma lista é montada nem trafega.
2. **Top Geral (~550 ms).** Somava os 560 mil lançamentos a cada visita. A migration 7 cria a tabela `placar_geral` (total e "último ponto" de cada pessoa em cada papel), mantida por gatilhos do próprio banco quando um lançamento entra, sai ou muda, com um índice na ordem do placar. O Top Geral e a posição no geral viram uma leitura de poucas linhas. O livro-razão continua sendo a fonte da verdade; a tabela é só um resumo e `RECALCULAR_PLACAR_GERAL` (em `src/migracoes.js`) a refaz do zero.
3. **Placar da semana.** A soma agora roda só sobre o livro-razão, e a tabela de pessoas entra depois do `LIMIT` (antes entrava antes, para as 280 mil linhas). Mais o índice `lanc_placar (papel, criado_em) INCLUDE (usuario_id, pontos)`.
4. **Carteira e extrato.** Os totais de sempre vêm de `placar_geral`; só "hoje" e "semana" somam o livro-razão, e só a partir do início da semana. O extrato paginado por `id` varria os lançamentos de todo mundo para achar os da pessoa: o índice `lanc_usuario_id (usuario_id, id DESC)` faz a página custar 0,08 ms.
5. **Cache curto do placar** (`RANKING_CACHE_SEGUNDOS`, padrão 10; `0` desliga). O placar e a posição no placar ficam guardados na memória da API por alguns segundos; pedidos iguais ao mesmo tempo esperam um único cálculo. A linha de cada pessoa fica numa memória separada, com limite próprio, e por mais gente que entre não tira de lá o placar de todos. Só o placar é guardado (nunca carteira, saldo, resgate ou qualquer coisa de uma pessoa específica), então o pior efeito é o placar demorar até 10 s para refletir um ponto novo. Os testes e o bench rodam sem cache, a não ser que peçam.
6. **Feed: destaques sem N+1.** Os até 5 posts em destaque eram buscados um por um; agora é uma consulta só.
7. **Índices parciais** para o que o site mais lê: posts no ar por pessoa e por rede (`posts_ativos_usuario`, `posts_ativos_rede`) e curtidas ativas por post e por pessoa (`curtidas_ativas_post`, `curtidas_ativas_usuario`), que servem as contagens do feed e do perfil só pelo índice.

A migration 6 também troca `lanc_usuario_tempo` e `lanc_papel_tempo` (índices da migration 1) pelos novos que têm as mesmas colunas e mais os pontos dentro: um banco que escreve a cada curtida não paga por índices repetidos.

8. **Contadores nos posts (migration 8).** `posts.n_curtidas` (só curtidas ativas) e `posts.n_comentarios`, mantidos por gatilhos em `curtidas` e `comentarios` (curtir, descurtir, curtir de novo, comentar, apagar, mudar de post). O feed e a página do post leem o contador em vez de contar a cada post; o perfil soma os contadores dos posts da pessoa (e conta os posts no ar) em vez de juntar posts com todas as curtidas e comentários recebidos. `RECALCULAR_CONTADORES_POSTS` (em `src/migracoes.js`) refaz tudo de `curtidas` e `comentarios`, que continuam sendo a fonte da verdade.
9. **Resumo da semana (migration 8).** A tabela `placar_semana` guarda total e "último ponto" de cada pessoa em cada papel **na semana corrente**, com índice na ordem do placar, e o placar da semana e a posição no perfil viram leitura de poucas linhas (como o Top Geral). Como a janela da semana é configurável (dia e hora da virada), a tabela `placar_semana_janela` guarda de qual janela é o resumo: quando a API vê uma janela diferente (a semana virou ou as regras mudaram), chama `placar_semana_montar(inicio, fim)`, que refaz o resumo do livro-razão numa transação (trava a escrita em `lancamentos` por um instante e roda `ANALYZE`); enquanto a janela é a mesma, gatilhos em `lancamentos` mantêm o resumo em dia (inserir, apagar, mudar pontos, pessoa, papel ou data, apagar a conta). Sem janela montada os gatilhos não gravam nada.

10. **Comentários em páginas (migration 11).** `GET /api/posts/:id/comentarios` devolve até 50 comentários por vez, por `id` ("antes"), e o total sai do contador do post. O índice `comentarios_post_id` (post e id) entrega a página já em ordem, sem ler os outros comentários do post, e substitui o `comentarios_post`, que só tinha o post.

11. **O que ainda lia a tabela inteira.** Medido num Postgres 18 local com 10 mil contas, 20 mil posts, 200 mil curtidas, 50 mil comentários e contas com 5 mil seguidores, e de novo com o resto do site quatro vezes maior. Nenhuma mudança no banco:

| Consulta | Antes, no maior | Depois, no maior | O que mudou |
|---|---:|---:|---|
| Resgates do admin, por situação | 77 ms | 2,6 ms | a ordem é a do índice `resgates_status`; antes lia resgates, pessoas e posts inteiros para mostrar uma página |
| Resgates do admin, todas as situações | 55 ms | 3,4 ms | os mais novos de cada situação saem do índice, e só eles são ordenados |
| Destaque da semana | 33 ms | 5,5 ms | só os posts que ainda podem ganhar têm o engajamento do próprio autor descontado |
| Bolinha de não lidas | 34 ms | 13 ms | cada aviso busca só a linha para a qual aponta |
| Posição no perfil | 17 mil linhas | 8,6 mil linhas | conta só o pedaço do índice acima da pessoa |
| Avisos na cópia dos dados (medido no menor) | 45 ms | 13 ms | não lê mais os seguidores do site inteiro |

`backend/test/mesmo-resultado-com-volume.test.js` compara cada uma com a consulta de antes.

## Migrations novas (as antigas não foram mexidas)

- **6, índices de desempenho:** só `CREATE INDEX IF NOT EXISTS` / `DROP INDEX IF EXISTS`. Nenhum dado muda.
- **7, totais do Top Geral:** cria `placar_geral`, as funções e os gatilhos (`CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS` antes de cada `CREATE TRIGGER`) e preenche a tabela do livro-razão que já existe. Rodar o SQL de novo dá o mesmo resultado.
- **8, contadores dos posts e resumo da semana:** duas colunas novas em `posts` (`ADD COLUMN IF NOT EXISTS`, valor 0), os gatilhos dos contadores, as tabelas `placar_semana` e `placar_semana_janela`, as funções e os gatilhos do resumo, e o preenchimento dos contadores a partir das curtidas e comentários que já existem. Nenhuma linha de nenhuma tabela existente muda além dos dois contadores novos. Rodar o SQL de novo dá o mesmo resultado.
- **11, comentários do post em páginas:** troca o índice `comentarios_post` por `comentarios_post_id`. Nenhum dado muda.

Testes (`backend/test/desempenho.test.js`): aplicam 6 e 7 num banco já migrado até a 5, e a 8 num banco migrado até a 7, ambos com dados (nenhuma coluna que já existia muda; contadores e resumos batem com o livro-razão); rodam o SQL várias vezes; conferem os gatilhos ao inserir, apagar, mudar e apagar a conta (placar geral, contadores dos posts, resumo da semana dentro e fora da janela); comparam a posição contada no banco com a posição na lista completa em todos os períodos e tipos (com empates); conferem a virada da semana (o placar acompanha a janela sem apagar nada); e conferem o cache (vence no prazo, pedidos simultâneos, limite de itens, erro não é guardado).

## O que ficou como está (e por quê)

- **Paginação:** o feed e o extrato já eram por `id` ("antes"), sem `OFFSET`; continuam. Nenhuma rota usa `OFFSET`.
- **Campos das respostas:** as respostas já são enxutas (feed de 20 posts: 7 KB; extrato de 30 linhas: 4,5 KB). Não havia campo inútil que valesse mudar o contrato com o site.
- **Perfil de quem tem milhares de posts:** a soma dos contadores ainda lê as linhas dos posts da pessoa (4 mil, ~30 ms aqui). Se virar problema, o próximo passo é um resumo por pessoa. O resto do tempo do perfil são as quatro posições e a carteira.
- **Curtidas e comentários feitos pela pessoa** (perfil) continuam contados pelos índices parciais; já são só índice.
- **Saldo no resgate** continua somando o livro-razão da pessoa dentro da transação (caminho que mexe com pontos fica na fonte da verdade, não no resumo).

# Robustez: várias pessoas ao mesmo tempo

Medido com `backend/bench/concorrencia.js` num Postgres 18 local, com a API num processo próprio: 40 pessoas sem pausa entre um pedido e outro, por 24 s, em feed, placar, post, perfil, carteira, curtir, descurtir, comentar, postar, remover post, destaque e entrar. A janela da semana muda 4 vezes no meio, como na virada de segunda. Banco com 2.500 pessoas, 10 mil posts e 112 mil lançamentos.

```
cd backend
node bench/concorrencia.js --banco=postgres://postgres@127.0.0.1:5432/postgres   # Postgres desta máquina; cria e apaga um banco próprio
node bench/concorrencia.js                                                       # PGlite, sem instalar nada (não mostra deadlock)
```

O script sai com erro se houver 5xx, pedido sem resposta, queda da API ou resumo que não bate com o livro-razão.

## Antes e depois

| | Antes (2 rodadas) | Depois (2 rodadas) |
|---|---:|---:|
| Pedidos atendidos por segundo | 149 e 217 | 833 e 1.076 |
| **Erros 500** | **100 e 107** | **0 e 0** |
| Placar, p95 | 2.016 e 995 ms | 11 e 8 ms |
| Feed, p95 | 2.050 e 1.038 ms | 37 e 26 ms |
| Perfil, p95 | 8.255 e 9.141 ms | 80 e 46 ms |
| Curtir, p95 | 3.701 e 3.039 ms | 52 e 35 ms |
| Postar, p95 | 815 e 2.036 ms | 42 e 28 ms |
| Destaque, p95 | 796 e 1.025 ms | 36 e 23 ms |
| Entrar, p50 | 1.333 e 988 ms | 2.166 e 2.072 ms |
| Resumos diferentes do livro-razão | 0 | 0 |

Uma terceira rodada, já com a rota do Post Destaque (`GET /api/posts/destaque`), deu 27.998 pedidos (1.167 por segundo), nenhum 5xx e p95 de 14 ms nessa rota.

No PGlite, depois das correções: 7.343 pedidos em 20 s, nenhum 5xx, p95 de até 154 ms (fora entrar, 538 ms).

Entrar ficou mais lento **neste teste** porque as outras rotas deixaram de travar: sem pausa, quase todas as 40 pessoas acabam na fila do hash da senha, que é caro de propósito e ocupa um processador inteiro. Foram atendidas de 16 a 20 entradas por segundo, contra 3 a 4 antes.

## O que estava errado e o que mudou

1. **Erro 500 por deadlock.** As ações travavam a linha da pessoa com `FOR UPDATE`, que também barra quem só confere que ela existe (toda chave estrangeira faz isso). Na virada da semana, refazer o placar esperava por quem curtia, que esperava de volta. O mesmo acontecia quando alguém removia um post enquanto outra pessoa o curtia. Agora a trava é `FOR NO KEY UPDATE`: continua segurando duas ações da mesma pessoa, sem barrar as chaves estrangeiras.
2. **Remover post trava as pessoas primeiro**, na mesma ordem de curtir e comentar. Isso também impede que o total do autor no Top Geral seja refeito no meio de uma curtida.
3. **Virada da semana montada uma vez só.** Todos os pedidos que chegavam juntos refaziam o resumo, um depois do outro. Agora o primeiro refaz e os outros esperam por ele.
4. **Conflito entre transações é repetido** (até 4 vezes) em vez de virar erro 500.
5. **Conexão derrubada pelo banco no meio de uma transação** (reinício ou manutenção do Postgres) gerava um erro solto, que derruba a API inteira. Agora só aquele pedido falha, e a conexão quebrada sai do pool.
6. **Banco fora do ar responde 503** com `Retry-After`, e não 500. O prazo de espera por uma conexão, de 10 s, agora se ajusta em `DATABASE_ESPERA_MS`.
7. **Conexões HTTP paradas duram 120 s** (eram 5 s, o padrão do Node). Um balanceador que reaproveita conexões podia mandar um pedido por uma que a API estava fechando. É prevenção: não foi observado em produção.

## Limites que barravam quem usa direito

- **Limite geral por IP:** abrir o site faz uns 10 pedidos, e 300 leituras por minuto por IP acabavam com cerca de 30 pessoas da mesma rede (turma, evento, empresa). Agora cada pessoa conectada tem a sua conta, quem não entrou divide a do IP, e o IP inteiro tem um teto de 5 vezes o limite (1.500 leituras e 450 escritas). Cookie inventado não ganha conta própria.
- **Entrar:** as tentativas ainda em andamento contavam como erros. Mais de 50 pessoas da mesma rede entrando no mesmo instante, com a senha certa, faziam as últimas esperar 15 minutos. Agora o aviso é de 5 segundos. O bloqueio por senha errada não mudou.
- **Falha do servidor ao entrar** não gasta mais as tentativas da pessoa.
- **Contas novas:** 10 por hora por rede continua valendo e barra uma turma se cadastrando junto. É proteção contra contas falsas; antes de um evento, aumente em Admin > Regras (`limites.cadastrosPorIpHora`), sem reiniciar.

## Memória e consultas lentas

- **Memória:** depois da coleta de lixo, 13,4, 12,1, 12,4 e 12,6 MB ao fim de cada quarto do teste (25.828 pedidos). Não cresce. O processo fica perto de 140 MB, com picos quando várias pessoas entram juntas (cada hash de senha usa 32 MB, até 4 de cada vez).
- **Consultas acima de 40 ms** com 40 pessoas: só refazer o resumo da semana (60 a 96 ms, uma vez por semana) e as escritas que chegaram bem nesse instante. Nenhuma leitura de feed, placar, perfil ou carteira.

## O que ficou como está

- **Post com milhares de comentários:** a página do post devolve todos de uma vez. Com a espera de 10 s entre comentários, está longe de ser problema; quando for, o caminho é paginar (muda o contrato com o site).
- **Entrar em servidor pequeno:** o plano grátis da Render tem uma fração de processador, então muita gente entrando junta forma fila. Baixar o custo do hash enfraqueceria as senhas.
- **Os números são desta máquina**, com a carga e o banco no mesmo computador. O que vale é a comparação entre antes e depois.

Testes: `backend/test/concorrencia.test.js`. Os de travas entre transações precisam de `TESTE_POSTGRES_URL` (um Postgres local) e são pulados sem ela. O CI roda esses testes com `npm run test:postgres`.

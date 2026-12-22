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
5. **Cache curto do placar** (`RANKING_CACHE_SEGUNDOS`, padrão 10; `0` desliga). O placar e a posição no placar ficam guardados na memória da API por alguns segundos; pedidos iguais ao mesmo tempo esperam um único cálculo. Só o placar é guardado (nunca carteira, saldo, resgate ou qualquer coisa de uma pessoa específica), então o pior efeito é o placar demorar até 10 s para refletir um ponto novo. Os testes e o bench rodam sem cache, a não ser que peçam.
6. **Feed: destaques sem N+1.** Os até 5 posts em destaque eram buscados um por um; agora é uma consulta só.
7. **Índices parciais** para o que o site mais lê: posts no ar por pessoa e por rede (`posts_ativos_usuario`, `posts_ativos_rede`) e curtidas ativas por post e por pessoa (`curtidas_ativas_post`, `curtidas_ativas_usuario`), que servem as contagens do feed e do perfil só pelo índice.

A migration 6 também troca `lanc_usuario_tempo` e `lanc_papel_tempo` (índices da migration 1) pelos novos que têm as mesmas colunas e mais os pontos dentro: um banco que escreve a cada curtida não paga por índices repetidos.

8. **Contadores nos posts (migration 8).** `posts.n_curtidas` (só curtidas ativas) e `posts.n_comentarios`, mantidos por gatilhos em `curtidas` e `comentarios` (curtir, descurtir, curtir de novo, comentar, apagar, mudar de post). O feed e a página do post leem o contador em vez de contar a cada post; o perfil soma os contadores dos posts da pessoa (e conta os posts no ar) em vez de juntar posts com todas as curtidas e comentários recebidos. `RECALCULAR_CONTADORES_POSTS` (em `src/migracoes.js`) refaz tudo de `curtidas` e `comentarios`, que continuam sendo a fonte da verdade.
9. **Resumo da semana (migration 8).** A tabela `placar_semana` guarda total e "último ponto" de cada pessoa em cada papel **na semana corrente**, com índice na ordem do placar, e o placar da semana e a posição no perfil viram leitura de poucas linhas (como o Top Geral). Como a janela da semana é configurável (dia e hora da virada), a tabela `placar_semana_janela` guarda de qual janela é o resumo: quando a API vê uma janela diferente (a semana virou ou as regras mudaram), chama `placar_semana_montar(inicio, fim)`, que refaz o resumo do livro-razão numa transação (trava a escrita em `lancamentos` por um instante e roda `ANALYZE`); enquanto a janela é a mesma, gatilhos em `lancamentos` mantêm o resumo em dia (inserir, apagar, mudar pontos, pessoa, papel ou data, apagar a conta). Sem janela montada os gatilhos não gravam nada.

10. **Comentários em páginas (migration 11).** `GET /api/posts/:id/comentarios` devolve até 50 comentários por vez, por `id` ("antes"), e o total sai do contador do post. O índice `comentarios_post_id` (post e id) entrega a página já em ordem, sem ler os outros comentários do post, e substitui o `comentarios_post`, que só tinha o post.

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

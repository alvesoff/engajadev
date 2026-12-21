# Desempenho do backend

Medido com `backend/bench/carga.js`: sobe a API num banco descartável (PGlite, um Postgres completo na memória, nada de banco de verdade), semeia **5 mil pessoas, 50 mil posts (2% removidos), 200 mil curtidas, 100 mil comentários e 560 mil lançamentos de pontos** (20% dos posts são de só 10 pessoas, para ter perfis enormes) e dispara 4 conexões ao mesmo tempo em cada rota por 3 segundos.

```
cd backend
node bench/carga.js --ate=4          # antes: só as migrations 1 a 4
node bench/carga.js                  # depois: todas (5 e 6)
node bench/carga.js --cache=10000    # depois, com o placar guardado 10 s, como em produção
node bench/explicar.js "SELECT ..."  # EXPLAIN ANALYZE de uma consulta nesse mesmo banco
```

Os números absolutos são do PGlite (uma conexão só, WebAssembly) e ficam acima do que um Postgres de verdade faz; o que vale é a comparação entre antes e depois, na mesma máquina.

## Antes e depois (p50 em ms)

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

## O que estava lento e o que mudou

1. **Perfil público (~2 s).** Para dizer "você é o 37º" o código montava o placar inteiro (5 mil pessoas, somando todo o livro-razão) quatro vezes por visita (semana e geral, engajador e criador) só para achar uma linha. Agora a posição é contada no banco (`posicaoNoRanking`): quantas pessoas estão à frente na mesma ordem do placar. Nenhuma lista é montada nem trafega.
2. **Top Geral (~550 ms).** Somava os 560 mil lançamentos a cada visita. A migration 6 cria a tabela `placar_geral` (total e "último ponto" de cada pessoa em cada papel), mantida por gatilhos do próprio banco quando um lançamento entra, sai ou muda, com um índice na ordem do placar. O Top Geral e a posição no geral viram uma leitura de poucas linhas. O livro-razão continua sendo a fonte da verdade; a tabela é só um resumo e `RECALCULAR_PLACAR_GERAL` (em `src/migracoes.js`) a refaz do zero.
3. **Placar da semana.** A soma agora roda só sobre o livro-razão, e a tabela de pessoas entra depois do `LIMIT` (antes entrava antes, para as 280 mil linhas). Mais o índice `lanc_placar (papel, criado_em) INCLUDE (usuario_id, pontos)`.
4. **Carteira e extrato.** Os totais de sempre vêm de `placar_geral`; só "hoje" e "semana" somam o livro-razão, e só a partir do início da semana. O extrato paginado por `id` varria os lançamentos de todo mundo para achar os da pessoa: o índice `lanc_usuario_id (usuario_id, id DESC)` faz a página custar 0,08 ms.
5. **Cache curto do placar** (`RANKING_CACHE_SEGUNDOS`, padrão 10; `0` desliga). O placar e a posição no placar ficam guardados na memória da API por alguns segundos; pedidos iguais ao mesmo tempo esperam um único cálculo. Só o placar é guardado (nunca carteira, saldo, resgate ou qualquer coisa de uma pessoa específica), então o pior efeito é o placar demorar até 10 s para refletir um ponto novo. Os testes e o bench rodam sem cache, a não ser que peçam.
6. **Feed: destaques sem N+1.** Os até 5 posts em destaque eram buscados um por um; agora é uma consulta só.
7. **Índices parciais** para o que o site mais lê: posts no ar por pessoa e por rede (`posts_ativos_usuario`, `posts_ativos_rede`) e curtidas ativas por post e por pessoa (`curtidas_ativas_post`, `curtidas_ativas_usuario`), que servem as contagens do feed e do perfil só pelo índice.

A migration 5 também troca `lanc_usuario_tempo` e `lanc_papel_tempo` (índices da migration 1) pelos novos que têm as mesmas colunas e mais os pontos dentro: um banco que escreve a cada curtida não paga por índices repetidos.

## Migrations novas (as antigas não foram mexidas)

- **5, índices de desempenho:** só `CREATE INDEX IF NOT EXISTS` / `DROP INDEX IF EXISTS`. Nenhum dado muda.
- **6, totais do Top Geral:** cria `placar_geral`, as funções e os gatilhos (`CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS` antes de cada `CREATE TRIGGER`) e preenche a tabela do livro-razão que já existe. Rodar o SQL de novo dá o mesmo resultado.

Testes (`backend/test/desempenho.test.js`): aplicam 5 e 6 num banco já migrado até a 4 com dados (nenhuma linha de usuários, posts, curtidas, comentários ou lançamentos muda e o resumo bate com o livro-razão); rodam o SQL das duas várias vezes; conferem os gatilhos ao inserir, apagar, mudar pontos/pessoa/papel e apagar a conta; comparam a posição contada no banco com a posição na lista completa em todos os períodos e tipos (com empates); e conferem o cache (vence no prazo, pedidos simultâneos, limite de itens, erro não é guardado).

## O que ficou como está (e por quê)

- **Paginação:** o feed e o extrato já eram por `id` ("antes"), sem `OFFSET`; continuam. Nenhuma rota usa `OFFSET`.
- **Campos das respostas:** as respostas já são enxutas (feed de 20 posts: 7 KB; extrato de 30 linhas: 4,5 KB). Não havia campo inútil que valesse mudar o contrato com o site.
- **Placar da semana sem tabela de resumo:** a janela da semana é configurável (dia e hora da virada), então ele soma o livro-razão da janela. Custa ~20 ms com 280 mil linhas na semana, e o cache de 10 s cobre o resto.
- **Perfil de quem tem milhares de posts** (125 ms aqui) ainda conta curtidas e comentários recebidos juntando posts, curtidas e comentários. Se isso virar problema, o próximo passo é guardar contadores nos posts; hoje é caso extremo (4 mil posts numa pessoa só).
- **Saldo no resgate** continua somando o livro-razão da pessoa dentro da transação (caminho que mexe com pontos fica na fonte da verdade, não no resumo).

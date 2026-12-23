# Feed: o que já está pronto para ligar no desenho novo

Cada parte do Feed e de onde vêm os dados e as ações dela. Nada aqui depende de cor, medida ou posição.

| Parte | Já pronto | Onde |
| --- | --- | --- |
| Lista de posts | `useEstadoTela(450, () => servidor.carregarFeed())` dá `fase` (`carregando`, `erro`, `vazio`, `pronto`), `tentar` e `reconectando`; `postsDoFeed()` traz os posts; `idadeMin(quando, hora)` ordena do mais novo para o mais antigo | `estado.jsx`, `dados.js` |
| Um post | `titulo`, `resumo`, `url` (sem `https://`), `plataforma`, `quando`, `autor`; `pessoa(post.autor)` traz nome, iniciais e cor; `PLATAFORMAS[post.plataforma]` traz nome e sigla da rede | `dados.js` |
| Destaques | `destaquesDoFeed()`: `[{ post, motivo }]`, o principal primeiro. `motivo` é `premio` (comprado) ou `semana`; um comprado não tira o da semana. `postDestaque()` é só o principal. `DESTAQUE.falhou`: não deu para saber | `dados.js`; servidor: `GET /api/posts/destaque` |
| Abrir um destaque | `useDestaqueAberto(pronto)`: `linkPara(post)` são as propriedades do `<Link>`, `aberto` é o post e `fechar` fecha. Endereço `/feed/destaque/:destaque`; o voltar do navegador fecha | `destaque-aberto.js` |
| Camada em tela cheia | `useCamada(true, fechar, ref)` num elemento com `role="dialog"`, `aria-modal="true"` e nome: foco no `[data-foco-inicial]`, Tab preso, Esc, tela de trás parada e foco de volta a quem abriu. Hoje quem abre é a `Gaveta`, em `Feed.jsx`: é ela que o desenho novo troca | `componentes/ui.jsx` |
| Curtir | `useEstado()`: `curtir(id)` curte e descurte; `curtidos.has(id)`, `pendentes.has(id)` (enviando) e `totais[id]` (curtidas e comentários de agora). O nome do botão já vem em `AcaoCurtir` | `estado.jsx`, `componentes/ui.jsx` |
| Comentar | `<Comentarios post modo>`: lista em páginas, formulário e avisos. Abrir por cima da lista: `/feed/p/:id`; página inteira: `/p/:id` | `componentes/Post.jsx` |
| Denunciar e remover | `<AcoesPost post />`, com a confirmação | `componentes/AcoesPost.jsx` |
| Histórico, aberto pelo coração | `<Link to="/notificacoes">` com `useNaoLidas(nome)`: `naoLidas` para o ponto e `rotulo` para o leitor de tela. A lista (quem curtiu, comentou, prêmio, post removido), "Ver mais" e "Marcar todas" já estão na tela | `componentes/Notificacoes.jsx`; servidor: `/api/notificacoes` |
| Filtro por rede | `PLATAFORMAS` traz todas as redes do servidor; `post.plataforma` é o id | `dados.js` |

Para experimentar sem servidor: `/feed?estado=carregando`, `?estado=vazio`, `?estado=erro` e `?destaque=nenhum`.

## O que ainda não existe

- Histórico só de curtidas: `/notificacoes` mostra todos os tipos juntos, sem filtro.
- No modo exemplo há um destaque só, o da semana.

## Guardado na branch `feat/feed-simples-com-previa-grande`

Serve a outro desenho, mas não dá para separar da tela: dois toques na prévia curtem e nunca descurtem (`PreviaQueCurte`, em `CartaoPost.jsx`), a rede escolhida no endereço (`?rede=linkedin`), o menu de três pontos com Esc e foco, e a prévia grande do link (`PreviaDoLink.jsx`).

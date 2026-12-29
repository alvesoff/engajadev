# Feed novo: o que já está pronto para ligar

De onde vêm os dados e as ações de cada parte. Nada aqui depende de cor, medida ou posição. O Feed novo não tem destaques nem story; o prêmio de destaque continua como está no ar.

## Cada parte do post

`post` vem de `POSTS`, em `site/src/dados.js`.

| Parte | Já pronto |
| --- | --- |
| Autor | `pessoa(post.autor)`: `nome`, `usuario`, `iniciais`, `cor`, `eu`. Desenho com `<Avatar>` (`ui.jsx`) ou `<Pessoa>` (`ui-telas.jsx`); o link é `/u/:usuario` |
| Rede | `PLATAFORMAS[post.plataforma]`: `nome`; o ícone é `IconeOrigem`, em `Capa.jsx`. No modo api traz todas as redes que o servidor reconhece |
| Tempo | `post.quando` ("há 2 h", "ontem"). `idadeMin(post.quando, post.hora)` ordena do mais novo para o mais antigo |
| Título e descrição | `post.titulo` e `post.resumo` (pode vir vazio) |
| Prévia do link | `<PreviaDoLink post>` e `post.previa` (`titulo`, `descricao`, `imagem`, ou `null`). **Vem na branch `feat/previa-do-link-no-post-telas`** |
| Curtir | `useEstado()`: `curtir(id)` curte e descurte, `curtidos.has(id)` diz se já curtiu, `pendentes.has(id)` diz se está enviando. Contagem de agora: `totais[id].curtidas`. Botão com nome para o leitor de tela: `<AcaoCurtir>` |
| Comentar | Contagem: `totais[id].comentarios`; `comentados.has(id)`. Lista em páginas com o formulário: `<Comentarios post modo>` (`Post.jsx`). Botão: `<AcaoComentar>` |
| Abrir aqui | `/feed/p/:id` abre por cima da lista (`<Gaveta>`: foco, Tab, Esc e foco de volta prontos); `/p/:id` é a página inteira |
| Abrir na rede | `https://${post.url}`, em aba nova; `post.url` vem sem o `https://` |
| Denunciar e remover | `<AcoesPost post>`, com a confirmação |

## A lista

- `useEstadoTela(450, () => servidor.carregarFeed())` dá `fase` (`carregando`, `erro`, `vazio`, `pronto`), `tentar` e `reconectando`.
- Para ver cada estado sem servidor: `/feed?estado=carregando`, `?estado=vazio` e `?estado=erro`.
- Carregar mais (`servidor.carregarMaisPosts`, `temMaisPosts`, `jaNoFeed`) e abrir um post antigo pelo endereço (`servidor.carregarPost`) **vêm na branch `fix/publicar-sem-repetir-e-posts-antigos`**.

## O histórico, aberto pelo coração

- O coração é um `<Link to="/notificacoes">`. `useNaoLidas(nome)`, em `Notificacoes.jsx`, dá `naoLidas` (para o ponto) e `rotulo` (para o leitor de tela, "Curtidas e novidades: 3 novas"). O sino de hoje já usa o mesmo.
- A tela junta curtidas, comentários e novos seguidores, com "Ver mais" e "Marcar todas como lidas". Pedido de prêmio e post removido continuam na mesma lista.
- Novo seguidor (tipo `seguidor`) leva ao perfil de quem seguiu. Só chega quando a API de `feat/seguir-pessoas-no-servidor` estiver no ar; antes disso nada muda.

## Guardado para consulta

- `feat/feed-simples-com-previa-grande`: dois toques na prévia curtem e nunca descurtem, a rede escolhida no endereço (`?rede=linkedin`) e o menu de três pontos com Esc e foco.
- `rascunho/destaques-em-tela-cheia`: destaques juntos no servidor e destaque aberto em tela cheia.

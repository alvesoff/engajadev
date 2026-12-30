# EngajaDev: site das telas escolhidas

Todas as telas escolhidas no Penpot, navegáveis entre si, com **um padrão visual único** (o Design System em `/padrao`). Tudo roda com dados de exemplo locais: não precisa do backend.

## Como subir

```bash
cd site
npm install
npm run dev        # http://localhost:5410
```

Outra porta: `SITE_PORT=5420 npm run dev`.

## Verificar

```bash
npm run tocados    # só o que a sua mudança pede
npm run bateria    # tudo: site, servidor, navegador, estouro e acessibilidade
npm run verificar  # tudo abaixo menos o navegador e o servidor, um por vez; para no primeiro que falhar
```

O endereço do site no build (canonical, imagem de compartilhamento, `sitemap.xml` e `robots.txt`) vem de `VITE_SITE_URL`; sem ela, do domínio que a Vercel informa; sem os dois, do `ENDERECO_PADRAO` de [`endereco-do-site.js`](endereco-do-site.js), que é o site atual. Nenhuma variável é obrigatória, mas `VITE_SITE_URL` preenchida errado (`http://`, `localhost`, IP ou caminho no fim) para o build com o motivo. Para trocar o domínio, preencha `VITE_SITE_URL` na Vercel e `SITE_URL` na Render ([Trocar de domínio](../docs/deploy.md#trocar-de-domínio)). O e-mail de contato dos Termos e da Privacidade vem de `VITE_CONTATO_EMAIL`, também opcional ([`src/contato.js`](src/contato.js)).

| Comando | O que faz |
| --- | --- |
| `npm run tokens` | Procura cor (hex, rgb) ou tamanho (px, rem, em) fora de `src/estilos/tokens.css` |
| `npm run sobras` | Procura token de `tokens.css` ou classe CSS que nenhuma tela usa (só a /padrao usar não conta); no código, export que ninguém importa, ícone que nenhuma tela desenha, chave de `dados.js` que ninguém lê e cenário das auditorias que aponta para tela, post, pessoa ou estado que não existe |
| `npm test` | Testes dos fluxos principais (login, cadastro, feed, gaveta, postar, resgate, menu) |
| `npm run build` | Gera `site/dist` |
| `npm run orcamento` | Gera o build que vai ao ar (`build:api`) à parte e falha se ele (gzip) passar do limite de tamanho de cada parte ou levar dados de exemplo |
| `npm run estouro` | Abre todas as telas e estados de 320 a 1440 px e falha se algum texto sair do bloco |
| `npm run acessibilidade` | Abre todas as telas e estados em 390 e 1280 px: axe-core (WCAG 2.1 AA), contraste de ícone e foco pelo teclado |
| `npm run e2e` | Fora do `verificar` (inclui `e2e/acessibilidade-*.e2e.mjs` e `e2e/teclado.e2e.mjs`: axe em todas as rotas, públicas e logadas, com conta comum e admin, em 1280 e 390 px, mais Tab, Enter, Espaço e Esc nos fluxos principais): sobe o backend (banco PGlite descartável, já com os dados de exemplo) e o site em modo api em portas livres e percorre no navegador headless (Playwright) cadastro com aceite dos termos, entrar e sair, feed, postar link (e link repetido com variantes), curtir e comentar, placar, perfil público, prêmios e resgate, carteira, Minha conta, Esqueci a senha e Criar senha nova (o link é lido do e-mail de log do backend, nada é enviado), Mudar e-mail com Confirmar e Cancelar troca, aviso de termos pendentes, troca de senha que derruba os outros aparelhos, denunciar post, telas de administrador (denúncias, prêmios e resgates), página de erro, API fora do ar e 404. Usa o Chrome ou o Edge da máquina (`E2E_CANAL=chrome\|msedge\|chromium` escolhe) |

### Bateria inteira e só o que mudou

`npm run bateria` roda tudo ao mesmo tempo e termina com um resumo: testes por etapa, os dez arquivos mais lentos, o que falhou e onde está o registro. Ela usa no máximo 70% dos processadores (`BATERIA_PROCESSOS=6` muda), em prioridade baixa e só com portas livres. Começa pelo que falhou nas últimas vezes e não repete teste que falha. Duas baterias não rodam juntas no mesmo PC: a segunda espera a primeira.

`npm run tocados` olha as mudanças ainda sem commit (ou o último commit, se não houver nenhuma) e roda só o que elas pedem. Mudou uma tela: testes do site, essa tela nas auditorias e os arquivos do navegador que passam por ela. Mudou o servidor: os testes dele e os do navegador. Com `-- --desde develop`, vale tudo o que mudou desde a develop; com `-- --mostrar`, só diz o que rodaria. Antes de publicar, rode a bateria inteira.

Os testes do servidor rodam no PGlite. Com `npm run bateria -- --postgres`, a mesma suíte roda também num Postgres 18 de verdade, como uma etapa a mais no resumo (`--postgres 16` ou `--postgres 19` troca a versão). Use quando a mudança mexer em migration, SQL ou transação: há testes de ações ao mesmo tempo que só o Postgres faz, e que no PGlite aparecem como pulados. O servidor é baixado para uma pasta temporária (precisa de internet), sobe uma vez para todos os arquivos, quatro por vez, e no fim é desligado e a pasta, apagada. Se `TESTE_POSTGRES_URL` já tiver o endereço de um Postgres desta máquina, a etapa usa esse. O parâmetro vale também em `npm run tocados -- --postgres`, que leva para o Postgres só os arquivos do servidor que a mudança pede.

Para rodar uma parte, `--etapas` aceita os nomes das etapas (`vitest`, `servidor`, `postgres`, `e2e`, `estouro`, `acessibilidade`) ou um arquivo: `npm run bateria -- --postgres --etapas postgres` roda só o servidor no Postgres.

As auditorias comparam o que acham com `scripts/bateria/achados-conhecidos.json` e só reprovam o que for novo. Para aceitar os achados de hoje, `npm run bateria -- --etapas estouro,acessibilidade --aceitar-auditorias`, e confira o arquivo no commit.

### Testes no navegador: tempo e arquivos

O `npm run e2e` roda 2 arquivos por vez, com limite de 180 s por arquivo. O runner do GitHub tem 2 núcleos em repositório privado, e cada arquivo sobe a própria API, o próprio site, o próprio banco e o próprio navegador.

| Arquivo em `e2e/` | O que cobre |
| --- | --- |
| `acessibilidade-publicas` | axe e foco nas rotas sem sessão, no cadastro e no login com erro (1280 e 390 px) |
| `acessibilidade-logadas-desktop` e `-celular` | axe e foco nas rotas com sessão, no Admin e nos modais, um arquivo por tamanho de tela |
| `teclado` | fluxos principais só com o teclado |
| `fluxos-entrar` | cadastro, entrar e sair, Esqueci a senha, termos e vários aparelhos |
| `fluxos-feed-e-pontos` | feed, posts, perfil, curtir, comentar, placar, carteira e prêmios |
| `fluxos-comentarios` | comentários do post em páginas (página, painel e gaveta), falha da página seguinte e salto de tela |
| `fluxos-denunciar-e-administrar` | denunciar post e telas de administrador: denúncias, prêmios e resgates |
| `previa-no-postar` | o título e a descrição que vêm do link no Postar, o que a pessoa escreveu e fica, link sem dados e busca com falha (1440 e 390 px) |
| `fluxos-conta-e-servidor` | Minha conta, mudar e-mail, páginas de erro e API fora do ar |

- O limite por arquivo serve para encerrar um arquivo preso, não para medir velocidade: cada ação já falha sozinha em 15 s. No runner, um arquivo que passe de 90 s deve ser dividido, em vez de o limite subir.
- Teste novo vai no arquivo do assunto. Arquivo novo começa com `ambienteDoArquivo()` (`e2e/ajuda.mjs`), que sobe e derruba o ambiente dele.
- Para esperar uma animação, use `assentar(page)` (`e2e/acessibilidade.mjs`) em vez de uma pausa fixa.
- Para rodar um arquivo só: `node --test e2e/teclado.e2e.mjs`.

## Telas

| Endereço | Tela | Origem no Penpot |
| --- | --- | --- |
| `/` | Página de quem ainda não tem conta, no desenho do Feed: capa com o título, um post de exemplo, quanto vale cada ação (lido das regras) e Criar conta. Quem já entrou neste navegador vai ao Feed antes de qualquer tela aparecer (`src/raiz.js`). As fotos e a licença delas estão em `src/imagens/CREDITOS.md` | — |
| `/entrar` | Login (marca Batimento, a mesma do resto do app) com o placar da semana sempre visível: `?estado=carregando`, `vazio` ou `erro` mostram os outros estados | Login - Escolhido (B) |
| `/cadastro` | Cadastro em 3 etapas | Cadastro - final |
| `/esqueci-senha` | Pedir o link de senha nova por e-mail | — |
| `/redefinir-senha#token=...` | Criar a senha nova pelo link do e-mail | — |
| `/feed` | Feed em dois painéis, "Para engajar hoje": a fila de posts com o que falta fazer e, ao lado, o post aberto | redesign-v3 · 01-feed |
| `/feed/p/:id` | O post aberto ao lado da fila; abaixo de 768 px, gaveta que sobe de baixo | Detalhe do post - final |
| `/p/:id` | Detalhe do post em página inteira, com a lateral de pontos | Detalhe do post - final |
| `/postar` | Postar link em 2 passos (Colar; Conferir e publicar) | Postar link - final 2 |
| `/u/:usuario` | Perfil público (ex.: `/u/biaramos`; o seu: `/u/anasouza`) | Perfil público, layout 1 |
| `/placar` | Placar: pódio, lista do 4º em diante e a sua posição com o que falta para subir (`/rankings` leva para cá) | — |
| `/notificacoes` | Notificações (no desktop também no painel do sino). No modo api vem em páginas; a contagem do sino é conferida ao abrir o site e, depois, só ao trocar de tela ou voltar à aba, no máximo a cada 5 minutos | — |
| `/premios` | Resgate de prêmios: o mais perto do saldo em destaque, os outros em cartões e os últimos resgates (abre pela Carteira) | Resgate de prêmios, layouts 1 e 2 |
| `/carteira` | Carteira de pontos: painel e extrato | Carteira de pontos, layout 1 |
| `/como-pontuar` | Como pontuar: quanto vale cada ação e o teto do dia de cada lado, o seu dia num anel, o que zera e o que fica (abre pela Carteira e pelo Placar) | — |
| `/conta` | Minha conta: perfil, e-mail (pede a senha atual e confirma pelo link no e-mail novo), senha e aparelhos conectados; e-mail e senha abrem em "Trocar", e no computador há um índice à esquerda | — |
| `/admin/resgates` | Atender resgates: total por atender, entregue ou cancelado com confirmação, lista em páginas (`/admin` leva para cá) | Admin do item 252 |
| `/admin/denuncias` | Denúncias: um card por post ou comentário denunciado, com os motivos; manter ou remover. Na aba Posts removidos, devolver ao feed um que saiu por engano | Admin do item 252 |
| `/admin/premios` | Criar e editar prêmio, numa gaveta; ao editar vai só o que mudou | Admin do item 252 |
| `/admin/regras` | Admin de regras de pontos (valores fictícios, salvos só na aba aberta; o desenho final ainda sai do Paper) | — |
| `/padrao` | Design System: tokens, componentes e regras de uso | Tela de Login como base |
| `/confirmar-email#token=…` | Confirmação do e-mail novo: abre pelo link enviado ao e-mail novo e confirma na hora | — |
| `/termos` e `/privacidade` | Termos de uso e Política de privacidade (telas públicas, com índice das seções no computador; texto provisório, a versão final ainda será revisada) | — |

As telas de `/admin` só aparecem e só funcionam para quem está em `ADMIN_EMAILS` (modo api): para essas pessoas o topo ganha o botão **Admin** e os posts ganham **Remover post**. No modo exemplo elas abrem pelo endereço, e `?admin` em qualquer tela mostra o que quem administra vê (ex.: `/feed?admin`). **Denunciar** aparece nos posts dos outros, para todo mundo.

Os estados aparecem pelo endereço: `?estado=carregando`, `?estado=vazio` ou `?estado=erro` (ex.: `/feed?estado=erro`). A primeira página de comentários de um post tem os dela: `?comentarios=carregando` e `?comentarios=erro` (ex.: `/p/build-monorepo?comentarios=erro`).
Em Prêmios há também `/premios?estado=sem-premios`: catálogo sem nenhum prêmio e conta sem nenhum resgate.

## Design System

- `src/estilos/tokens.css`: o **único** arquivo com valores (cores, tipografia, espaços, raios, sombras, breakpoints).
- `src/estilos/componentes.css` e `src/componentes/ui.jsx`: os componentes, feitos só com os tokens. Os que só as telas de dentro usam ficam em `src/componentes/ui-telas.jsx`, para não pesar na primeira visita.
- `src/estilos/telas.css`: só o arranjo das telas (grades), também só com tokens.
- Os breakpoints ficam em `tokens.css` como `@custom-media` e o PostCSS os aplica nas `@media`.

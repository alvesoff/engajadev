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
npm run verificar  # tudo abaixo, nesta ordem; para no primeiro que falhar
```

| Comando | O que faz |
| --- | --- |
| `npm run tokens` | Procura cor (hex, rgb) ou tamanho (px, rem, em) fora de `src/estilos/tokens.css` |
| `npm run sobras` | Procura token de `tokens.css` ou classe CSS que nenhuma tela usa (só a /padrao usar não conta); no código, export que ninguém importa, ícone que nenhuma tela desenha, chave de `dados.js` que ninguém lê e cenário das auditorias que aponta para tela, post, pessoa ou estado que não existe |
| `npm test` | Testes dos fluxos principais (login, cadastro, feed, gaveta, postar, resgate, menu) |
| `npm run build` | Gera `site/dist` |
| `npm run orcamento` | Falha se o build (gzip) passar do limite de tamanho de cada parte |
| `npm run estouro` | Abre todas as telas e estados de 320 a 1440 px e falha se algum texto sair do bloco |
| `npm run acessibilidade` | Abre todas as telas e estados em 390 e 1280 px: axe-core (WCAG 2.1 AA), contraste de ícone e foco pelo teclado |

## Telas

| Endereço | Tela | Origem no Penpot |
| --- | --- | --- |
| `/entrar` | Login | Login - Escolhido (B) |
| `/cadastro` | Cadastro em 3 etapas | Cadastro - final |
| `/feed` | Feed (**provisório**) | Feed 2 · Grade de cartões |
| `/feed/p/:id` | Detalhe do post em gaveta sobre o feed | Detalhe do post, layout 5 |
| `/p/:id` | Detalhe do post em página inteira | Detalhe do post, layout 1 |
| `/postar` | Postar link (Colar, Conferir, Publicar) | Postar link - final 2 |
| `/u/:usuario` | Perfil público (ex.: `/u/biaramos`; o seu: `/u/anasouza`) | Perfil público, layout 1 |
| `/placar` | Placar: pódio, lista e "quem está perto de você" (`/rankings` leva para cá) | Ranking, layouts 1 e 4 |
| `/premios` | Resgate de prêmios: vitrine + carteira lateral | Resgate de prêmios, layouts 1 e 2 |
| `/carteira` | Carteira de pontos: painel e extrato | Carteira de pontos, layout 1 |
| `/padrao` | Design System: tokens, componentes e regras de uso | Tela de Login como base |

Os estados aparecem pelo endereço: `?estado=carregando`, `?estado=vazio` ou `?estado=erro` (ex.: `/feed?estado=erro`).

## Design System

- `src/estilos/tokens.css`: o **único** arquivo com valores (cores, tipografia, espaços, raios, sombras, breakpoints).
- `src/estilos/componentes.css` e `src/componentes/ui.jsx`: os componentes, feitos só com os tokens.
- `src/estilos/telas.css`: só o arranjo das telas (grades), também só com tokens.
- Os breakpoints ficam em `tokens.css` como `@custom-media` e o PostCSS os aplica nas `@media`.

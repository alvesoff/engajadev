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
npm run verificar  # valores soltos fora dos tokens + testes dos fluxos + build
```

| Comando | O que faz |
| --- | --- |
| `npm run tokens` | Procura cor (hex, rgb) ou tamanho (px, rem, em) fora de `src/estilos/tokens.css` |
| `npm test` | Testes dos fluxos principais (login, cadastro, feed, gaveta, postar, resgate, menu) |
| `npm run build` | Gera `site/dist` |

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

# Como juntar esta branch com a do sino

Branch: `feat/apagar-e-denunciar-comentario-e-devolver-post-removido`. Já traz os lotes 4 e 5 (Minha conta, regras do Admin, Entrar, Como pontuar e Termos). Apague este arquivo depois de juntar.

## Com `feat/sino-avisa-curtida-comentario-e-brinde`

Conflitos em `backend/src/migracoes.js`, `backend/src/registro.js`, `backend/src/rotas/conta.js`, `backend/src/rotas/posts.js`, `docs/excluir-conta.md`, `site/README.md` e `site/src/estado.jsx`. Em todos, ficam os dois lados:

- `migracoes.js`: a 13 vem antes da 14, 15 e 16. Confira o fechamento (`` `, }, { ``) entre a 13 e a 14.
- `registro.js`: junte os trechos das duas listas em `SEGMENTOS_FIXOS`.
- `conta.js`: ficam os DELETE de `denuncias_comentarios` e de `notificacoes`.

O git não acusa, mas falta uma mudança em `backend/src/notificacoes.js`. Em `VALE`, troque `ELSE p.id IS NOT NULL` por:

```sql
ELSE p.removido_motivo = 'moderacao' AND n.criado_em >= p.removido_em
```

Com ela:

- **O aviso "post removido" some quando o post volta.** Se for removido de novo, aparece só o aviso novo.
- **Só avisa quando `removido_motivo = 'moderacao'`.** Post que a própria pessoa apagou ou de conta excluída não gera aviso.

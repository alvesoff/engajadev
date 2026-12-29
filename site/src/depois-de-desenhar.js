// Roda f com a lista já redesenhada (o item que saiu fora dela, a janela fechada). Só o quadro seguinte não basta: no Safari ele
// pode vir antes de o React desenhar, e o foco iria para o item que está saindo e se perderia com ele.
export const depoisDeDesenhar = (f) => requestAnimationFrame(() => setTimeout(f));

import { useCallback, useEffect, useState } from 'react';

// const depoisDeDesenhar = useDepoisDeDesenhar(): roda f com a tela já redesenhada (o item que saiu fora da lista, a janela
// fechada), chamada junto com o que muda a tela. Vai na mesma atualização do React, então não depende da ordem entre o quadro do
// navegador e o desenho: no Safari o quadro pode vir antes, e o foco iria para o item que está saindo e se perderia com ele.
export function useDepoisDeDesenhar() {
  const [pedido, setPedido] = useState(null);
  useEffect(() => {
    pedido?.f();
  }, [pedido]);
  return useCallback((f) => setPedido({ f }), []);
}

// localStorage em memória: o ambiente dos testes não traz um. Use com vi.stubGlobal('localStorage', armazenamento()).
export function armazenamento(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => void dados.set(k, String(v)),
    removeItem: (k) => void dados.delete(k),
  };
}

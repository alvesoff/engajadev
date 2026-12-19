// Começo do endereço das telas que ficam em arquivo próprio (src/paginas). Usado pelo App (para baixar a tela atual
// logo) e pelo build (para pedir o arquivo dela no index.html, junto com o JS de entrada).
// '/' (a página pública) vale só para o endereço exato; os outros valem para tudo que começa com eles.
export const DA_ROTA = [
  ['/', 'Inicio'],
  ['/cadastro', 'Cadastro'],
  ['/padrao', 'Padrao'],
  ['/admin', 'AdminRegras'],
];

export const casaRota = (inicio, caminho) => (inicio === '/' ? caminho === '/' : caminho.startsWith(inicio));

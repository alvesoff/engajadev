// Começo do endereço das telas que ficam em arquivo próprio (src/paginas). Usado pelo App (para baixar a tela atual
// logo) e pelo build (para pedir o arquivo dela no index.html, junto com o JS de entrada).
export const DA_ROTA = [
  ['/', 'Inicio'],
  ['/feed', 'Feed'],
  ['/p/', 'PostPagina'],
  ['/postar', 'Postar'],
  ['/u/', 'Perfil'],
  ['/placar', 'Rankings'],
  ['/notificacoes', 'Notificacoes'],
  ['/premios', 'Premios'],
  ['/carteira', 'Carteira'],
  ['/cadastro', 'Cadastro'],
  ['/padrao', 'Padrao'],
  ['/admin/premios', 'AdminPremios'],
  ['/admin/denuncias', 'AdminDenuncias'],
  ['/admin/regras', 'AdminRegras'],
  ['/admin', 'AdminResgates'],
  ['/conta', 'Conta'],
  ['/confirmar-email', 'ConfirmarEmail'],
  ['/termos', 'Legal'],
  ['/privacidade', 'Legal'],
  ['/esqueci-senha', 'RecuperarSenha'],
  ['/redefinir-senha', 'RecuperarSenha'],
  ['/como-pontuar', 'ComoPontuar'],
];

// O endereço é desta tela? A raiz é só ela mesma; os outros valem como começo.
export const abreEm = (inicio, pathname) => (inicio === '/' ? pathname === '/' : pathname.startsWith(inicio));

// Telas fora da moldura (cabeçalho e menu das telas logadas): o arquivo da moldura só é pedido nas outras.
export const SEM_MOLDURA = ['/', '/cadastro', '/confirmar-email', '/termos', '/privacidade', '/esqueci-senha', '/redefinir-senha'];

// Endereços das telas que pedem conta, como estão nas rotas do App. Sem sessão, um destes leva ao login; o que não é de
// nenhuma tela mostra a página não encontrada.
export const COM_CONTA = ['/feed', '/feed/p/:id', '/p/:id', '/postar', '/u/:usuario', '/u/:usuario/seguidores', '/u/:usuario/seguindo', '/placar', '/rankings', '/notificacoes', '/premios', '/carteira', '/conta', '/como-pontuar', '/padrao', '/admin', '/admin/resgates', '/admin/denuncias', '/admin/premios', '/admin/regras'];

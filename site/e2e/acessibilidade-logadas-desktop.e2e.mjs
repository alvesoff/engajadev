// Acessibilidade de todas as rotas logadas, Minha conta, Excluir conta e Admin, em desktop (1280 px). Uso: npm run e2e
import { DESKTOP } from './acessibilidade.mjs';
import { testarLogadas } from './acessibilidade-logadas.mjs';

testarLogadas(DESKTOP);

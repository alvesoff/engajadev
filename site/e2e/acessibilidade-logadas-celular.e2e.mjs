// Acessibilidade de todas as rotas logadas, Minha conta, Excluir conta e Admin, em celular (390 px). Uso: npm run e2e
import { CELULAR } from './acessibilidade.mjs';
import { testarLogadas } from './acessibilidade-logadas.mjs';

testarLogadas(CELULAR);

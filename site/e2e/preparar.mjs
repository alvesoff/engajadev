// Prepara o que os testes no navegador usam igual. Uso (é a bateria quem chama): node e2e/preparar.mjs <pasta>
import { preparar } from './ambiente.mjs';

await preparar(process.argv[2]);

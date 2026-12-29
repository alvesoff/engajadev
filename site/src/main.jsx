import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ProvedorEstado } from './estado.jsx';
import App from './App.jsx';
import Abertura from './Abertura.jsx';
import './estilos/index.css';
import { API } from './fonte.js';

const raiz = createRoot(document.getElementById('raiz'));

function mostrar() {
  // key: roteador novo, que lê o endereço de agora (fonte-api.js pode ter trocado, por exemplo para /entrar)
  raiz.render(
    <StrictMode>
      <BrowserRouter key="app">
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </BrowserRouter>
    </StrictMode>,
  );
}

// Modo api: a sessão e os dados vêm do backend antes da primeira tela (fonte-api.js entra só neste modo). Enquanto isso,
// a casca da tela pedida: com o servidor dormindo a espera chega a ~50 s, e a página não pode ficar vazia.
if (API) {
  raiz.render(
    <StrictMode>
      <BrowserRouter key="abertura">
        <Abertura />
      </BrowserRouter>
    </StrictMode>,
  );
  import('./fonte-api.js').then((m) => m.default()).then(mostrar, mostrar);
} else mostrar();

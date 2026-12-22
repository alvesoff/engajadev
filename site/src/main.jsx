import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ProvedorEstado } from './estado.jsx';
import App from './App.jsx';
import './estilos/index.css';
import { API } from './fonte.js';

function mostrar() {
  createRoot(document.getElementById('raiz')).render(
    <StrictMode>
      <BrowserRouter>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </BrowserRouter>
    </StrictMode>,
  );
}

// Modo api: a sessão e os dados vêm do backend antes da primeira tela (fonte-api.js entra só neste modo).
if (API) import('./fonte-api.js').then((m) => m.default()).then(mostrar, mostrar);
else mostrar();

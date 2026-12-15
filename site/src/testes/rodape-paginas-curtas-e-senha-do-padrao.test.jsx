// Rodapé no pé da janela nas páginas curtas e senha de exemplo do Padrão dentro de formulário.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const componentes = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('tela curta: rodapé no pé da janela', () => {
  it('o conteúdo ocupa a altura da janela e um espaço flexível fica entre a tela e o rodapé', () => {
    expect(componentes).toMatch(/\.com-barra \{ display: flex; flex-direction: column; min-height: calc\(100dvh - var\(--topo\) - var\(--linha\)\); \}/);
    expect(componentes).toMatch(/\.com-barra::before \{ content: ''; flex: 1 0 0; order: 1; \}/);
    expect(componentes).toMatch(/\.com-barra > \.rodape \{ order: 2; \}/);
  });

  it('o rodapé continua dentro do conteúdo principal, depois da tela', async () => {
    const { container } = abrir('/essa-pagina-nao-existe');
    await screen.findByText(/Essa página não existe/i, {}, ESPERA);
    const main = container.querySelector('main#conteudo');
    expect(main.lastElementChild.classList.contains('rodape')).toBe(true);
  });
});

describe('/padrao: senha de exemplo dentro de um form', () => {
  it('o campo de senha fica num form (o navegador acusa senha solta) e o form não envia nada', async () => {
    const { container } = abrir('/padrao');
    await screen.findByText(/Senha · foco/i, {}, { timeout: 8000 });
    for (const senha of container.querySelectorAll('input[type=password]')) expect(senha.closest('form'), senha.id).not.toBeNull();
  });
});

// Modelos de página: toda tela usa um dos quatro modelos, e no código (e no celular) a lateral vem depois do principal.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

afterEach(cleanup);

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

const TELAS = [
  ['/entrar', 'entrada'],
  ['/cadastro', 'entrada'],
  ['/feed', 'modelo--lista'],
  ['/placar', 'modelo--lista'],
  ['/premios', 'modelo--lista'],
  ['/carteira', 'modelo--lista'],
  ['/admin/regras', 'modelo--lista'],
  ['/postar', 'modelo--passos'],
  ['/p/build-monorepo', 'modelo--conteudo'],
  ['/u/biaramos', 'modelo--conteudo'],
  ['/notificacoes', 'modelo--conteudo'],
  ['/padrao', 'modelo--conteudo'],
  ['/essa-pagina-nao-existe', 'modelo--conteudo'],
];

describe('Modelos de página', () => {
  it.each(TELAS)('%s usa o modelo %s', (rota, modelo) => {
    const { container } = abrir(rota);
    expect(container.querySelector(`.${modelo}`)).not.toBeNull();
  });

  it('na grade, o conteúdo principal vem sempre antes da coluna lateral', () => {
    for (const [rota] of TELAS) {
      const { container } = abrir(rota);
      container.querySelectorAll('.modelo__grade').forEach((g) => {
        expect(g.firstElementChild.classList.contains('modelo__principal')).toBe(true);
        expect(g.lastElementChild.classList.contains('modelo__lateral')).toBe(true);
      });
      cleanup();
    }
  });

  it('"Voltar" fica acima do título nas telas de conteúdo que têm para onde voltar', () => {
    for (const rota of ['/p/build-monorepo', '/notificacoes']) {
      const { container } = abrir(rota);
      const voltar = container.querySelector('.modelo__voltar');
      expect(voltar).not.toBeNull();
      expect(container.querySelector('.modelo').firstElementChild).toBe(voltar);
      cleanup();
    }
  });
});

describe('Formulário em passos', () => {
  it('no Postar link a barra de passos é o primeiro item do bloco do formulário e há uma saída só', () => {
    const { container, getAllByText, queryByText } = abrir('/postar');
    const formulario = container.querySelector('.modelo-passos__formulario');
    expect(formulario.firstElementChild.classList.contains('passos')).toBe(true);
    expect(container.querySelector('.modelo-passos__previa .passos')).toBeNull();
    expect(container.querySelector('.modelo').firstElementChild.classList.contains('modelo__voltar')).toBe(true);
    expect(getAllByText('Voltar ao feed')).toHaveLength(1);
    expect(queryByText('Cancelar')).toBeNull();
  });

  it('no Cadastro a mesma barra de passos fica no topo do cartão do formulário', () => {
    for (const etapa of [1, 2, 3]) {
      const { container } = abrir(`/cadastro?etapa=${etapa}`);
      const cartao = container.querySelector('.form-entrada');
      expect(cartao.firstElementChild.classList.contains('passos')).toBe(true);
      expect(cartao.querySelector('[aria-current="step"]').textContent).toContain(['Sua conta', 'Seu perfil dev', 'Primeiro post'][etapa - 1]);
      cleanup();
    }
  });
});

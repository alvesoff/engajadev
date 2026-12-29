// A peça comum do vazio (item 0 da passada de layout): sem conteúdo = cartão estreito; com conteúdo = ingresso, ação primeiro.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LinhasAcao, Vazio } from '../componentes/ui-telas.jsx';

afterEach(cleanup);
const montar = (el) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('Vazio', () => {
  it('sem conteúdo ao lado: cartão estreito, com título, texto e ação', () => {
    const { container } = montar(<Vazio icone="busca" titulo="Nada encontrado" texto="Tente outra busca." acao={<button>Limpar filtros</button>} />);
    expect(container.querySelector('.estado--vazio')).toBeTruthy();
    expect(container.querySelector('.estado__lado')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Nada encontrado' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeTruthy();
  });

  it('com conteúdo: a ação vem antes do conteúdo, também na ordem de leitura', () => {
    const { container } = montar(
      <Vazio nivel={1} titulo="Seu extrato está vazio" texto="Curta e comente." acao={<a href="/feed">Ir para o feed</a>}>
        <LinhasAcao rotulo="Ainda não aconteceu" itens={[{ nome: 'Curtir um post', icone: 'coracao', acao: 'curtir', pts: 1 }, { nome: 'Prêmio enviado', icone: 'premio', legenda: 'por e-mail' }]} />
      </Vazio>,
    );
    expect(container.querySelector('.estado--vazio')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    const lista = screen.getByRole('list', { name: 'Ainda não aconteceu' });
    expect(container.querySelector('.estado__lado').contains(lista)).toBe(true);
    expect(screen.getByRole('link', { name: 'Ir para o feed' }).compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const [curtir, premio] = within(lista).getAllByRole('listitem');
    expect(curtir.textContent).toContain('+1');
    expect(premio.textContent).not.toMatch(/\+/);
    expect(premio.textContent).toContain('por e-mail');
  });
});

describe('Vazio dentro do cartão do Cadastro', () => {
  it('a prévia vazia da etapa 3 mantém o cartão aprovado: em coluna, na largura toda e com o respiro de antes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(css).toMatch(/\.form-entrada \.estado--vazio \{ flex-direction: column; gap: var\(--e-3\); max-width: none; padding-block: var\(--e-10\); \}/);
  });
});

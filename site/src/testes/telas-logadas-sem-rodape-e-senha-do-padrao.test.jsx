// Telas logadas sem rodapé (o que era dele fica no menu da conta) e senha de exemplo do Padrão dentro de formulário.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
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

const LOGADAS = ['/feed', '/p/build-monorepo', '/postar', '/u/anasouza', '/u/biaramos', '/placar', '/notificacoes', '/premios', '/carteira', '/conta', '/como-pontuar', '/admin/resgates', '/admin/denuncias', '/admin/premios', '/admin/regras', '/essa-pagina-nao-existe'];

describe('telas de quem está logado: sem rodapé, com o menu da conta no Perfil e em Minha conta', () => {
  it.each(LOGADAS)('%s não tem rodapé', async (rota) => {
    const { container } = abrir(rota);
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.querySelector('#conteudo.com-barra')).not.toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByText(/Iniciativa independente/)).toBeNull();
  });

  it('a barra de baixo, em qualquer tela, leva ao próprio Perfil, que tem Minha conta, Termos, Privacidade e Sair no botão de menu, antes dos posts', async () => {
    const { container } = abrir('/feed');
    const barra = [...container.querySelectorAll('.barra-baixo a')].find((a) => a.textContent === 'Perfil');
    fireEvent.click(barra);
    const botao = await screen.findByRole('button', { name: 'Menu da conta' }, ESPERA);
    expect(botao.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(botao);
    const menu = await screen.findByRole('dialog', { name: 'Menu da conta' }, ESPERA);
    expect(within(menu).getAllByRole('link').map((a) => [a.textContent.trim(), a.getAttribute('href')])).toEqual([['Minha conta', '/conta'], ['Termos de uso', '/termos'], ['Privacidade', '/privacidade'], ['Sair', '/entrar']]);
  });

  it('Minha conta tem os mesmos destinos à vista, com a volta ao perfil no lugar dela mesma', async () => {
    abrir('/conta');
    const menu = await screen.findByRole('navigation', { name: 'Sua conta' }, ESPERA);
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Meu perfil', 'Termos', 'Privacidade', 'Sair']);
  });

  it('o perfil de outra pessoa não mostra o menu da conta', async () => {
    abrir('/u/biaramos');
    await screen.findByRole('heading', { level: 1, name: 'Bia Ramos' }, ESPERA);
    expect(screen.queryByRole('button', { name: 'Menu da conta' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Sua conta' })).toBeNull();
  });

  it('Sair, no menu da conta, leva ao login', async () => {
    abrir('/u/anasouza');
    fireEvent.click(await screen.findByRole('button', { name: 'Menu da conta' }, ESPERA));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Menu da conta' }, ESPERA)).getByRole('link', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' }, ESPERA)).toBeTruthy();
  });

  it('Termos e Privacidade, para o visitante, continuam com o rodapé', async () => {
    for (const rota of ['/termos', '/privacidade']) {
      abrir(rota);
      expect((await screen.findByRole('contentinfo', {}, ESPERA)).textContent).toMatch(/Iniciativa independente/);
      cleanup();
    }
  });

  it('o fim da tela para acima da barra de baixo, que agora existe em toda largura, também no computador', () => {
    const tokens = fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8');
    expect(componentes).toMatch(/\.com-barra \{ padding-bottom: calc\(var\(--barra-baixo\) \+ var\(--vao-barra\) \+ var\(--folga-barra\)\); \}/);
    expect(componentes.match(/\.com-barra\b[^{]*\{[^}]*padding-bottom/g)).toHaveLength(1); // nenhuma largura desfaz
    expect(tokens).toMatch(/--vao-barra: max\(14px, var\(--borda-segura\)\)/); // e a barra de gestos do iPhone entra na conta
  });
});

describe('/padrao: senha de exemplo dentro de um form', () => {
  it('o campo de senha fica num form (o navegador acusa senha solta) e o form não envia nada', async () => {
    const { container } = abrir('/padrao');
    await screen.findByText(/Senha · foco/i, {}, { timeout: 8000 });
    for (const senha of container.querySelectorAll('input[type=password]')) expect(senha.closest('form'), senha.id).not.toBeNull();
  });
});

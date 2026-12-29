// O coração do cabeçalho abre o histórico: painel no computador (botão) e tela própria no celular (link). O jsdom não aplica o CSS
// que esconde um dos dois, então aqui os dois existem; a escolha por largura é conferida no navegador (scripts/ e e2e/).
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
const coracao = () => within(screen.getByRole('banner')).getByRole('button', { name: /^Histórico/, hidden: true });
const painel = () => screen.queryByRole('dialog', { name: 'Histórico' });

afterEach(cleanup);

describe('Histórico aberto pelo coração', () => {
  it('o nome diz quantas novidades há; abrir mostra seguidores e posts e apaga a bolinha', async () => {
    abrir('/feed');
    const botao = await screen.findByRole('button', { name: /^Histórico: \d+ novidades?$/ }, ESPERA);
    expect(document.querySelector('.coracao__ponto')).toBeTruthy();
    fireEvent.click(botao);
    await waitFor(() => expect(painel()).toBeTruthy(), ESPERA);
    expect(await within(painel()).findByRole('heading', { name: 'Começaram a seguir você' }, ESPERA)).toBeTruthy();
    expect(within(painel()).getByRole('heading', { name: 'Nos seus posts' })).toBeTruthy();
    await waitFor(() => expect(coracao().getAttribute('aria-label')).toBe('Histórico'), ESPERA);
    expect(document.querySelector('.coracao__ponto')).toBeNull();
  });

  it.each([
    ['Esc', () => fireEvent.keyDown(document.activeElement, { key: 'Escape' })],
    ['clique fora', () => fireEvent.click(document.querySelector('.veu--historico'))],
    ['o coração de novo', () => fireEvent.click(coracao())],
  ])('fecha com %s', async (_, fechar) => {
    abrir('/feed');
    await screen.findAllByRole('link', { name: /^Abrir em outra aba/ }, ESPERA);
    fireEvent.click(coracao());
    await waitFor(() => expect(painel()).toBeTruthy(), ESPERA);
    expect(coracao().getAttribute('aria-expanded')).toBe('true');
    fechar();
    await waitFor(() => expect(painel()).toBeNull(), ESPERA);
    expect(coracao().getAttribute('aria-expanded')).toBe('false');
  });

  it('ao fechar, o foco volta ao coração também no Safari, em que o botão clicado não recebe o foco', async () => {
    abrir('/feed');
    await screen.findAllByRole('link', { name: /^Abrir em outra aba/ }, ESPERA);
    fireEvent.mouseDown(coracao().querySelector('svg'));
    document.activeElement.blur();
    fireEvent.click(coracao());
    await waitFor(() => expect(painel()?.contains(document.activeElement)).toBe(true), ESPERA);
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    await waitFor(() => expect(painel()).toBeNull(), ESPERA);
    expect(document.activeElement).toBe(coracao());
  });

  it('seguir de volta no próprio histórico', async () => {
    abrir('/notificacoes');
    const botao = (await screen.findAllByRole('button', { name: /^Seguir / }, ESPERA)).find((b) => b.getAttribute('aria-pressed') === 'false');
    fireEvent.click(botao);
    await waitFor(() => expect(botao.getAttribute('aria-pressed')).toBe('true'), ESPERA);
  });

  it('clique duplo em seguir conta uma vez só', async () => {
    abrir('/notificacoes');
    const [botao] = await screen.findAllByRole('button', { name: /^Seguir / }, ESPERA);
    const depois = botao.getAttribute('aria-pressed') === 'true' ? 'false' : 'true';
    fireEvent.click(botao, { detail: 1 });
    await waitFor(() => expect(botao.getAttribute('aria-pressed')).toBe(depois), ESPERA);
    fireEvent.click(botao, { detail: 2 });
    await new Promise((ok) => setTimeout(ok, 50));
    expect(botao.getAttribute('aria-pressed')).toBe(depois);
  });

  it('quem só tem a foto do avatar aparece em círculo dentro do quadro; a foto grande enche o quadro', async () => {
    abrir('/notificacoes');
    const foto = async (nome) => (await screen.findByRole('link', { name: new RegExp(`^${nome}`) }, ESPERA)).querySelector('.historico__foto').className;
    expect(await foto('Caio Mendes')).toContain('historico__foto--pequena');
    expect(await foto('Rafa Nunes')).not.toContain('--pequena');
    expect(await foto('Juliana Prado')).not.toContain('--pequena'); // sem foto: o ícone
  });

  it('na tela do celular, tocar no coração volta ao Feed', async () => {
    abrir('/notificacoes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Histórico' }, ESPERA)).toBeTruthy();
    const link = document.querySelector('.coracao__link');
    expect(link.getAttribute('aria-current')).toBe('page');
    fireEvent.click(link);
    expect((await screen.findAllByRole('link', { name: /^Abrir em outra aba/ }, ESPERA)).length).toBeGreaterThan(0);
  });

  it('carregando, vazio e erro têm texto próprio; tentar de novo traz o histórico', async () => {
    abrir('/notificacoes?estado=carregando');
    expect(await screen.findByText('Carregando o histórico', {}, ESPERA)).toBeTruthy();
    cleanup();
    abrir('/notificacoes?estado=vazio');
    expect(await screen.findByText('Nada por aqui ainda', {}, ESPERA)).toBeTruthy();
    cleanup();
    abrir('/notificacoes?estado=erro');
    expect(await screen.findByText('Não deu para carregar o histórico', {}, ESPERA)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { name: 'Nos seus posts' }, ESPERA)).toBeTruthy();
  });
});

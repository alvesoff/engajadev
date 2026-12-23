// O destaque aberto em /feed/destaque/:destaque e a contagem do histórico: a parte que não depende do desenho da tela.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { Link, MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { useDestaqueAberto } from '../destaque-aberto.js';
import { useNaoLidas } from '../componentes/Notificacoes.jsx';
import { post } from '../dados.js';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const POST = 'build-monorepo';
let endereco;
let navegar;

// O que o desenho novo vai ter na tela: um link para cada destaque e um botão que leva ao histórico.
function Fileira() {
  const { linkPara } = useDestaqueAberto(true);
  const { naoLidas, rotulo } = useNaoLidas('Curtidas e novidades');
  const l = useLocation();
  endereco = l.pathname + l.search;
  navegar = useNavigate();
  return (
    <>
      <Link {...linkPara(post(POST))}>Abrir o destaque</Link>
      <Link to="/notificacoes" aria-label={rotulo} data-novas={naoLidas} />
    </>
  );
}
const abrir = (...rotas) =>
  render(
    <MemoryRouter initialEntries={rotas}>
      <ProvedorEstado>
        <App />
        <Fileira />
      </ProvedorEstado>
    </MemoryRouter>,
  );
const feedPronto = () => screen.findByRole('heading', { level: 1, name: 'Para engajar hoje' }, ESPERA);
const camada = () => screen.findByRole('dialog', { name: /como cortei 40%/i }, ESPERA);
const voltar = () => act(async () => navegar(-1));
const esc = () => fireEvent.keyDown(document, { key: 'Escape' });
const fechou = () => expect(screen.queryByRole('dialog')).toBeNull();
async function abrirPeloLink() {
  const link = screen.getByRole('link', { name: 'Abrir o destaque' });
  link.focus();
  fireEvent.click(link);
  return { link, aberto: await camada() };
}

afterEach(cleanup);

describe('Destaque aberto', () => {
  it('abre com o foco no Fechar, e o Tab não sai da camada', async () => {
    abrir('/feed');
    await feedPronto();
    const { aberto } = await abrirPeloLink();
    expect(endereco).toBe(`/feed/destaque/${POST}`);
    expect(document.title).toMatch(/como cortei 40%/i);
    const fecharBotao = within(aberto).getByRole('button', { name: 'Fechar' });
    expect(document.activeElement).toBe(fecharBotao);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(aberto.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(fecharBotao);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(fecharBotao);
  });

  it('Esc fecha, devolve o foco a quem abriu e não deixa o destaque no histórico', async () => {
    abrir('/placar', '/feed');
    await feedPronto();
    const { link } = await abrirPeloLink();
    await act(async () => esc());
    expect(endereco).toBe('/feed');
    fechou();
    expect(document.activeElement).toBe(link);
    await voltar();
    expect(endereco).toBe('/placar');
  });

  it('dois Esc seguidos fecham só o destaque, e ele abre e fecha de novo', async () => {
    abrir('/placar', '/feed');
    await feedPronto();
    for (let i = 0; i < 2; i++) {
      await abrirPeloLink();
      await act(async () => {
        esc();
        esc();
      });
      expect(endereco).toBe('/feed');
      fechou();
    }
  });

  it('o voltar do navegador fecha', async () => {
    abrir('/feed');
    await feedPronto();
    const { link } = await abrirPeloLink();
    await voltar();
    expect(endereco).toBe('/feed');
    fechou();
    expect(document.activeElement).toBe(link);
  });

  it('aberto pelo endereço, fechar põe o Feed no lugar e guarda o que vinha depois do "?"', async () => {
    abrir('/placar', `/feed/destaque/${POST}?destaque=nenhum`);
    fireEvent.click(within(await camada()).getByRole('button', { name: 'Fechar' }));
    await act(async () => {});
    expect(endereco).toBe('/feed?destaque=nenhum');
    await voltar();
    expect(endereco).toBe('/placar');
  });

  it('endereço de um post que não existe mostra o Feed, sem camada vazia', async () => {
    abrir('/feed/destaque/nao-existe');
    await feedPronto();
    await screen.findAllByText(/como cortei 40%/i, {}, ESPERA);
    fechou();
  });
});

describe('Botão do histórico', () => {
  it('diz quantas novidades há, igual ao sino, e zera quando tudo é lido', async () => {
    abrir('/feed');
    await feedPronto();
    const historico = screen.getByRole('link', { name: /^Curtidas e novidades: \d+ novas$/ });
    expect(screen.getByRole('button', { name: `Notificações: ${historico.dataset.novas} novas` })).toBeTruthy();
    fireEvent.click(historico);
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }, ESPERA));
    expect(screen.getByRole('link', { name: 'Curtidas e novidades' }).dataset.novas).toBe('0');
  });
});

// Perfil, Notificações e página não encontrada: o que cada tela mostra quando não há o que listar, e as saídas de cada uma.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { EU } from '../dados.js';
import App from '../App.jsx';

const ESPERA = { timeout: 4000 };
const abrir = (rota) => render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>);
const cheios = () => [...document.querySelectorAll('main .btn--primario')].map((b) => b.textContent);
afterEach(cleanup);

describe('Perfil sem posts', () => {
  it('no próprio: diz de onde pode vir o link, com um botão cheio só', async () => {
    abrir('/u/anasouza?estado=vazio');
    await screen.findByText('Você ainda não postou', {}, ESPERA);
    expect(within(screen.getByRole('list', { name: /redes que o engajadev reconhece/i })).getByText('Dev.to')).toBeTruthy();
    expect(cheios()).toEqual(['Postar link']);
  });

  it('no de outra pessoa: só a frase, sem convite para postar', async () => {
    abrir('/u/biaramos?estado=vazio');
    await screen.findByText('Bia ainda não postou', {}, ESPERA);
    expect(document.querySelector('.estado--ingresso')).toBeNull();
    expect(cheios()).not.toContain('Postar link');
  });

  it('com posts no próprio perfil, "Postar link" continua sendo o único botão cheio', async () => {
    abrir('/u/anasouza');
    await screen.findByText('Os 2 mais recentes', {}, ESPERA);
    expect(cheios()).toEqual(['Postar link']);
  });

  it('enquanto carrega e no erro, nenhuma posição da semana aparece', async () => {
    abrir('/u/anasouza?estado=carregando');
    const semana = await screen.findByRole('region', { name: 'Posição na semana' }, ESPERA);
    expect(semana.textContent).not.toMatch(/\d+º|para entrar/);
    cleanup();
    abrir('/u/anasouza?estado=erro');
    await screen.findByText('Não deu para carregar o perfil', {}, ESPERA);
    expect(screen.queryByRole('region', { name: 'Posição na semana' })).toBeNull();
  });
});

describe('Notificações vazia', () => {
  it('leva a postar e a três telas, com a posição e o saldo de verdade', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText('Nenhuma notificação por aqui', {}, ESPERA);
    expect(cheios()).toEqual(['Postar link']);
    const lista = screen.getByRole('navigation', { name: 'Enquanto isso, acompanhe' });
    expect(within(lista).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/carteira', '/placar', '/premios']);
    expect(lista.textContent).toContain(`${EU.lugar}º entre os engajadores`);
    expect(lista.textContent).toContain(`Você tem ${EU.saldo} pts`);
    expect(screen.queryByText(/tudo lido/i)).toBeNull();
  });
});

describe('Não encontrados', () => {
  it('página: título na faixa, o endereço aberto, uma saída cheia e uma leve', async () => {
    abrir('/plcar');
    const faixa = (await screen.findByRole('heading', { level: 1, name: 'Essa página não existe' }, ESPERA)).closest('.cabecalho-pagina');
    expect(faixa.textContent).toContain('/plcar');
    expect(within(faixa).getByRole('link', { name: 'Ir para o feed' }).className).toMatch(/btn--primario/);
    expect(within(faixa).getByRole('link', { name: 'Ver placar' }).className).toMatch(/btn--secundario/);
    const lista = screen.getByRole('navigation', { name: 'Talvez você procurasse' });
    expect(within(lista).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/postar', `/u/${EU.usuario}`, '/premios', '/carteira']); // sem repetir os dois botões
  });

  it('perfil: título da página é h1 e a saída principal é o placar', async () => {
    abrir('/u/ninguem-aqui');
    expect(await screen.findByRole('heading', { level: 1, name: 'Perfil não encontrado' }, ESPERA)).toBeTruthy();
    expect(cheios()).toEqual(['Ver placar']);
  });
});

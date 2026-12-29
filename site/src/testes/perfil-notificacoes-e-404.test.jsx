// Perfil, Histórico e página não encontrada: o que cada tela mostra quando não há o que listar, e as saídas de cada uma.
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { EU } from '../dados.js';
import App from '../App.jsx';
import { IconeOrigem } from '../componentes/Capa.jsx';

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

  it('as redes aparecem com o ícone do Feed e o nome, sem sigla', async () => {
    abrir('/u/anasouza?estado=vazio');
    const redes = within(await screen.findByRole('list', { name: /redes que o engajadev reconhece/i }, ESPERA)).getAllByRole('listitem');
    const nomes = { LinkedIn: 'linkedin', Instagram: 'instagram', 'Dev.to': 'devto', X: 'x', YouTube: 'youtube', GitHub: 'github', TabNews: 'tabnews' };
    expect(redes.map((r) => r.textContent)).toEqual(Object.keys(nomes));
    for (const r of redes) expect(r.querySelector('svg').outerHTML).toBe(render(<IconeOrigem nome={nomes[r.textContent]} />).container.innerHTML);
  });

  it('Postar link e Ir para o feed têm o canto do botão do Placar', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/pessoas-preto.css'), 'utf8');
    expect(css).toMatch(/\.estado \.btn--primario:not\(\.btn--seguir\) \{ border-radius: var\(--r-acao\); \}/);
  });

  it('no de outra pessoa: só a frase, sem convite para postar', async () => {
    abrir('/u/biaramos?estado=vazio');
    await screen.findByText('Bia ainda não postou', {}, ESPERA);
    expect(document.querySelector('.estado--ingresso')).toBeNull();
    expect(cheios()).not.toContain('Postar link');
  });

  it('com posts no próprio perfil, o único botão cheio é "Editar perfil"', async () => {
    abrir('/u/anasouza');
    await waitFor(() => expect(document.querySelectorAll('.posts-perfil > li').length).toBeGreaterThan(0), ESPERA);
    expect(cheios()).toEqual(['Editar perfil']);
  });

  it('enquanto carrega e no erro, nenhuma posição da semana aparece', async () => {
    abrir('/u/anasouza?estado=carregando');
    const topo = (await screen.findByRole('heading', { level: 1, name: EU.nome }, ESPERA)).closest('.perfil-topo');
    expect(topo.textContent).not.toMatch(/\d+º|ponto/);
    cleanup();
    abrir('/u/anasouza?estado=erro');
    await screen.findByText('Não deu para carregar o perfil', {}, ESPERA);
    expect(document.querySelector('.perfil-topo').textContent).not.toMatch(/\d+º|ponto/);
    cleanup();
    abrir('/u/anasouza'); // com o perfil carregado, ela aparece
    expect((await screen.findByRole('link', { name: /pontos/ }, ESPERA)).textContent).toContain(`${EU.lugar}º em Engajador`);
  });
});

describe('Histórico vazio', () => {
  it('diz o que vai aparecer ali e leva a postar', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText('Nada por aqui ainda', {}, ESPERA);
    expect(screen.getByText('Quem começar a seguir você, curtir ou comentar seus posts aparece aqui.')).toBeTruthy();
    expect(cheios()).toEqual(['Postar link']);
    expect(screen.queryByRole('heading', { name: /Começaram a seguir você|Nos seus posts|Avisos/ })).toBeNull();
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

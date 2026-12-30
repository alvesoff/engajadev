// Perfil, Histórico e página não encontrada: o que cada tela mostra quando não há o que listar, e as saídas de cada uma.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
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
    expect(screen.queryByRole('list', { name: /redes que o engajadev reconhece/i })).toBeNull();
    expect(cheios()).not.toContain('Postar link');
  });

  it('com posts no próprio perfil, nenhum botão cheio: "Editar perfil" é azul', async () => {
    abrir('/u/anasouza');
    await waitFor(() => expect(document.querySelectorAll('.posts-perfil:not([aria-hidden]) > li').length).toBeGreaterThan(0), ESPERA);
    expect(cheios()).toEqual([]);
    expect(screen.getByRole('link', { name: 'Editar perfil' }).getAttribute('href')).toBe('/conta');
  });

  it('o post mais recente é o cartão do Feed, e os outros são linhas', async () => {
    abrir('/u/biaramos');
    await waitFor(() => expect(document.querySelectorAll('.posts-perfil:not([aria-hidden]) > li').length).toBeGreaterThan(0), ESPERA);
    const painel = document.querySelector('#perfil-painel');
    const cartoes = painel.querySelectorAll('article.post');
    expect(cartoes.length).toBe(1);
    const noPerfil = cartoes[0].getAttribute('aria-label');
    cleanup();
    abrir('/feed');
    await waitFor(() => expect([...document.querySelectorAll('.posts > article.post')].map((c) => c.getAttribute('aria-label'))).toContain(noPerfil), ESPERA);
  });

  it('enquanto carrega e no erro, nenhuma posição da semana aparece', async () => {
    abrir('/u/anasouza?estado=carregando');
    const topo = (await screen.findByRole('heading', { level: 1, name: EU.nome }, ESPERA)).closest('.perfil-preto__lado');
    expect(topo.textContent).not.toMatch(/\d+º|ponto/);
    cleanup();
    abrir('/u/anasouza?estado=erro');
    await screen.findByText('Não deu para carregar o perfil', {}, ESPERA);
    expect(document.querySelector('.perfil-preto__lado').textContent).not.toMatch(/\d+º|ponto/);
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

  it('perfil: a frase de cada atalho quebra dentro do bloco em tela estreita; a hora do aviso continua sem quebrar', async () => {
    abrir('/u/ninguem-aqui');
    const lista = await screen.findByRole('navigation', { name: 'Outras telas' }, ESPERA);
    const frase = within(lista).getByText('Os posts da comunidade para curtir e comentar');
    // as regras de quebra de linha do arquivo, na ordem: vale a de mais classes e, no empate, a última
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/pessoas-preto.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const quebra = (alvo) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*white-space: (\w+)[^{}]*)\}/g)]
        .map(([, seletor, , valor]) => ({ seletor: seletor.trim().replace(':root:has(.em-preto) ', ''), valor }))
        .filter(({ seletor }) => alvo.matches(seletor))
        .sort((a, b) => a.seletor.split('.').length - b.seletor.split('.').length)
        .at(-1)?.valor;
    expect(quebra(frase)).toBe('normal');
    const aviso = document.createElement('a');
    aviso.className = 'notif';
    aviso.innerHTML = '<span class="legenda">há 2 h</span>';
    expect(quebra(aviso.firstChild)).toBe('nowrap');
  });
});

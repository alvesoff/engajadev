// Feed simples: destaques em fileira e um post por cartão, só com o essencial (sem pontos, metas nem limites).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
let endereco;
function Endereco() {
  const l = useLocation();
  endereco = l.pathname + l.search;
  return null;
}
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
        <Endereco />
      </ProvedorEstado>
    </MemoryRouter>,
  );
const cartao = async (titulo) => (await screen.findByRole('heading', { level: 2, name: titulo }, ESPERA)).closest('article');
const coracao = (c) => within(c).getByRole('button', { name: /^Curtir, / });
const esperar = (ms) => act(async () => new Promise((r) => setTimeout(r, ms)));
const tocar = (el, x = 10) => fireEvent.click(el, { detail: 1, clientX: x, clientY: 10 });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Lista do Feed', () => {
  it('um post por cartão, do mais novo para o mais antigo, com autor, rede, ações e hora; nada de pontos nem metas', async () => {
    const { container } = abrir('/feed');
    const c = await cartao(/como cortei 40%/i);
    expect(screen.getAllByRole('article')).toHaveLength(6);
    expect([...container.querySelectorAll('.cartao-post__quando')].map((e) => e.textContent)).toEqual(['há 2 h', 'há 3 h', 'há 5 h', 'há 8 h', 'ontem', 'há 2 dias']);
    expect(within(c).getByRole('link', { name: /Bia Ramos LinkedIn/ }).getAttribute('href')).toBe('/u/biaramos');
    expect(coracao(c).getAttribute('aria-label')).toBe('Curtir, 48 curtidas');
    expect(within(c).getByRole('link', { name: 'Comentar, 12 comentários' }).getAttribute('href')).toBe('/feed/p/build-monorepo');
    const original = within(c).getByRole('link', { name: 'Abrir no LinkedIn (nova aba)' });
    expect([original.getAttribute('href'), original.target]).toEqual(['https://linkedin.com/posts/biaramos/build-monorepo', '_blank']);
    expect(container.querySelector('main').textContent).not.toMatch(/\bpts?\b|pontos|limite de|engaj(ar|ou)|meta/i);
  });

  it('o título aparece uma vez só no cartão: dentro da capa ou, com imagem, embaixo dela', async () => {
    abrir('/feed');
    const semImagem = await cartao(/como cortei 40%/i);
    expect(within(semImagem).getAllByText(/como cortei 40%/i)).toHaveLength(1);
    expect(semImagem.querySelector('.previa-link .cartao-post__titulo')).toBeTruthy();
    const comImagem = await cartao(/modelo de pipeline/i);
    expect(comImagem.querySelector('.previa-link .cartao-post__titulo')).toBeNull();
    fireEvent.error(comImagem.querySelector('img')); // a imagem não abriu: o título volta para a capa
    expect((await cartao(/modelo de pipeline/i)).querySelector('.previa-link .cartao-post__titulo')).toBeTruthy();
  });

  it('menus só com ícone, com nome para o leitor de tela, e o coração do topo leva às notificações', async () => {
    abrir('/feed');
    await cartao(/como cortei 40%/i);
    for (const menu of screen.getAllByRole('navigation', { name: 'Menu principal' })) {
      expect(within(menu).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Feed', 'Placar', 'Postar', 'Carteira', 'Perfil']);
      expect(menu.textContent).toBe('');
    }
    expect(screen.getByRole('link', { name: 'Curtidas e novidades, 3 novas' }).getAttribute('href')).toBe('/notificacoes');
  });

  it('vazio: um só "Postar link" e nenhum destaque; erro: dá para tentar de novo', async () => {
    abrir('/feed?estado=vazio');
    await screen.findByText('Nenhum post por aqui ainda', {}, ESPERA);
    expect(screen.getAllByRole('link', { name: /postar link/i })).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Posts em destaque' })).toBeNull();
    cleanup();
    abrir('/feed?estado=erro');
    await screen.findByText('Não deu para carregar o feed', {}, ESPERA);
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });
});

describe('Toques na prévia', () => {
  it('um toque abre o post aqui, sem curtir', async () => {
    abrir('/feed');
    const c = await cartao(/como cortei 40%/i);
    tocar(c.querySelector('.previa-link'));
    await esperar(320);
    expect(endereco).toBe('/feed/p/build-monorepo');
    expect(await screen.findByRole('dialog', {}, ESPERA)).toBeTruthy();
    expect(coracao(c).getAttribute('aria-pressed')).toBe('false');
  });

  it('dois toques curtem, não abrem o post e, repetidos, nunca descurtem; o botão descurte', async () => {
    abrir('/feed');
    const c = await cartao(/como cortei 40%/i);
    const previa = c.querySelector('.previa-link');
    for (let i = 0; i < 4; i++) tocar(previa);
    await esperar(320);
    expect(endereco).toBe('/feed');
    expect(coracao(c).getAttribute('aria-pressed')).toBe('true');
    expect(coracao(c).getAttribute('aria-label')).toBe('Curtir, 49 curtidas');
    fireEvent.click(coracao(c));
    expect(coracao(c).getAttribute('aria-label')).toBe('Curtir, 48 curtidas');
  });
});

describe('Três pontos', () => {
  it('"Ver só LinkedIn" filtra pelo endereço e o X volta para todas as redes', async () => {
    abrir('/feed');
    const c = await cartao(/como cortei 40%/i);
    fireEvent.click(within(c).getByRole('button', { name: 'Mais opções do post de Bia Ramos' }));
    fireEvent.click(within(c).getByRole('button', { name: 'Ver só LinkedIn' }));
    expect(endereco).toBe('/feed?rede=linkedin');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Só LinkedIn')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas as redes' }));
    expect(endereco).toBe('/feed');
    expect(screen.getAllByRole('article')).toHaveLength(6);
  });

  it('rede sem nenhum post diz isso e tem saída', async () => {
    abrir('/feed?rede=x');
    expect(await screen.findByText('Nenhum post do X ainda', {}, ESPERA)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Ver todas as redes' })).toHaveLength(2);
  });

  it('Esc fecha o menu e o foco volta aos três pontos', async () => {
    abrir('/feed');
    const c = await cartao(/como cortei 40%/i);
    const pontos = within(c).getByRole('button', { name: /^Mais opções/ });
    fireEvent.click(pontos);
    expect(pontos.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(pontos.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(pontos);
  });
});

describe('Destaques', () => {
  it.each([[5, '/feed'], [1, '/feed?destaques=1'], [0, '/feed?destaques=0']])('fileira com %i', async (quantos, rota) => {
    abrir(rota);
    await cartao(/como cortei 40%/i);
    const fileira = screen.queryByRole('region', { name: 'Posts em destaque' });
    if (!quantos) return expect(fileira).toBeNull();
    const links = within(fileira).getAllByRole('link');
    expect(links).toHaveLength(quantos);
    return expect(links[0].getAttribute('aria-label')).toMatch(/^Bia, post em destaque: Como cortei/);
  });

  it('abre em tela cheia com o foco no Fechar; Esc fecha e volta ao Feed', async () => {
    abrir('/feed');
    fireEvent.click(await screen.findByRole('link', { name: /^Bia, post em destaque/ }, ESPERA));
    expect(endereco).toBe('/feed/destaque/build-monorepo');
    const aberto = await screen.findByRole('dialog', { name: /como cortei 40%/i }, ESPERA);
    expect(document.activeElement).toBe(within(aberto).getByRole('button', { name: 'Fechar' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await vi.waitFor(() => expect(endereco).toBe('/feed'), ESPERA);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dois toques no destaque aberto curtem', async () => {
    abrir('/feed/destaque/build-monorepo');
    const aberto = await screen.findByRole('dialog', {}, ESPERA);
    tocar(aberto.querySelector('.previa-link'));
    tocar(aberto.querySelector('.previa-link'));
    expect(coracao(aberto).getAttribute('aria-label')).toBe('Curtir, 49 curtidas');
  });
});

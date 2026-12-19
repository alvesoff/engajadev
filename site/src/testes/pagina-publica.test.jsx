// Página pública (Início, /): o que quem ainda não tem conta vê, os caminhos para Entrar e Criar conta, os números
// lidos de dados.js e o arranjo do modelo e) PaginaPublica.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { PLATAFORMAS, PREMIOS, REGRAS, PONTOS_PRIMEIRO_POST } from '../dados.js';
import { DA_ROTA, casaRota } from '../rotas-telas.js';

afterEach(cleanup);

function Endereco() {
  return <p data-testid="endereco">{useLocation().pathname}</p>;
}

function abrir(rota = '/') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
        <Routes>
          <Route path="*" element={<Endereco />} />
        </Routes>
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

const texto = (c) => c.textContent.replace(/\s+/g, ' ');

describe('Página pública (/)', () => {
  it('a / abre a página pública, e não leva mais direto para a Login', () => {
    const { container } = abrir('/');
    expect(screen.getByTestId('endereco').textContent).toBe('/');
    expect(container.querySelector('.publica')).not.toBeNull();
    expect(document.title).toBe('Divulgue seus posts de tecnologia · EngajaDev');
  });

  it('um título só (h1) e as seções do topo existem na página', () => {
    const { container } = abrir('/');
    const h1 = container.querySelectorAll('h1');
    expect(h1).toHaveLength(1);
    expect(texto(h1[0])).toMatch(/Postou e ninguém viu\? Aqui quem programa lê, comenta e pontua\./);
    const secoes = within(container.querySelector('.publica__secoes')).getAllByRole('link');
    expect(secoes.map((a) => a.getAttribute('href'))).toEqual(['#como-funciona', '#placar', '#duvidas']);
    for (const a of secoes) expect(container.querySelector(a.getAttribute('href'))).not.toBeNull();
  });

  it('Entrar e Criar conta levam às telas que já existem', () => {
    abrir('/');
    const entrar = screen.getAllByRole('link', { name: /^(Entrar|Já tenho conta)$/ });
    const criar = screen.getAllByRole('link', { name: /^Criar conta$/ });
    expect(entrar.length).toBeGreaterThanOrEqual(3);
    expect(criar.length).toBeGreaterThanOrEqual(4); // topo, menu, abertura, chamada final e rodapé
    for (const a of entrar) expect(a.getAttribute('href')).toBe('/entrar');
    for (const a of criar) expect(a.getAttribute('href')).toBe('/cadastro');
    fireEvent.click(criar[0]);
    expect(screen.getByTestId('endereco').textContent).toBe('/cadastro');
  });

  it('a marca do topo volta ao início, com o nome certo', () => {
    abrir('/');
    const marca = screen.getByRole('link', { name: 'EngajaDev, início' });
    expect(marca.getAttribute('href')).toBe('/');
  });

  it('os números saem de dados.js: pontos, limites, reset, redes e prêmios', () => {
    const { container } = abrir('/');
    const t = texto(container);
    const { pontos, limites, cooldown, reset } = REGRAS;
    expect(t).toContain(`Curtir vale ${pontos.curtir} pt, comentar ${pontos.comentar} pts e postar um link ${pontos.postar} pts`);
    expect(t).toContain(`até ${limites.curtidas} curtidas, ${limites.comentarios} comentários e ${limites.posts} posts por dia, com ${cooldown.comentarioSeg} s`);
    expect(t).toContain(`Toda ${reset.semanalDia} às ${reset.semanalHora} (${reset.fuso})`);
    expect(t).toContain(`O primeiro post rende ${PONTOS_PRIMEIRO_POST} pts`);
    const redes = Object.values(PLATAFORMAS).map((p) => p.nome);
    expect(t).toContain(`${redes.slice(0, -1).join(', ')} e ${redes.at(-1)}`);
    const pts = PREMIOS.map((p) => p.pts);
    expect(t).toContain(`vai de ${Math.min(...pts)} pts a ${Math.max(...pts).toLocaleString('pt-BR')} pts`);
  });

  it('os cards de exemplo do topo são decorativos (fora do leitor de tela e sem nada clicável)', () => {
    const { container } = abrir('/');
    const vitrine = container.querySelector('.vitrine');
    expect(vitrine.getAttribute('aria-hidden')).toBe('true');
    expect(vitrine.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0);
  });

  it('pódio com o nome de quem está nele, em ordem de pontos, sem "Você"', () => {
    const { container } = abrir('/');
    const lugares = [...container.querySelectorAll('.podio-publico .podio__lugar')];
    expect(lugares).toHaveLength(3);
    const porLugar = lugares.map((l) => [Number(l.className.match(/podio__lugar--(\d)/)[1]), Number(l.querySelector('.mono').textContent.replace(/\D/g, ''))]).sort((a, b) => a[0] - b[0]);
    expect(porLugar.map(([, p]) => p)).toEqual([...porLugar.map(([, p]) => p)].sort((a, b) => b - a));
    expect(texto(container.querySelector('.podio-publico'))).not.toMatch(/você/i);
  });

  it('dúvidas em <details>: a primeira aberta, as outras fechadas', () => {
    const { container } = abrir('/');
    const duvidas = [...container.querySelectorAll('#duvidas details')];
    expect(duvidas.length).toBe(5);
    expect(duvidas.map((d) => d.open)).toEqual([true, false, false, false, false]);
  });

  it('menu do celular: seções, Entrar e Criar conta; escolher uma seção fecha o menu', () => {
    const { container } = abrir('/');
    const menu = container.querySelector('.publica__menu');
    menu.setAttribute('open', '');
    const links = within(menu).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Como funciona', 'Placar e prêmios', 'Dúvidas', 'Entrar', 'Criar conta']);
    fireEvent.click(links[0]);
    expect(menu.hasAttribute('open')).toBe(false);
  });

  it('sem matchMedia (ou com movimento reduzido) a página fica parada', () => {
    const { container } = abrir('/');
    expect(container.querySelector('[data-movimento]')).toBeNull();
  });

  it('pular para o conteúdo e rodapé com voltar ao topo', () => {
    const { container } = abrir('/');
    expect(container.querySelector('.pular-link').getAttribute('href')).toBe('#conteudo');
    expect(container.querySelector('main#conteudo')).not.toBeNull();
    expect(screen.getByRole('link', { name: /Voltar ao topo/ }).getAttribute('href')).toBe('#inicio');
  });
});

describe('Arquivo próprio da página pública', () => {
  it('a / pede o arquivo dela só no endereço exato (não em /feed, /cadastro...)', () => {
    const inicio = DA_ROTA.find(([, p]) => p === 'Inicio')[0];
    expect(casaRota(inicio, '/')).toBe(true);
    for (const outra of ['/feed', '/cadastro', '/padrao']) expect(casaRota(inicio, outra)).toBe(false);
    expect(casaRota('/cadastro', '/cadastro')).toBe(true);
    const vite = fs.readFileSync(path.resolve(__dirname, '../../vite.config.js'), 'utf8');
    expect(vite).toContain("k==='/'?p===k:p.indexOf(k)===0");
  });

  it('o CSS da página pública usa os breakpoints do tokens.css (sem @media solta)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/publica.css'), 'utf8');
    for (const m of css.matchAll(/@media\s*([^{]+)\{/g)) expect(m[1].trim()).toMatch(/^\(--[\w-]+\)$/);
  });
});

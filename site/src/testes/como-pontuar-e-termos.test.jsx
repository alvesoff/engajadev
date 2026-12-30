// Como pontuar: cada ação com a sua regra e o teto do dia do lado certo. Termos e Privacidade: o índice sai das seções da própria
// página e leva a elas. Entrar, senha e e-mail têm o pódio alinhado ao formulário; o Cadastro fica fora desse arranjo.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { REGRAS } from '../dados.js';
import { tabelaRegras } from '../contas-do-jogo.js';
import App from '../App.jsx';

afterEach(cleanup);
const ESPERA = { timeout: 3000 };
const abrir = (rota) => render(<MemoryRouter initialEntries={[rota]}><ProvedorEstado><App /></ProvedorEstado></MemoryRouter>).container;

describe('Como pontuar', () => {
  it('mostra toda ação das regras uma vez, com os pontos e a regra, no grupo do teto que vale para ela', async () => {
    abrir('/como-pontuar');
    const engaja = await screen.findByRole('region', { name: 'Quando você engaja' }, ESPERA);
    const rende = screen.getByRole('region', { name: 'Quando seu post rende' });
    const linhas = [...engaja.querySelectorAll('li'), ...rende.querySelectorAll('li')];
    expect(linhas).toHaveLength(tabelaRegras().length);
    for (const r of tabelaRegras()) {
      const linha = within(['curtir', 'comentar'].includes(r.acao) ? engaja : rende).getByText(r.nome).closest('li');
      expect(linha.querySelector('.pontos__pts b').textContent).toBe(`+${r.pts}`);
      expect(linha.querySelector('.pontos__pts small').textContent).toBe(r.pts === 1 ? 'pt' : 'pts');
      expect(linha.textContent).toContain(r.limite.replaceAll(' · ', ', '));
    }
    expect(engaja.textContent).toContain(`Até ${REGRAS.limites.pontosDiariosEngajador}\u00a0pts por dia`);
    expect(rende.textContent).toContain(`Até ${REGRAS.limites.pontosDiariosCriador}\u00a0pts por dia`);
  });

  it('diz a espera entre ações, que o próprio post não pontua e o limite de posts; com o limite em 0, some', async () => {
    abrir('/como-pontuar');
    const engaja = await screen.findByRole('region', { name: 'Quando você engaja' }, ESPERA);
    expect(engaja.textContent).toContain('Espere 10 segundos entre uma curtida ou comentário e o próximo.');
    expect(engaja.textContent).toContain('No seu próprio post, curtir e comentar não pontuam.');
    expect(screen.getByRole('region', { name: 'Quando seu post rende' }).textContent).toContain('Dá para postar até 5 links por dia.');
    cleanup();
    const antes = { ...REGRAS.limites };
    Object.assign(REGRAS.limites, { cooldownSegundos: 0, postsPorDia: 0 });
    try {
      const c = abrir('/como-pontuar');
      await screen.findByRole('region', { name: 'Quando você engaja' }, ESPERA);
      expect(c.textContent).not.toMatch(/Espere|Dá para postar/);
      expect(c.textContent).toContain('No seu próprio post');
    } finally {
      Object.assign(REGRAS.limites, antes);
    }
  });

  it('separa o que zera do que fica', async () => {
    abrir('/como-pontuar');
    const nomes = (regiao) => within(regiao).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(nomes(await screen.findByRole('region', { name: 'O que zera' }, ESPERA))).toEqual(['Limites do dia', 'Placar da semana']);
    expect(nomes(screen.getByRole('region', { name: 'O que fica' }))).toEqual(['Saldo da carteira', 'Placar geral']);
  });
});

describe('Termos e Privacidade: índice', () => {
  it.each(['/termos', '/privacidade'])('%s: um link por seção, na mesma ordem, e cada um acha a sua seção', async (rota) => {
    const c = abrir(rota);
    const links = [...(await screen.findByRole('navigation', { name: 'Seções desta página' }, ESPERA)).querySelectorAll('a')];
    expect(links.map((a) => a.textContent)).toEqual([...c.querySelectorAll('article h2')].map((h) => h.textContent));
    expect(new Set(links.map((a) => a.hash)).size).toBe(links.length);
    for (const a of links) {
      expect(a.hash).toMatch(/^#[a-z0-9-]+$/);
      expect(document.getElementById(a.hash.slice(1)).querySelector('h2').textContent).toBe(a.textContent);
    }
  });
});

describe('Telas de entrada', () => {
  it.each([['/entrar', false], ['/esqueci-senha', true], ['/redefinir-senha', true], ['/confirmar-email', true], ['/cadastro', false]])('%s: pódio alinhado ao formulário: %s', async (rota, podio) => {
    const c = abrir(rota);
    await screen.findByRole('heading', { level: 1 }, ESPERA);
    expect(Boolean(c.querySelector('.entrada--podio .placar-mini'))).toBe(podio);
    expect(Boolean(c.querySelector('.entrada--podio'))).toBe(podio);
  });

  it.each(['/', '/entrar'])('%s: o cartão vem antes da frase e do pódio, que ficam ao lado dele', async (rota) => {
    const c = abrir(rota);
    await screen.findByRole('heading', { level: 1, name: 'Entrar' }, ESPERA);
    const [cartao, frase, podio] = ['main .entrar__cartao', '.frase-entrada', '.placar-mini'].map((s) => c.querySelector(`.entrar__conjunto ${s}`));
    expect(cartao.compareDocumentPosition(frase) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(frase.compareDocumentPosition(podio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

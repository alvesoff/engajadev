// Regras de texto e números: placar em ordem, frase do que falta, pontos formatados, nome e título em até 2 linhas.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { placarDaSemana, frasePlacar, comPts, formatar, plural, umOuVarios, bastamComentarios, RANKING, PONTOS_SEMANA } from '../dados.js';
import App from '../App.jsx';
import { ItemNotificacao } from '../componentes/Notificacoes.jsx';

afterEach(cleanup);

const linha = (nome, pts, eu = false) => ({ p: { nome, eu }, pts });

describe('Placar e frase do que falta', () => {
  it('o placar da semana sai sempre em ordem de pontos, mesmo com você muito à frente', () => {
    const lista = placarDaSemana(1234567);
    const pts = lista.map((l) => l.pts);
    expect(pts).toEqual([...pts].sort((a, b) => b - a));
    expect(lista[0].p.eu).toBe(true);
  });

  it('o placar da página também fica em ordem de pontos', () => {
    for (const tipo of ['engajador', 'criador']) {
      const pts = RANKING.semana[tipo].map((u) => PONTOS_SEMANA[tipo][u]);
      expect(pts).toEqual([...pts].sort((a, b) => b - a));
    }
  });

  it('nunca diz "faltam 0": empate pede 1 pt, quem lidera vê a vantagem', () => {
    const empate = frasePlacar([linha('Maria Eduarda', 500), linha('Você', 500, true), linha('Caio', 330)]);
    expect(empate.texto).toBe('Empate com Maria · 1 pt para passar');
    const lider = frasePlacar([linha('Você', 1234567, true), linha('Maria', 342)]);
    expect(lider.texto).toBe('Você lidera · 1.234.225 pts à frente do 2º lugar');
    const atras = frasePlacar([linha('Bia Ramos', 342), linha('Caio Mendes', 330), linha('Você', 318, true)]);
    expect(atras.texto).toBe('Faltam 13 pts para passar Caio');
    expect(frasePlacar([linha('Você', 500, true), linha('Maria', 500)]).texto).toBe('Empate com Maria no 1º lugar · 1 pt para ficar na frente');
    for (const f of [empate, lider, atras]) expect(f.texto).not.toMatch(/faltam?\s+0\b/i);
  });
});

describe('Números de pontos', () => {
  it('todo número de pontos sai com ponto de milhar e singular certo', () => {
    expect(formatar(1234567)).toBe('1.234.567');
    expect(comPts(1234567)).toBe('1.234.567 pts');
    expect(comPts(1)).toBe('1 pt');
  });
});

describe('Singular e plural', () => {
  it('uma função única trata 0, 1 e vários', () => {
    expect(plural(1, 'comentário', 'comentários')).toBe('1 comentário');
    expect(plural(2, 'comentário', 'comentários')).toBe('2 comentários');
    expect(plural(0, 'curtida', 'curtidas')).toBe('0 curtidas');
    expect(plural(1234, 'post', 'posts')).toBe('1.234 posts');
    expect(umOuVarios(1, 'Falta', 'Faltam')).toBe('Falta');
    expect(umOuVarios(12, 'Falta', 'Faltam')).toBe('Faltam');
    expect(bastamComentarios(1)).toBe('Basta 1 comentário (+3).');
    expect(bastamComentarios(3)).toBe('Basta 1 comentário (+3).');
    expect(bastamComentarios(13)).toBe('Bastam 5 comentários (+3 cada).');
  });

  it('o card Sua posição do Placar nunca diz "Bastam 1 comentários"', () => {
    render(
      <MemoryRouter initialEntries={['/placar']}>
        <ProvedorEstado>
          <App />
        </ProvedorEstado>
      </MemoryRouter>,
    );
    const texto = document.body.textContent;
    expect(texto).not.toMatch(/Bastam 1 /);
    expect(texto).not.toMatch(/(?<![0-9.])1 (comentários|curtidas|posts|pts)(?![a-zà-ú])/);
  });
});

describe('Notificação com título longo', () => {
  it('separa quem fez (até 2 linhas) do que fez com o título do post (até 2 linhas), com o texto inteiro no title', () => {
    const titulo = 'Understanding internationalization-ready accessibility patterns for enterprise-grade TypeScript component libraries today';
    const n = { id: 'x', tipo: 'comentario', quem: 'biaramos', texto: `comentou no seu post “${titulo}”`, quando: 'agora', lida: false, para: '/p/x' };
    const { container } = render(
      <MemoryRouter>
        <ProvedorEstado>
          <ul>
            <ItemNotificacao n={n} onAbrir={() => {}} />
          </ul>
        </ProvedorEstado>
      </MemoryRouter>,
    );
    const post = container.querySelector('.notif__post');
    expect(container.querySelector('.notif__nome').getAttribute('title')).toBe('Bia Ramos');
    expect(post.textContent).toMatch(/^comentou no seu post “/);
    expect(post.textContent).toBe(`comentou no seu post “${titulo}”`);
    expect(post.getAttribute('title')).toBe(titulo);
  });
});

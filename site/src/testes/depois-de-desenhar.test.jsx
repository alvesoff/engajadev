// O foco vai para o vizinho do item que saiu junto com o desenho da lista nova, sem esperar o quadro nem o relógio do navegador
// (no Safari eles podem vir antes do desenho, e o foco se perderia com o item).
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useDepoisDeDesenhar } from '../depois-de-desenhar.js';

afterEach(cleanup);

it('roda com o item já fora da lista, chamada antes ou depois da mudança, e uma vez só', () => {
  let tela;
  const vistos = [];
  const ver = () => vistos.push([...document.querySelectorAll('li')].map((li) => li.textContent).join(''));
  function Lista() {
    const [itens, setItens] = useState(['a', 'b', 'c']);
    const [, setOutro] = useState(0);
    tela = { tirar: (x) => setItens((l) => l.filter((i) => i !== x)), redesenhar: () => setOutro((n) => n + 1), depoisDeDesenhar: useDepoisDeDesenhar() };
    return itens.map((i) => <li key={i}>{i}</li>);
  }
  render(<Lista />, { container: document.body.appendChild(document.createElement('ul')) });
  act(() => {
    tela.depoisDeDesenhar(ver);
    tela.tirar('a');
  });
  expect(vistos).toEqual(['bc']);
  act(() => {
    tela.tirar('b');
    tela.depoisDeDesenhar(ver);
  });
  expect(vistos).toEqual(['bc', 'c']);
  act(() => tela.redesenhar());
  expect(vistos).toEqual(['bc', 'c']);
});

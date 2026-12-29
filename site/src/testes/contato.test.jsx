// E-mail de contato: um campo só (src/contato.js), que vem de VITE_CONTATO_EMAIL e aparece nos Termos e na Privacidade.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { contatoPublico } from '../../endereco-do-site.js';

const SRC = path.resolve(__dirname, '..');

// Uma simulação só, do começo ao fim do arquivo; muda o valor que ela devolve, não o registro dela. Trocar com
// vi.doUnmock + vi.doMock a cada teste falhava ao acaso: os dois só valem na próxima importação, um depois do outro, e o App
// carrega as outras telas sozinho 1,5 s depois de abrir. Com a máquina ocupada, a importação dele repetia o doUnmock depois
// do doMock, e a tela saía com o contato de verdade (vazio).
const contato = vi.hoisted(() => ({ valor: '' }));
vi.mock('../contato.js', () => ({
  get CONTATO_EMAIL() {
    return contato.valor;
  },
}));

async function textoDe(rota, valor) {
  contato.valor = valor;
  vi.resetModules();
  const { default: Legal } = await import('../paginas/Legal.jsx');
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Legal />
    </MemoryRouter>,
  );
  return (await screen.findByRole('article')).textContent;
}

afterEach(cleanup);

describe('e-mail de contato', () => {
  it.each(['/termos', '/privacidade'])('%s mostra o e-mail preenchido', async (rota) => {
    expect(await textoDe(rota, 'contato@example.com')).toContain('contato@example.com');
  });

  it.each(['/termos', '/privacidade'])('%s sem o valor não mostra campo vazio nem e-mail inventado', async (rota) => {
    const texto = await textoDe(rota, '');
    expect(texto).not.toMatch(/undefined|null|\S@\S|: \./);
  });

  it('VITE_CONTATO_EMAIL é opcional; espaço sobrando não conta', () => {
    for (const vazio of [undefined, '', '  ']) expect(contatoPublico({ VITE_CONTATO_EMAIL: vazio })).toBe('');
    expect(contatoPublico({ VITE_CONTATO_EMAIL: ' contato@example.com\n' })).toBe('contato@example.com');
  });

  it('VITE_CONTATO_EMAIL errada para o build com o motivo, sem mostrar o valor', () => {
    for (const ruim of ['so-um-nome', 'time@example', 'Time <contato@example.com>', 'a@example.com, b@example.com', 'mailto:contato@example.com', 're_chave_colada']) {
      let erro;
      try {
        contatoPublico({ VITE_CONTATO_EMAIL: ruim });
      } catch (e) {
        erro = e.message;
      }
      expect(erro, ruim).toMatch(/VITE_CONTATO_EMAIL precisa ser só um e-mail/);
      expect(erro).not.toContain(ruim);
    }
  });

  it('as telas só leem o contato de contato.js e nenhum e-mail de contato fica escrito nelas', () => {
    const arquivos = fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f) && !f.startsWith('testes'));
    const comMarcador = arquivos.filter((f) => fs.readFileSync(path.join(SRC, f), 'utf8').includes('__CONTATO_EMAIL__'));
    expect(comMarcador).toEqual(['contato.js']);
    for (const f of ['textos-legais.js', path.join('paginas', 'Legal.jsx')]) expect(fs.readFileSync(path.join(SRC, f), 'utf8'), f).not.toMatch(/[\w.-]+@[\w-]+\.\w+/);
  });
});

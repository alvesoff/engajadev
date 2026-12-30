// Lote 20: celular (teclado, barra de baixo, folha que fecha ao arrastar) e envio com rede lenta ou com falha.
// ?rede=falha: o 1º envio de cada ação falha e o 2º passa; ?rede=lenta: o envio demora e avisa que está demorando.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { EU, formatar } from '../dados.js';

const ESPERA = { timeout: 4000 };
const COMENTARIO = 'Usei o cache remoto e caiu de 9 para 3 minutos.';
const comRede = (modo) => window.history.replaceState(null, '', `/?rede=${modo}`);
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});
const ler = (...p) => fs.readFileSync(path.resolve(__dirname, '..', ...p), 'utf8');

describe('Comentar com falha e com rede lenta', () => {
  it('falhou: o texto fica no campo, a frase diz o que houve e "Tentar de novo" envia', async () => {
    comRede('falha');
    abrir('/p/build-monorepo');
    const campo = await screen.findByRole('textbox', { name: /comentar no post/i }, ESPERA);
    fireEvent.change(campo, { target: { value: COMENTARIO } });
    fireEvent.click(screen.getByRole('button', { name: /^comentar$/i }));
    expect(screen.getByRole('button', { name: /enviando/i })).toBeTruthy();
    expect(campo.readOnly).toBe(true);
    await screen.findByText(/a conexão falhou antes da resposta\. seu comentário continua aqui/i, {}, ESPERA);
    expect(campo.value).toBe(COMENTARIO);
    expect(campo.readOnly).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    await screen.findByText('Comentário publicado', {}, ESPERA);
    expect(campo.value).toBe('');
    expect(screen.getByText(COMENTARIO, { selector: '.comentario p' })).toBeTruthy();
  });

  it('lenta: depois de um instante avisa que a conexão está lenta, sem cor de erro', async () => {
    comRede('lenta');
    abrir('/p/filas-sem-dor');
    const campo = await screen.findByRole('textbox', { name: /comentar no seu post/i }, ESPERA);
    fireEvent.change(campo, { target: { value: COMENTARIO } });
    fireEvent.click(screen.getByRole('button', { name: /^comentar$/i }));
    const aviso = await screen.findByText(/a conexão está lenta/i, {}, ESPERA);
    expect(aviso.closest('.campo__ajuda').className).not.toMatch(/erro/);
    expect(screen.getByRole('button', { name: /enviando/i }).getAttribute('aria-busy')).toBe('true');
  });
});

describe('Curtir com falha', () => {
  it('o coração muda na hora; se falha, volta e o aviso oferece "Tentar de novo"', async () => {
    comRede('falha');
    abrir('/p/build-monorepo');
    const botao = (await screen.findAllByRole('button', { name: /^curtir,/i }, ESPERA))[0];
    fireEvent.click(botao);
    expect(botao.getAttribute('aria-pressed')).toBe('true');
    expect(botao.getAttribute('aria-busy')).toBe('true');
    const aviso = await screen.findByText(/não deu para curtir/i, {}, ESPERA);
    expect(botao.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(within(aviso.closest('.aviso')).getByRole('button', { name: /tentar de novo/i }));
    await screen.findByText('Curtida registrada', {}, ESPERA);
    expect(botao.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Publicar com falha (Postar e Cadastro)', () => {
  it('Postar: link, título e descrição ficam; "Tentar de novo" publica', async () => {
    comRede('falha');
    abrir('/postar?estado=conferir');
    const titulo = await screen.findByRole('textbox', { name: /título/i }, ESPERA);
    fireEvent.change(titulo, { target: { value: 'Meu título mantido' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByText(/não deu para publicar/i, {}, ESPERA);
    expect(titulo.value).toBe('Meu título mantido');
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    await screen.findByRole('heading', { level: 1, name: /seu post está no feed/i }, ESPERA);
  });

  it('Cadastro: o 1º post que falha não sai da etapa e não perde o que foi digitado', async () => {
    comRede('falha');
    const { container } = abrir('/cadastro?etapa=3');
    fireEvent.change(container.querySelector('#cad-post-link'), { target: { value: 'https://dev.to/ana/filas-no-node' } });
    fireEvent.change(container.querySelector('#cad-post-titulo'), { target: { value: 'Filas no Node' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByText(/não deu para publicar/i, {}, ESPERA);
    expect(container.querySelector('#cad-post-titulo').value).toBe('Filas no Node');
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeTruthy();
  });
});

describe('Resgatar com falha', () => {
  it('nenhum ponto sai do saldo na falha; "Tentar de novo" confirma', async () => {
    comRede('falha');
    abrir('/premios');
    fireEvent.click((await screen.findAllByRole('button', { name: /^resgatar /i }, ESPERA))[0]);
    const modal = screen.getByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: /confirmar resgate/i }));
    expect(within(modal).getByRole('button', { name: /confirmando/i })).toBeTruthy();
    await within(modal).findByText(/nenhum ponto saiu do seu saldo/i, {}, ESPERA);
    expect(modal.querySelector('dl .premios__pts').textContent).toBe(`${formatar(EU.saldo)} pts`);
    fireEvent.click(within(modal).getByRole('button', { name: /tentar de novo/i }));
    await screen.findByRole('heading', { name: 'Resgate confirmado' }, ESPERA);
  });
});

describe('Celular: teclado, barra de baixo e folha', () => {
  it('a página encolhe com o teclado (Android) e usa a área do iPhone', () => {
    expect(ler('..', 'index.html')).toMatch(/viewport-fit=cover, interactive-widget=resizes-content/);
  });

  it('com um campo focado numa tela de toque, a barra de baixo sai; o campo rola livre do topo e da barra', () => {
    const c = ler('estilos', 'componentes.css');
    expect(c).toMatch(/@media \(--tela-de-toque\) \{\s*body:not\(:has\(\.barra-aplicar\)\):has\(.*textarea\):focus\) \.barra-baixo \{ display: none; \}/);
    expect(ler('estilos', 'base.css')).toMatch(/scroll-padding-top: calc\(var\(--topo\) \+ var\(--folga-campo\)\)/);
    expect(ler('estilos', 'base.css')).toMatch(/html:has\(\.barra-baixo\) \{ scroll-padding-bottom: calc\(var\(--barra-baixo\) \+ var\(--vao-barra\) \+ var\(--folga-campo\)\)/);
  });

  it('a folha sobe com o teclado (--teclado) e tem puxador de arrastar', async () => {
    expect(ler('estilos', 'componentes.css')).toMatch(/\.gaveta--folha \{[^}]*bottom: var\(--teclado\); height: calc\(var\(--altura-folha\) - var\(--teclado\)\)/);
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.gaveta__puxador')).toBeTruthy();
  });
});

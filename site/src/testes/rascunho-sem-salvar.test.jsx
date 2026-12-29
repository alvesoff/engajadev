// Rascunho das Regras e da gaveta de prêmio: sair com mudança não salva pede confirmação, pelo link, pelo voltar do navegador
// ou fechando a gaveta. Com o roteador do site (BrowserRouter), porque é o histórico do navegador que está em teste.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { servidor } from '../fonte.js';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const rota = () => window.location.pathname;
const secao = (nome) => within(screen.getByRole('navigation', { name: 'Seções do Admin' })).getByRole('link', { name: nome });
const pergunta = (nome) => screen.findByRole('dialog', { name: nome }, ESPERA);
const saida = () => {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};
const SAIR_REGRAS = 'Sair sem aplicar as mudanças?';
const SAIR_PREMIO = 'Sair sem salvar o prêmio?';

// abre em Denúncias e vai pelo link, para o voltar do navegador ter para onde ir
async function abrirPor(nome) {
  window.history.pushState(null, '', '/admin/denuncias');
  render(
    <BrowserRouter>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </BrowserRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: /denúncia/i }, ESPERA);
  fireEvent.click(secao(nome));
}
beforeEach(() => window.history.replaceState(null, '', '/'));
afterEach(async () => {
  cleanup();
  await new Promise((ok) => setTimeout(ok, 20)); // a janela que saiu com a tela ainda tira a entrada dela do histórico
});

describe('Regras com mudança não aplicada', () => {
  const abrirRegras = async () => {
    await abrirPor('Regras');
    return screen.findByLabelText('Curtir um post', {}, ESPERA);
  };

  it('sem mudança, sai direto', async () => {
    await abrirRegras();
    expect(saida()).toBe(false);
    fireEvent.click(secao(/^Resgates/));
    await screen.findByRole('heading', { level: 1, name: 'Atender resgates' }, ESPERA);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('um link pergunta antes; continuar editando guarda o rascunho, e sair leva para onde a pessoa ia', async () => {
    fireEvent.change(await abrirRegras(), { target: { value: '2' } });
    expect(saida()).toBe(true); // fechar a aba ou recarregar: o navegador pergunta
    servidor.recomecando = true; // a sessão venceu: o site recarrega sem perguntar
    expect(saida()).toBe(false);
    delete servidor.recomecando;
    fireEvent.click(secao(/^Resgates/));
    const d = within(await pergunta(SAIR_REGRAS));
    expect(rota()).toBe('/admin/regras');
    fireEvent.click(d.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Curtir um post').value).toBe('2');
    fireEvent.click(secao(/^Resgates/));
    fireEvent.click(within(await pergunta(SAIR_REGRAS)).getByRole('button', { name: 'Sair sem aplicar' }));
    await screen.findByRole('heading', { level: 1, name: 'Atender resgates' }, ESPERA);
    expect(rota()).toBe('/admin/resgates');
    expect(saida()).toBe(false);
  });

  it('o voltar do navegador também pergunta, e só volta se a pessoa quiser', async () => {
    fireEvent.change(await abrirRegras(), { target: { value: '2' } });
    window.history.back();
    fireEvent.click(within(await pergunta(SAIR_REGRAS)).getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => expect(rota()).toBe('/admin/regras'), ESPERA);
    expect(screen.getByLabelText('Curtir um post').value).toBe('2');
    window.history.back();
    fireEvent.click(within(await pergunta(SAIR_REGRAS)).getByRole('button', { name: 'Sair sem aplicar' }));
    await screen.findByRole('heading', { level: 1, name: /denúncia/i }, ESPERA);
    expect(rota()).toBe('/admin/denuncias');
  });

  it('desfazer as mudanças ou aplicá-las tira a pergunta', async () => {
    fireEvent.change(await abrirRegras(), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(saida()).toBe(false);
    fireEvent.change(screen.getByLabelText('Curtir um post'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revisar e aplicar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar regras' }));
    await waitFor(() => expect(saida()).toBe(false), ESPERA);
    fireEvent.click(secao(/^Resgates/));
    await screen.findByRole('heading', { level: 1, name: 'Atender resgates' }, ESPERA);
  });
});

describe('Gaveta de prêmio com o que ainda não foi salvo', () => {
  const abrirGaveta = async () => {
    await abrirPor('Prêmios');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar prêmio' }, ESPERA));
    return screen.getByLabelText(/^Nome/);
  };
  const gaveta = () => screen.queryByRole('dialog', { name: 'Criar prêmio' });

  it('sem nada escrito, fecha direto', async () => {
    await abrirGaveta();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['Esc', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['o X', () => fireEvent.click(within(gaveta()).getByRole('button', { name: 'Fechar' }))],
    ['um toque fora', () => fireEvent.click(document.querySelector('.veu'))],
    ['Cancelar', () => fireEvent.click(within(gaveta()).getByRole('button', { name: 'Cancelar' }))],
    ['o voltar do navegador', () => window.history.back()],
  ])('%s pergunta antes de perder o que foi escrito', async (_nome, sair) => {
    fireEvent.change(await abrirGaveta(), { target: { value: 'Boné' } });
    sair();
    fireEvent.click(within(await pergunta(SAIR_PREMIO)).getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByLabelText(/^Nome/).value).toBe('Boné');
    await waitFor(() => expect(rota()).toBe('/admin/premios'), ESPERA);
    sair();
    fireEvent.click(within(await pergunta(SAIR_PREMIO)).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(gaveta()).toBeNull(), ESPERA);
  });
});

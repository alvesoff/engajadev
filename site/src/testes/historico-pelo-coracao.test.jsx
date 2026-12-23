// O histórico pode ser aberto por qualquer botão (o sino de hoje ou um coração): o que ele precisa vem de useNaoLidas.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import { useNaoLidas } from '../componentes/Notificacoes.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
function Coracao() {
  const { naoLidas, rotulo } = useNaoLidas('Curtidas e novidades');
  return <Link to="/notificacoes" aria-label={rotulo} data-novas={naoLidas} />;
}
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
        <Coracao />
      </ProvedorEstado>
    </MemoryRouter>,
  );

afterEach(cleanup);

describe('Histórico aberto pelo coração', () => {
  it('o nome diz quantas novidades há, igual ao sino; abre o histórico e zera quando tudo é lido', async () => {
    abrir('/feed');
    const coracao = await screen.findByRole('link', { name: /^Curtidas e novidades: \d+ novas$/ }, ESPERA);
    expect(screen.getByRole('button', { name: `Notificações: ${coracao.dataset.novas} novas` })).toBeTruthy();
    fireEvent.click(coracao);
    expect(await screen.findByRole('heading', { level: 1, name: 'Notificações' }, ESPERA)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }, ESPERA));
    expect(screen.getByRole('link', { name: 'Curtidas e novidades' }).dataset.novas).toBe('0');
    expect(screen.getByRole('button', { name: 'Notificações' })).toBeTruthy();
  });

  it('com o histórico vazio não há novidade a anunciar', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText('Nenhuma notificação por aqui', {}, ESPERA);
    expect(screen.getByRole('link', { name: 'Curtidas e novidades' }).dataset.novas).toBe('0');
  });
});

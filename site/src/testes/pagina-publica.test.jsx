// Página pública (/): o que ela conta sai das regras, o exemplo marca ponto dos dois lados e quem já entrou vai ao Feed.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { REGRAS } from '../dados.js';
import { abreEm } from '../rotas-telas.js';

const H1 = { level: 1, name: 'Divulgue seus posts de tecnologia e ganhe pontos' };
const TEMPO = { timeout: 3000 };
const Onde = () => <output data-testid="onde">{useLocation().pathname}</output>;
async function abrir() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <ProvedorEstado>
        <App />
        <Onde />
      </ProvedorEstado>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', H1, TEMPO);
}
const originais = structuredClone(REGRAS);
afterEach(() => {
  cleanup();
  for (const g of Object.keys(originais)) Object.assign(REGRAS[g], originais[g]);
});
const placar = (lado) => document.querySelector(`.lado--${lado} .lado__pts`).textContent.replace(/\s+/g, ' ').trim();

describe('Página pública', () => {
  it('abre na raiz, leva a Criar conta e Entrar e todo link vai a uma tela que existe', async () => {
    await abrir();
    expect(screen.getByTestId('onde').textContent).toBe('/');
    const destinos = new Set([...document.querySelectorAll('.publica a')].map((a) => a.getAttribute('href')));
    expect([...destinos].sort()).toEqual(['#conteudo', '/cadastro', '/entrar', '/privacidade', '/termos']);
    expect(document.getElementById('conteudo').tagName).toBe('MAIN');
    expect(document.querySelectorAll('h1')).toHaveLength(1);
  });

  it('o exemplo começa em 0 a 0; curtir e comentar marcam ponto dos dois lados, e recomeçar zera', async () => {
    await abrir();
    expect([placar('voce'), placar('autora')]).toEqual(['0 pts', '0 pts']);
    fireEvent.click(screen.getByRole('button', { name: 'Curtir', pressed: false }));
    expect([placar('voce'), placar('autora')]).toEqual(['1 pt', '1 pt']);
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
    expect([placar('voce'), placar('autora')]).toEqual(['4 pts', '3 pts']);
    expect(screen.getByText('Você tem 4 pts e Lívia tem 3 pts.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Curtir', pressed: true }));
    expect([placar('voce'), placar('autora')]).toEqual(['3 pts', '2 pts']);
    // comentário publicado não se desfaz: o botão recomeça o exemplo inteiro
    fireEvent.click(screen.getByRole('button', { name: 'Curtir', pressed: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Recomeçar' }));
    expect([placar('voce'), placar('autora')]).toEqual(['0 pts', '0 pts']);
    expect(screen.getByRole('button', { name: 'Curtir', pressed: false })).toBeTruthy();
  });

  it('tabela, tetos e recibo saem de REGRAS', async () => {
    const linhas = () => within(screen.getByRole('table')).getAllByRole('row').map((r) => r.textContent.replace(/\s+/g, ' '));
    await abrir();
    expect(linhas().slice(1)).toEqual(['Curtida+1pt+1pt', 'Comentário+3pts+2pts', 'Máximo por dia30 pts60 pts']);
    expect(document.querySelector('.saldo-publico__total').textContent).toBe('Entra no saldo27 pts');
    cleanup();
    Object.assign(REGRAS.pontos, { curtir: 2, comentar: 5, curtidaRecebida: 3, comentarioRecebido: 4 });
    Object.assign(REGRAS.limites, { pontosDiariosEngajador: 50, pontosDiariosCriador: 0 });
    await abrir();
    expect(linhas().slice(1)).toEqual(['Curtida+2pts+3pts', 'Comentário+5pts+4pts', 'Máximo por dia50 ptssem teto']);
    expect(document.querySelector('.saldo-publico__total').textContent).toBe('Entra no saldo57 pts');
  });

  it('o placar troca entre Engajador e Criador, e todo bloco com pessoas diz que é exemplo', async () => {
    await abrir();
    const primeiro = () => within(screen.getByRole('list', { name: 'Pódio de exemplo' })).getAllByRole('listitem')[0].textContent;
    expect(primeiro()).toMatch(/Davi Moura/);
    fireEvent.click(screen.getByRole('button', { name: 'Criador' }));
    expect(primeiro()).toMatch(/Lívia Rocha/);
    for (const bloco of ['.folha-post', '.publicar__feed', '.placar-publico', '.saldo-publico__recibo']) expect(document.querySelector(`${bloco} .selo`)?.textContent, bloco).toBe('Exemplo');
  });

  it('o recibo para no máximo do dia de cada lado, como diz a tabela', async () => {
    Object.assign(REGRAS.pontos, { comentar: 20 });
    await abrir();
    // 4 + 60 engajando (máximo 30) e 6 + 8 recebendo (máximo 60)
    expect(screen.getByText('Acima do máximo do dia').parentElement.textContent).toBe('Acima do máximo do dia−34');
    expect(document.querySelector('.saldo-publico__total').textContent).toBe('Entra no saldo44 pts');
  });

  it('o texto do saldo vale com e sem prêmio no catálogo', async () => {
    await abrir();
    expect(document.querySelector('.saldo-publico__texto').textContent).toMatch(/quando há algum no catálogo; enquanto não há, os pontos ficam guardados/);
  });

  it('o topo só tem Entrar; Criar conta fica na abertura e no fecho', async () => {
    await abrir();
    expect(within(document.querySelector('.publica__topo')).getAllByRole('link').map((a) => a.textContent.trim()).filter((t) => /conta|Entrar/.test(t))).toEqual(['Entrar']);
    expect(screen.getAllByRole('link', { name: 'Criar conta' })).toHaveLength(2);
  });

  it('não cita prêmio, número de usuários nem depoimento', async () => {
    await abrir();
    expect(document.querySelector('.publica').textContent).not.toMatch(/caneca|camiseta|moletom|mentoria|curso|adesivos|\d+ (devs|pessoas|usuários)|parceir/i);
  });

  it('só a raiz é a página pública: as outras rotas não pedem o arquivo dela', () => {
    expect(['/', '/feed', '/entrar', '/cadastro'].filter((p) => abreEm('/', p))).toEqual(['/']);
    const entrada = fs.readFileSync(path.resolve(__dirname, '../estilos/index.css'), 'utf8');
    expect(entrada).not.toMatch(/publica/);
  });
});

describe('Página pública no modo api', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  async function comConta(usuario) {
    vi.resetModules();
    vi.stubEnv('VITE_FONTE', 'api');
    const dados = await import('../dados.js');
    const { servidor } = await import('../fonte.js');
    dados.EU.usuario = usuario;
    servidor.carregarRegras = vi.fn(async () => void (dados.REGRAS.pontos.comentar = 7));
    const { default: AppApi } = await import('../App.jsx');
    const { ProvedorEstado: Provedor } = await import('../estado.jsx');
    render(
      <MemoryRouter initialEntries={['/']}>
        <Provedor>
          <Onde />
          <AppApi />
        </Provedor>
      </MemoryRouter>,
    );
    await act(async () => {});
    return servidor;
  }

  it('quem já entrou vai ao Feed', async () => {
    await comConta('anadev');
    expect(screen.getByTestId('onde').textContent).toBe('/feed');
  });

  it('quem não entrou vê a página, que se acerta com as regras do servidor', async () => {
    const servidor = await comConta('');
    await screen.findByRole('heading', H1, TEMPO);
    expect(screen.getByTestId('onde').textContent).toBe('/');
    expect(servidor.carregarRegras).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('+7', {}, TEMPO)).toBeTruthy();
  });
});

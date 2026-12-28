// Revisão do lote 19: os números da mesma pessoa contam a mesma história em todas as telas
// (Carteira, Postar, Detalhe, Perfil, Placar, Login e notificações), e os estados de toque existem no CSS.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { EU, PESSOAS, POSTS, COMENTARIOS, EXTRATO, RESGATES, NOTIFICACOES, AGORA, RANKING_GERAL, REGRAS, idadeMin, conquistasDe, pessoa } from '../dados.js';

const ESPERA = { timeout: 3000 };
const abrir = (rota) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
afterEach(cleanup);
const css = (arq) => fs.readFileSync(path.resolve(__dirname, '../estilos', arq), 'utf8');
const minutos = (hhmm) => hhmm.split(':').map(Number).reduce((h, m) => h * 60 + m);

describe('Hoje da Ana: extrato, limites, saldo e curtidas batem', () => {
  const hoje = EXTRATO[0].itens;
  const conta = (tipo) => hoje.filter((i) => i.tipo === tipo).length;

  it('o total de cada dia é a soma dos itens e o de hoje é o "+N hoje" do saldo', () => {
    for (const d of EXTRATO) expect(d.total).toBe(d.itens.reduce((s, i) => s + i.pts, 0));
    expect(EXTRATO[0].total).toBe(EU.hoje);
  });

  it('os limites de hoje contam o que o extrato de hoje lista (pontos por papel, como no backend)', () => {
    const soma = (f) => hoje.filter(f).reduce((s, i) => s + i.pts, 0);
    expect(EU.limites.engajador).toBe(soma((i) => i.tipo === 'curtida' || i.tipo === 'comentario'));
    expect(EU.limites.criador).toBe(soma((i) => i.tipo === 'recebido'));
    expect(conta('post')).toBe(0); // publicar não rende ponto, então o post de hoje não entra no extrato
  });

  it('nenhum item de hoje tem hora depois do agora, e o comentário vem depois do post comentado', () => {
    const agora = AGORA.getHours() * 60 + AGORA.getMinutes();
    for (const i of hoje) {
      const hora = minutos(i.meta.split(' · ').pop());
      expect(hora).toBeLessThanOrEqual(agora);
      const p = POSTS.find((x) => x.id === i.post);
      if (i.tipo !== 'post' && idadeMin(p.quando, p.hora) < 24 * 60) expect(hora).toBeGreaterThanOrEqual(agora - idadeMin(p.quando, p.hora));
    }
  });

  it('o post publicado hoje (o que recebe os pontos de hoje) está no grupo Hoje do feed', () => {
    const recebido = hoje.find((i) => i.tipo === 'recebido');
    const p = POSTS.find((x) => x.id === recebido.post);
    expect(p.autor).toBe(EU.usuario);
    expect(idadeMin(p.quando, p.hora)).toBeLessThan(24 * 60);
    expect(EU.limites.posts).toBe(POSTS.filter((x) => x.autor === EU.usuario && idadeMin(x.quando, x.hora) < 24 * 60 && !/ontem|dias/.test(x.quando)).length);
  });

  it('a notificação de pontos de ontem diz o total do extrato de ontem', () => {
    expect(NOTIFICACOES.find((n) => n.id === 'n5').texto).toContain(`+${EXTRATO[1].total} pts`);
  });

  it('cada comentário da Ana no extrato aparece no post comentado, como "Você"', () => {
    for (const d of EXTRATO)
      for (const i of d.itens.filter((x) => x.tipo === 'comentario')) expect((COMENTARIOS[i.post] || []).some((c) => c.autor === 'eu')).toBe(true);
  });

  it('Carteira: limites com posts somam o mesmo "+N hoje" do saldo', async () => {
    const { container } = abrir('/carteira');
    await screen.findAllByText(/^Comentário recebido/, {}, ESPERA);
    expect(container.textContent).toMatch(new RegExp(`\\+${EU.hoje} hoje`));
    expect(container.textContent).toMatch(new RegExp(`\\+${EU.hoje} de \\+90 pts`));
    expect(container.textContent).toMatch(/Posts hoje/);
  });

  it('Carteira: com o filtro Curtidas, o total do dia é só o das curtidas', async () => {
    abrir('/carteira');
    await screen.findAllByText(/^Comentário recebido/, {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Curtidas' }));
    const ptsCurtidasHoje = EXTRATO[0].itens.filter((i) => i.tipo === 'curtida').length * REGRAS.pontos.curtir;
    expect(screen.getAllByText(new RegExp(`^\\+${ptsCurtidasHoje} pts?$`)).length).toBeGreaterThan(0);
    expect(screen.queryByText(`+${EU.hoje} pts`)).toBeNull();
  });

  it('Feed: os posts curtidos no extrato já aparecem curtidos', async () => {
    abrir('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    for (const d of EXTRATO)
      for (const i of d.itens.filter((x) => x.tipo === 'curtida')) {
        const { titulo } = POSTS.find((p) => p.id === i.post);
        const post = screen.getAllByRole('article').find((a) => a.getAttribute('aria-label').includes(titulo));
        expect(within(post).getByRole('button', { name: /^Curtir o post/ }).getAttribute('aria-pressed'), titulo).toBe('true');
      }
  });
});

describe('Comentários: contagem e lista nunca se contradizem', () => {
  it.each(POSTS.filter((p) => p.comentarios > 0).map((p) => [p.id]))('%s tem todos os comentários que conta, do mais novo para o mais antigo e nenhum antes do post', (id) => {
    const p = POSTS.find((x) => x.id === id);
    const lista = COMENTARIOS[id];
    expect(lista).toHaveLength(p.comentarios);
    expect(new Set(lista.map((c) => c.id)).size).toBe(lista.length);
    expect(new Set(lista.map((c) => c.texto)).size).toBe(lista.length);
    const idades = lista.map((c) => idadeMin(...c.quando.split(', '))).filter((n) => n < Number.MAX_SAFE_INTEGER);
    expect(idades).toEqual([...idades].sort((a, b) => a - b));
    expect(Math.max(0, ...idades)).toBeLessThanOrEqual(idadeMin(p.quando, p.hora));
  });

  it('Detalhe de um post que não é o do monorepo lista os comentários em vez de "Seja a primeira pessoa a comentar"', async () => {
    abrir('/p/filas-sem-dor');
    await screen.findByText('Mais recentes primeiro', {}, ESPERA); // os 4 cabem na primeira página
    expect(screen.queryByText(/Seja a primeira pessoa a comentar/)).toBeNull();
    expect(document.querySelectorAll('.comentario')).toHaveLength(4);
  });
});

describe('Pontos totais, Top geral e conquistas saem dos mesmos números', () => {
  it('pontos totais da Ana = saldo + resgates', () => {
    expect(EU.pontosTotais).toBe(EU.saldo + RESGATES.reduce((s, r) => s + r.pts, 0));
  });

  it('Top geral em ordem de pontos totais, sem lugar repetido', () => {
    const pts = (u) => (u === 'eu' ? EU.pontos : PESSOAS[u].pontos);
    RANKING_GERAL.forEach((u, i) => {
      if (i) expect(pts(RANKING_GERAL[i - 1])).toBeGreaterThanOrEqual(pts(u));
      expect(u === 'eu' ? EU.topGeral : PESSOAS[u].topGeral).toBe(i + 1);
    });
  });

  it('a conquista Pódio vale para quem está do 1º ao 3º, e só para eles', () => {
    for (const u of [...Object.keys(PESSOAS), EU.usuario]) {
      const p = pessoa(u);
      const podio = [p.engajador.lugar, p.criador.lugar].some((l) => l <= 3);
      expect(conquistasDe(p).find((c) => c.icone === 'coroa').feita).toBe(podio);
    }
  });

  it('Perfil de quem não chegou ao pódio não diz "Entrou no pódio da semana"', async () => {
    abrir('/u/pedrocosta');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    fireEvent.click(screen.getByRole('tab', { name: /atividade/i }));
    expect(screen.queryByText('Entrou no pódio da semana')).toBeNull();
  });

  it('Placar: "Top geral" troca a lista para os pontos totais', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('heading', { name: /do 4º ao 10º/i }, ESPERA);
    fireEvent.click(screen.getAllByRole('button', { name: /top geral/i })[0]);
    expect(container.textContent).toMatch(/Do 4º ao 10º · Top geral/);
    expect(container.textContent).toMatch(new RegExp(`${EU.topGeral}º`));
    expect(container.textContent).not.toMatch(/Engajador/);
  });

  it('Login: a prévia do placar mostra o 3º lugar real (Ana Souza, com os pontos do Placar)', () => {
    const { container } = abrir('/entrar');
    const lista = container.querySelector('.placar-mini__lista');
    expect(lista.textContent).toMatch(/3º.*Ana Souza.*312/);
    expect(lista.textContent).not.toMatch(/Duda/);
  });
});

describe('Estados de toque e lateral de 768 a 1279 (CSS)', () => {
  it('todo botão tem estado pressionado e o desativado não reage ao hover', () => {
    const c = css('componentes.css');
    for (const sel of ['.btn--primario:active', '.btn--secundario:active', '.btn--texto:active', '.chip:active', '.acao-pts:active', '.btn[disabled]:hover'])
      expect(c).toContain(sel);
    expect(c).toMatch(/\.segmentado button:not\(\[aria-pressed="true"\]\):hover/);
  });

  it('P7: de 768 a 1279 os cards da lateral ficam 2 por linha e o que sobra ocupa a largura toda', () => {
    const t = css('telas.css');
    expect(t).toMatch(/@media \(--bp-medio\) and \(--bp-ate-largo\) \{\s*\.modelo__lateral \{[^}]*flex-wrap: wrap/);
    expect(t).toMatch(/\.modelo__lateral > \* \{ flex: 1 1 calc\(\(100% - var\(--e-6\)\) \/ 2\); \}/);
  });
});

describe('Feed e foco (lote 19)', () => {
  it('posts de outros dias mostram o próprio dia, nunca a hora do agora, e a hora de cada um decide a ordem', async () => {
    abrir('/feed');
    const posts = await screen.findAllByRole('article', {}, ESPERA);
    const achar = (titulo) => posts.findIndex((a) => a.getAttribute('aria-label').includes(titulo));
    const deOutroDia = [
      ['Primeira contribuição open source, sem medo', 'LinkedIn, ontem'],
      ['SQL que não mente: dashboards honestos', 'LinkedIn, há 2 dias'], // 16:20
      ['Como revisar PR sem travar o time', 'LinkedIn, há 2 dias'], // 09:05
      ['Turborepo ou Nx? O que aprendi migrando dois times', 'LinkedIn, há 3 dias'],
      ['Rode só os testes afetados no CI', 'Dev.to, há 1 semana'],
    ];
    for (const [titulo, onde] of deOutroDia) expect(posts[achar(titulo)].querySelector('.capa__onde').textContent).toBe(onde);
    const lugares = deOutroDia.map(([titulo]) => achar(titulo));
    expect(lugares).toEqual([...lugares].sort((a, b) => a - b));
    const agora = `${AGORA.getHours()}:${String(AGORA.getMinutes()).padStart(2, '0')}`;
    for (const p of posts) expect(p.querySelector('.capa__onde').textContent).not.toContain(agora);
  });

  it('a fileira de chips tem folga para o anel de foco (5 px) e o segmentado usa o anel por dentro', () => {
    const c = css('componentes.css');
    expect(c).toMatch(/\.chips \{ padding: var\(--e-2\); margin: calc\(var\(--e-1\) - var\(--e-2\)\) calc\(var\(--e-0\) - var\(--e-2\)\); \}/);
    expect(c).toMatch(/\.segmentado button:focus-visible, \.abas \[role="tab"\]:focus-visible \{ box-shadow: inset/);
  });
});

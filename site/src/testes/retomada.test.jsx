// Itens da auditoria de design que não dependiam de decisão (retomada do item 149): um bloco por item.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const css = (arquivo) => fs.readFileSync(path.resolve(__dirname, `../estilos/${arquivo}`), 'utf8');
const regra = (texto, seletor) => {
  const i = texto.indexOf(`${seletor} {`);
  expect(i, `regra ${seletor}`).toBeGreaterThanOrEqual(0);
  return texto.slice(i, texto.indexOf('}', i));
};

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('Feed: linha inteira clicável e espera da curtida com nome (F1, F3)', () => {
  it('o link do título cobre a linha inteira e as ações ficam por cima dele', () => {
    const telas = css('telas.css');
    expect(regra(telas, '.linha-post:has(.card-post__link)')).toMatch(/position: relative/);
    expect(regra(telas, '.linha-post .subtitulo.linha-post__titulo')).toMatch(/position: static/);
    expect(regra(telas, '.linha-post .card-post__link::after')).toMatch(/inset: 0/);
    expect(regra(telas, '.linha-post__acoes')).toMatch(/position: relative; z-index: 1/);
  });

  it('o anel de foco fica na camada que cobre a linha, não no título que corta (line-clamp)', () => {
    const telas = css('telas.css');
    expect(regra(telas, '.linha-post .card-post__link:focus-visible')).toMatch(/box-shadow: none !important/);
    expect(regra(telas, '.linha-post .card-post__link:focus-visible::after')).toMatch(/box-shadow: var\(--foco\)/);
  });

  it('cada linha tem um link só para o post (o resto da linha é o alvo dele)', async () => {
    const { container } = abrir('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    for (const linha of container.querySelectorAll('.lista-feed__posts .linha-post')) {
      expect(linha.querySelectorAll('a.card-post__link')).toHaveLength(1);
    }
  });

  it('a espera mostra o coração e diz o que espera: "Espere 10 segundos para curtir de novo"', async () => {
    abrir('/feed');
    const espera = await screen.findByRole('img', { name: 'Espere 10 segundos para curtir de novo' }, ESPERA);
    expect(espera.getAttribute('title')).toBe('Espere 10 s para curtir de novo');
    expect(espera.textContent).toMatch(/10 s/);
    expect(espera.querySelectorAll('svg')).toHaveLength(1); // o coração (a ação que espera), não um relógio solto
  });
});

describe('Admin: sem aviso interno e com a barra "Revisar e aplicar" fixa (A1, A2)', () => {
  it('a tela não mostra "provisório" nem fala de Penpot; o aviso de dados fictícios fica no README', async () => {
    const { container } = abrir('/admin/regras');
    await screen.findByRole('heading', { level: 1, name: 'Regras do jogo' }, ESPERA);
    expect(container.querySelector('.alerta--provisorio')).toBeNull();
    expect(screen.queryByText(/provisório|penpot/i)).toBeNull();
    const readme = fs.readFileSync(path.resolve(__dirname, '../../README.md'), 'utf8');
    expect(readme).toMatch(/\/admin\/regras.*valores fictícios/);
  });

  it('a barra fica presa no pé da tela, acima do menu de baixo, e diz quantas mudanças há', async () => {
    const telas = css('telas.css');
    const barra = regra(telas, '.barra-aplicar');
    expect(barra).toMatch(/position: sticky/);
    expect(barra).toMatch(/bottom: calc\(var\(--barra-baixo\) \+ var\(--borda-segura\) \+ var\(--e-3\)\)/);
    expect(telas).toMatch(/html:has\(\.barra-aplicar\) \{ scroll-padding-bottom:/);
    abrir('/admin/regras');
    await screen.findByRole('heading', { level: 1, name: 'Regras do jogo' }, ESPERA);
    const barraEl = document.querySelector('.form-regras .barra-aplicar');
    expect(barraEl).toBeTruthy();
    const status = within(barraEl).getByRole('status');
    expect(status.textContent).toBe('Nenhuma mudança');
    const aplicar = within(barraEl).getByRole('button', { name: 'Revisar e aplicar' });
    expect(aplicar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Curtir um post'), { target: { value: '2' } });
    expect(status.textContent).toBe('1 mudança para revisar');
    expect(aplicar.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Comentar um post'), { target: { value: '99' } });
    expect(status.textContent).toBe('Um valor tem erro: corrija para aplicar');
    expect(aplicar.disabled).toBe(true);
    fireEvent.click(within(barraEl).getByRole('button', { name: 'Desfazer' }));
    expect(status.textContent).toBe('Nenhuma mudança');
  });
});

describe('Gaveta do post fala de pontos, igual à página inteira (D1)', () => {
  it('o campo e o botão da gaveta mostram o +3 do comentário; a página inteira segue com "+3 pts por comentário"', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.comentar-barra__campo').getAttribute('placeholder')).toBe('Comentário: +3 pts');
    const botao = within(gaveta).getByRole('button', { name: /Comentar ?, vale 3 pts$/ }) // o jsdom põe espaço entre os spans; o navegador lê "Comentar, vale 3 pts";
    expect(botao.querySelector('.comentar-barra__pts').textContent).toBe('+3');
    cleanup();
    abrir('/p/build-monorepo');
    expect(await screen.findByText('+3 pts por comentário', {}, ESPERA)).toBeTruthy();
  });
});

describe('Placar: "Perto de você" e "Como ganhar pontos" (R2, R5)', () => {
  it('"Perto de você" mostra 2 acima e 2 abaixo, com a sua linha marcada, mesmo com você no pódio', async () => {
    const { container } = abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    for (const bloco of container.querySelectorAll('.lista-ranking--perto')) {
      const linhas = [...bloco.querySelectorAll('li')];
      expect(linhas.map((l) => l.querySelector('.linha-ranking__pos').textContent)).toEqual(['01', '02', '03', '04', '05']);
      const eu = linhas.filter((l) => l.classList.contains('linha-ranking--eu'));
      expect(eu).toHaveLength(1);
      expect(eu[0].getAttribute('aria-current')).toBe('true');
      expect(eu[0].textContent).toMatch(/Você/);
      expect(linhas.indexOf(eu[0])).toBe(2);
    }
    expect(container.querySelectorAll('.lista-ranking--perto')).toHaveLength(2); // lateral (desde 1280) e abaixo do pódio
  });

  it('"Perto de você" não corta nomes: " pts" some no celular, como na lista, e o nome quebra em 2 linhas', async () => {
    const { container } = abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    for (const pts of container.querySelectorAll('.lista-ranking--perto .linha-ranking__pts')) {
      expect(pts.querySelector('.oculto-celular').textContent).toBe(' pts');
    }
    const telas = css('telas.css');
    expect(regra(telas, '.lista-ranking--perto .nome-pessoa')).not.toMatch(/nowrap|ellipsis/);
    expect(regra(telas, '.lista-ranking--perto .linha-ranking--eu .nome-pessoa')).toMatch(/flex: 1 0 auto/);
  });

  it('em último (Criador, 10º), a janela encosta no fim: 6º ao 10º, com você na última linha', async () => {
    const { container } = abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    fireEvent.click(screen.getAllByRole('button', { name: /criador/i })[0]);
    for (const bloco of container.querySelectorAll('.lista-ranking--perto')) {
      const linhas = [...bloco.querySelectorAll('li')];
      expect(linhas.map((l) => l.querySelector('.linha-ranking__pos').textContent)).toEqual(['06', '07', '08', '09', '10']);
      expect(linhas[4].classList.contains('linha-ranking--eu')).toBe(true);
    }
  });

  it('"Como ganhar pontos" fica na lateral do Placar (desde 1080) e, abaixo disso, vira link para a Carteira', async () => {
    abrir('/placar');
    const titulo = await screen.findByRole('heading', { name: /como ganhar pontos/i }, ESPERA);
    const card = titulo.closest('section');
    expect(card.classList.contains('oculto-ate-desktop')).toBe(true);
    for (const acao of [/curtir um post/i, /comentar um post/i, /postar um link/i]) expect(within(card).getByText(acao)).toBeTruthy();
    const links = screen.getAllByRole('link', { name: /como ganhar pontos/i });
    for (const l of links) {
      expect(l.getAttribute('href')).toBe('/carteira#como-ganhar');
      expect(l.classList.contains('so-ate-desktop')).toBe(true);
    }
    cleanup();
    const { container } = abrir('/carteira#como-ganhar');
    await screen.findByRole('heading', { name: /como ganhar pontos/i }, ESPERA);
    expect(container.querySelector('section#como-ganhar')).toBeTruthy();
  });
});

describe('Prêmios: o mais perto em destaque e o catálogo em lista alinhada', () => {
  it('com saldo, "Resgatar" é secundário; sem saldo, "faltam N pts" em texto, sem cara de botão', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const linhas = [...container.querySelectorAll('.linha-premio')];
    const adesivos = linhas.find((c) => /Kit de adesivos/.test(c.textContent));
    const camiseta = linhas.find((c) => /Camiseta EngajaDev/.test(c.textContent));
    const resgatar = within(adesivos).getByRole('button', { name: 'Resgatar Kit de adesivos' });
    expect(resgatar.classList.contains('btn--secundario')).toBe(true);
    expect(within(camiseta).queryByRole('button')).toBeNull();
    const falta = camiseta.querySelector('.linha-premio__falta');
    expect(falta.textContent.replace(/\s+/g, ' ').trim()).toBe('faltam 220 pts');
    const telas = css('telas.css');
    expect(regra(telas, '.linha-premio__falta')).not.toMatch(/background|border(-color)?:/);
  });

  it('preço e ação na mesma coluna fixa; a barra só em quem ainda não cabe no saldo', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    for (const c of container.querySelectorAll('.linha-premio')) {
      const pe = c.querySelector('.linha-premio__pe');
      expect(pe.querySelector('.linha-premio__preco')).toBeTruthy();
      expect(pe.querySelector('.linha-premio__resgatar, .linha-premio__falta')).toBeTruthy();
      const cabe = !!pe.querySelector('.linha-premio__resgatar');
      expect(c.querySelectorAll('.progresso')).toHaveLength(cabe ? 0 : 1);
    }
    expect(css('tokens.css')).toMatch(/--largura-pe-premio: \d+px;/);
  });

  it('o destaque é o prêmio mais perto (o mais barato acima do saldo), com a barra e o que falta, e não se repete na lista', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const destaque = container.querySelector('.painel-saldo .destaque-premio');
    expect(destaque.textContent).toMatch(/Mais perto de você/);
    expect(destaque.textContent).toMatch(/Curso de testes automatizados/);
    expect(destaque.textContent.replace(/\s+/g, ' ')).toMatch(/faltam 120 pts/);
    expect(within(destaque).getByRole('progressbar')).toBeTruthy();
    expect([...container.querySelectorAll('.linha-premio')].some((l) => /Curso de testes/.test(l.textContent))).toBe(false);
  });

  it('o saldo fica no topo, antes do catálogo, em toda largura (não vai para a lateral)', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const painel = container.querySelector('.painel-saldo');
    expect(painel.closest('.modelo__grade')).toBeNull();
    expect(painel.compareDocumentPosition(container.querySelector('.lista-premios')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('.modelo__lateral #saldo')).toBeNull();
  });

  it('o kit de adesivos tem ícone de adesivo, não de documento', () => {
    const icones = fs.readFileSync(path.resolve(__dirname, '../componentes/Icone.jsx'), 'utf8');
    expect(icones).not.toMatch(/adesivo: 'M5 4h10l4 4v12H5zM15 4v4h4'/);
  });
});

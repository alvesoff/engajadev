// Itens da auditoria de design que não dependiam de decisão (retomada do item 149): um bloco por item.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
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

describe('Feed: capa inteira clicável (F1)', () => {
  it('o link cobre a capa inteira', () => {
    const feed = css('feed.css');
    expect(regra(feed, '.capa')).toMatch(/position: relative/);
    expect(regra(feed, '.capa__link')).not.toMatch(/position/); // é a capa, e não o link, que posiciona a camada
    expect(regra(feed, '.capa__link::after')).toMatch(/position: absolute; inset: 0/);
  });

  it('o anel de foco fica na camada que cobre a capa, não no título que corta (line-clamp)', () => {
    const feed = css('feed.css');
    expect(regra(feed, '.capa__link:focus-visible')).toMatch(/box-shadow: none !important/);
    expect(regra(feed, '.capa__link:focus-visible::after')).toMatch(/outline: inherit; box-shadow: inset 0 0 0 var\(--anel\) var\(--cor-foco\)/);
  });

  it('cada capa tem dois destinos só: o perfil de quem publicou e o link do post', async () => {
    const { container } = abrir('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    const capas = container.querySelectorAll('.posts .capa');
    expect(capas.length).toBeGreaterThan(0);
    for (const capa of capas) expect([...capa.querySelectorAll('a')].map((a) => a.className)).toEqual(['capa__quem', 'capa__link']);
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
    const telas = css('admin-regras.css');
    const barra = regra(telas, '.barra-aplicar');
    expect(barra).toMatch(/position: sticky/);
    expect(barra).toMatch(/bottom: calc\(var\(--barra-baixo\) \+ var\(--vao-barra\) \+ var\(--e-3\) \+ var\(--teclado\)\)/);
    expect(telas).toMatch(/html:has\(\.barra-aplicar\) \{ scroll-padding-bottom:/);
    abrir('/admin/regras');
    await screen.findByRole('heading', { level: 1, name: 'Regras do jogo' }, ESPERA);
    const barraEl = document.querySelector('.admin-regras .barra-aplicar');
    expect(barraEl).toBeTruthy();
    const status = within(barraEl).getByRole('status');
    expect(status.textContent).toBe('Nenhuma mudança');
    expect(barraEl.className).toMatch(/barra-aplicar--parada/); // sem mudança, não cobre campo
    const aplicar = within(barraEl).getByRole('button', { name: 'Revisar e aplicar' });
    expect(aplicar.getAttribute('aria-disabled')).toBe('true');
    fireEvent.change(screen.getByLabelText('Curtir um post'), { target: { value: '2' } });
    expect(status.textContent).toBe('1 mudança para revisar');
    expect(barraEl.className).not.toMatch(/barra-aplicar--parada/);
    expect(aplicar.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Comentar um post'), { target: { value: '0' } }); // menos que curtir (2): erro
    expect(status.textContent).toBe('Um valor tem erro: corrija para aplicar');
    expect(aplicar.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(barraEl).getByRole('button', { name: 'Desfazer' }));
    expect(status.textContent).toBe('Nenhuma mudança');
  });

  it('focar um campo não move a barra nem some com o menu de baixo: sair do campo não empurra o botão no meio do toque', () => {
    const focado = /body[^{]*textarea\):focus\)[^{]*\{/g;
    expect(css('telas.css').match(focado) || []).toEqual([]);
    const doMenu = css('componentes.css').match(focado).filter((r) => /barra-baixo/.test(r));
    expect(doMenu).toHaveLength(1);
    expect(doMenu[0]).toMatch(/^body:not\(:has\(\.barra-aplicar\)\):has\(/);
  });

  it('mínimo para pontuar maior que o tamanho máximo do comentário: erro no campo que a pessoa mudou', async () => {
    abrir('/admin/regras');
    const min = await screen.findByLabelText('Comentário que pontua', {}, ESPERA);
    const max = screen.getByLabelText('Comentário');
    const aplicar = screen.getByRole('button', { name: 'Revisar e aplicar' });
    fireEvent.change(max, { target: { value: '500' } });
    expect(aplicar.disabled).toBe(false);
    fireEvent.change(min, { target: { value: '501' } });
    expect(min.closest('.campo').textContent).toContain('Não pode passar do tamanho máximo do comentário (500).');
    expect(aplicar.getAttribute('aria-disabled')).toBe('true');
    fireEvent.change(min, { target: { value: '20' } });
    expect(aplicar.disabled).toBe(false);
    fireEvent.change(min, { target: { value: '400' } });
    fireEvent.change(min, { target: { value: '20' } });
    const { REGRAS } = await import('../dados.js');
    const antes = REGRAS.limites.comentarioMinCaracteres;
    REGRAS.limites.comentarioMinCaracteres = 100;
    try {
      cleanup();
      abrir('/admin/regras');
      const outro = await screen.findByLabelText('Comentário', {}, ESPERA);
      fireEvent.change(outro, { target: { value: '50' } });
      expect(outro.closest('.campo').textContent).toContain('Não pode ser menor que o mínimo para pontuar (100).');
    } finally {
      REGRAS.limites.comentarioMinCaracteres = antes;
    }
  });
});

describe('Gaveta do post fala de pontos, igual à página inteira (D1)', () => {
  it('o campo e o botão da gaveta mostram o +3 do comentário; a página inteira diz "+3 pts com 20+ caracteres"', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.comentar-barra__campo').getAttribute('placeholder')).toBe('Comentário: +3 pts');
    const botao = within(gaveta).getByRole('button', { name: /Comentar ?, vale 3 pts$/ }) // o jsdom põe espaço entre os spans; o navegador lê "Comentar, vale 3 pts";
    expect(botao.querySelector('.comentar-barra__pts').textContent).toBe('+3');
    cleanup();
    abrir('/p/build-monorepo');
    expect(await screen.findByText('+3 pts com 20+ caracteres', {}, ESPERA)).toBeTruthy();
  });

  it('o Comentar da gaveta é turquesa, como a ação principal das outras telas, com o +3 em azul-marinho', () => {
    const preto = css('preto.css');
    const principal = [...preto.matchAll(/:is\(([^)]*)\) \.btn--primario:not\(\[disabled\][^{]*\{ background: var\((--[\w-]+)\)/g)].filter(([, onde]) => onde.includes('.comentar-barra'));
    expect(principal.map(([, , cor]) => cor)).toEqual(['--ciano-300', '--postar-ativo']); // parado; sob o mouse ou apertado
    expect(regra(preto, '.comentar-barra__pts')).toMatch(/background: var\(--azul-950\); color: var\(--texto\);/);
  });
});

describe('Placar: "Perto de você" e "Como ganhar pontos" (R2, R5)', () => {
  // põe você nesta posição no Engajador da semana, com gente inventada acima e abaixo; devolve o que desfaz
  async function voceEm(lugar) {
    const { RANKING, PONTOS_SEMANA, PESSOAS } = await import('../dados.js');
    const lista = RANKING.semana.engajador;
    const [antes, pontos] = [[...lista], { ...PONTOS_SEMANA.engajador }];
    const novos = Array.from({ length: 60 }, (_, i) => `pessoa${i}`);
    for (const u of novos) PESSOAS[u] = { ...PESSOAS.pedrocosta, usuario: u, nome: `Pessoa ${u}` };
    const todos = [...antes.filter((u) => u !== 'eu'), ...novos];
    todos.splice(lugar - 1, 0, 'eu');
    lista.splice(0, lista.length, ...todos);
    todos.forEach((u, i) => (PONTOS_SEMANA.engajador[u] = 1000 - i * 2));
    return () => {
      lista.splice(0, lista.length, ...antes);
      for (const u of novos) { delete PESSOAS[u]; delete PONTOS_SEMANA.engajador[u]; }
      Object.assign(PONTOS_SEMANA.engajador, pontos);
    };
  }

  it('dentro do top 10 não há "Perto de você": no pódio, no meio da lista e no 10º', async () => {
    for (const lugar of [3, 7, 10]) {
      const desfazer = await voceEm(lugar);
      try {
        const { container } = abrir('/placar');
        const posicao = await screen.findByRole('region', { name: /^Sua posição/ }, ESPERA);
        expect(posicao.querySelector('.numero').textContent).toBe(`${lugar}º`);
        expect(container.querySelector('.lista-ranking--perto')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Perto de você' })).toBeNull();
      } finally {
        cleanup();
        desfazer();
      }
    }
  });

  it('fora do top 10 (11º e 57º), "Perto de você" fica dentro de "Sua posição", com 2 acima, 2 abaixo e a sua linha marcada', async () => {
    for (const lugar of [11, 57]) {
      const desfazer = await voceEm(lugar);
      try {
        const { container } = abrir('/placar');
        const posicao = await screen.findByRole('region', { name: /^Sua posição/ }, ESPERA);
        expect(container.querySelectorAll('.lista-ranking--perto')).toHaveLength(1);
        const linhas = within(within(posicao).getByRole('list', { name: 'Perto de você' })).getAllByRole('listitem');
        expect(linhas.map((l) => Number(l.querySelector('.linha-ranking__pos').textContent))).toEqual([-2, -1, 0, 1, 2].map((d) => lugar + d));
        const eu = linhas.filter((l) => l.classList.contains('linha-ranking--eu'));
        expect(eu).toEqual([linhas[2]]);
        expect(eu[0].getAttribute('aria-current')).toBe('true');
        expect(eu[0].textContent).toMatch(/Você/);
        // " pts" some no celular, como na lista
        for (const pts of posicao.querySelectorAll('.linha-ranking__pts')) expect(pts.querySelector('.oculto-celular').textContent).toBe(' pts');
      } finally {
        cleanup();
        desfazer();
      }
    }
    // o nome quebra em 2 linhas, sem reticências
    const telas = css('telas.css');
    expect(regra(telas, '.lista-ranking--perto .nome-pessoa')).not.toMatch(/nowrap|ellipsis/);
    expect(regra(telas, '.lista-ranking--perto .linha-ranking--eu .nome-pessoa')).toMatch(/flex: 1 0 auto/);
  });

  it('em último, a janela encosta no fim, com você na última linha', async () => {
    const desfazer = await voceEm(70);
    try {
      abrir('/placar');
      const lista = await screen.findByRole('list', { name: 'Perto de você' }, ESPERA);
      const linhas = within(lista).getAllByRole('listitem');
      expect(linhas.map((l) => l.querySelector('.linha-ranking__pos').textContent)).toEqual(['66', '67', '68', '69', '70']);
      expect(linhas[4].classList.contains('linha-ranking--eu')).toBe(true);
    } finally {
      cleanup();
      desfazer();
    }
  });

  it('"Como ganhar pontos" é um link só, sem seta, que abre Como pontuar, e de lá se volta ao Placar', async () => {
    abrir('/placar');
    const link = await screen.findByRole('link', { name: 'Como ganhar pontos' }, ESPERA);
    expect(link.getAttribute('href')).toBe('/como-pontuar');
    expect(link.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('heading', { name: /como ganhar pontos/i })).toBeNull();
    fireEvent.click(link);
    await screen.findByRole('heading', { level: 1, name: 'Como pontuar' }, ESPERA);
    expect(screen.getByRole('button', { name: 'Voltar ao Placar' })).toBeTruthy();
  });

  it('o Placar reabre na aba escolhida ao voltar; aberto pela barra de baixo, começa na primeira', async () => {
    window.history.pushState(null, '', '/placar'); // com tela anterior, Voltar volta um passo
    const marcada = (nome) => screen.getByRole('button', { name: nome }).getAttribute('aria-pressed');
    abrir('/placar');
    fireEvent.click(await screen.findByRole('button', { name: 'Criador' }, ESPERA));
    fireEvent.click(screen.getByRole('button', { name: 'Top geral' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Como ganhar pontos' }, ESPERA));
    fireEvent.click(await screen.findByRole('button', { name: 'Voltar ao Placar' }, ESPERA));
    await screen.findByRole('heading', { level: 1, name: 'Placar' }, ESPERA);
    expect(marcada('Top geral')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Top da semana' }));
    await waitFor(() => expect(marcada('Criador')).toBe('true')); // a escolha de dentro da semana também continua
    fireEvent.click(screen.getByRole('link', { name: 'Placar' }));
    await waitFor(() => expect(marcada('Engajador')).toBe('true'));
    expect(marcada('Top da semana')).toBe('true');
  });
});

describe('Prêmios: o mais perto no cartão e os outros em lista', () => {
  it('com saldo, "Resgatar" é secundário (a lista não vira uma fileira de primários); sem saldo, só o texto do que falta', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const linha = (nome) => [...container.querySelectorAll('.premios__lista > li')].find((l) => l.textContent.includes(nome));
    expect(within(linha('Kit de adesivos')).getByRole('button', { name: 'Resgatar Kit de adesivos' }).classList.contains('btn--secundario')).toBe(true);
    expect(within(linha('Camiseta EngajaDev')).queryByRole('button')).toBeNull();
    expect(linha('Camiseta EngajaDev').querySelector('.premios__acao').textContent).toBe('Faltam 220 pontos');
  });

  it('a barra só aparece no cartão', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const barras = screen.getAllByRole('progressbar', { name: /^Progresso até/ });
    expect(barras).toHaveLength(1);
    expect(container.querySelector('.premios__cartao').contains(barras[0])).toBe(true);
  });

  it('o prêmio mais perto do saldo vem antes de todos, num destaque só dele, com quanto falta', async () => {
    const { container } = abrir('/premios');
    const destaque = await screen.findByRole('region', { name: 'Curso de testes automatizados' }, ESPERA);
    expect(destaque.textContent).toMatch(/Faltam 120 pts\. Bastam 40 comentários \(\+3 cada\)/);
    expect(within(destaque).getByRole('link', { name: 'Ganhar pontos' }).getAttribute('href')).toBe('/feed');
    expect(destaque.compareDocumentPosition(container.querySelector('.premios__lista')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'Curso de testes automatizados' })).toHaveLength(1);
  });

  it('as abas são abas: a seta troca, o painel leva o nome da aberta e o pedido não repete no catálogo', async () => {
    abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    expect(screen.queryByText('Últimos resgates')).toBeNull();
    const catalogo = screen.getByRole('tab', { name: 'Catálogo' });
    catalogo.focus();
    fireEvent.keyDown(catalogo, { key: 'ArrowRight' });
    const painel = screen.getByRole('tabpanel', { name: 'Meus resgates' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Meus resgates', selected: true }));
    expect(within(painel).getAllByRole('listitem')).toHaveLength(2);
  });

  it('sem catálogo: título curto, sem abas nem filtro; Meus resgates abre pelo cartão, e o foco acompanha a ida e a volta', async () => {
    abrir('/premios?estado=sem-premios');
    fireEvent.click(await screen.findByRole('button', { name: 'Meus resgates' }, ESPERA));
    const aba = screen.getByRole('tab', { name: 'Meus resgates', selected: true });
    await waitFor(() => expect(document.activeElement).toBe(aba));
    expect(screen.getByText('Você ainda não resgatou')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Catálogo' }));
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByLabelText('Buscar prêmio')).toBeNull();
    const titulo = screen.getByRole('heading', { level: 1, name: 'Prêmios' });
    await waitFor(() => expect(document.activeElement).toBe(titulo));
  });

  it('a janela abre com o foco no título (Enter repetido não confirma) e o devolve ao botão ao fechar', async () => {
    abrir('/premios');
    const botao = await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    botao.focus();
    fireEvent.click(botao);
    const janela = screen.getByRole('dialog', { name: 'Resgatar Kit de adesivos?' });
    expect(document.activeElement).toBe(within(janela).getByRole('heading', { name: 'Resgatar Kit de adesivos?' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(document.activeElement).toBe(botao));
  });
});

// Foco que não se perde quando a tela troca sem trocar de rota, foco visível no contraste alto, Admin sem rolar
// para o lado em 320 e com o espaçamento de texto da 1.4.12, Responder livre da barra de comentar, um rótulo só na
// caixa dos termos, botões que quebram linha com letra grande e alvos de toque de 44.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';

const ESPERA = { timeout: 3000 };
const css = (arquivo) => fs.readFileSync(path.resolve(__dirname, '../estilos', arquivo), 'utf8');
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

const focado = () => document.activeElement;
const esperarFocoNoTitulo = (id, texto) =>
  waitFor(() => {
    expect(focado().id).toBe(id);
    expect(focado().tagName).toBe('H1');
    expect(focado().textContent).toBe(texto);
  }, ESPERA);

describe('Postar: o foco vai ao título quando a tela troca', () => {
  const colarLink = async () => {
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'dev.to/ana/filas' } });
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    return screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA);
  };

  it('o h1 do Postar tem id e aceita foco só por script (tabIndex -1)', () => {
    abrir('/postar');
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.id).toBe('titulo-postar');
    expect(h1.getAttribute('tabindex')).toBe('-1');
  });

  it('"Conferir o post" leva o foco ao título do passo 2, e "Passo anterior" ao do passo 1', async () => {
    abrir('/postar');
    const conferir = await colarLink();
    conferir.focus();
    fireEvent.click(conferir);
    await esperarFocoNoTitulo('titulo-postar', 'Confira e publique');
    const anterior = screen.getByRole('button', { name: /passo anterior/i });
    anterior.focus();
    fireEvent.click(anterior);
    await esperarFocoNoTitulo('titulo-postar', 'Cole o link do seu post');
    expect(focado()).not.toBe(document.body);
  });

  it('depois de publicar o foco vai a "Seu post está no feed", e "Postar outro" volta a "Cole o link do seu post"', async () => {
    abrir('/postar');
    fireEvent.click(await colarLink());
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await esperarFocoNoTitulo('titulo-postar', 'Seu post está no feed');
    const outro = screen.getByRole('button', { name: /postar outro/i });
    outro.focus();
    fireEvent.click(outro);
    await esperarFocoNoTitulo('titulo-postar', 'Cole o link do seu post');
  });

  it('"Prévia pronta" entra numa região viva que fica sempre na tela', async () => {
    const { container } = abrir('/postar');
    const regiao = [...container.querySelectorAll('p.sr-only[role="status"]')].find((p) => p.closest('main'));
    expect(regiao).toBeTruthy();
    expect(regiao.textContent).toBe('');
    await colarLink();
    expect(regiao.textContent).toBe('Prévia pronta. Pode conferir o post.');
  });
});

describe('Marcar todas como lidas: o foco não cai no body', () => {
  it('na página, o foco vai ao h1 "Notificações" e a ação é anunciada', async () => {
    abrir('/notificacoes');
    const botao = await screen.findByRole('button', { name: /marcar todas como lidas/i }, ESPERA);
    botao.focus();
    fireEvent.click(botao);
    await esperarFocoNoTitulo('titulo-notificacoes', 'Notificações');
    expect(botao.disabled).toBe(true);
    expect(document.querySelector('.avisos[role="status"]').textContent).toMatch(/todas as notificações marcadas como lidas/i);
  });

  it('no painel do sino, o foco vai ao h2 do painel, dentro do modal', async () => {
    abrir('/carteira');
    fireEvent.click(screen.getByRole('button', { name: /notificações: 3 novas/i }));
    const painel = screen.getByRole('dialog', { name: /notificações/i });
    const titulo = within(painel).getByRole('heading', { level: 2, name: /notificações/i });
    expect(titulo.getAttribute('tabindex')).toBe('-1');
    const botao = within(painel).getByRole('button', { name: /marcar todas como lidas/i });
    botao.focus();
    fireEvent.click(botao);
    expect(focado()).toBe(titulo);
    expect(painel.contains(focado())).toBe(true);
    expect(botao.disabled).toBe(true);
  });
});

describe('Troca de tela anunciada (SPA)', () => {
  it('a carga da página não anuncia; ir do Feed ao Placar pelo menu anuncia "Placar"', async () => {
    const { container } = abrir('/feed');
    const anuncio = () => [...container.querySelectorAll('p.sr-only[role="status"]')].find((p) => !p.closest('main'));
    expect(anuncio().textContent).toBe('');
    await act(async () => {
      fireEvent.click(screen.getAllByRole('link', { name: /^placar$/i })[0]);
    });
    expect(anuncio().textContent).toBe('Placar');
  });

  it('abrir e fechar a gaveta do post no feed não é troca de tela', async () => {
    const { container } = abrir('/feed');
    const anuncio = () => [...container.querySelectorAll('p.sr-only[role="status"]')].find((p) => !p.closest('main'));
    const link = (await screen.findAllByRole('link', { name: /como cortei 40%/i }, ESPERA)).find((a) => a.getAttribute('href') === '/feed/p/build-monorepo');
    await act(async () => {
      fireEvent.click(link);
    });
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(anuncio().textContent).toBe('');
    await act(async () => {
      fireEvent.click(within(gaveta).getAllByRole('button', { name: /fechar/i })[0]);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), ESPERA);
    expect(anuncio().textContent).toBe('');
  });
});

describe('Caixa dos termos com um rótulo só', () => {
  it('a caixa tem um <label> (o alvo de 44) e o nome vem do texto com os links, por aria-labelledby', async () => {
    abrir('/cadastro');
    const caixa = await screen.findByRole('checkbox', { name: /li e aceito os termos de uso e a política de privacidade/i }, ESPERA);
    expect(caixa.labels).toHaveLength(1);
    expect(caixa.labels[0].classList.contains('caixa-marcar__alvo')).toBe(true);
    expect(caixa.getAttribute('aria-labelledby')).toBe('cad-termos-texto');
    const texto = document.getElementById('cad-termos-texto');
    expect(texto.tagName).toBe('P');
    expect(within(texto).getByRole('link', { name: 'Termos de uso' })).toBeTruthy();
  });

  it('a amostra da /padrao segue o mesmo modelo', async () => {
    abrir('/padrao');
    const caixa = await screen.findByRole('checkbox', { name: /caixa de marcar/i }, { timeout: 8000 });
    expect(caixa.labels).toHaveLength(1);
    expect(caixa.getAttribute('aria-labelledby')).toBe('ds-marcar-texto');
  });
});

describe('Marcação: selos do Placar e página não encontrada', () => {
  it('os selos de variação não usam aria-label em <span>: o leitor lê "subiu", "caiu" ou "manteve a posição"', async () => {
    const { container } = abrir('/placar');
    await waitFor(() => expect(container.querySelectorAll('.selo--variacao').length).toBeGreaterThan(0), ESPERA);
    const selos = [...container.querySelectorAll('.selo--variacao')];
    const textos = selos.map((s) => s.querySelector('.sr-only').textContent);
    expect(textos.some((t) => t.startsWith('subiu'))).toBe(true);
    expect(textos.some((t) => t.startsWith('caiu'))).toBe(true);
    for (const s of selos) {
      expect(s.hasAttribute('aria-label')).toBe(false);
      expect(s.querySelector('.sr-only').textContent).toMatch(/^(subiu \d+|caiu \d+|manteve a posição)$/);
      expect(s.querySelector('[aria-hidden="true"]').textContent).toMatch(/^(▲ \d+|▼ \d+|=)$/);
    }
  });

  it('a página não encontrada tem o título visível como h1, sem h1 escondido', async () => {
    const { container } = abrir('/essa-pagina-nao-existe');
    const h1 = await screen.findByRole('heading', { level: 1 }, ESPERA);
    expect(h1.textContent).toBe('Essa página não existe');
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1.sr-only')).toBeNull();
  });
});

describe('CSS: foco no contraste alto, 320 px, 1.4.12, barra de comentar e alvos de toque', () => {
  it('todo anel de foco tem um contorno transparente, que o modo de contraste alto pinta', () => {
    const base = css('base.css');
    expect(regra(base, ':focus-visible')).toMatch(/outline: var\(--anel\) solid transparent;/);
    expect(regra(css('componentes.css'), '.campo__caixa:focus-within')).toMatch(/outline: var\(--anel\) solid transparent;/);
    const telas = css('telas.css');
    expect(regra(telas, '.comentar-caixa:focus-within')).toMatch(/outline: var\(--anel\) solid transparent;/);
    expect(regra(telas, '.comentar-barra__campo:focus')).toMatch(/outline: var\(--anel\) solid transparent;/);
    expect(regra(telas, '.linha-post .card-post__link:focus-visible::after')).toMatch(/outline: var\(--anel\) solid transparent;/);
    // o campo dentro da caixa e o link do feed não ganham um segundo contorno
    expect(regra(css('componentes.css'), '.campo__caixa input:focus-visible, .campo__caixa textarea:focus-visible')).toMatch(/outline: none;/);
    expect(regra(telas, '.linha-post .card-post__link:focus-visible')).toMatch(/outline: none;/);
  });

  it('botões quebram linha (letra grande) e a barra do Admin desce os botões em vez de rolar para o lado', () => {
    const componentes = css('componentes.css');
    expect(regra(componentes, '.btn')).toMatch(/white-space: normal; text-align: center;/);
    expect(regra(componentes, '.saldo-chip')).toMatch(/flex-wrap: wrap; white-space: normal;/);
    expect(componentes).toMatch(/\.saldo-chip > span \{ flex: 0 1 auto; \}/);
    const telas = css('admin-regras.css');
    expect(regra(telas, '.barra-aplicar__botoes')).toMatch(/flex-wrap: wrap; justify-content: flex-end;/);
    expect(css('tokens.css')).toMatch(/@custom-media --bp-janela-baixa \(max-height: 499px\);/);
    expect(telas).toMatch(/@media \(--bp-janela-baixa\) \{ \.barra-aplicar \{ position: static; \} \}/);
  });

  it('o corpo da gaveta para o item focado acima da barra de comentar', () => {
    expect(regra(css('componentes.css'), '.gaveta--leve .gaveta__corpo')).toMatch(/scroll-padding-bottom: calc\(var\(--altura-campo\) \+ var\(--e-8\) \* 2\);/);
  });

  it('os botões do menu da conta (Sair e os outros três) têm 44 de altura e a largura do próprio texto, no mínimo', () => {
    expect(css('tokens.css')).toMatch(/--altura-secundario: (?:4[4-9]|[5-9]\d)px;|--altura-secundario: var\(--toque\);/);
    expect(regra(css('componentes.css'), '.btn--secundario')).toMatch(/min-height: var\(--altura-secundario\); padding: 0 var\(--e-5\);/);
    expect(regra(css('telas.css'), '.menu-conta')).toMatch(/repeat\(2, minmax\(max-content, 1fr\)\)/);
  });

  it('Ver placar, Colar, Entrar e o avatar do topo têm 44 de largura clicável', () => {
    const componentes = css('componentes.css');
    expect(regra(componentes, '.btn--texto')).toMatch(/min-width: var\(--toque\);/);
    // o Ver placar fica dentro de .linha, onde .linha > * zera o min-width: a regra mais específica devolve os 44
    expect(regra(componentes, '.linha > .btn--texto')).toMatch(/min-width: var\(--toque\);/);
    expect(regra(componentes, '.campo__acao')).toMatch(/min-width: var\(--toque\);/);
    expect(regra(css('telas.css'), '.troca-entrada .link-toque')).toMatch(/min-width: var\(--toque\);/);
    // o avatar só aparece no desktop (inline-flex dentro do @media); fora dele é display: none
    expect(componentes).toMatch(/@media \(--bp-desktop\) \{\s+\.menu \{ display: flex; \}\s+\.avatar-link \{ display: inline-flex; align-items: center; justify-content: center; min-width: var\(--toque\); min-height: var\(--toque\); \}/);
    expect(regra(css('padrao.css'), '.ds-indice-telas .link-toque')).toMatch(/margin-block: 0;/);
  });

  it('a marca do topo e os nomes curtos do índice de telas têm 44 de largura clicável', () => {
    // em 320 a marca mostra só o ícone (32 px): o mínimo de 44 vale para o link inteiro
    expect(regra(css('componentes.css'), '.marca')).toMatch(/min-width: var\(--toque\);/);
    expect(regra(css('padrao.css'), '.ds-indice-telas .link-toque')).toMatch(/min-width: var\(--toque\);/);
  });
});

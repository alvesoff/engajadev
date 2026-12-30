// Modelos de página: toda tela usa um dos modelos (o Feed e o Histórico têm o próprio), e no código (e no celular) a lateral vem depois do principal.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import NaoEncontrada from '../paginas/NaoEncontrada.jsx';

afterEach(cleanup);

function abrir(rota) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <ProvedorEstado>
        <App />
      </ProvedorEstado>
    </MemoryRouter>,
  );
}

const TELAS = [
  ['/', 'entrar'],
  ['/entrar', 'entrar'],
  ['/cadastro', 'entrada'],
  ['/feed', 'posts'], // uma coluna de capas, da largura delas
  ['/placar', 'coluna'], // a coluna do Feed
  ['/premios', 'coluna'],
  ['/carteira', 'coluna'],
  ['/admin/regras', 'coluna'],
  ['/admin/resgates', 'coluna'],
  ['/admin/denuncias', 'coluna'],
  ['/admin/premios', 'coluna'],
  ['/postar', 'modelo--passos'],
  ['/p/build-monorepo', 'coluna'],
  ['/u/biaramos', 'modelo--conteudo'],
  ['/notificacoes', 'coluna'],
  ['/padrao', 'modelo--conteudo'],
  ['/essa-pagina-nao-existe', 'coluna'],
];

describe('Modelos de página', () => {
  it.each(TELAS)('%s usa o modelo %s', (rota, modelo) => {
    const { container } = abrir(rota);
    expect(container.querySelector(`.${modelo}`)).not.toBeNull();
  });

  it('na grade, o conteúdo principal vem sempre antes da coluna lateral', () => {
    for (const [rota] of TELAS) {
      const { container } = abrir(rota);
      container.querySelectorAll('.modelo__grade').forEach((g) => {
        expect(g.firstElementChild.classList.contains('modelo__principal')).toBe(true);
        expect(g.lastElementChild.classList.contains('modelo__lateral')).toBe(true);
      });
      cleanup();
    }
  });

  it('"Voltar" fica acima do título no post; o Histórico fecha no mesmo coração que o abre', () => {
    const { container } = abrir('/p/build-monorepo');
    const voltar = container.querySelector('.modelo__voltar');
    expect(voltar).not.toBeNull();
    expect(container.querySelector('.modelo').firstElementChild).toBe(voltar);
    cleanup();
    abrir('/notificacoes'); // o Histórico não tem "Voltar": o coração do cabeçalho, que o abriu, fecha
    expect(screen.getByRole('heading', { level: 1, name: 'Histórico' })).toBeTruthy();
    expect(within(screen.getByRole('banner')).getAllByRole('link', { name: /^Histórico/, hidden: true }).length).toBeGreaterThan(0);
  });
});

describe('No computador, a lista de outras telas fica ao lado do recado', () => {
  const destinos = (nome) => within(screen.getByRole('navigation', { name: nome, hidden: true })).getAllByRole('link', { hidden: true }).map((a) => a.getAttribute('href'));
  it('na página que não existe sem conta, só com telas que abrem sem conta', () => {
    render(<MemoryRouter><NaoEncontrada semConta /></MemoryRouter>);
    expect(destinos('Talvez você procurasse')).toEqual(['/cadastro', '/esqueci-senha', '/termos', '/privacidade']);
  });
  it('no Histórico sem nada, em tela inteira', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText('Nada por aqui ainda');
    expect(destinos('Outras telas')).toEqual(['/feed', '/placar', '/premios', '/carteira']);
  });
});

describe('"Voltar" é só texto, sem seta', () => {
  it('na página que não existe sem conta e nas telas de dentro', () => {
    window.history.pushState({}, ''); // com tela anterior, a página sem conta mostra o "Voltar"
    const semConta = render(<MemoryRouter><NaoEncontrada semConta /></MemoryRouter>);
    const voltar = within(semConta.container).getByRole('button', { name: 'Voltar' });
    expect(voltar.querySelector('svg')).toBeNull();
    cleanup();
    for (const rota of ['/p/build-monorepo', '/postar', '/conta']) {
      const link = abrir(rota).container.querySelector('.modelo__voltar');
      expect(link.textContent).toMatch(/^Voltar/);
      expect(link.querySelector('svg')).toBeNull();
      cleanup();
    }
  });
});

describe('Formulário em passos', () => {
  it('no Postar link a barra de passos é o primeiro item do bloco do formulário e há uma saída só', () => {
    const { container, getAllByText, queryByText } = abrir('/postar');
    const formulario = container.querySelector('.modelo-passos__formulario');
    expect(formulario.firstElementChild.classList.contains('passos')).toBe(true);
    expect(container.querySelector('.modelo-passos__previa .passos')).toBeNull();
    expect(container.querySelector('.modelo').firstElementChild.classList.contains('modelo__voltar')).toBe(true);
    expect(getAllByText('Voltar ao feed')).toHaveLength(1);
    expect(queryByText('Cancelar')).toBeNull();
  });

  it('no Cadastro a mesma barra de passos fica no topo do cartão do formulário', () => {
    for (const etapa of [1, 2, 3]) {
      const { container } = abrir(`/cadastro?etapa=${etapa}`);
      const cartao = container.querySelector('.form-entrada');
      expect(cartao.firstElementChild.classList.contains('passos')).toBe(true);
      expect(cartao.querySelector('[aria-current="step"]').textContent).toContain(['Sua conta', 'Seu perfil', 'Primeiro post'][etapa - 1]);
      cleanup();
    }
  });

  it('a barra de passos traz "Passo N de 3" só no passo atual e o nome de todos os passos (para leitor de tela)', () => {
    for (const etapa of [1, 2, 3]) {
      const { container } = abrir(`/cadastro?etapa=${etapa}`);
      const contagens = container.querySelectorAll('.passos .passos__contagem');
      expect(contagens).toHaveLength(1);
      expect(contagens[0].textContent).toBe(`Passo ${etapa} de 3`);
      expect(contagens[0].closest('.passos__item').getAttribute('aria-current')).toBe('step');
      expect(container.querySelectorAll('.passos .passos__nome')).toHaveLength(3);
      cleanup();
    }
    const { container } = abrir('/postar');
    expect(container.querySelector('.passos__contagem').textContent).toBe('Passo 1 de 2');
  });

  it('no celular (menos de 480 px) os passos que não são o atual escondem o nome só na tela, com o breakpoint do token', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    const tokens = fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--bp-passos-compactos \(max-width: 479px\)/);
    const bloco = css.slice(css.indexOf('@media (--bp-passos-compactos)'));
    expect(bloco).toMatch(/\.passos__item:not\(\.passos__item--atual\) \.passos__texto \{ position: absolute;/);
    expect(bloco).toMatch(/\.passos__contagem \{ display: block; \}/);
  });

  it('nada repetido: "Passo N de 3" aparece só na barra de passos, no Postar link e no Cadastro', () => {
    for (const rota of ['/postar', '/cadastro', '/cadastro?etapa=2', '/cadastro?etapa=3']) {
      const { container } = abrir(rota);
      const textos = [...container.querySelectorAll('body *')].filter((el) => el.children.length === 0 && /Passo [0-9] de [0-9]/.test(el.textContent));
      expect(textos).toHaveLength(1);
      expect(textos[0].classList.contains('passos__contagem')).toBe(true);
      cleanup();
    }
    const { container } = abrir('/postar');
    expect(container.querySelector('.cabecalho-pagina .rotulo')).toBeNull(); // o menu já diz "Postar"
  });

  it('o Postar link não diz "ao lado" (no celular a prévia vem embaixo) e o placeholder do link é curto', () => {
    const { container, queryByText } = abrir('/postar');
    expect(queryByText(/ao lado/i)).toBeNull();
    expect(container.querySelector('input[type="url"]').getAttribute('placeholder')).toBe('Cole o link do post');
  });
});

describe('Coluna lateral sempre à direita', () => {
  it.each(['/premios', '/u/biaramos', '/feed', '/placar', '/carteira', '/p/build-monorepo'])('%s: lateral à direita, sem variante de lado', (rota) => {
    const { container } = abrir(rota);
    container.querySelectorAll('.modelo__grade').forEach((g) => {
      expect(g.className).toBe('modelo__grade');
      expect(g.lastElementChild.classList.contains('modelo__lateral')).toBe(true);
    });
  });

  it('o CSS não tem mais a variante de lateral à esquerda', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).not.toMatch(/modelo__grade--esquerda/);
  });
});

describe('Vistoria do lote', () => {
  const ler = async (arq) => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    return fs.readFileSync(path.resolve(__dirname, arq), 'utf8');
  };

  it('Perfil: posts, seguidores e seguindo numa linha só, depois da bio, que quebra em vez de cortar', async () => {
    const { container } = abrir('/u/biaramos');
    const numeros = container.querySelector('.perfil-topo__numeros');
    expect([...numeros.children].map((li) => li.textContent.replace(/^[\d.,\s]+(mil|mi)?\s*/, ''))).toEqual(['posts', 'seguidores', 'seguindo']);
    expect(numeros.previousElementSibling.classList.contains('perfil-topo__bio')).toBe(true);
    expect((await screen.findByRole('link', { name: /pontos/ }, { timeout: 3000 })).getAttribute('href')).toBe('/placar'); // pontos e posição, na linha do Placar
    expect(await ler('../estilos/perfil-preto.css')).toMatch(/\.perfil-topo__numeros \{ display: flex; flex-wrap: wrap;/);
  });

  it('Prêmios: chips que quebram de linha e a busca ao lado deles a partir de 768', async () => {
    const { container } = abrir('/premios');
    const filtros = container.querySelector('.premios__filtros');
    expect(filtros.firstElementChild.classList.contains('chips')).toBe(true);
    expect(filtros.lastElementChild.classList.contains('campo')).toBe(true);
    const css = await ler('../estilos/premios.css');
    expect(await ler('../estilos/pontos.css')).toMatch(/\.pontos \.chips \{ flex-wrap: wrap;/);
    expect(css).toMatch(/\.premios__filtros \{ grid-template-columns: minmax\(0, 1fr\) var\(--largura-busca\);/);
  });

  it.each([1, 2, 3])('Cadastro passo %i: nada acima do título repete o passo', (etapa) => {
    const { container } = abrir(`/cadastro?etapa=${etapa}`);
    const titulo = container.querySelector('#titulo-cadastro');
    expect(titulo.previousElementSibling).toBeNull();
    expect(container.querySelector('.form-entrada').textContent.match(/Passo [0-9] de 3/g)).toHaveLength(1);
  });

  it('placeholders curtos: Título do Cadastro, @usuário e comentário; a auditoria confere placeholder maior que o campo', async () => {
    const { container } = abrir('/cadastro?etapa=3');
    expect(container.querySelector('#cad-post-titulo').getAttribute('placeholder')).toBe('Título do seu post');
    cleanup();
    const outro = abrir('/cadastro?etapa=2');
    for (const c of outro.container.querySelectorAll('input[placeholder]')) expect(c.getAttribute('placeholder').length).toBeLessThanOrEqual(24);
    cleanup();
    abrir('/feed/p/build-monorepo');
    const campo = (await screen.findByRole('dialog', {}, { timeout: 3000 })).querySelector('.comentar-barra__campo');
    expect(campo.getAttribute('placeholder')).toBe('Comentário: +3 pts');
    expect(campo.getAttribute('placeholder').length).toBeLessThanOrEqual(24);
    const audit = await ler('../../scripts/auditar-estouro.mjs');
    expect(audit).toMatch(/placeholder maior que o campo/);
  });
});

describe('/padrao no celular', () => {
  it('índice vertical com todas as seções, cada link levando a uma seção que existe', () => {
    const { container } = abrir('/padrao');
    const nav = container.querySelector('nav.ds-indice');
    const links = [...nav.querySelectorAll('ol.ds-indice__lista > li > a.ds-indice__link')];
    expect(links).toHaveLength(17); // lote 21: entrou a seção 13 · Post e comentários
    for (const a of links) expect(container.querySelector(a.getAttribute('href'))).not.toBeNull();
    expect(container.querySelector('#ds-modelos')).not.toBeNull();
    expect(container.querySelector('nav.chips[aria-label="Seções do padrão"]')).toBeNull();
  });

  it('o índice é uma coluna só no celular, com 44 px por item', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/padrao.css'), 'utf8');
    expect(css).toMatch(/\.ds-indice__lista \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.ds-indice__link \{[^}]*min-height: var\(--toque\);/);
  });
});

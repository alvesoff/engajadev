// Fluxos principais do site de demonstração.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { RANKING, PONTOS_SEMANA, EU, POSTS, REGRAS, pessoa, frasePlacar } from '../dados.js';

const ESPERA = { timeout: 3000 };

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

describe('Login', () => {
  it('mostra os erros dos campos e não entra com dados inválidos', () => {
    abrir('/entrar');
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(screen.getByText(/digite um e-mail válido/i)).toBeTruthy();
    expect(screen.getByText(/pelo menos 8 caracteres/i)).toBeTruthy();
  });

  it('entra e chega ao feed', async () => {
    abrir('/entrar');
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@exemplo.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'engaja2026' } });
    fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /para engajar hoje/i }, ESPERA)).toBeTruthy();
  });

  it('toda posição do pódio da Login (1º, 2º, 3º) usa a coluna fixa que não parte', () => {
    const { container } = abrir('/entrar');
    // v3: o placar da semana virou pódio; cada lugar tem avatar e depois a posição
    const numeros = [...container.querySelectorAll('.placar-mini__lista .placar-mini__posicao')];
    expect(numeros.length).toBe(3);
    for (const n of numeros) expect(n.classList.contains('indice-lista')).toBe(true);
  });
});

describe('Cadastro', () => {
  it('passa pelas 3 etapas e chega ao feed', async () => {
    abrir('/cadastro');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Ana Souza' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@exemplo.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'engaja2026' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'engaja2026' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    expect(screen.getByRole('heading', { level: 1, name: /conte o que você faz/i })).toBeTruthy();
    expect(screen.queryByText(/provisório/i)).toBeNull();
    fireEvent.change(screen.getByLabelText('Seu @usuario'), { target: { value: 'biaramos' } });
    fireEvent.change(screen.getByLabelText('LinkedIn'), { target: { value: 'instagram.com/ana' } });
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }));
    expect(screen.getByText(/@biaramos já está em uso/i)).toBeTruthy();
    expect(screen.getByText(/link do linkedin inválido/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Seu @usuario'), { target: { value: 'anasouza' } });
    fireEvent.change(screen.getByLabelText('LinkedIn'), { target: { value: 'linkedin.com/in/anasouza' } });
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /seu primeiro post/i })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'https://dev.to/ana/filas' } });
    fireEvent.change(document.getElementById('cad-post-titulo'), { target: { value: 'Filas no Node sem dor' } });
    fireEvent.change(screen.getByLabelText(/descrição curta/i), { target: { value: 'x'.repeat(520) } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(screen.getByText(/passou de 500 caracteres/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/descrição curta/i), { target: { value: 'Um jeito simples de processar filas.' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /para engajar hoje/i }, ESPERA)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Saldo 980 pontos. Abrir carteira' })).toBeTruthy(); // publicar não rende ponto (pontos.publicarPost = 0, igual ao backend)
  });
});

describe('Admin de regras (provisório)', () => {
  it('valida o valor e pede confirmação antes de aplicar', async () => {
    abrir('/admin/regras');
    expect(screen.getByRole('heading', { level: 1, name: /regras do jogo/i })).toBeTruthy();
    const comentar = screen.getByLabelText('Comentar um post');
    fireEvent.change(comentar, { target: { value: '5000' } });
    expect(screen.getByText(/use um valor entre 0 e 1\.000/i)).toBeTruthy();
    // valor inválido: fora do resumo e Aplicar desativado
    const resumo = screen.getByRole('heading', { name: /mudanças não aplicadas/i }).closest('section');
    expect(within(resumo).queryByText(/5000/)).toBeNull();
    screen.getAllByRole('button', { name: /revisar e aplicar/i }).forEach((b) => expect(b.disabled).toBe(true));
    fireEvent.click(screen.getAllByRole('button', { name: /revisar e aplicar/i })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.change(comentar, { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Posts por dia'), { target: { value: '6' } });
    fireEvent.click(screen.getAllByRole('button', { name: /revisar e aplicar/i })[0]);
    const dialogo = screen.getByRole('dialog', { name: /aplicar as novas regras/i });
    // a unidade aparece uma vez, junto do valor
    expect(within(dialogo).getByText('Posts por dia')).toBeTruthy();
    expect(within(dialogo).getByText('5 → 6 por dia')).toBeTruthy();
    expect(within(dialogo).queryByText(/\(por dia\)/)).toBeNull();
    fireEvent.click(within(dialogo).getByRole('button', { name: /aplicar regras/i }));
    expect(await screen.findByText(/regras aplicadas · 2 mudanças/i, {}, ESPERA)).toBeTruthy();
  });
});

describe('Cadastro · etapa 2 (provisória)', () => {
  it('a stack só tem tecnologias: cargos não se repetem nela', () => {
    abrir('/cadastro?etapa=2');
    const cargos = screen.getAllByRole('group', { name: 'Cargo ou área' })[0];
    const stack = screen.getByRole('group', { name: /sua stack principal/i });
    const nomesCargo = within(cargos).getAllByRole('button').map((b) => b.textContent);
    within(stack).getAllByRole('button').forEach((b) => expect(nomesCargo).not.toContain(b.textContent));
  });
});

describe('Feed e detalhe', () => {
  it('abre a gaveta do post e o link para a página inteira', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(within(gaveta).getByRole('heading', { name: /como cortei 40%/i })).toBeTruthy();
    fireEvent.click(within(gaveta).getByRole('button', { name: /abrir em página inteira/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /como cortei 40%/i }, ESPERA)).toBeTruthy();
    expect(screen.getAllByText(/pontos deste post/i).length).toBeGreaterThan(0);
  });

  it('curtir soma 1 ponto no saldo do topo', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(screen.getByRole('link', { name: 'Saldo 980 pontos. Abrir carteira' })).toBeTruthy();
    fireEvent.click(within(gaveta).getByRole('button', { name: /^curtir,/i }));
    expect(screen.getByRole('link', { name: 'Saldo 981 pontos. Abrir carteira' })).toBeTruthy();
  });
});

describe('Postar link', () => {
  it('reconhece o link e avança de Colar para Conferir e publicar', async () => {
    abrir('/postar');
    const continuar = screen.getByRole('button', { name: /^conferir o post$/i });
    expect(continuar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
    expect(screen.getByText(/linkedin reconhecido/i)).toBeTruthy();
    await screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: /^conferir o post$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /confira e publique/i })).toBeTruthy();
  });

  it('avisa quando o link não é de uma rede aceita', () => {
    abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'https://exemplo.com/post' } });
    expect(screen.getByText(/não é de um post público/i)).toBeTruthy();
  });
});

describe('Prêmios', () => {
  it('confirma um resgate e desconta do saldo', async () => {
    abrir('/premios');
    fireEvent.click(await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA));
    fireEvent.click(screen.getByRole('button', { name: /confirmar resgate/i }));
    expect(screen.getByRole('dialog', { name: /resgate confirmado/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Saldo 680 pontos. Abrir carteira' })).toBeTruthy();
  });
});

describe('Navegação e padrão', () => {
  const telas = [
    ['/placar', /^placar$/i],
    ['/rankings', /^placar$/i],
    ['/premios', /troque seus pontos/i],
    ['/carteira', /carteira de pontos/i],
    ['/u/biaramos', /bia ramos/i],
    ['/padrao', /padrão visual/i],
  ];
  it.each(telas)('%s tem um único título de página', (rota, nome) => {
    abrir(rota);
    const titulos = screen.getAllByRole('heading', { level: 1 });
    expect(titulos).toHaveLength(1);
    expect(titulos[0].textContent).toMatch(nome);
  });

  it.each(['/feed', '/placar', '/carteira', '/entrar', '/cadastro', '/cadastro?etapa=2', '/cadastro?etapa=3'])('%s não mostra bastidor ao usuário (padrão visual, admin, provisório)', (rota) => {
    const { container } = abrir(rota);
    expect(container.querySelector('a[href="/padrao"]')).toBeNull();
    expect(container.querySelector('a[href="/admin/regras"]')).toBeNull();
    expect(container.querySelector('.alerta--provisorio')).toBeNull();
    expect(screen.queryByText(/padrão visual|regras \(admin\)|provisório/i)).toBeNull();
  });

  it('/padrao e /admin/regras continuam abertos pelo endereço, para o time', () => {
    abrir('/padrao');
    expect(screen.getByRole('heading', { level: 1, name: /padrão visual/i })).toBeTruthy();
    cleanup();
    abrir('/admin/regras');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('o menu leva a todas as telas', () => {
    abrir('/feed');
    const menu = screen.getAllByRole('navigation', { name: /menu principal/i })[0];
    for (const nome of ['Feed', 'Postar', 'Placar', 'Prêmios', 'Carteira']) {
      expect(within(menu).getByRole('link', { name: new RegExp(nome) })).toBeTruthy();
    }
  });

  it('o placar não repete o top 3: o pódio tem 1º a 3º e a lista começa no 4º', async () => {
    abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    const posicoes = [...document.querySelectorAll('.placar-lista .linha-ranking__pos')].map((e) => e.textContent);
    expect(posicoes).toEqual(['04', '05', '06', '07', '08', '09', '10']);
    expect(document.querySelectorAll('.podio__lugar')).toHaveLength(3);
    for (const perto of document.querySelectorAll('.lista-ranking--perto')) {
      expect(perto.closest('section').querySelector('h2').textContent).toMatch(/^Sua posição/); // "Perto de você" fica dentro de "Sua posição"
    }
  });

  it('fora do top 3, a sua linha é o destaque azul na própria lista', async () => {
    abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    fireEvent.click(screen.getAllByRole('button', { name: /criador/i })[0]);
    const eu = document.querySelectorAll('.placar-lista .lista-ranking .linha-ranking--eu');
    expect(eu).toHaveLength(1);
    expect(eu[0].querySelector('.linha-ranking__pos').textContent).toBe('10');
  });

  it('o selo de variação tem largura fixa (token) para alinhar os avatares', async () => {
    abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    const selos = document.querySelectorAll('.lista-ranking .selo');
    expect(selos.length).toBeGreaterThan(0);
    selos.forEach((s) => expect(s.classList.contains('selo--variacao')).toBe(true));
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.selo--variacao \{ justify-content: center; min-width: var\(--largura-variacao\); \}/);
  });

  it('"Como ganhar pontos" com +1, +3, +1 e +2 fica na Carteira e na lateral do Placar; não no Feed nem nos Prêmios', async () => {
    for (const rota of ['/premios', '/feed']) {
      const { unmount } = abrir(rota);
      await screen.findAllByRole('heading', { level: 1 }, ESPERA);
      expect(screen.queryByRole('heading', { name: /como ganhar pontos/i })).toBeNull();
      unmount();
    }
    abrir('/carteira');
    const titulo = await screen.findByRole('heading', { name: /como ganhar pontos/i }, ESPERA);
    const bloco = titulo.closest('section');
    for (const acao of [/curtir um post/i, /comentar um post/i, /receber uma curtida/i, /receber um comentário/i]) expect(within(bloco).getByText(acao)).toBeTruthy();
  });

  it('mostra os estados de erro e vazio pelo endereço', async () => {
    abrir('/placar?estado=erro');
    expect(await screen.findByRole('button', { name: /tentar de novo/i })).toBeTruthy();
    cleanup();
    abrir('/feed?estado=vazio');
    expect(await screen.findByText(/nenhum post por aqui ainda/i)).toBeTruthy();
  });

  it('placar vazio ou com erro não mostra "Sua posição" nem quanto falta', async () => {
    for (const estado of ['vazio', 'erro']) {
      abrir(`/placar?estado=${estado}`);
      await screen.findByRole('heading', { level: 1, name: 'Placar' }, ESPERA);
      await screen.findByText(estado === 'vazio' ? /ninguém pontuou ainda/i : /não deu para carregar o placar/i, {}, ESPERA);
      expect(screen.queryByRole('heading', { name: /sua posição/i })).toBeNull();
      expect(screen.queryByText(/faltam .* para passar/i)).toBeNull();
      cleanup();
    }
  });

  it('pódio: a posição fica só no degrau, sem selo numerado no avatar; pontos da lista numa linha', async () => {
    const { container } = abrir('/placar');
    await screen.findAllByRole('heading', { name: /sua posição/i }, ESPERA);
    expect(container.querySelectorAll('.podio__num').length).toBe(0);
    expect(container.querySelectorAll('.podio__degrau').length).toBe(3);
    const pts = container.querySelector('.linha-ranking__pts');
    expect(pts.textContent.replace(/\s+/g, ' ').trim()).toMatch(/^\d[\d.]* pts$/);
  });
});

describe('Notificações e avisos', () => {
  it('o sino abre o painel de notificações e não gera aviso', async () => {
    abrir('/carteira');
    const sino = screen.getByRole('button', { name: /notificações: 3 novas/i });
    for (let i = 0; i < 3; i++) {
      fireEvent.click(sino);
      if (i < 2) fireEvent.keyDown(document, { key: 'Escape' });
    }
    const painel = screen.getByRole('dialog', { name: /notificações/i });
    expect((await within(painel).findAllByText(/comentou no seu post/i, {}, ESPERA)).length).toBe(2);
    expect(within(painel).getByText('Hoje')).toBeTruthy();
    expect(document.querySelectorAll('.aviso')).toHaveLength(0);
  });

  it('no celular o sino leva à tela de notificações, e marcar todas apaga o ponto do sino', async () => {
    abrir('/feed');
    fireEvent.click(screen.getByRole('link', { name: /notificações: 3 novas/i }));
    expect(screen.getByRole('heading', { level: 1, name: /notificações/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /voltar/i })).toBeTruthy();
    expect(document.querySelector('.sino__ponto')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /marcar todas como lidas/i }, ESPERA));
    expect(document.querySelector('.sino__ponto')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^notificações$/i }).length).toBeGreaterThan(0);
  });

  it('tela de notificações: "3 não lidas." curto; no vazio e no erro, sem contagem e sem "Marcar todas"', async () => {
    abrir('/notificacoes');
    expect(await screen.findByText('3 não lidas.', {}, ESPERA)).toBeTruthy();
    cleanup();
    for (const estado of ['vazio', 'erro']) {
      abrir(`/notificacoes?estado=${estado}`);
      await screen.findByText(estado === 'vazio' ? /nenhuma notificação por aqui/i : /não deu para carregar as notificações/i, {}, ESPERA);
      expect(screen.queryByText(/não lidas/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /marcar todas como lidas/i })).toBeNull();
      cleanup();
    }
  });

  it('nenhum aviso se repete: no máximo 1 por vez', async () => {
    abrir('/u/biaramos');
    const curtir = await screen.findAllByRole('button', { name: /^curtir,/i }, ESPERA);
    curtir.slice(0, 3).forEach((b) => fireEvent.click(b));
    expect(document.querySelectorAll('.aviso')).toHaveLength(1);
  });

  it('mostra os estados da tela de notificações pelo endereço', async () => {
    abrir('/notificacoes?estado=vazio');
    expect(await screen.findByText(/nenhuma notificação por aqui/i)).toBeTruthy();
    cleanup();
    abrir('/notificacoes?estado=erro');
    expect(await screen.findByText(/não deu para carregar as notificações/i)).toBeTruthy();
  });
});

describe('Ajustes das notificações', () => {
  it('o painel não mostra título de grupo sem item', async () => {
    abrir('/carteira');
    fireEvent.click(screen.getByRole('button', { name: /notificações: 3 novas/i }));
    const painel = screen.getByRole('dialog', { name: /notificações/i });
    await within(painel).findAllByText(/comentou no seu post/i, {}, ESPERA);
    for (const secao of painel.querySelectorAll('section')) expect(secao.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(within(painel).queryByText('Antes')).toBeNull();
  });

  it('notificação do sistema usa o ícone do tipo, sem selinho', async () => {
    abrir('/notificacoes');
    await screen.findAllByText(/comentou no seu post/i, {}, ESPERA);
    const sistemas = document.querySelectorAll('.notif__sistema');
    expect([...sistemas].map((s) => s.dataset.tipo)).toEqual(['placar', 'pontos', 'premio']);
    for (const s of sistemas) expect(s.parentElement.querySelector('.notif__tipo')).toBeNull();
    expect(document.querySelector('.icone-quadro--ciano.notif__sistema')).toBeTruthy();
    expect(document.querySelector('.icone-quadro--ok.notif__sistema')).toBeTruthy();
  });

  it('o sino fica aberto (aria-expanded) enquanto o painel está aberto', () => {
    abrir('/carteira');
    const sino = screen.getByRole('button', { name: /notificações: 3 novas/i });
    expect(sino.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(sino);
    expect(sino.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sino.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Textos revisados', () => {
  it('feed vazio com o filtro "Todas" não fala em "nesta rede"', async () => {
    abrir('/feed?estado=vazio');
    expect(await screen.findByText(/quando alguém postar um link, ele aparece aqui/i, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/nesta rede/i)).toBeNull();
  });

  it('admin em português: "Espera entre ações" e "Mínimo para entrar no Top geral", sem "Cooldown" nem "Limiar"', async () => {
    abrir('/admin/regras');
    expect(await screen.findByText('Espera entre ações', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Mínimo para entrar no Top geral')).toBeTruthy();
    expect(screen.queryByText(/cooldown|limiar/i)).toBeNull();
  });

  it('notificações não dizem "Toque" (no desktop é clique) nem explicam o óbvio', async () => {
    abrir('/notificacoes');
    await screen.findByText('3 não lidas.', {}, ESPERA);
    expect(screen.queryByText(/toque/i)).toBeNull();
    expect(screen.queryByText(/abra uma notificação/i)).toBeNull();
  });

  it('cadastro enviado vazio: "Repita a senha." e requisitos da senha em vermelho, sem frase repetida', () => {
    abrir('/cadastro');
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    expect(screen.getByText('Repita a senha.')).toBeTruthy();
    expect(screen.queryByText(/as duas senhas precisam ser iguais/i)).toBeNull();
    expect(screen.queryByText(/a senha precisa de/i)).toBeNull();
    expect(screen.getByLabelText('Senha').getAttribute('aria-invalid')).toBe('true');
    const faltam = document.querySelectorAll('#cad-senha-requisitos li[data-erro="true"]');
    expect(faltam).toHaveLength(3);
  });

  it('cadastro com senhas diferentes diz que precisam ser iguais', () => {
    abrir('/cadastro');
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'engaja2026' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'engaja2027' } });
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    expect(screen.getByText('As duas senhas precisam ser iguais.')).toBeTruthy();
    expect(document.querySelectorAll('#cad-senha-requisitos li[data-erro="true"]')).toHaveLength(0);
  });
});

describe('Contraste e alvos de toque', () => {
  it('a barra de pontos curtindo e comentando da Carteira não usa vermelho', async () => {
    abrir('/carteira');
    const barra = await screen.findByRole('progressbar', { name: /pontos curtindo e comentando/i }, ESPERA);
    expect(barra.className).not.toMatch(/curtir|erro/);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(css).not.toMatch(/\.progresso--curtir/);
  });

  it('links no meio do texto e a caixa de marcar têm área de toque de 44 px', () => {
    abrir('/entrar');
    expect(document.querySelector('.legenda a[href="/cadastro"]').classList.contains('link-toque')).toBe(true);
    cleanup();
    abrir('/cadastro');
    for (const nome of ['Termos de uso', 'Política de privacidade']) expect(screen.getByRole('link', { name: nome }).classList.contains('link-toque')).toBe(true);
    expect(screen.getByRole('checkbox').parentElement.classList.contains('caixa-marcar__alvo')).toBe(true);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(css).toMatch(/\.link-toque \{ display: inline-block; padding-block: calc\(\(var\(--toque\) - 1lh\) \/ 2\);/);
    expect(css).toMatch(/\.caixa-marcar__alvo \{[^}]*width: var\(--toque\); height: var\(--toque\);/);
  });

  it('Termos e Privacidade do rodapé das telas de entrada e o link para o outro documento têm área de toque de 44 px', () => {
    for (const rota of ['/entrar', '/termos']) {
      abrir(rota);
      for (const nome of ['Termos', 'Privacidade', 'Termos de uso', 'Política de privacidade']) for (const l of screen.queryAllByRole('link', { name: nome })) expect(l.classList.contains('link-toque'), nome).toBe(true);
      cleanup();
    }
  });

  it('o título do card é a área clicável, com no mínimo 44 px', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.card-post__link::after \{[^}]*height: max\(100%, var\(--toque\)\);/);
    expect(css).toMatch(/\.subtitulo:has\(> \.card-post__link\) \{ position: relative; \}/);
  });
});

describe('Feed em dois painéis: "Para engajar hoje"', () => {
  const comLargura = (larga) => {
    window.matchMedia = (q) => ({ matches: larga && q.includes('min-width'), addEventListener() {}, removeEventListener() {} });
  };
  const linhaDe = (titulo) => screen.getByRole('heading', { name: titulo }).closest('article');
  afterEach(() => delete window.matchMedia);

  // O Post Destaque tira um post da fila; os testes da fila abrem sem ele (?destaque=nenhum) e os dele vêm no fim.
  const SO_FILA = '/feed?destaque=nenhum';

  it('abre em Hoje, com o progresso do dia sem contar o post da própria pessoa', async () => {
    const { container } = abrir(SO_FILA);
    expect(await screen.findAllByRole('article', {}, ESPERA)).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Hoje 6' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Você engajou em 0 de 5 posts de hoje\. Curtir e comentar rende 4 pts por post\./)).toBeTruthy();
    expect(container.querySelectorAll('.fila__cabeca .fila__progresso > span')).toHaveLength(5);
    expect(screen.queryByText(/vale até|sua semana|top da semana/i)).toBeNull();
  });

  it('cada linha diz o que falta e quanto rende, conforme o que a pessoa já fez', async () => {
    abrir(SO_FILA);
    await screen.findAllByRole('article', {}, ESPERA);
    const nada = linhaDe(/como cortei 40%/i);
    expect(within(nada).getByText('Bia Ramos')).toBeTruthy();
    expect(within(nada).getByText('LinkedIn · há 2 h')).toBeTruthy();
    expect(within(nada).getByText('Curtir e comentar · +4 pts')).toBeTruthy();
    expect(within(nada).getByRole('link').getAttribute('href')).toBe('/feed/p/build-monorepo');
    expect(within(linhaDe(/testes de contrato/i)).getByText('Falta curtir · +1 pt')).toBeTruthy();
    expect(within(linhaDe(/7 atalhos/i)).getByText('Falta comentar · +3 pts')).toBeTruthy();
    expect(within(linhaDe(/filas no node/i)).getByText('Seu post')).toBeTruthy();
  });

  it('"Todos" agrupa por dia, com Hoje primeiro; "Mais engajados" põe o post com mais pontos no alto', async () => {
    const { container } = abrir(SO_FILA);
    await screen.findAllByRole('article', {}, ESPERA);
    fireEvent.click(screen.getByRole('button', { name: 'Todos 11' }));
    expect([...container.querySelectorAll('.lista-feed__nome-dia')].slice(0, 2).map((h) => h.textContent)).toEqual(['Hoje · domingo, 6 de dezembro', 'Ontem · sábado, 5 de dezembro']);
    expect(screen.getAllByRole('article')).toHaveLength(11);
    fireEvent.click(screen.getByRole('button', { name: 'Mais engajados' }));
    const pontos = [...container.querySelectorAll('.linha-post .card-post__link')].map((a) => POSTS.find((p) => a.getAttribute('href').endsWith(`/${p.id}`))).map((p) => p.curtidas * REGRAS.pontos.curtir + p.comentarios * REGRAS.pontos.comentar);
    expect(pontos).toEqual([...pontos].sort((a, b) => b - a));
  });

  it('com espaço, o primeiro post já vem aberto ao lado; tocar em outro troca a leitura, sem gaveta', async () => {
    comLargura(true);
    abrir('/feed');
    const leitura = await screen.findByRole('region', { name: 'Post aberto' }, ESPERA);
    await within(leitura).findByRole('heading', { name: /como cortei 40%/i }, ESPERA);
    expect(within(leitura).getByRole('link', { name: /ler no linkedin/i }).getAttribute('target')).toBe('_blank');
    expect(within(leitura).getByText('1º no placar')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /testes de contrato/i }));
    expect(within(leitura).getByRole('heading', { name: /testes de contrato/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /testes de contrato/i }).getAttribute('aria-current')).toBe('true');
    expect(within(leitura).getByText('Você já comentou neste post.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('curtir e comentar no painel completa o post: a linha vira feita e o progresso do dia anda', async () => {
    comLargura(true);
    abrir('/feed/p/build-monorepo');
    const leitura = await screen.findByRole('region', { name: 'Post aberto' }, ESPERA);
    fireEvent.click(await within(leitura).findByRole('button', { name: 'Curtir, 48 curtidas' }, ESPERA));
    expect(within(linhaDaBia()).getByText('Falta comentar · +3 pts')).toBeTruthy();
    fireEvent.change(within(leitura).getByLabelText(/comentar no post de bia/i), { target: { value: 'O cache remoto resolveu o mesmo problema aqui.' } });
    fireEvent.click(within(leitura).getByRole('button', { name: /^comentar$/i }));
    expect(within(linhaDaBia()).getByText('Curtiu e comentou')).toBeTruthy();
    expect(screen.getByText(/Você engajou em 1 de 5 posts de hoje/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Saldo 984 pontos. Abrir carteira' })).toBeTruthy();
  });
  const linhaDaBia = () => document.querySelector('.fila a[href="/feed/p/build-monorepo"]').closest('article');

  it('Post Destaque no alto da fila: o post da semana com mais curtidas + comentários, com a contagem, em qualquer aba', async () => {
    abrir('/feed');
    const bloco = await screen.findByRole('region', { name: /destaque da semana/i }, ESPERA);
    expect(within(bloco).getByText('77 curtidas · 18 comentários')).toBeTruthy();
    expect(within(bloco).getByRole('link', { name: /7 atalhos do vs code/i }).getAttribute('href')).toBe('/feed/p/atalhos-vscode');
    expect(within(bloco).getByText('Falta comentar · +3 pts')).toBeTruthy();
    // há o que fazer: a ação é a pílula cheia; aberto ao lado, ela fica só em texto (o botão cheio é o do painel)
    expect(within(bloco).getByText('Falta comentar · +3 pts').className).toMatch(/post-destaque__acao--cheia/);
    // a semana começa na segunda: o post de "há 1 semana", com mais pontos que outros, não entra
    expect(within(bloco).queryByText(/rode só os testes afetados/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Todos 11' }));
    expect(within(screen.getByRole('region', { name: /destaque da semana/i })).getByRole('link', { name: /7 atalhos/i })).toBeTruthy();
  });

  it('o post do destaque não se repete na lista, em nenhuma aba, e só uma linha fica marcada como aberta', async () => {
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    const { container } = abrir('/feed');
    await screen.findByRole('region', { name: /destaque da semana/i }, ESPERA);
    for (const [aba, total] of [['Hoje 6', null], ['Todos 11', 11], ['Mais engajados', 11]]) {
      fireEvent.click(screen.getByRole('button', { name: aba }));
      const links = [...container.querySelectorAll('.fila .linha-post a')].map((a) => a.getAttribute('href'));
      expect(new Set(links).size).toBe(links.length);
      expect(links[0]).toBe('/feed/p/atalhos-vscode'); // o do bloco
      if (total) expect(links).toHaveLength(total); // bloco + lista = todos os posts, nenhum some
      expect(container.querySelectorAll('.fila .linha-post--aberto')).toHaveLength(1);
      const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    // em "Mais engajados" o primeiro é o destaque: é ele que abre no painel
    expect(container.querySelector('.post-destaque.linha-post--aberto')).toBeTruthy();
    expect(container.querySelector('.post-destaque__acao--cheia')).toBeNull();
  });

  it('a contagem do destaque muda junto com a curtida feita no painel ao lado', async () => {
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    abrir('/feed/p/atalhos-vscode');
    const bloco = await screen.findByRole('region', { name: /destaque da semana/i }, ESPERA);
    expect(within(bloco).getByText('77 curtidas · 18 comentários')).toBeTruthy();
    const leitura = screen.getByRole('region', { name: 'Post aberto' });
    fireEvent.click(within(leitura).getByRole('button', { name: /curti/i }));
    expect(await within(bloco).findByText('76 curtidas · 18 comentários', {}, ESPERA)).toBeTruthy();
  });

  it('sem destaque, o bloco diz o que aparece ali; no feed vazio e no erro ele some', async () => {
    abrir('/feed?destaque=nenhum');
    const bloco = await screen.findByRole('region', { name: /destaque da semana/i }, ESPERA);
    expect(within(bloco).getByText('Ainda sem destaque. O post desta semana com mais curtidas e comentários de outras pessoas aparece aqui.')).toBeTruthy();
    expect(within(bloco).queryByRole('article')).toBeNull();
    cleanup();
    abrir('/feed?estado=vazio');
    await screen.findByText('Nenhum post por aqui ainda', {}, ESPERA);
    expect(screen.queryByRole('region', { name: /destaque/i })).toBeNull();
  });

  it('filtro sem posts mostra o vazio da rede com "Ver todas as redes", que volta para todas', async () => {
    const doX = POSTS.filter((p) => p.plataforma === 'x');
    doX.forEach((p) => (p.plataforma = 'devto'));
    try {
      abrir(SO_FILA);
      await screen.findAllByRole('article', {}, ESPERA);
      const filtro = screen.getByLabelText('Filtrar por rede');
      fireEvent.change(filtro, { target: { value: 'x' } });
      expect(screen.getByText('Ninguém postou do X hoje')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /ver todas as redes/i }));
      expect(filtro.value).toBe('todas');
    } finally {
      doX.forEach((p) => (p.plataforma = 'x'));
    }
  });

  it('fim da fila: quanto ainda dá para ganhar hoje, os posts dos outros dias e Postar link', async () => {
    abrir(SO_FILA);
    // ainda falta curtir e comentar: não diz "Você viu tudo"
    const fim = await screen.findByRole('region', { name: 'Fim da lista de hoje' }, ESPERA);
    expect(within(fim).getByText('20 pts')).toBeTruthy();
    expect(within(fim).getByText('10 de 30 pts curtindo e comentando')).toBeTruthy();
    expect(within(fim).getByRole('link', { name: 'Postar link' }).getAttribute('href')).toBe('/postar');
    fireEvent.click(within(fim).getByRole('button', { name: 'Ver mais 5 posts' }));
    expect(screen.getByRole('button', { name: 'Todos 11' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: 'Fim da lista' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Ver mais/ })).toBeNull();
  });

  it('"Você viu tudo de hoje" só quando não falta curtir nem comentar em nenhum post de hoje', async () => {
    const antes = { curtidos: EU.curtidos, comentados: EU.comentados };
    const todos = POSTS.map((p) => p.id);
    Object.assign(EU, { curtidos: todos, comentados: todos });
    try {
      abrir(SO_FILA);
      expect(await screen.findByRole('region', { name: 'Você viu tudo de hoje' }, ESPERA)).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Fim da lista de hoje' })).toBeNull();
    } finally {
      Object.assign(EU, antes);
    }
  });

  it('com filtro de rede, o fim da fila diz que acabou naquela rede enquanto falta engajar em outra', async () => {
    const antes = { curtidos: EU.curtidos, comentados: EU.comentados };
    const feitos = POSTS.filter((p) => p.plataforma === 'instagram').map((p) => p.id);
    Object.assign(EU, { curtidos: feitos, comentados: feitos });
    try {
      abrir(SO_FILA);
      await screen.findByRole('region', { name: 'Fim da lista de hoje' }, ESPERA);
      const filtro = screen.getByLabelText('Filtrar por rede');
      fireEvent.change(filtro, { target: { value: 'instagram' } });
      expect(screen.getByRole('region', { name: 'Você viu tudo do Instagram hoje' })).toBeTruthy();
      expect(screen.queryByText('Você viu tudo de hoje')).toBeNull();
      fireEvent.change(filtro, { target: { value: 'linkedin' } });
      expect(screen.getByRole('region', { name: 'Fim da lista de hoje' })).toBeTruthy();
    } finally {
      Object.assign(EU, antes);
    }
  });

  it.each([
    [30, 30, /Você chegou ao limite de 30 pts de hoje/],
    [12, 0, /ganhos hoje, sem teto/],
  ])('fim da fila com %i pontos e teto %i', async (engajador, engajadorMax, frase) => {
    const antes = { ...EU.limites };
    Object.assign(EU.limites, { engajador, engajadorMax });
    try {
      abrir(SO_FILA);
      expect(within(await screen.findByRole('region', { name: 'Fim da lista de hoje' }, ESPERA)).getByText(frase)).toBeTruthy();
    } finally {
      Object.assign(EU.limites, antes);
    }
  });

  it('feed vazio: um só "Postar link" (o do vazio) e sem o painel de leitura', async () => {
    abrir('/feed?estado=vazio');
    await screen.findByText('Nenhum post por aqui ainda', {}, ESPERA);
    expect(screen.getAllByRole('link', { name: /postar link/i }).length).toBe(1);
    expect(screen.getByRole('list', { name: 'O caminho do seu post' })).toBeTruthy();
    // sem post não há o que filtrar
    expect(screen.queryByLabelText('Filtrar por rede')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Quais posts mostrar' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Post aberto' })).toBeNull();
  });

  it('feed com erro: o subtítulo não repete a mensagem de erro do card', async () => {
    abrir('/feed?estado=erro');
    await screen.findByText('Não deu para carregar o feed', {}, ESPERA);
    expect(screen.queryByText(/não carregaram/i)).toBeNull();
  });

  it('a prévia do Postar link é a mesma linha do feed; nela, só a prévia do link é clicável e abre o original em outra aba', async () => {
    const { container } = abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'dev.to/ana/filas' } });
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    const previa = container.querySelector('.previa');
    expect(within(previa).getByRole('heading', { name: /filas no node sem dor de cabeça/i })).toBeTruthy();
    expect(previa.querySelector('.linha-post')).toBeTruthy();
    const clicaveis = previa.querySelectorAll('a, button');
    expect(clicaveis).toHaveLength(1);
    expect(clicaveis[0].getAttribute('href')).toBe('https://dev.to/ana/filas');
    expect(clicaveis[0].target).toBe('_blank');
  });

  it('sem link, a prévia do Postar é a forma do post, parada e sem título inventado; buscando, a mesma forma pulsa', async () => {
    const { container } = abrir('/postar');
    const previa = () => container.querySelector('.previa');
    expect(previa().querySelector('.previa__forma--parada')).toBeTruthy();
    expect(previa().querySelectorAll('.esqueleto')).toHaveLength(3);
    expect(previa().textContent).toMatch(/O título e a descrição do seu post entram aqui\./);
    expect(container.querySelector('.modelo-passos__previa .estado')).toBeNull();
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'dev.to/ana/filas' } });
    expect(previa().querySelector('.previa__forma')).toBeTruthy();
    expect(previa().querySelector('.previa__forma--parada')).toBeNull();
  });

  it('o Cadastro segue com o aviso de sempre na prévia vazia', () => {
    const { container } = abrir('/cadastro?etapa=3');
    expect(container.querySelector('.previa__forma')).toBeNull();
    expect(screen.getByText('O card aparece aqui')).toBeTruthy();
  });
});

describe('Só o saldo no topo; posição só no Placar', () => {
  it('o topo mostra só o saldo, sem semana nem lugar', async () => {
    abrir('/feed');
    const chip = await screen.findByRole('link', { name: 'Saldo 980 pontos. Abrir carteira' }, ESPERA);
    expect(chip.textContent).not.toMatch(/semana|º/i);
  });

  it.each(['/feed', '/carteira', '/premios', '/postar'])('%s não mostra a sua posição (3º)', async (rota) => {
    const { container } = abrir(rota);
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/\b3º/);
  });

  it('o Placar continua mostrando a sua posição', async () => {
    const { container } = abrir('/placar');
    await screen.findAllByRole('heading', { name: /sua posição/i }, ESPERA);
    expect(container.textContent).toMatch(/3º/);
  });
});

describe('Regras de pontos fora da Carteira', () => {
  it('Prêmios mostra só catálogo e quantos dá para resgatar', async () => {
    const { container } = abrir('/premios');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).toMatch(/8 prêmios no catálogo · você já pode resgatar \d+/);
    expect(container.textContent).not.toMatch(/curtir vale|comentar vale/i);
  });

  it('o subtítulo do Placar não repete as regras', async () => {
    const { container } = abrir('/placar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/curtir vale|comentar vale/i);
  });
});

describe('Menu de 5 itens e barra do celular (decisão 4)', () => {
  it('o menu do topo tem Feed, Postar, Placar, Prêmios e Carteira, nessa ordem, e o perfil abre pelo avatar', () => {
    abrir('/feed');
    const menu = document.querySelector('nav.menu');
    expect([...menu.querySelectorAll('a')].map((a) => a.textContent.trim())).toEqual(['Feed', 'Postar', 'Placar', 'Prêmios', 'Carteira']);
    expect(screen.getByRole('link', { name: /^meu perfil/i }).getAttribute('href')).toMatch(/^\/u\//);
  });

  it('a barra do celular tem Feed, Placar, Postar, Carteira e Perfil', () => {
    abrir('/feed');
    const barra = document.querySelector('nav.barra-baixo');
    expect([...barra.querySelectorAll('a')].map((a) => a.textContent.trim())).toEqual(['Feed', 'Placar', 'Postar', 'Carteira', 'Perfil']);
  });

  it('nos Prêmios, a Carteira fica marcada na barra do celular', async () => {
    abrir('/premios');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    const barra = document.querySelector('nav.barra-baixo');
    expect(within(barra).getByRole('link', { name: /carteira/i }).getAttribute('aria-current')).toBe('page');
  });

  it('a Carteira leva aos Prêmios', async () => {
    abrir('/carteira');
    const links = await screen.findAllByRole('link', { name: /ver prêmios/i }, ESPERA);
    expect(links[0].getAttribute('href')).toBe('/premios');
  });
});

describe('Prêmios no celular volta à Carteira', () => {
  it('Prêmios tem "Voltar à Carteira" no topo, só abaixo do desktop', async () => {
    abrir('/premios');
    const voltar = await screen.findByRole('link', { name: /voltar à carteira/i }, ESPERA);
    expect(voltar.getAttribute('href')).toBe('/carteira');
    expect(voltar.className).toMatch(/so-ate-desktop/);
    expect(voltar.className).toMatch(/modelo__voltar/);
  });
});

describe('Tabela única de regras de pontos (decisão 5)', () => {
  it('a tabela segue o backend: curtir +1, comentar +3 (20+ caracteres, 1 por post), curtida recebida +1, comentário recebido +2, postar 0 e tetos de 30/60', async () => {
    const { tabelaRegras, fraseTetos, REGRAS } = await import('../dados.js');
    expect(tabelaRegras().map((r) => [r.acao, r.pts, r.limite])).toEqual([
      ['curtir', 1, 'pontua uma vez por post'],
      ['comentar', 3, 'com 20+ caracteres · 1 comentário pontua por post'],
      ['curtidaRecebida', 1, 'num post seu'],
      ['comentarioRecebido', 2, 'num post seu'],
    ]);
    expect(fraseTetos()).toBe('Até 30 pts por dia curtindo e comentando e 60 pts por dia com o que seus posts recebem.');
    // os mesmos números de backend/src/regras.js (ESQUEMA.padrao)
    expect(REGRAS.pontos.publicarPost).toBe(0);
    expect(REGRAS.limites).toMatchObject({ cooldownSegundos: 10, postsPorDia: 5, comentarioMinCaracteres: 20 });
    expect(REGRAS.ranking.limiarTopGeral).toBe(10);
    expect(REGRAS.texto).toMatchObject({ tituloMax: 120, descricaoMax: 500 });
  });

  it.each(['/postar', '/carteira', '/cadastro', '/feed', '/admin/regras'])('%s não fala em bônus do 1º post do dia', async (rota) => {
    const { container } = abrir(rota);
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/post do dia|\+20 no 1º/i);
  });

  it('a Carteira mostra a tabela inteira, sem bônus; os tetos do dia ficam só em Limites de hoje', async () => {
    abrir('/carteira');
    const titulo = await screen.findByRole('heading', { name: /como ganhar pontos/i }, ESPERA);
    const bloco = titulo.closest('section');
    for (const t of ['Curtir um post', 'Comentar um post', 'com 20+ caracteres · 1 comentário pontua por post', 'Receber uma curtida', 'Receber um comentário']) {
      expect(within(bloco).getByText(t)).toBeTruthy();
    }
    expect(bloco.textContent).not.toMatch(/bônus|postar um link|por dia/i);
    expect(screen.getByRole('progressbar', { name: 'Pontos curtindo e comentando' }).getAttribute('aria-valuemax')).toBe('30');
  });

  it('o Postar diz o que o post rende (por comentário e curtida recebidos) e o limite de 5 uma vez só (na faixa)', async () => {
    const { container } = abrir('/postar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent.match(/por comentário/g)).toHaveLength(1);
    expect(container.textContent).not.toMatch(/até 5 por dia/);
    expect(screen.getByText('Você postou 1 de 5')).toBeTruthy();
    expect(container.textContent).not.toMatch(/bônus|por post publicado/i);
  });

  it('o Admin edita as chaves do backend: pontos recebidos e publicar post, sem bônus', async () => {
    abrir('/admin/regras');
    expect(await screen.findByLabelText('Receber um comentário', {}, ESPERA)).toBeTruthy();
    expect(screen.getByLabelText('Publicar um post')).toBeTruthy();
    expect(screen.queryByLabelText(/bônus/i)).toBeNull();
  });
});

describe('Gaveta leve (decisão 6)', () => {
  it('a gaveta tem uma coluna só: post, ações e comentários, sem pontos nem limites', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.className).toMatch(/gaveta--leve/);
    expect(within(gaveta).getByRole('heading', { name: /como cortei 40%/i })).toBeTruthy();
    expect(within(gaveta).getByRole('button', { name: /^curtir,/i })).toBeTruthy();
    expect(within(gaveta).getByRole('heading', { name: /comentários/i })).toBeTruthy();
    expect(within(gaveta).queryByText(/pontos deste post/i)).toBeNull();
    expect(within(gaveta).queryByText(/seus limites|limites de hoje/i)).toBeNull();
    expect(gaveta.querySelector('aside')).toBeNull();
  });

  it('a página inteira mantém a lateral com Pontos deste post', async () => {
    abrir('/p/build-monorepo');
    expect(await screen.findByText(/pontos deste post/i, {}, ESPERA)).toBeTruthy();
  });

  it('a rede aparece uma vez só no detalhe: na prévia do link, sem selo no canto nem no topo da gaveta', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.cabeca-post .plataforma')).toBeNull();
    expect(within(gaveta).queryByText(/post · linkedin/i)).toBeNull();
    const originais = within(gaveta).getAllByRole('link', { name: /linkedin/i });
    expect(originais).toHaveLength(1);
    expect(originais[0].getAttribute('title')).toBe('linkedin.com/posts/biaramos/build-monorepo');
  });

  it('comentários: diz quantos aparecem de quantos, e +3 e o limite do dia não se repetem na página', async () => {
    abrir('/p/build-monorepo');
    expect(await screen.findByText('Os 5 mais recentes', {}, ESPERA)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Comentários · 12' })).toBeTruthy();
    expect(screen.queryByText(/de 10 hoje/i)).toBeNull();
    expect(screen.queryByText(/rende \+3 pts/i)).toBeNull();
    expect(screen.getByText('+3 pts com 20+ caracteres')).toBeTruthy();
  });

  it('a largura da gaveta leve é 640 px', () => {
    const tokens = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../estilos/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--largura-gaveta-leve: 640px;/);
    expect(tokens).not.toMatch(/--largura-gaveta-larga|--largura-gaveta-lateral/);
  });
});

describe('Campos do post com um limite só', () => {
  const contadores = (container) => [...container.querySelectorAll('.campo')]
    .map((c) => [c.querySelector('label > span')?.textContent.trim(), c.querySelector('.campo__contador')?.textContent, (c.querySelector('input, textarea') || {}).maxLength])
    .filter(([r]) => /^título$|^descrição curta$/i.test(r || ''));

  it('Postar e Cadastro (etapa 3) usam o mesmo limite e o mesmo contador no título e na descrição', async () => {
    const { REGRAS } = await import('../dados.js');
    const postar = abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
    fireEvent.click(await screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA));
    fireEvent.change(screen.getByLabelText(/^título/i, { selector: 'input' }), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/^descrição curta/i), { target: { value: '' } });
    const noPostar = contadores(postar.container);
    postar.unmount();
    const cadastro = abrir('/cadastro?etapa=3');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    const noCadastro = contadores(cadastro.container);
    const esperado = [['Título', `0/${REGRAS.texto.tituloMax}`, REGRAS.texto.tituloMax], ['Descrição curta', `0/${REGRAS.texto.descricaoMax}`, REGRAS.texto.descricaoMax]];
    expect(noPostar).toEqual(esperado);
    expect(noCadastro).toEqual(esperado);
  });

  it('o Admin edita os dois limites', async () => {
    abrir('/admin/regras');
    expect(await screen.findByLabelText('Título do post', {}, ESPERA)).toBeTruthy();
    expect(screen.getByLabelText('Descrição curta')).toBeTruthy();
  });
});

describe('Gaveta no celular mostra a descrição', () => {
  it('a descrição do post aparece na gaveta (no celular com até 3 linhas e reticências)', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    const resumo = within(gaveta).getByText(/cache remoto, builds incrementais/i);
    expect(resumo.className).toMatch(/cabeca-post__resumo--enxuta/);
    expect(resumo.className).not.toMatch(/oculto-celular/);
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.cabeca-post__resumo--enxuta \{[^}]*-webkit-line-clamp: var\(--linhas-resumo-gaveta\)/);
    expect(fs.readFileSync(path.resolve(__dirname, '../estilos/tokens.css'), 'utf8')).toMatch(/--linhas-resumo-gaveta: 3;/);
  });
});

describe('Postar link em 2 passos (decisão 7)', () => {
  const colarLink = async () => {
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'dev.to/ana/filas' } });
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    return screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA);
  };

  it('a barra tem 2 passos: Colar e Conferir e publicar', () => {
    const { container } = abrir('/postar');
    expect([...container.querySelectorAll('.passos__nome')].map((n) => n.textContent)).toEqual(['Colar', 'Conferir e publicar']);
  });

  it('Colar tem só o campo do link; título e descrição ficam para o passo 2', async () => {
    abrir('/postar');
    expect(screen.getByLabelText('Link do post')).toBeTruthy();
    expect(screen.queryByLabelText(/^título/i)).toBeNull();
    expect(screen.queryByLabelText(/^descrição curta/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /publicar/i })).toBeNull();
  });

  it('enquanto busca a prévia, a ajuda avisa, a prévia mostra o carregando e dá para seguir sem esperar', async () => {
    const { container } = abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'dev.to/ana/filas' } });
    expect(screen.getByText(/buscando a prévia…/i)).toBeTruthy();
    expect(container.querySelector('.previa[role="status"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^conferir o post$/i }).disabled).toBe(false);
  });

  it('Conferir e publicar tem título, descrição, prévia e Publicar; publicar leva ao sucesso', async () => {
    const { container } = abrir('/postar');
    fireEvent.click(await colarLink());
    expect(screen.getByDisplayValue(/filas no node/i)).toBeTruthy();
    expect(screen.getByLabelText(/^descrição curta/i)).toBeTruthy();
    expect(container.querySelector('.previa .linha-post')).toBeTruthy();
    expect(screen.queryByLabelText('Link do post')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(screen.getByRole('button', { name: /publicando/i })).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: /seu post está no feed/i }, ESPERA)).toBeTruthy();
  });

  it('sem título, Publicar avisa e não publica', async () => {
    abrir('/postar');
    fireEvent.click(await colarLink());
    fireEvent.change(screen.getByLabelText(/^título/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(screen.getByText('Dê um título ao post.')).toBeTruthy();
  });

  it('link inválido fica no passo 1 com o aviso', () => {
    abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'https://exemplo.com/post' } });
    expect(screen.getByText(/não é de um post público/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^conferir o post$/i }).disabled).toBe(true);
  });

  it('limite do dia: aviso e campo travado', () => {
    abrir('/postar?estado=limite');
    expect(screen.getByText(/você já postou os 5 links de hoje/i)).toBeTruthy();
    expect(screen.getByLabelText('Link do post').disabled).toBe(true);
  });

  it('sem espera entre posts (como no backend): depois de publicar, "Postar outro" libera o campo e conta o post', async () => {
    abrir('/postar');
    fireEvent.click(await colarLink());
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /postar outro/i }, ESPERA));
    expect(screen.queryByText(/espere .* para postar de novo/i)).toBeNull();
    expect(screen.getByLabelText('Link do post').disabled).toBe(false);
    expect(screen.getByText('Você postou 2 de 5')).toBeTruthy();
  });
});

describe('Barra de passos com uma coluna por passo', () => {
  it('a barra não fixa 3 colunas: 2 passos no Postar ocupam a largura toda', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.passos \{ display: grid; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/);
    expect(css).not.toMatch(/\.passos \{[^}]*repeat\(3/);
  });
});

describe('Postar: limite, campo travado e rede inteira (vistoria da decisão 7)', () => {
  it('no limite do dia, o aviso e a faixa "Limite de hoje" mostram o mesmo dado (5 de 5, barra cheia)', () => {
    const { container } = abrir('/postar?estado=limite');
    expect(screen.getByText(/você já postou os 5 links de hoje/i)).toBeTruthy();
    expect(screen.getByText('Você postou 5 de 5')).toBeTruthy();
    expect(container.querySelectorAll('.segmentos .segmentos__cheio')).toHaveLength(5);
  });

  it('campo travado: desativado, sem Colar e sem a ajuda de sempre; o aviso diz quando libera', () => {
    abrir('/postar?estado=limite');
    expect(screen.getByLabelText('Link do post').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /^colar$/i })).toBeNull();
    expect(screen.getByText(/o limite zera à meia-noite/i)).toBeTruthy();
    expect(screen.queryByText(/cole o link público de um post/i)).toBeNull();
  });

  it('o campo desativado tem visual próprio no Design System (só tokens)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(css).toMatch(/\.campo__caixa:has\(:disabled\) \{ background: var\(--superficie-2\); border-color: var\(--borda\); cursor: not-allowed; \}/);
  });

  it('passo 2: a rede fica num bloco que não quebra, separado do link', () => {
    const { container } = abrir('/postar?estado=conferir');
    const rede = container.querySelector('.linha-link-post__rede');
    expect(rede.textContent).toMatch(/LinkedIn/);
    expect(container.querySelector('.linha-link-post__url').textContent).toMatch(/linkedin\.com/);
    const fs = require('node:fs');
    const css = fs.readFileSync(require('node:path').resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.linha-link-post__rede \{[^}]*white-space: nowrap;/);
  });
});

describe('Pulso como assinatura, sem enfeites (decisão 8)', () => {
  const lerCss = async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    return ['componentes.css', 'telas.css', 'admin-regras.css', 'previa.css', 'tokens.css', 'padrao.css'].map((f) => fs.readFileSync(path.resolve(__dirname, '../estilos', f), 'utf8')).join('\n');
  };

  it('sem arco no card azul e sem tokens desses enfeites', async () => {
    const css = await lerCss();
    expect(css).not.toMatch(/\.card--azul::after/);
    expect(css).not.toMatch(/\.entrada__azul::before/);
    // v3 (18/12/2026): a grade de pontos voltou, só no chão marinho (topo, cabeçalho e entrada), como textura do papel; o arco e os anéis decorativos seguem fora
    expect(css).not.toMatch(/--anel-decor|--anel-forte|--anel-fraco/);
  });

  it('nenhuma pílula com bolinha (●) nas telas', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const pasta = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'testes' ? [] : pasta(path.join(d, e.name))) : [path.join(d, e.name)]));
    for (const arq of pasta(path.resolve(__dirname, '..')).filter((a) => a.endsWith('.jsx'))) {
      expect(fs.readFileSync(arq, 'utf8'), arq).not.toMatch(/●/);
    }
    for (const rota of ['/entrar', '/cadastro']) {
      const { container, unmount } = abrir(rota);
      expect(container.textContent).not.toMatch(/●/);
      unmount();
    }
  });

  it('a assinatura aparece no pódio, na capa do perfil e no carregando; nunca solta no vazio', async () => {
    let r = abrir('/placar');
    expect(await screen.findByRole('region', { name: /pódio/i }, ESPERA)).toBeTruthy();
    expect(r.container.querySelector('.podio-card .assinatura')).toBeTruthy();
    r.unmount();
    r = abrir('/u/biaramos');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(r.container.querySelector('.perfil__capa .assinatura')).toBeTruthy();
    r.unmount();
    r = abrir('/feed?estado=vazio');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(r.container.querySelector('.estado .assinatura')).toBeNull(); // no vazio ficava apagada e solta
    r.unmount();
    r = abrir('/feed?estado=carregando');
    expect(r.container.querySelector('[role="status"] .assinatura--carregando')).toBeTruthy();
    r.unmount();
    r = abrir('/carteira?estado=carregando');
    expect(r.container.querySelector('[role="status"] .assinatura--carregando')).toBeTruthy();
  });

  it('a assinatura é só enfeite: escondida do leitor de tela', () => {
    const { container } = abrir('/u/biaramos');
    for (const s of container.querySelectorAll('.assinatura')) expect(s.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Botão de ícone quadrado ao lado do Seguir (vistoria)', () => {
  it('no perfil de outra pessoa, o compartilhar é o botão de ícone grande (altura do Seguir)', async () => {
    abrir('/u/biaramos');
    const bt = await screen.findByRole('button', { name: 'Copiar link do perfil' }, ESPERA);
    expect(bt.className).toMatch(/\bbtn--icone\b/);
    expect(bt.className).toMatch(/\bbtn--icone-g\b/);
  });

  it('o botão de ícone não encolhe e é quadrado, com tokens (CSS depois da regra geral de .linha)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    const geral = css.indexOf('.linha > *');
    const icone = css.indexOf('.btn--icone { flex: none;');
    expect(icone).toBeGreaterThan(geral);
    expect(css).toMatch(/\.btn--icone \{ flex: none; width: var\(--toque\); height: var\(--toque\); min-width: var\(--toque\); \}/);
    expect(css).toMatch(/\.btn--icone-g \{ width: var\(--altura-primario\); height: var\(--altura-primario\); min-width: var\(--altura-primario\); \}/);
  });
});

describe('Carteira sem repetição e com o extrato primeiro (revisão de design)', () => {
  it('não repete "Comentar rende 3 vezes mais" nem o "Próximo prêmio" (que é do Prêmios)', () => {
    abrir('/carteira');
    expect(screen.queryByText(/comentar rende 3 vezes mais/i)).toBeNull();
    expect(screen.queryByRole('heading', { name: /próximo prêmio/i })).toBeNull();
    expect(screen.getAllByRole('link', { name: /ver prêmios/i })).toHaveLength(1);
  });

  it('ordem no celular (ordem da página): saldo, extrato e só depois os limites e o como ganhar', () => {
    const { container } = abrir('/carteira');
    const ids = [...container.querySelectorAll('h2[id]')].map((h) => h.id);
    expect(ids.indexOf('saldo')).toBeLessThan(ids.indexOf('extrato'));
    expect(ids.indexOf('extrato')).toBeLessThan(ids.indexOf('limites'));
    expect(container.querySelector('.modelo__lateral #limites')).toBeTruthy();
  });

  it('carregando do extrato: só as linhas, sem card dentro do card', () => {
    const { container } = abrir('/carteira?estado=carregando');
    const status = container.querySelector('[aria-labelledby="extrato"] [role="status"]');
    expect(status).toBeTruthy();
    expect(status.querySelector('.card')).toBeNull();
  });
});

describe('Cards de prêmio mais limpos (revisão de design)', () => {
  it('sem rótulo de categoria repetindo o filtro; "Poucas unidades" fica junto do preço', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const cards = [...container.querySelectorAll('.card-premio')];
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(c.querySelector('.rotulo')?.textContent || '').not.toMatch(/^(Brindes|Experiências|Cursos|Destaques)$/);
    const caneca = cards.find((c) => /Caneca EngajaDev/.test(c.textContent));
    expect(caneca.querySelector('.card-premio__pe .selo').textContent).toBe('Poucas unidades');
    expect(caneca.querySelector('.card-premio__imagem .selo')).toBeNull();
  });
});

describe('Rodapé do card de prêmio com a mesma altura (vistoria do lote 2)', () => {
  it('o selo fica sobre o picote, fora da linha do preço: não muda a altura do pé, e card sem selo não guarda lugar para ele', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    expect(container.querySelectorAll('.card-premio__pe .card-premio__selo')).toHaveLength(1);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.card-premio__selo \{ position: absolute;/);
  });
});

describe('Admin compacto (revisão de design)', () => {
  it('um "Revisar e aplicar" só, no fim do formulário', () => {
    abrir('/admin/regras');
    expect(screen.getAllByRole('button', { name: /revisar e aplicar/i })).toHaveLength(1);
  });

  it('cada regra numa linha, com a unidade dentro do campo e a faixa como dica', () => {
    const { container } = abrir('/admin/regras');
    const curtir = screen.getByLabelText('Curtir um post').closest('.campo');
    expect(curtir.classList.contains('campo--linha')).toBe(true);
    expect(curtir.querySelector('.campo__sufixo').textContent).toBe('pts');
    expect(curtir.querySelector('.campo__ajuda').textContent).toMatch(/^De 0 a 1\.000$/);
    expect(container.querySelectorAll('.tabela-regras .campo--linha').length).toBeGreaterThanOrEqual(20);
  });

  it('o topo do Admin não mostra os pontos de quem administra', () => {
    abrir('/admin/regras');
    expect(screen.queryByRole('link', { name: /saldo .* abrir carteira/i })).toBeNull();
    expect(screen.getByText('Admin', { selector: '.topo .selo' })).toBeTruthy();
  });
});

describe('Admin em uma coluna (vistoria do lote 3)', () => {
  it('a partir de 1280 resumo e ação ficam presos na lateral; abaixo, teto em cima e resumo antes da barra; rótulo sem faixa fica no meio do campo', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const telas = fs.readFileSync(path.resolve(__dirname, '../estilos/admin-regras.css'), 'utf8').replace(/\s+/g, ' ');
    expect(telas).toContain('@media (--bp-ate-largo) { .admin-regras .modelo__lateral { display: contents; } .teto-dia { order: -1; } }');
    expect(telas).toContain('@media (--bp-largo) { .admin-regras .modelo__lateral { position: sticky;');
    const comp = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(comp).toContain('.campo--linha:not(:has(.campo__ajuda)) .campo__rotulo { grid-row: 1 / span 2; align-self: center; }');
    const { container } = abrir('/admin/regras');
    const ordem = [...container.querySelector('.admin-regras .modelo__lateral').children].map((e) => e.className.match(/teto-dia|resumo-mudancas|barra-aplicar/)[0]);
    // a ação vem antes do teto e gruda no pé da janela: em 1440 × 800, no topo da página, o botão aparece inteiro
    expect(ordem).toEqual(['resumo-mudancas', 'barra-aplicar', 'teto-dia']);
    expect(telas).toMatch(/\.barra-aplicar \{ position: sticky;/);
    expect(telas.match(/@media \(--bp-largo\) \{ \.admin-regras .*?\.barra-aplicar \{([^}]*)\}/)[1]).not.toContain('position');
    // a ação fica fora do formulário, mas é dele: Enter num campo e o clique abrem a mesma confirmação
    expect(screen.getByRole('button', { name: /revisar e aplicar/i }).form.id).toBe('form-regras');
  });

  it('conta do teto em linhas: muda ao editar, e teto 0 é sem limite, não zero', () => {
    abrir('/admin/regras');
    const linhas = () => [...screen.getByRole('region', { name: 'Teto de pontos num dia' }).querySelectorAll('dl > div')].map((d) => d.textContent);
    expect(linhas()).toEqual(['Curtindo e comentando30 pts', 'Recebendo nos posts60 pts', 'Teto num dia90 pts']);
    fireEvent.change(screen.getByLabelText('Pontos curtindo e comentando'), { target: { value: '40' } });
    expect(linhas()[2]).toBe('Teto num dia100 pts');
    fireEvent.change(screen.getByLabelText('Pontos recebidos nos posts'), { target: { value: '0' } });
    expect(linhas().slice(1)).toEqual(['Recebendo nos postssem limite', 'Teto num diasem limite']);
  });
});

describe('Perfil sem repetir posição e conquistas (revisão de design)', () => {
  it('"1º no top geral" aparece uma vez só (nos números); a posição na semana fica na capa, junto do nome', async () => {
    const { container } = abrir('/u/biaramos');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.querySelector('.perfil__capa .selo')).toBeNull();
    const semana = within(container.querySelector('.perfil__capa')).getByRole('region', { name: 'Posição na semana' });
    expect(within(semana).queryByText('Top geral')).toBeNull();
    expect(screen.getAllByText('Top geral')).toHaveLength(1);
    expect(container.querySelector('.modelo__lateral')).toBeNull();
  });

  it('sem card de conquistas na lateral (fica só a aba)', async () => {
    const { container } = abrir('/u/biaramos');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.querySelector('.conquistas-mini')).toBeNull();
    expect(screen.getByRole('tab', { name: /conquistas/i })).toBeTruthy();
  });
});

describe('Login e Cadastro: caminho entre os dois em toda largura (lote 9)', () => {
  const css = () => require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../estilos/telas.css'), 'utf8');

  it('o card do Login tem "Ainda não tem conta? Criar conta" e o do Cadastro "Já tem conta? Entrar", escondidos só a partir de 1280', () => {
    abrir('/entrar');
    const login = document.querySelector('.form-entrada .troca-entrada');
    expect(login.textContent).toBe('Ainda não tem conta? Criar conta');
    expect(within(login).getByRole('link', { name: 'Criar conta' }).getAttribute('href')).toBe('/cadastro');
    cleanup();
    abrir('/cadastro');
    const cadastro = document.querySelector('.form-entrada .troca-entrada');
    expect(cadastro.textContent).toBe('Já tem conta? Entrar');
    expect(within(cadastro).getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
    expect(css()).toMatch(/@media \(--bp-largo\) \{ \.troca-entrada \{ display: none; \} \}/);
  });

  it('a barra de passos do Cadastro é sempre a compacta ("Passo 1 de 3"); a do Postar não', () => {
    const { container } = abrir('/cadastro');
    expect(container.querySelector('.passos').className).toMatch(/passos--compacta/);
    expect(container.querySelector('.passos__contagem').textContent).toBe('Passo 1 de 3');
    cleanup();
    const postar = abrir('/postar');
    expect(postar.container.querySelector('.passos').className).not.toMatch(/passos--compacta/);
  });
});

describe('Ponto do sino segue a lista da tela', () => {
  it('na tela de notificações vazia o sino fica sem ponto', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText(/nenhuma notificação por aqui/i, {}, ESPERA);
    expect(document.querySelector('.sino__ponto')).toBeNull();
    expect(screen.queryByRole('link', { name: /novas/i })).toBeNull();
  });
});

describe('Postar sem repetição (lote 10)', () => {
  it('as redes aceitas aparecem uma vez (na ajuda do campo) e o +10 não se repete no subtítulo', async () => {
    const { container } = abrir('/postar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent.match(/LinkedIn, Instagram, Dev\.to ou X/g)).toHaveLength(1);
    expect(screen.queryByText(/antes de publicar/i)).toBeNull();
    cleanup();
    const conferir = abrir('/postar?estado=conferir');
    await screen.findByRole('heading', { level: 1, name: 'Confira e publique' }, ESPERA);
    expect(conferir.container.querySelector('.cabecalho-pagina').textContent).not.toMatch(/\+10/);
    expect(conferir.container.querySelector('.linha-link-post__rede').textContent.trim()).toBe('LinkedIn');
  });

  it('com o limite atingido, a prévia vazia não pede para colar um link agora', async () => {
    abrir('/postar?estado=limite');
    expect(await screen.findByText(/depois da meia-noite, cole o link/i, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText('Cole um link público para ver como ele fica no feed.')).toBeNull();
  });
});

describe('/padrao sem regra repetida e com os ajustes atuais (lote 11)', () => {
  it('numeração sem "11b", regras sem duplicata nem contradição e ajustes por tela atualizados', async () => {
    const { container } = abrir('/padrao');
    await screen.findByRole('heading', { level: 1, name: 'Padrão visual' }, ESPERA);
    expect(container.textContent).not.toMatch(/11b/);
    const regras = [...container.querySelectorAll('.ds-regras li')].map((li) => li.textContent);
    expect(regras.filter((r) => /44 px/.test(r))).toHaveLength(1);
    expect(regras.filter((r) => /--espiar|esmaece/.test(r))).toHaveLength(1);
    expect(regras.filter((r) => /^Botão (primário|secundário|de texto):/.test(r))).toHaveLength(0);
    expect(regras.some((r) => /secundário[^.]*\(Voltar/.test(r))).toBe(false);
    expect(container.textContent).not.toMatch(/antes da lista densa|Gaveta larga|Números 2 e 3 do pódio/);
    const telas = container.querySelector('#ds-ajustes').closest('section');
    expect(within(telas).getByRole('link', { name: 'Notificações' }).getAttribute('href')).toBe('/notificacoes');
    expect(within(telas).getByRole('link', { name: 'Admin de regras' }).getAttribute('href')).toBe('/admin/regras');
  });

  it('o link do Conferir fica numa linha com reticências, como no Detalhe do post', async () => {
    const { container } = abrir('/postar?estado=conferir');
    await screen.findByRole('heading', { level: 1, name: 'Confira e publique' }, ESPERA);
    expect(container.querySelector('.linha-link-post__url').getAttribute('title')).toBe('www.linkedin.com/posts/anasouza_filas-node-7a2f');
    const css = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../estilos/telas.css'), 'utf8');
    expect(css).toMatch(/\.linha-link-post__url \{[^}]*text-overflow: ellipsis; white-space: nowrap;/);
  });
});

describe('Passada final em 320, 360, 1080 e 1280 (lote 12)', () => {
  const ler = (arq) => require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../estilos', arq), 'utf8');

  it('Perfil não repete a contagem de posts ao lado das abas', async () => {
    const { container } = abrir('/u/biaramos');
    expect(await screen.findByText('Os 3 mais recentes', {}, ESPERA)).toBeTruthy();
    expect(container.textContent).not.toMatch(/posts · mais recentes/);
  });

  it('Carteira: a hora do extrato não começa a linha com o ponto', async () => {
    const { container } = abrir('/carteira');
    expect((await screen.findAllByText(/Post de Bia Ramos/, {}, ESPERA)).length).toBeGreaterThan(0);
    const metas = [...container.querySelectorAll('.extrato__item .legenda')].map((m) => m.textContent);
    expect(metas.length).toBeGreaterThan(0);
    expect(metas.every((m) => !m.includes(' · '))).toBe(true);
  });

  it('os ajustes de celular estreito existem', () => {
    const telas = ler('telas.css');
    expect(telas).toMatch(/@media \(--bp-passos-compactos\) \{ \.pontos-post__topo \{ flex-direction: column;/);
    expect(telas).toMatch(/\.modelo-passos__formulario \.acoes-form \{ flex-direction: column-reverse;/);
    expect(ler('componentes.css')).toMatch(/@media \(--bp-passos-compactos\)[^{]*\{[^}]*\r?\n\s*\.campo--linha \{ grid-template-columns: minmax\(0, 1fr\);/);
  });
});

describe('Acessibilidade (lote 13)', () => {
  const ler = (arq) => fs.readFileSync(path.resolve(__dirname, '../estilos', arq), 'utf8');
  const niveis = (c) => [...c.querySelectorAll('h1, h2, h3, h4')].map((h) => Number(h.tagName[1]));
  const semPulo = (lista) => lista.every((n, i) => i === 0 || n <= lista[i - 1] + 1);

  it('títulos em ordem, sem pular nível, no Perfil, Prêmios e Notificações', async () => {
    for (const [rota, espera] of [['/u/biaramos', 'Os 3 mais recentes'], ['/premios', 'Caneca EngajaDev'], ['/notificacoes', 'Hoje']]) {
      const { container, unmount } = abrir(rota);
      await screen.findAllByText(espera, {}, ESPERA);
      expect(niveis(container)[0]).toBe(1);
      expect(semPulo(niveis(container))).toBe(true);
      unmount();
    }
  });

  it('Detalhe do post tem h1 também no erro e no carregando', async () => {
    const erro = abrir('/p/build-monorepo?estado=erro');
    expect(await screen.findByRole('heading', { level: 1, name: 'Não deu para abrir o post' }, ESPERA)).toBeTruthy();
    erro.unmount();
    abrir('/p/build-monorepo?estado=carregando');
    expect(await screen.findByRole('heading', { level: 1, name: 'Post' }, ESPERA)).toBeTruthy();
  });

  it('a gaveta é um div com papel de diálogo; a marca e a espera da curtida são imagens com nome', async () => {
    const { container } = abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.tagName).toBe('DIV');
    for (const el of container.querySelectorAll('[aria-label]')) {
      if (el.tagName === 'SPAN' || el.tagName === 'P' || el.tagName === 'DIV') expect(el.getAttribute('role')).toBeTruthy();
    }
  });

  it('com o foco fora da gaveta aberta, o Tab volta para dentro dela', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    document.body.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(gaveta.contains(document.activeElement)).toBe(true);
  });

  it('aviso de publicar e de resgate é anunciado (role status)', async () => {
    const { container } = abrir('/postar?estado=limite');
    await screen.findByText(/o limite zera à meia-noite/i, {}, ESPERA);
    expect(container.querySelector('.alerta--aviso').getAttribute('role')).toBe('status');
  });

  it('anel de foco acima da sombra dos componentes, foco visível no campo com erro e movimento reduzido sem loop', () => {
    expect(ler('base.css')).toMatch(/:focus-visible \{ box-shadow: var\(--foco\) !important;/);
    expect(ler('base.css')).toMatch(/animation-iteration-count: 1 !important;/);
    expect(ler('componentes.css')).toMatch(/\.campo--erro \.campo__caixa:focus-within \{/);
    expect(ler('componentes.css')).toMatch(/\.barra-baixo a\.barra-baixo__postar \.ic \{/);
    const pacote = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8'));
    expect(pacote.scripts.verificar).toMatch(/npm run acessibilidade$/);
  });
});

describe('Desempenho e acabamento técnico (lote 14)', () => {
  const raiz = path.resolve(__dirname, '../..');
  const ler = (arq) => fs.readFileSync(path.join(raiz, arq), 'utf8');

  it('título da aba por tela, com o título do post e o nome da pessoa', async () => {
    for (const [rota, titulo] of [
      ['/feed', 'Feed · EngajaDev'],
      ['/p/build-monorepo', 'Como cortei 40% do tempo de build do monorepo · EngajaDev'],
      ['/u/biaramos', 'Bia Ramos · EngajaDev'],
      ['/admin/regras', 'Regras do jogo · EngajaDev'],
      ['/admin/resgates', 'Atender resgates · EngajaDev'],
      ['/admin/denuncias', 'Denúncias · EngajaDev'],
      ['/admin/premios', 'Cuidar dos prêmios · EngajaDev'],
      ['/essa-nao-existe', 'Página não encontrada · EngajaDev'],
    ]) {
      const { unmount } = abrir(rota);
      expect(document.title).toBe(titulo);
      unmount();
    }
  });

  it('telas raras num arquivo próprio, com o arquivo da tela atual pedido logo no início', () => {
    const app = ler('src/App.jsx');
    expect(app).toMatch(/const Padrao = lazy\(TELAS\.Padrao\);/);
    expect(app).toMatch(/import Entrar from '\.\/paginas\/Entrar\.jsx';/);
    expect(ler('vite.config.js')).toMatch(/rel='modulepreload'/);
    expect(ler('src/componentes/Moldura.jsx')).toMatch(/<Suspense fallback=\{<div className="tela-carregando"/);
  });

  it('metatags, manifesto, ícone de app e robots.txt', () => {
    const html = ler('index.html');
    for (const t of ['name="description"', 'name="theme-color"', 'rel="icon"', 'rel="apple-touch-icon"', 'rel="manifest"']) expect(html).toContain(t);
    const manifesto = JSON.parse(ler('public/manifest.webmanifest'));
    expect(manifesto.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of manifesto.icons) expect(fs.existsSync(path.join(raiz, 'public', i.src))).toBe(true);
    expect(fs.existsSync(path.join(raiz, 'public/apple-touch-icon.png'))).toBe(true);
    expect(ler('public/robots.txt')).toMatch(/User-agent: \*/);
  });

  it('fonte mono num arquivo só e orçamento de tamanho no verificar', () => {
    const fontes = ler('src/estilos/fontes.css');
    expect(fontes.match(/font-family:'JetBrains Mono'/g)).toHaveLength(1);
    expect(fontes).toMatch(/font-weight:400 700;/);
    const pacote = JSON.parse(ler('package.json'));
    expect(pacote.scripts.verificar).toMatch(/npm run build && npm run orcamento/);
  });

  it('sem pulo de layout: a lateral espera o principal e a tela reserva a altura enquanto carrega', () => {
    const telas = ler('src/estilos/telas.css');
    expect(telas).toMatch(/\.modelo__grade:has\(> \.modelo__principal \.assinatura--carregando\) > \.modelo__lateral \{ display: none; \}/);
    expect(telas).toMatch(/#conteudo > \.conteiner:has\(\.assinatura--carregando\) \{ min-height: var\(--altura-tela-carregando\); \}/);
  });
});

describe('Carga no celular e aviso de carregando (lote 15)', () => {
  const raiz = path.resolve(__dirname, '../..');
  const ler = (arq) => fs.readFileSync(path.join(raiz, arq), 'utf8');

  it('só o Login fica no arquivo de entrada; as outras telas e a moldura ficam separadas, com o arquivo da tela atual pedido no index.html', () => {
    const app = ler('src/App.jsx');
    expect(app).toMatch(/import Entrar from '\.\/paginas\/Entrar\.jsx';/);
    const telas = app.match(/const TELAS = \{([^}]*)\}/)[1];
    for (const t of ['Feed', 'Rankings', 'Premios', 'Carteira', 'PostPagina', 'Perfil', 'Postar', 'Notificacoes', 'Cadastro', 'Padrao', 'AdminRegras', 'Conta', 'Legal', 'RecuperarSenha', 'ComoPontuar'])
      expect(telas).toMatch(new RegExp(`${t}: \\(\\) => import\\('\\./paginas/${t}\\.jsx'\\)`));
    expect(app).toMatch(/lazy\(carregarMoldura\)/);
    const rotas = ler('src/rotas-telas.js');
    for (const t of ['Feed', 'Rankings', 'Perfil', 'Postar']) expect(rotas).toContain(`'${t}'`);
  });

  it('o carregando mostra o ícone com texto visível, centrado, no lugar do ícone solto', () => {
    for (const [rota, texto] of [
      ['/feed?estado=carregando', 'Carregando posts…'],
      ['/premios?estado=carregando', /Carregando/],
      ['/placar?estado=carregando', /Carregando/],
    ]) {
      const r = abrir(rota);
      const aviso = r.container.querySelector('[role="status"] .carregando-aviso');
      expect(aviso).toBeTruthy();
      expect(aviso.querySelector('.assinatura--carregando')).toBeTruthy();
      expect(aviso.textContent).toMatch(texto);
      expect(r.container.querySelector('.lista-feed__assinatura')).toBeNull();
      r.unmount();
    }
  });
});

describe('Decisões de layout e texto (lote 16)', () => {
  it('Placar: "Sua posição" logo abaixo do pódio até 1280 e na lateral a partir de 1280', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('region', { name: /pódio/i }, ESPERA);
    const abaixo = container.querySelector('.podio-card').nextElementSibling;
    expect(abaixo.classList.contains('so-ate-largo')).toBe(true);
    expect(abaixo.textContent).toMatch(/^Sua posição/);
    expect(abaixo.nextElementSibling.classList.contains('placar-lista')).toBe(true);
    expect(container.querySelector('.modelo__lateral [aria-labelledby="sua-posicao"]').classList.contains('oculto-ate-largo')).toBe(true);
  });

  it('Placar: a frase de "Sua posição" é a de frasePlacar (a que o teste das regras confere), nas duas abas da semana', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('region', { name: /pódio/i }, ESPERA);
    for (const tipo of ['engajador', 'criador']) {
      if (tipo === 'criador') fireEvent.click(screen.getAllByRole('button', { name: /Criador/ })[0]);
      const lista = RANKING.semana[tipo].map((u) => ({ p: u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u), pts: PONTOS_SEMANA[tipo][u] }));
      const frase = frasePlacar(lista);
      const card = container.querySelector('[aria-labelledby="sua-posicao"]');
      expect(card.querySelector('.separador .pessoa__nome').textContent).toBe(frase.texto);
    }
  });

  it('Login: a prévia do placar mostra 3 pessoas, sem "Você"', () => {
    const { container } = abrir('/entrar');
    const itens = [...container.querySelectorAll('.placar-mini__lista li')];
    expect(itens).toHaveLength(3);
    for (const li of itens) expect(li.textContent).not.toMatch(/Você/);
  });

  it('Detalhe: sem o card "Quem postou"; posts e posição ficam junto do autor no topo', async () => {
    const { container } = abrir('/p/build-monorepo');
    await screen.findByRole('heading', { level: 1, name: /Como cortei/ }, ESPERA);
    expect(screen.queryByRole('heading', { name: 'Quem postou' })).toBeNull();
    expect(container.querySelector('article .cabeca-post .pessoa').textContent).toMatch(/38 posts · 1º no Top geral/);
    expect(screen.queryByRole('link', { name: /Ver perfil/ })).toBeNull();
  });

  it('Postar: a faixa "Você ganha" diz o que o post rende ao receber comentários e curtidas, sem bônus nem espera', async () => {
    const { container } = abrir('/postar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).toMatch(/\+2pts/);
    expect(container.textContent).toMatch(/\+2pts por comentário\+1pt por curtida.*Conta o que seu post recebe, até 60 pts por dia\./);
    expect(screen.getByText('Você postou 1 de 5')).toBeTruthy();
    expect(container.textContent).not.toMatch(/Espera de|bônus/i);
  });

  it('Postar: publicar não rende ponto (como no backend); depois dele, 2 de 5', async () => {
    const { container } = abrir('/postar');
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: 'dev.to/ana/filas' } });
    await screen.findByText(/prévia pronta\.$/i, {}, ESPERA);
    fireEvent.click(await screen.findByRole('button', { name: /^conferir o post$/i }, ESPERA));
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    await screen.findByRole('heading', { level: 1, name: /seu post está no feed/i }, ESPERA);
    expect(screen.getByText(/Você postou 2 de 5 hoje\./)).toBeTruthy();
    expect(container.textContent).not.toMatch(/pts entraram/);
    fireEvent.click(screen.getByRole('button', { name: /postar outro/i }));
    expect(screen.getByText('Você postou 2 de 5')).toBeTruthy();
    expect(container.textContent).not.toMatch(/bônus/i);
  });

  it('Postar: no conferir, o botão diz só "Publicar", sem número de pontos', async () => {
    const { container } = abrir('/postar?estado=conferir');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(screen.getByText('Você postou 1 de 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^publicar$/i })).toBeTruthy();
    expect(container.textContent).not.toMatch(/bônus/i);
  });
});

describe('Estados vazios sem ícone solto (vistoria do lote 16)', () => {
  it.each(['/feed?estado=vazio', '/u/anasouza?estado=vazio', '/premios?estado=vazio', '/carteira?estado=vazio', '/notificacoes?estado=vazio'])(
    '%s: o vazio não tem o pulso apagado embaixo do texto',
    async (rota) => {
      const { container } = abrir(rota);
      await waitFor(() => expect(container.querySelector('.estado')).toBeTruthy(), ESPERA);
      expect(container.querySelector('.estado .assinatura')).toBeNull();
    },
  );
});

describe('Cadastro passo 3 com as regras do backend (relatório de 04/12)', () => {
  it('o que o post rende aparece uma vez (comentário e curtida recebidos); sem bônus; o botão diz só "Publicar"', async () => {
    const { container } = abrir('/cadastro?etapa=3');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    const texto = container.textContent;
    expect(texto.match(/cada comentário que ele receber vale \+2 pts e cada curtida, \+1 pt/g)?.length).toBe(1);
    expect(texto).not.toMatch(/bônus|\+20/i);
    expect(screen.getByRole('button', { name: /^publicar$/i })).toBeTruthy();
  });
});

describe('Perfil vazio sem número que o contradiz (relatório de 04/12)', () => {
  it.each(['/u/anasouza?estado=vazio', '/u/biaramos?estado=vazio'])('%s: "ainda não postou" com 0 posts nos números', async (rota) => {
    const { container } = abrir(rota);
    await screen.findByText(/ainda não postou/i, {}, ESPERA);
    const dt = [...container.querySelectorAll('.numeros dt')].find((d) => d.textContent === 'Posts');
    expect(dt.nextElementSibling.textContent).toBe('0');
  });
});

describe('Vazios sem número que os contradiz (vistoria do lote 17)', () => {
  it('Carteira com extrato vazio: saldo 0, nada hoje e limites em 0, também no topo', async () => {
    const { container } = abrir('/carteira?estado=vazio');
    await screen.findByText(/seu extrato está vazio/i, {}, ESPERA);
    expect(container.textContent).toMatch(/0\/30/);
    expect(container.textContent).toMatch(/0\/60/);
    expect(container.textContent).toMatch(/\+0 de \+90 pts/);
    expect(container.textContent).not.toMatch(/\+\d+ hoje/);
    expect(screen.getByRole('link', { name: /^Saldo 0 pontos/ })).toBeTruthy();
  });

  it.each([['/u/anasouza?estado=vazio', 'Poste para entrar'], ['/u/biaramos?estado=vazio', 'Fora do placar']])('%s: Criador sem posição ("%s"), sem conquista nem atividade de post', async (rota, semPosicao) => {
    const { container } = abrir(rota);
    await screen.findByText(/ainda não postou/i, {}, ESPERA);
    expect(screen.getByText(semPosicao)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /conquistas/i }));
    const primeiro = [...container.querySelectorAll('.conquista')].find((c) => c.textContent.includes('Primeiro link'));
    expect(primeiro.textContent).toMatch(/Bloqueada/);
    const feitas = container.querySelectorAll('.conquista:not(.conquista--bloqueada)').length;
    const dt = [...container.querySelectorAll('.numeros dt')].find((d) => d.textContent === 'Conquistas');
    expect(dt.nextElementSibling.textContent).toBe(`${feitas} de 9`);
    fireEvent.click(screen.getByRole('tab', { name: /atividade/i }));
    expect(container.textContent).not.toMatch(/Postou “/);
  });

  it('Detalhe sem comentários: balão e pontos do post com 0 comentários', async () => {
    const { container } = abrir('/p/build-monorepo?estado=vazio');
    await screen.findByText(/seja a primeira pessoa a comentar/i, {}, ESPERA);
    expect(screen.getAllByRole('button', { name: 'Comentar, 0 comentários' }).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/[1-9]\d* × 3 pts/);
    // o convite é uma linha junto do campo, sem cartão de vazio; a caixa de comentar vem antes dos pontos do post
    expect(container.querySelector('.comentarios-bloco .estado')).toBeNull();
    const campo = container.querySelector('.comentar-caixa');
    const pontos = container.querySelector('.detalhe-post .pontos-post');
    expect(campo.compareDocumentPosition(pontos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Prêmios vazio é uma busca sem resultado; Limpar filtros traz o catálogo', async () => {
    const { container } = abrir('/premios?estado=vazio');
    await screen.findByText(/nenhum prêmio encontrado/i, {}, ESPERA);
    expect(screen.getByLabelText(/buscar prêmio/i).value).not.toBe('');
    fireEvent.click(screen.getByRole('button', { name: /limpar filtros/i }));
    expect(container.querySelectorAll('.grade-premios li').length).toBeGreaterThan(0);
  });
});

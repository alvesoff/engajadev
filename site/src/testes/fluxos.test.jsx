// Fluxos principais do site de demonstração.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { IconeOrigem } from '../componentes/Capa.jsx';
import { CartaoLink } from '../componentes/Post.jsx';
import { RANKING, PONTOS_SEMANA, EU, POSTS, REGRAS, pessoa } from '../dados.js';
import { frasePlacar } from '../contas-do-jogo.js';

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

// O saldo saiu do cabeçalho: quem o mostra é a Carteira, aberta pela barra de baixo como a pessoa faria.
async function saldoNaCarteira() {
  fireEvent.click(within(document.querySelector('.barra-baixo')).getByText('Carteira').closest('a'));
  await screen.findByRole('heading', { level: 1, name: 'Carteira de pontos' }, ESPERA);
  return document.querySelector('.carteira .pontos__saldo .pontos__pts').textContent.replace(/\s/g, '');
}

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
    expect(await screen.findByRole('heading', { level: 1, name: 'Feed' }, ESPERA)).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }));
    expect(screen.getByRole('heading', { level: 1, name: 'Escolha seu @usuário' })).toBeTruthy();
    expect(screen.queryByText(/provisório/i)).toBeNull();
    fireEvent.change(screen.getByLabelText('Seu @usuário'), { target: { value: 'biaramos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByText(/@biaramos já está em uso/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Seu @usuário'), { target: { value: 'anasouza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByRole('heading', { level: 1, name: /seu primeiro post/i })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'https://dev.to/ana/filas' } });
    fireEvent.change(document.getElementById('cad-post-titulo'), { target: { value: 'Filas no Node sem dor' } });
    fireEvent.change(screen.getByLabelText(/descrição curta/i), { target: { value: 'x'.repeat(520) } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(screen.getByText(/passou de 500 caracteres/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/descrição curta/i), { target: { value: 'Um jeito simples de processar filas.' } });
    fireEvent.click(screen.getByRole('button', { name: /^publicar$/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Feed' }, ESPERA)).toBeTruthy();
    expect(await saldoNaCarteira()).toBe('980pts'); // publicar não rende ponto (pontos.publicarPost = 0, igual ao backend)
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
    screen.getAllByRole('button', { name: /revisar e aplicar/i }).forEach((b) => expect(b.getAttribute('aria-disabled')).toBe('true'));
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

describe('Cadastro · passo 2', () => {
  it('só pede o que o servidor guarda: o @usuário, sem cargo, stack nem redes, e sem pular', () => {
    abrir('/cadastro?etapa=2');
    const form = document.querySelector('.form-entrada form');
    expect([...form.querySelectorAll('input, textarea, select')].map((c) => c.id)).toEqual(['cad-usuario']);
    expect(form.querySelector('.chip, fieldset')).toBeNull();
    expect([...form.querySelectorAll('button')].map((b) => b.textContent.trim())).toEqual(['Criar conta', 'Voltar']); // na ordem em que aparecem
  });
});

describe('Feed e detalhe', () => {
  it('abre a gaveta do post e o link para a página inteira', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(within(gaveta).getByRole('heading', { name: /como cortei 40%/i })).toBeTruthy();
    fireEvent.click(within(gaveta).getByRole('button', { name: /abrir em página inteira/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /como cortei 40%/i }, ESPERA)).toBeTruthy();
    expect(screen.getByText(/gerados neste post/i)).toBeTruthy();
  });

  it('curtir soma 1 ponto no saldo', async () => {
    abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    fireEvent.click(within(gaveta).getByRole('button', { name: /^curtir,/i }));
    expect(await saldoNaCarteira()).toBe('981pts');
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
    expect(await saldoNaCarteira()).toBe('680pts');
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

  it('a barra leva às cinco telas, e os Prêmios abrem pela Carteira', async () => {
    abrir('/feed');
    const barra = document.querySelector('.barra-baixo');
    for (const nome of ['Feed', 'Postar', 'Placar', 'Carteira', 'Perfil']) expect(within(barra).getByText(nome).closest('a')).toBeTruthy();
    fireEvent.click(within(barra).getByText('Carteira').closest('a'));
    expect((await screen.findByRole('link', { name: 'Ver prêmios' }, ESPERA)).getAttribute('href')).toBe('/premios');
  });

  it('o placar não repete o top 3: o pódio tem 1º a 3º e a lista começa no 4º', async () => {
    abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    const posicoes = [...document.querySelectorAll('.pos__lugar')].map((e) => e.textContent);
    expect(posicoes).toEqual(['4º', '5º', '6º', '7º', '8º', '9º', '10º']);
    expect([...document.querySelectorAll('.podio__lugar')].map((l) => l.textContent)).toEqual(['2º lugar: ', '1º lugar: ', '3º lugar: ']);
  });

  it('fora do top 3, a sua linha fica em destaque na própria lista, com o que falta para subir', async () => {
    abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    fireEvent.click(screen.getAllByRole('button', { name: /criador/i })[0]);
    const eu = document.querySelectorAll('[aria-current="true"]');
    expect(eu).toHaveLength(1);
    expect(eu[0].querySelector('.pos__lugar').textContent).toBe('10º');
    expect(eu[0].querySelector('.placar__frase').textContent).toMatch(/para passar/);
  });

  it('o Placar mostra só o que o servidor manda: sem variação do dia nem contagem de curtidas e comentários por pessoa', async () => {
    const { container } = abrir('/placar');
    await screen.findByText(/do 4º ao 10º/i, {}, ESPERA);
    expect(container.querySelector('.placar .selo')).toBeNull();
    expect(container.querySelector('.modelo__principal').textContent).not.toMatch(/[▲▼]|curt\.|coment\.|\d curtidas/);
  });

  it('a tabela "Como ganhar pontos" não fica em nenhuma tela, e a Carteira não repete quanto vale cada ação: isso está em Como pontuar', async () => {
    for (const rota of ['/premios', '/feed', '/carteira']) {
      const { unmount } = abrir(rota);
      await screen.findAllByRole('heading', { level: 1 }, ESPERA);
      expect(screen.queryByRole('heading', { name: /como ganhar pontos/i })).toBeNull();
      if (rota === '/carteira') expect(screen.queryByText('Quanto vale cada ação')).toBeNull();
      unmount();
    }
    abrir('/como-pontuar');
    const bloco = (await screen.findByRole('heading', { name: 'Quando você engaja' }, ESPERA)).closest('.pontos__lados');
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
      expect(screen.queryByRole('region', { name: 'Sua posição' })).toBeNull();
      expect(screen.queryByText(/faltam .* para passar/i)).toBeNull();
      cleanup();
    }
  });

  it('pódio: três degraus, com o lugar escrito uma vez por pessoa; pontos da lista numa linha', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('list', { name: 'Pódio' }, ESPERA);
    expect(container.querySelectorAll('.podio__lugar').length).toBe(3);
    expect(container.querySelectorAll('.podio__degrau').length).toBe(3);
    const pts = container.querySelector('.pos__pts');
    expect(pts.textContent.replace(/\s+/g, ' ').trim()).toMatch(/^\d[\d.]* pts$/);
  });
});

describe('Notificações e avisos', () => {
  it('abrir e fechar o histórico várias vezes não gera aviso', async () => {
    abrir('/carteira');
    const coracao = screen.getByRole('button', { name: /^histórico/i });
    for (let i = 0; i < 3; i++) {
      fireEvent.click(coracao);
      if (i < 2) fireEvent.keyDown(document, { key: 'Escape' });
    }
    expect(await screen.findByRole('dialog', { name: 'Histórico' }, ESPERA)).toBeTruthy();
    expect(document.querySelectorAll('.aviso')).toHaveLength(0);
  });

  it('nenhum aviso se repete: no máximo 1 por vez', async () => {
    abrir('/u/biaramos');
    const curtir = await screen.findAllByRole('button', { name: /^curtir,/i }, ESPERA);
    curtir.slice(0, 3).forEach((b) => fireEvent.click(b));
    expect(document.querySelectorAll('.aviso')).toHaveLength(1);
  });
});

describe('Textos revisados', () => {
  it('feed vazio com o filtro "Todas" não fala em "nesta rede"', async () => {
    abrir('/feed?estado=vazio');
    expect(await screen.findByText(/quando alguém postar um link, ele aparece aqui/i, {}, ESPERA)).toBeTruthy();
    expect(screen.queryByText(/nesta rede/i)).toBeNull();
  });

  it('admin em português: "Espera entre ações" e "Mínimo para entrar no Placar geral", sem "Cooldown" nem "Limiar"', async () => {
    abrir('/admin/regras');
    expect(await screen.findByText('Espera entre ações', {}, ESPERA)).toBeTruthy();
    expect(screen.getByText('Mínimo para entrar no Placar geral')).toBeTruthy();
    expect(screen.queryByText(/cooldown|limiar/i)).toBeNull();
  });

  it('o histórico não diz "Toque" (no computador é clique) nem explica o óbvio', async () => {
    const { container } = abrir('/notificacoes');
    await screen.findByRole('heading', { name: 'Nos seus posts' }, ESPERA);
    expect(container.textContent).not.toMatch(/toque|abra uma notificação/i);
  });

  it('cadastro enviado vazio: "Repita a senha." e requisitos da senha em vermelho, sem frase repetida', () => {
    abrir('/cadastro');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('As duas senhas precisam ser iguais.')).toBeTruthy();
    expect(document.querySelectorAll('#cad-senha-requisitos li[data-erro="true"]')).toHaveLength(0);
  });
});

describe('Contraste e alvos de toque', () => {
  it('a barra de pontos curtindo e comentando da Carteira não usa vermelho', async () => {
    abrir('/carteira');
    const barra = await screen.findByRole('progressbar', { name: 'Curtindo e comentando' }, ESPERA);
    expect(barra.className).not.toMatch(/curtir|erro/);
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(css).not.toMatch(/\.progresso--curtir/);
  });

  it('links no meio do texto e a caixa de marcar têm área de toque de 44 px', () => {
    abrir('/entrar');
    expect(document.querySelector('.entrar__topo a[href="/cadastro"]').classList.contains('link-toque')).toBe(true);
    cleanup();
    abrir('/cadastro');
    expect(document.querySelector('.topo--publico a[href="/entrar"]').classList.contains('btn')).toBe(true); // o botão tem 44 px de altura
    expect(fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8')).toMatch(/\.btn--texto \{[^}]*min-height: var\(--toque\)/);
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

describe('Feed vazio e com erro, e a prévia do Postar', () => {
  it('feed vazio: um só "Postar link" (o do vazio)', async () => {
    abrir('/feed?estado=vazio');
    await screen.findByText('Nenhum post por aqui ainda', {}, ESPERA);
    expect(screen.getAllByRole('link', { name: /postar link/i }).length).toBe(1);
  });

  it('feed com erro: o subtítulo não repete a mensagem de erro do card', async () => {
    abrir('/feed?estado=erro');
    await screen.findByText('Não deu para carregar o feed', {}, ESPERA);
    expect(screen.queryByText(/não carregaram/i)).toBeNull();
  });

  it('a prévia do Postar link é o post do Feed, sem nada clicável', async () => {
    const { container } = abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
    await screen.findByText(/filas no node sem dor de cabeça/i, {}, ESPERA);
    const previa = container.querySelector('.post--previa');
    expect(previa.querySelector('.capa').textContent).toMatch(/linkedin\.com.*filas no node sem dor de cabeça/i);
    expect(previa.querySelector('.post__curtidas').textContent).toBe('0 curtidas');
    expect(previa.querySelectorAll('a, button').length).toBe(0);
  });

  it('sem link, a prévia do Postar é a forma do post, parada e sem título inventado; buscando, a mesma forma pulsa', async () => {
    const { container } = abrir('/postar');
    const previa = () => container.querySelector('.post--previa');
    expect(previa().querySelector('.previa__forma--parada')).toBeTruthy();
    expect(previa().querySelectorAll('.esqueleto')).toHaveLength(2);
    expect(previa().textContent).toMatch(/O título e a descrição do seu post entram aqui\./);
    expect(container.querySelector('.modelo-passos__previa .estado')).toBeNull();
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
    expect(previa().querySelector('.previa__forma')).toBeTruthy();
    expect(previa().querySelector('.previa__forma--parada')).toBeNull();
  });

  it('o Cadastro segue com o aviso de sempre na prévia vazia', () => {
    const { container } = abrir('/cadastro?etapa=3');
    expect(container.querySelector('.previa__forma')).toBeNull();
    expect(screen.getByText('O card aparece aqui')).toBeTruthy();
  });

  it('no Cadastro, com link, a prévia é a capa do Feed: o nome de quem criou a conta, sem foto e sem nada para tocar', () => {
    const { container } = abrir('/cadastro?etapa=3');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'https://dev.to/ana/filas' } });
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Filas no Node sem dor' } });
    fireEvent.change(screen.getByLabelText('Descrição curta'), { target: { value: 'O que monitorar.' } });
    const previa = screen.getByRole('group', { name: 'Prévia do post no feed' });
    expect(previa.querySelector('.capa')).toBeTruthy();
    expect(previa.textContent).toMatch(/Filas no Node sem dor/);
    expect(previa.textContent).toMatch(/O que monitorar\./);
    expect(previa.querySelectorAll('a, button, .capa img').length).toBe(0);
    expect(container.querySelector('.linha-post')).toBeNull();
  });
});

describe('Cabeçalho sem números; posição só no Placar', () => {
  it('o cabeçalho não mostra saldo, semana nem lugar', async () => {
    abrir('/feed');
    await screen.findAllByRole('article', {}, ESPERA);
    expect(screen.getByRole('banner').textContent).not.toMatch(/\d|saldo|semana|º/i);
  });

  it.each(['/feed', '/carteira', '/premios', '/postar'])('%s não mostra a sua posição (3º)', async (rota) => {
    const { container } = abrir(rota);
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/\b3º/);
  });

  it('o Placar continua mostrando a sua posição', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('region', { name: 'Sua posição' }, ESPERA);
    expect(container.querySelector('.podio__eu').textContent).toMatch(/^3º lugar: Você/);
  });
});

describe('Regras de pontos fora da Carteira', () => {
  it('Prêmios mostra o catálogo e o saldo, sem as regras', async () => {
    const { container } = abrir('/premios');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    expect(screen.getByRole('heading', { level: 1, name: 'Troque seus pontos por prêmios' })).toBeTruthy();
    expect(container.querySelector('.pontos__saldo').textContent).toMatch(/^Seu saldo [\d.]+ pts$/);
    expect(container.querySelectorAll('.pontos__cartao, .pontos__lista > li')).toHaveLength(8);
    expect(container.textContent).not.toMatch(/curtir vale|comentar vale/i);
  });

  it('o subtítulo do Placar não repete as regras', async () => {
    const { container } = abrir('/placar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/curtir vale|comentar vale/i);
  });
});

describe('Menu de 5 itens e barra do celular (decisão 4)', () => {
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

describe('Prêmios volta à Carteira', () => {
  it('Prêmios tem "Voltar à Carteira" no topo, em toda largura', async () => {
    abrir('/premios');
    const voltar = await screen.findByRole('link', { name: /voltar à carteira/i }, ESPERA);
    expect(voltar.getAttribute('href')).toBe('/carteira');
    expect(voltar.className).not.toMatch(/so-ate-desktop/);
    expect(voltar.className).toMatch(/modelo__voltar/);
  });
});

describe('Tabela única de regras de pontos (decisão 5)', () => {
  it('a tabela segue o backend: curtir +1, comentar +3 (20+ caracteres, 1 por post), curtida recebida +1, comentário recebido +2, postar 0 e tetos de 30/60', async () => {
    const { REGRAS } = await import('../dados.js');
    const { tabelaRegras } = await import('../contas-do-jogo.js');
    expect(tabelaRegras().map((r) => [r.acao, r.pts, r.limite])).toEqual([
      ['curtir', 1, 'pontua uma vez por post'],
      ['comentar', 3, 'com 20+ caracteres · 1 comentário pontua por post'],
      ['curtidaRecebida', 1, 'num post seu'],
      ['comentarioRecebido', 2, 'num post seu'],
    ]);
    // os mesmos números de backend/src/regras.js (ESQUEMA.padrao)
    expect(REGRAS.pontos.publicarPost).toBe(0);
    expect(REGRAS.limites).toMatchObject({ pontosDiariosEngajador: 30, pontosDiariosCriador: 60, cooldownSegundos: 10, postsPorDia: 5, comentarioMinCaracteres: 20 });
    expect(REGRAS.ranking.limiarTopGeral).toBe(10);
    expect(REGRAS.texto).toMatchObject({ tituloMax: 120, descricaoMax: 500 });
  });

  it.each(['/postar', '/carteira', '/cadastro', '/feed', '/admin/regras'])('%s não fala em bônus do 1º post do dia', async (rota) => {
    const { container } = abrir(rota);
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent).not.toMatch(/post do dia|\+20 no 1º/i);
  });

  it('Como pontuar mostra a tabela inteira, sem bônus; a Carteira fica com os Limites de hoje', async () => {
    abrir('/como-pontuar');
    const bloco = (await screen.findByRole('heading', { name: 'Quando você engaja' }, ESPERA)).closest('.pontos__lados');
    for (const t of ['Curtir um post', 'Comentar um post', 'com 20+ caracteres, 1 comentário pontua por post', 'Receber uma curtida', 'Receber um comentário']) {
      expect(within(bloco).getByText(t)).toBeTruthy();
    }
    expect(bloco.textContent).not.toMatch(/bônus|postar um link/i);
    cleanup();
    abrir('/carteira');
    expect((await screen.findByRole('progressbar', { name: 'Curtindo e comentando' }, ESPERA)).getAttribute('aria-valuemax')).toBe('30');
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
    expect(within(gaveta).queryByText(/gerados neste post/i)).toBeNull();
    expect(within(gaveta).queryByText(/seus limites|limites de hoje/i)).toBeNull();
    expect(gaveta.querySelector('aside')).toBeNull();
  });

  it('a página inteira diz os pontos do post numa linha, sem a lateral nem os limites de hoje (que moram na Carteira)', async () => {
    const { container } = abrir('/p/build-monorepo');
    expect((await screen.findByText(/gerados neste post/i, {}, ESPERA)).textContent).toBe('84 pts gerados neste post');
    expect(screen.queryByText(/limites de hoje/i)).toBeNull();
    expect(container.querySelector('aside')).toBeNull();
  });

  it('a rede aparece uma vez só no detalhe: no cartão do link, sem selo no canto nem no topo da gaveta', async () => {
    const { container } = abrir('/feed/p/build-monorepo');
    const gaveta = await screen.findByRole('dialog', {}, ESPERA);
    expect(gaveta.querySelector('.cabeca-post .plataforma')).toBeNull();
    expect(within(gaveta).queryByText(/post · linkedin/i)).toBeNull();
    // o cartão inteiro abre o link em outra aba, e o nome dele diz isso; sem ícone de seta
    const cartao = within(gaveta).getByRole('link', { name: /^Abrir em outra aba, no LinkedIn: Como cortei 40%/ });
    expect(cartao.className).toBe('cartao-link');
    expect(cartao.getAttribute('target')).toBe('_blank');
    expect(cartao.getAttribute('href')).toBe('https://linkedin.com/posts/biaramos/build-monorepo');
    expect(cartao.querySelectorAll('svg')).toHaveLength(1);
    expect(container.querySelector('.cartao-link__site').textContent).toBe('linkedin.com');
  });

  it.each(['linkedin', 'instagram', 'x', 'youtube', 'devto', 'tabnews', 'medium', 'github', 'outra'])('o quadro do cartão do link mostra o mesmo ícone do Feed: %s', (rede) => {
    const post = { ...POSTS[0], plataforma: rede };
    const doCartao = render(<CartaoLink post={post} />).container.querySelector('.cartao-link__rede svg');
    const doFeed = render(<IconeOrigem nome={rede} />).container.querySelector('svg');
    expect(doCartao.outerHTML).toBe(doFeed.outerHTML);
    expect(doCartao.getAttribute('fill')).toBeNull(); // só traço: nada de quadrado cheio
    expect(fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8')).toMatch(/\.ic--app \{[^}]*fill: none;/);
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
    fireEvent.change(screen.getByLabelText(/^título/i), { target: { value: '' } });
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
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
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

  it('enquanto busca a prévia, o botão diz "Buscando a prévia" e a prévia mostra o carregando', async () => {
    const { container } = abrir('/postar');
    fireEvent.change(screen.getByLabelText('Link do post'), { target: { value: 'linkedin.com/posts/ana/filas' } });
    expect(screen.getByRole('button', { name: /buscando a prévia/i }).disabled).toBe(true);
    expect(container.querySelector('.post--previa[role="status"]')).toBeTruthy();
  });

  it('Conferir e publicar tem título, descrição, prévia e Publicar; publicar leva ao sucesso', async () => {
    const { container } = abrir('/postar');
    fireEvent.click(await colarLink());
    expect(screen.getByDisplayValue(/filas no node/i)).toBeTruthy();
    expect(screen.getByLabelText(/^descrição curta/i)).toBeTruthy();
    expect(container.querySelector('.post--previa .capa')).toBeTruthy();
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
  it('no limite do dia, só o aviso diz quantos foram: "Limite de hoje" não repete', () => {
    const { container } = abrir('/postar?estado=limite');
    expect(screen.getByText(/você já postou os 5 links de hoje/i)).toBeTruthy();
    expect(screen.queryByText('Limite de hoje')).toBeNull();
    cleanup();
    abrir('/postar');
    expect(screen.getByText('Você postou 1 de 5')).toBeTruthy();
    expect(document.querySelectorAll('.segmentos .segmentos__cheio')).toHaveLength(1);
  });

  it('campo travado: desativado, sem Colar e sem a ajuda de sempre; o aviso diz quando libera', () => {
    abrir('/postar?estado=limite');
    expect(screen.getByLabelText('Link do post').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /^colar$/i })).toBeNull();
    expect(screen.getByText(/o limite zera à meia-noite/i)).toBeTruthy();
    expect(screen.queryByText(/cole o link público do seu post/i)).toBeNull();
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
    return ['componentes.css', 'telas.css', 'admin-regras.css', 'documento.css', 'admin.css', 'tokens.css', 'padrao.css'].map((f) => fs.readFileSync(path.resolve(__dirname, '../estilos', f), 'utf8')).join('\n');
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

  it('a assinatura aparece no carregando; nunca solta no vazio', async () => {
    let r = abrir('/feed?estado=vazio');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(r.container.querySelector('.estado .assinatura')).toBeNull(); // no vazio ficava apagada e solta
    r.unmount();
    r = abrir('/carteira?estado=carregando');
    expect(r.container.querySelector('[role="status"] .assinatura--carregando')).toBeTruthy();
  });

  it('a assinatura é só enfeite: escondida do leitor de tela', () => {
    const { container } = abrir('/u/biaramos');
    for (const s of container.querySelectorAll('.assinatura')) expect(s.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Botão de ícone quadrado (vistoria)', () => {
  it('o botão de ícone não encolhe e é quadrado, com tokens (CSS depois da regra geral de .linha)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    const geral = css.indexOf('.linha > *');
    const icone = css.indexOf('.btn--icone { flex: none;');
    expect(icone).toBeGreaterThan(geral);
    expect(css).toMatch(/\.btn--icone \{ flex: none; width: var\(--toque\); height: var\(--toque\); min-width: var\(--toque\); \}/);
  });
});

describe('Carteira sem repetição e com o extrato primeiro (revisão de design)', () => {
  it('não repete "Comentar rende 3 vezes mais" nem o "Próximo prêmio" (que é do Prêmios)', () => {
    abrir('/carteira');
    expect(screen.queryByText(/comentar rende 3 vezes mais/i)).toBeNull();
    expect(screen.queryByRole('heading', { name: /próximo prêmio/i })).toBeNull();
    expect(screen.getAllByRole('link', { name: /ver prêmios/i })).toHaveLength(1);
  });

  it('na ordem de leitura: saldo, limites de hoje e extrato, sem coluna lateral', async () => {
    const { container } = abrir('/carteira');
    await screen.findAllByText(/^Comentário recebido/, {}, ESPERA);
    expect([...container.querySelectorAll('.coluna h2[id]')].map((h) => h.id)).toEqual(['limites', 'extrato']);
    expect(container.querySelector('.pontos__alto .pontos__saldo').compareDocumentPosition(container.querySelector('#limites')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('.modelo__lateral')).toBeNull();
  });

  it.each([[true, ['extrato', 'atalhos']], [false, ['atalhos', 'extrato']]])('os atalhos vêm na ordem da tela, com três partes = %s', async (larga, ordem) => {
    if (larga) document.documentElement.style.setProperty('--tres-partes', '1'); // o que tokens.css faz a partir de 1600
    try {
      const { container } = abrir('/carteira');
      await screen.findAllByText(/^Comentário recebido/, {}, ESPERA);
      expect(container.querySelectorAll('.pontos__acoes')).toHaveLength(1);
      expect([...container.querySelectorAll('.pontos__acoes, .carteira__extrato')].map((e) => (e.matches('.pontos__acoes') ? 'atalhos' : 'extrato'))).toEqual(ordem);
    } finally {
      document.documentElement.style.removeProperty('--tres-partes');
    }
  });

  it('carregando do extrato: o bloco solto, sem card dentro do card', () => {
    const { container } = abrir('/carteira?estado=carregando');
    const status = container.querySelector('[aria-labelledby="extrato"] [role="status"]');
    expect(status).toBeTruthy();
    expect(status.closest('.card, .pontos__cartao')).toBeNull();
    expect(status.querySelector('.card .card')).toBeNull();
  });
});

describe('Lista de prêmios', () => {
  it('cada linha tem nome, descrição, ação e pontos, sem repetir a categoria do filtro; todo número leva a unidade', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    const linhas = [...container.querySelectorAll('.pontos__lista > li')];
    expect(linhas).toHaveLength(7); // o oitavo é o do cartão
    for (const l of linhas) {
      expect(l.textContent).not.toMatch(/Brindes|Experiências|Cursos/);
      expect(l.querySelector('.premios__acao').textContent).toMatch(/^(Resgatar|Faltam [\d.]+ pontos)$/);
      expect(l.querySelector('.pontos__pts').textContent).toMatch(/^[\d.]+ pts$/);
    }
  });

  it('em cada grupo, do mais barato ao mais caro', async () => {
    const { container } = abrir('/premios');
    await screen.findByRole('button', { name: /resgatar kit de adesivos/i }, ESPERA);
    for (const lista of container.querySelectorAll('.pontos__lista')) {
      const pts = [...lista.querySelectorAll('.pontos__pts b')].map((b) => Number(b.textContent.replace('.', '')));
      expect(pts).toEqual([...pts].sort((a, b) => a - b));
    }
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
    expect(document.querySelector('.topo').textContent).not.toMatch(/\d|saldo/i);
  });
});

describe('Admin em uma coluna (vistoria do lote 3)', () => {
  it('em toda tela, teto em cima e resumo antes da barra, que gruda no pé da janela; rótulo sem faixa fica no meio do campo', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const telas = fs.readFileSync(path.resolve(__dirname, '../estilos/admin-regras.css'), 'utf8').replace(/\s+/g, ' ');
    expect(telas).toContain('.admin-regras .modelo__lateral { display: contents; }');
    expect(telas).toMatch(/\.teto-dia \{[^}]*order: -1;/);
    expect(telas).not.toContain('--bp-largo'); // uma coluna só, também no computador
    const comp = fs.readFileSync(path.resolve(__dirname, '../estilos/componentes.css'), 'utf8');
    expect(comp).toContain('.campo--linha:not(:has(.campo__ajuda)) .campo__rotulo { grid-row: 1 / span 2; align-self: center; }');
    const { container } = abrir('/admin/regras');
    const ordem = [...container.querySelector('.admin-regras .modelo__lateral').children].map((e) => e.className.match(/teto-dia|resumo-mudancas|barra-aplicar/)[0]);
    // a ação vem antes do teto e gruda no pé da janela: em 1440 × 800, no topo da página, o botão aparece inteiro
    expect(ordem).toEqual(['resumo-mudancas', 'barra-aplicar', 'teto-dia']);
    expect(telas).toMatch(/\.barra-aplicar \{ position: sticky;/);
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

describe('Perfil sem repetir posição (revisão de design)', () => {
  it('pontos e posição na semana aparecem uma vez só, numa linha que leva ao Placar, sem coluna ao lado', async () => {
    const { container } = abrir('/u/biaramos');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    const linhas = await screen.findAllByRole('link', { name: /º em Engajador/ }, ESPERA);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].getAttribute('href')).toBe('/placar');
    expect(container.querySelector('.modelo__lateral')).toBeNull();
  });

  it('as abas são só Posts e Atividade, como no site real', async () => {
    abrir('/u/biaramos');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(screen.getAllByRole('tab').map((a) => a.textContent)).toEqual(['Posts', 'Atividade']);
  });
});

describe('Login e Cadastro: caminho entre os dois em toda largura (lote 9)', () => {
  const css = () => require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../estilos/telas.css'), 'utf8');

  it('o caminho fica só no cabeçalho: "Ainda não tem conta? Criar conta" no Entrar e "Já tem conta? Entrar" no Cadastro, uma vez em cada tela e em toda largura', () => {
    abrir('/entrar');
    const login = document.querySelector('.entrar__topo p');
    expect(login.textContent).toBe('Ainda não tem conta? Criar conta');
    expect(screen.getAllByRole('link', { name: 'Criar conta' })).toHaveLength(1);
    expect(within(login).getByRole('link', { name: 'Criar conta' }).getAttribute('href')).toBe('/cadastro');
    cleanup();
    abrir('/cadastro');
    const cadastro = document.querySelector('.topo--publico .entrada__topo-direita');
    expect(cadastro.textContent).toBe('Já tem conta?Entrar');
    expect(screen.getAllByRole('link', { name: 'Entrar' })).toHaveLength(1);
    expect(within(cadastro).getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
    expect(css()).not.toMatch(/\.entrada__topo-direita \{ display: none/);
  });

  it('passos 2 e 3 do Cadastro: sem o convite de baixo, avatar neutro, Voltar sem seta, e "Já tem conta?" sai quando a conta existe (passo 3)', () => {
    abrir('/cadastro');
    expect(document.querySelector('.entrada__painel .lista-pontos')).toBeTruthy();
    cleanup();
    abrir('/cadastro?etapa=2');
    expect(document.querySelector('.topo--publico a[href="/entrar"]')).toBeTruthy();
    expect(document.querySelector('.entrada__painel')).toBeNull();
    expect(screen.getByRole('button', { name: 'Voltar' }).querySelector('svg')).toBeNull();
    expect(document.querySelector('.form-entrada .avatar').textContent).toBe('');
    cleanup();
    abrir('/cadastro?etapa=3');
    expect(screen.queryByText('Já tem conta?')).toBeNull();
    expect(document.querySelector('.topo--publico a[href="/entrar"]')).toBeNull();
    expect(document.querySelector('.entrada__painel')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull(); // a conta já foi criada: voltar não a desfaz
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

describe('A bolinha do coração segue a lista da tela', () => {
  it('no histórico vazio o coração fica sem bolinha', async () => {
    abrir('/notificacoes?estado=vazio');
    await screen.findByText('Nada por aqui ainda', {}, ESPERA);
    expect(document.querySelector('.coracao__ponto')).toBeNull();
    expect(screen.queryByRole('link', { name: /novidade/i })).toBeNull();
  });
});

describe('Postar sem repetição (lote 10)', () => {
  it('as redes aceitas aparecem uma vez (na ajuda do campo) e o +10 não se repete no subtítulo', async () => {
    const { container } = abrir('/postar');
    await screen.findAllByRole('heading', { level: 1 }, ESPERA);
    expect(container.textContent.match(/Cole o link público do seu post: LinkedIn, Instagram, YouTube, GitHub ou outra rede\./g)).toHaveLength(1);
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
    await waitFor(() => expect(container.querySelectorAll('.posts-perfil:not([aria-hidden]) > li').length).toBeGreaterThan(0), ESPERA);
    expect(container.textContent).not.toMatch(/posts · mais recentes/);
  });

  it('Carteira: a hora do extrato não começa a linha com o ponto', async () => {
    const { container } = abrir('/carteira');
    expect((await screen.findAllByText(/Post de Bia Ramos/, {}, ESPERA)).length).toBeGreaterThan(0);
    const metas = [...container.querySelectorAll('.carteira__dia li p + p')].map((m) => m.textContent);
    expect(metas.length).toBeGreaterThan(0);
    expect(metas.every((m) => !m.includes(' · '))).toBe(true);
  });

  it('os ajustes de celular estreito existem', () => {
    const telas = ler('telas.css');
    expect(telas).toMatch(/\.modelo-passos__formulario \.acoes-form \{ flex-direction: column;/);
    expect(ler('componentes.css')).toMatch(/@media \(--bp-passos-compactos\)[^{]*\{[^}]*\r?\n\s*\.campo--linha \{ grid-template-columns: minmax\(0, 1fr\);/);
  });
});

describe('Acessibilidade (lote 13)', () => {
  const ler = (arq) => fs.readFileSync(path.resolve(__dirname, '../estilos', arq), 'utf8');
  const niveis = (c) => [...c.querySelectorAll('h1, h2, h3, h4')].map((h) => Number(h.tagName[1]));
  const semPulo = (lista) => lista.every((n, i) => i === 0 || n <= lista[i - 1] + 1);

  it('títulos em ordem, sem pular nível, no Perfil, Prêmios e Histórico', async () => {
    for (const [rota, espera] of [['/u/biaramos', /como cortei 40%/i], ['/premios', 'Caneca EngajaDev'], ['/notificacoes', 'Nos seus posts']]) {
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
    expect(app).toMatch(/const Padrao = lazy\(\(\) => comEstilos\(TELAS\.Padrao\)\);/);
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
    expect(app).toMatch(/lazy\(\(\) => comEstilos\(carregarMoldura\)\)/);
    const rotas = ler('src/rotas-telas.js');
    for (const t of ['Feed', 'Rankings', 'Perfil', 'Postar']) expect(rotas).toContain(`'${t}'`);
  });

  it('Placar no computador: sem lista ao lado do pódio, o lugar dela é do convite, do erro ou do próprio pódio', async () => {
    const arranjo = () => document.querySelector('.placar').className.match(/placar--[\w-]+/g);
    abrir('/placar');
    await screen.findByRole('region', { name: 'Do 4º ao 10º' }, ESPERA);
    expect(arranjo()).toBeNull();
    for (const p of screen.getAllByRole('tabpanel')) expect(p.getAttribute('aria-labelledby')).toBe('placar-aba-semana');
    cleanup();
    for (const estado of ['vazio', 'erro']) {
      abrir(`/placar?estado=${estado}`);
      await screen.findByText(estado === 'vazio' ? /ninguém pontuou ainda/i : /não deu para carregar o placar/i, {}, ESPERA);
      expect(arranjo()).toEqual(estado === 'vazio' ? ['placar--sem-lista', 'placar--livre'] : ['placar--sem-lista']); // sem ninguém, os degraus têm a altura do convite
      expect(document.querySelector('.placar__lado')).toBeNull();
      cleanup();
    }
  });

  it('carregando o Placar, o pódio e a lista já estão no lugar, sem nome nem número, e o aviso é lido uma vez', () => {
    const { container } = abrir('/placar?estado=carregando');
    expect(within(container.querySelector('#placar-painel')).getByRole('status').textContent.replace(/\s/g, ' ').trim()).toBe('Carregando o placar');
    expect(container.querySelectorAll('.podio--espera > *')).toHaveLength(3);
    expect(container.querySelector('.placar__prazo')).toBeNull();
  });

  it('o carregando mostra o ícone com texto visível, centrado, no lugar do ícone solto', () => {
    for (const [rota, texto] of [
      ['/premios?estado=carregando', /Carregando/],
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
  it('Placar: no pódio, a sua posição vem logo abaixo dele, uma só, e sem coluna lateral', async () => {
    const { container } = abrir('/placar');
    const abaixo = (await screen.findByRole('list', { name: 'Pódio' }, ESPERA)).nextElementSibling;
    expect(abaixo).toBe(screen.getByRole('region', { name: 'Sua posição' }));
    expect(container.querySelector('.placar__frente + .placar__lado').firstElementChild).toBe(screen.getByRole('region', { name: 'Do 4º ao 10º' }));
    expect(container.querySelectorAll('.placar__passo')).toHaveLength(1);
    expect(container.querySelector('.modelo__lateral')).toBeNull();
  });

  it('Placar: a frase do que falta é a de frasePlacar (a que o teste das regras confere), nas duas abas da semana', async () => {
    const { container } = abrir('/placar');
    await screen.findByRole('list', { name: 'Pódio' }, ESPERA);
    for (const tipo of ['engajador', 'criador']) {
      if (tipo === 'criador') fireEvent.click(screen.getAllByRole('button', { name: /Criador/ })[0]);
      const lista = RANKING.semana[tipo].map((u) => ({ p: u === 'eu' ? { ...EU, eu: true, nome: 'Você' } : pessoa(u), pts: PONTOS_SEMANA[tipo][u] }));
      const frase = frasePlacar(lista);
      expect([...container.querySelectorAll('.placar__frase')].map((f) => f.textContent)).toEqual([frase.texto]);
    }
  });

  it('Login: a prévia do placar mostra 3 pessoas, sem "Você"', () => {
    const { container } = abrir('/entrar');
    const itens = [...container.querySelectorAll('.placar-mini__lista li')];
    expect(itens).toHaveLength(3);
    for (const li of itens) expect(li.textContent).not.toMatch(/Você/);
  });

  it('Detalhe: sem o card "Quem postou"; junto do autor, só a rede e quando', async () => {
    const { container } = abrir('/p/build-monorepo');
    await screen.findByRole('heading', { level: 1, name: /Como cortei/ }, ESPERA);
    expect(screen.queryByRole('heading', { name: 'Quem postou' })).toBeNull();
    expect(container.querySelector('article .capa__quem').textContent).toBe('Bia RamosLinkedIn, há 2 h');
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
    fireEvent.change(await screen.findByLabelText('Link do post', {}, ESPERA), { target: { value: 'linkedin.com/posts/ana/filas' } });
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
  it.each(['/feed?estado=vazio', '/premios?estado=vazio', '/carteira?estado=vazio', '/notificacoes?estado=vazio'])(
    '%s: o vazio não tem o pulso apagado embaixo do texto',
    async (rota) => {
      const { container } = abrir(rota);
      await waitFor(() => expect(container.querySelector('.estado, .pontos__cartao')).toBeTruthy(), ESPERA);
      expect(container.querySelector(':is(.estado, .pontos__cartao) .assinatura')).toBeNull();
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
    expect(container.querySelector('.perfil-topo__numeros li').textContent).toBe('0 posts');
  });
});

describe('Vazios sem número que os contradiz (vistoria do lote 17)', () => {
  it('Carteira com extrato vazio: saldo 0, nada hoje e limites em 0', async () => {
    const { container } = abrir('/carteira?estado=vazio');
    await screen.findByText(/seu extrato está vazio/i, {}, ESPERA);
    expect([...container.querySelectorAll('.carteira__limites li')].map((l) => l.textContent)).toEqual(['Curtindo e comentandoaté 30 pts por dia0 pts', 'Com o que seus posts recebematé 60 pts por dia0 pts']);
    expect(container.textContent).not.toMatch(/\+\d+ hoje/);
    expect(container.querySelector('.pontos__saldo b').textContent).toBe('0');
  });

  it.each(['/u/anasouza?estado=vazio', '/u/biaramos?estado=vazio'])('%s: sem posição de Criador nem atividade de post', async (rota) => {
    const { container } = abrir(rota);
    await screen.findByText(/ainda não postou/i, {}, ESPERA);
    expect(container.querySelector('.perfil-placar').textContent).not.toMatch(/Criador/);
    fireEvent.click(screen.getByRole('tab', { name: /atividade/i }));
    expect(container.textContent).not.toMatch(/Postou “/);
  });

  it('Detalhe sem comentários: balão e pontos do post com 0 comentários', async () => {
    const { container } = abrir('/p/build-monorepo?estado=vazio');
    await screen.findByText(/seja a primeira pessoa a comentar/i, {}, ESPERA);
    expect(screen.getAllByRole('button', { name: 'Comentar, 0 comentários' }).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/[1-9]\d* × 3 pts/);
    // o convite é uma linha junto do campo, sem cartão de vazio; os pontos do post vêm antes, junto dele
    expect(container.querySelector('.comentarios-bloco .estado')).toBeNull();
    const campo = container.querySelector('.comentar-caixa');
    const pontos = container.querySelector('.detalhe-post .pontos-post');
    expect(pontos.compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Prêmios vazio é uma busca sem resultado; Limpar filtros traz o catálogo', async () => {
    const { container } = abrir('/premios?estado=vazio');
    await screen.findByText(/nenhum prêmio encontrado/i, {}, ESPERA);
    expect(screen.getByLabelText(/buscar prêmio/i).value).not.toBe('');
    fireEvent.click(screen.getByRole('button', { name: /limpar filtros/i }));
    expect(container.querySelectorAll('.pontos__lista li').length).toBeGreaterThan(0);
  });
});

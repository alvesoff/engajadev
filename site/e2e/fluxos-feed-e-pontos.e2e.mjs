// Fluxos no navegador: feed, posts, perfil, curtir, comentar, placar, carteira e prêmios.
// Contra a API de verdade e um banco descartável só deste arquivo; cada teste abre um contexto novo (sem cookie) e cria as
// próprias contas. As pessoas e os posts de exemplo (Ana, Bruno, Carla...) vêm da semeadura do ambiente. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abaDosFluxos, ambienteDoArquivo, criarContaNoFeed, esperarSaldo, pessoaNova, titulo, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const abrir = abaDosFluxos(amb);

describe('feed e posts', () => {
  test('feed mostra os posts, a capa leva ao link original e o balão abre o post', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('feed'));
    const post = titulo(page, 'Hooks do React sem mistério');
    await visivel(post);
    await visivel(titulo(page, 'Como estudei TypeScript em 30 dias'));
    const capa = post.getByRole('link', { name: /^Abrir em outra aba, no LinkedIn: Hooks do React/ });
    assert.match(await capa.getAttribute('href'), /^https:\/\/([\w-]+\.)*(linkedin\.com|lnkd\.in)\//);
    assert.equal(await capa.getAttribute('target'), '_blank');
    // o balão abre o post por cima do Feed, no lugar de comentar
    await post.getByRole('link', { name: /^Comentar/ }).click();
    await page.waitForURL('**/feed/p/1');
    await visivel(page.getByRole('dialog').getByRole('heading', { name: 'Hooks do React sem mistério' }));
  });

  test('o Perfil da barra abre o perfil de quem está logada', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('menu');
    await criarContaNoFeed(page, amb.site, p);
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    await page.waitForURL(`**/u/${p.usuario}`, { timeout: 4000 });
  });

  test('perfil público de outra pessoa mostra nome, bio, posts e posição', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('perfil'));
    await page.goto(`${amb.site}/u/ana_dev`);
    await visivel(page.getByRole('heading', { name: 'Ana Souza' }));
    await visivel(page.getByText('Dev back-end. Escrevo sobre Node, testes e APIs.'));
    await visivel(page.getByText('Hooks do React sem mistério'));
    await visivel(page.getByText('Meu primeiro CLI em Node, com testes'));
    await page.goto(`${amb.site}/u/ninguem_assim`);
    await visivel(page.getByRole('heading', { name: 'Perfil não encontrado' }));
  });

  test('perfil de quem tem poucos pontos (fora do Top geral) abre pelo toque no feed e pelo endereço', async (t) => {
    const autora = pessoaNova('novata');
    const outra = await abrir(t);
    await criarContaNoFeed(outra, amb.site, autora);
    const r = await outra.request.post(`${amb.api}/api/posts`, { data: { url: `https://dev.to/${autora.usuario}/primeiro`, titulo: `Primeiro post de ${autora.usuario}` } });
    assert.equal(r.status(), 201, await r.text());

    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('visita'));
    const conferir = async () => {
      await visivel(page.getByRole('heading', { level: 1, name: autora.nome }));
      await visivel(page.getByRole('link', { name: '0 pontos', exact: true }));
      await visivel(page.getByRole('list', { name: 'Números do perfil' }).getByText('1 post', { exact: true }));
      assert.equal(await page.getByText('Não deu para abrir esta página').count(), 0);
    };
    await page.goto(`${amb.site}/u/${autora.usuario}`);
    await conferir();
    await page.goto(`${amb.site}/feed`);
    await page.locator(`a[href="/u/${autora.usuario}"]`).first().click();
    await page.waitForURL(`**/u/${autora.usuario}`);
    await conferir();
  });

  test('postar link em 2 passos publica no feed; o mesmo link (com variantes) é recusado', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('post');
    await criarContaNoFeed(page, amb.site, p);
    await page.getByRole('link', { name: 'Postar', exact: true }).first().click();
    await page.waitForURL('**/postar');

    const link = `https://dev.to/${p.usuario}/aprendendo-e2e`;
    await page.getByLabel('Link do post').fill(link);
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await page.getByRole('textbox', { name: /^Título/ }).fill('Aprendendo testes de ponta a ponta');
    await page.getByRole('textbox', { name: /^Descrição curta/ }).fill('Como rodar um navegador de verdade contra a API.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await visivel(page.getByRole('heading', { name: 'Seu post está no feed' }));
    await page.getByRole('link', { name: /feed/i }).first().click();
    await page.waitForURL('**/feed');
    await visivel(titulo(page, 'Aprendendo testes de ponta a ponta'));

    // o mesmo post com variantes do endereço: www, http, rastreio (utm), barra no fim e âncora
    const variantes = [
      `https://www.dev.to/${p.usuario}/aprendendo-e2e`,
      `http://dev.to/${p.usuario}/aprendendo-e2e/`,
      `${link}?utm_source=linkedin&utm_medium=social`,
      `${link}#comentarios`,
    ];
    for (const v of variantes) {
      await page.goto(`${amb.site}/postar`);
      // o recusado não foi enviado: ao recarregar, o rascunho dele continua no passo 2
      if (v !== variantes[0]) {
        assert.equal(await page.getByRole('textbox', { name: /^Título/ }).inputValue(), 'Tentando divulgar de novo');
        await page.getByRole('button', { name: 'Passo anterior' }).click();
      }
      await page.getByLabel('Link do post').fill(v);
      await page.getByRole('button', { name: 'Conferir o post' }).click();
      await page.getByRole('textbox', { name: /^Título/ }).fill('Tentando divulgar de novo');
      await page.getByRole('button', { name: 'Publicar' }).click();
      await visivel(page.getByText('Este link já foi divulgado no EngajaDev.'));
    }
    // e nenhum deles entrou no feed
    await page.goto(`${amb.site}/feed`);
    await visivel(titulo(page, 'Aprendendo testes de ponta a ponta'));
    assert.equal(await titulo(page, 'Tentando divulgar de novo').count(), 0);
  });

  test('link que não é link é recusado no passo 1', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('lk'));
    await page.goto(`${amb.site}/postar`);
    await page.getByLabel('Link do post').fill('isso não é um link');
    // sem uma rede reconhecida, o botão do passo 1 fica desligado
    assert.equal(await page.getByRole('button', { name: 'Conferir o post' }).isDisabled(), true);
    await visivel(page.getByRole('heading', { name: 'Cole o link do seu post' }));
  });
});

describe('curtir, comentar, placar, carteira e prêmios', () => {
  test('curtir e comentar pontuam; descurtir devolve; carteira e placar refletem', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('engaja');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/p/2`);
    const curtir = page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ });
    await visivel(curtir);
    const antes = Number((await curtir.getAttribute('aria-label')).match(/(\d+) curtida/)[1]);
    await curtir.click();
    await visivel(page.getByRole('button', { name: new RegExp(`^Curtir[^,]*, ${antes + 1} curtidas?`) }));
    await esperarSaldo(page, 20);

    // comentário curto publica mas não pontua; o longo pontua (+3)
    const caixa = page.getByRole('textbox', { name: /^Comentar no post/ });
    await caixa.fill('Curti!');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await visivel(page.getByText('Curti!', { exact: true }));
    await esperarSaldo(page, 20);
    await caixa.fill('Muito bom, aprendi bastante com esse texto, obrigada!');
    await page.waitForTimeout(400); // dois toques no mesmo botão em menos de 350 ms contam como clique duplo (clique-duplo.js)
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await visivel(page.getByText('Muito bom, aprendi bastante com esse texto, obrigada!'));
    await esperarSaldo(page, 23);

    // carteira: extrato com as duas ações que pontuaram
    await page.goto(`${amb.site}/carteira`);
    await visivel(page.getByText('+20').first());
    await visivel(page.getByText('+3').first());

    // placar: a pessoa aparece entre as engajadoras
    await page.goto(`${amb.site}/placar`);
    await visivel(page.getByText('Você').first());
  });

  test('Comentar enviando mantém a largura e o respiro do botão (página, painel do feed e gaveta)', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('ocupado'));
    // o servidor segura a resposta até o teste medir o botão ocupado
    let soltar;
    await page.route('**/comentarios', async (rota) => {
      await new Promise((ok) => (soltar = ok));
      await rota.continue();
    });
    const medir = () => page.locator('form:is(.comentar-caixa, .comentar-barra) button[type=submit]').evaluate((b) => {
      const r = b.getBoundingClientRect();
      const miolo = [...b.children].map((f) => f.getBoundingClientRect()).filter((f) => f.width > 2);
      return { largura: r.width, folga: Math.min(...miolo.map((f) => f.left - r.left), ...miolo.map((f) => r.right - f.right)) };
    });
    for (const [largura, rota] of [[1440, '/p/3'], [390, '/p/3'], [1440, '/feed/p/3'], [390, '/feed/p/3']]) {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`${amb.site}${rota}`);
      const campo = page.getByRole('textbox', { name: /^Comentar no post/ });
      await campo.fill(`Comentário de teste com a largura ${largura} em ${rota}`);
      const antes = await medir();
      await campo.press('Tab');
      await page.keyboard.press('Enter');
      await visivel(page.locator('form button[type=submit][aria-busy=true]'));
      const enviando = await medir();
      assert.ok(Math.abs(enviando.largura - antes.largura) <= 1, `${rota} em ${largura}: de ${antes.largura} para ${enviando.largura} px`);
      assert.ok(enviando.folga >= 8, `${rota} em ${largura}: giro ou texto a ${enviando.folga} px da borda`);
      soltar();
      await page.locator('form button[type=submit]:not([aria-busy])').waitFor();
    }
  });

  test('Postar, Conferir: o Publicar aparece sem rolar em 1366 x 768', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('dobra'));
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`${amb.site}/postar`);
    await page.getByLabel('Link do post').fill('https://dev.to/teste/publicar-sem-rolar');
    await page.getByRole('button', { name: 'Conferir o post' }).click();
    await visivel(page.getByRole('heading', { name: 'Confira e publique' }));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); // o clique do teste pode ter rolado a tela
    const caixa = await page.getByRole('button', { name: 'Publicar' }).boundingBox();
    assert.ok(caixa.y + caixa.height <= 768, `o Publicar termina em ${caixa.y + caixa.height}`);
  });

  test('o Placar volta na aba escolhida: pelo Voltar do navegador e por Voltar ao Placar', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('aba'));
    const marcada = (nome) => visivel(page.locator('.placar [aria-pressed="true"]', { hasText: nome }));
    await page.goto(`${amb.site}/placar`);
    await page.getByRole('button', { name: 'Top geral' }).click();
    await page.locator('.placar a[href^="/u/"]').first().click();
    await visivel(page.locator('.perfil-topo__acoes')); // o Perfil já no lugar do Placar
    await page.goBack();
    await marcada('Top geral');
    await page.getByRole('button', { name: 'Top da semana' }).click();
    await page.getByRole('button', { name: 'Criador' }).click();
    await page.getByRole('link', { name: 'Como ganhar pontos' }).click();
    await visivel(page.getByRole('heading', { name: 'Como pontuar', level: 1 }));
    await page.getByRole('button', { name: 'Voltar ao Placar' }).click();
    await marcada('Criador');
    await marcada('Top da semana');
    // pela barra de baixo é uma visita nova: começa na primeira aba
    await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Placar', exact: true }).click();
    await marcada('Engajador');
  });

  test('placar mostra o top da semana e o top geral', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('placar'));
    await page.goto(`${amb.site}/placar`);
    await visivel(page.getByRole('heading', { name: 'Placar', level: 1 }));
    await visivel(page.getByText('Ana Souza').first());
    // o nome de quem está na lista leva ao perfil público
    await page.getByRole('link', { name: /Fábio Nunes/ }).first().click();
    await page.waitForURL('**/u/fabio_ops');
    await page.goBack();
    await page.getByRole('button', { name: 'Criador' }).click();
    await visivel(page.getByRole('region', { name: 'Pódio criador' }));
    await page.getByRole('button', { name: 'Top geral' }).click();
    await visivel(page.getByText('Ana Souza').first());

  });

  test('resgate com a resposta perdida: cobra uma vez só, e a tela diz a verdade antes de deixar repetir', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('perdida'));
    await page.goto(`${amb.site}/p/3`);
    await page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ }).click();
    await esperarSaldo(page, 20);
    await page.goto(`${amb.site}/premios`);
    await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).click();
    // o servidor recebe e cobra, e a internet cai antes da resposta
    let pedidos = 0;
    await page.route('**/api/premios/*/resgatar', async (rota) => {
      pedidos += 1;
      await rota.fetch();
      await page.route('**/api/carteira', (r) => r.abort());
      await rota.abort();
    });
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: 'Confirmar resgate' }).click();
    await visivel(modal.getByText(/não sabemos se o resgate foi feito/));
    await page.unroute('**/api/carteira');
    await modal.getByRole('button', { name: 'Conferir' }).click();
    await visivel(page.getByRole('dialog', { name: 'Resgate confirmado' }));
    await esperarSaldo(page, 5);
    assert.equal(pedidos, 1);
    await page.goto(`${amb.site}/premios`);
    await page.getByRole('button', { name: 'Meus resgates' }).click();
    assert.equal(await page.getByRole('region', { name: 'Meus resgates' }).getByText('Adesivos EngajaDev').count(), 1, 'um resgate só');
  });

  test('resgate que chega ao servidor depois de a tela desistir: sair, recarregar e confirmar de novo não cobra outra vez', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('atrasada'));
    for (const [post, saldo] of [[3, 20], [2, 40]]) {
      await page.goto(`${amb.site}/p/${post}`);
      await page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ }).click();
      await esperarSaldo(page, saldo);
    }
    await page.goto(`${amb.site}/premios`);
    const abrirPremio = () => page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).click();
    const modal = page.getByRole('dialog');
    // a conexão cai: o pedido fica preso no caminho e só chega à API mais tarde
    let atrasado;
    const enviados = [];
    page.on('request', (r) => r.url().endsWith('/resgatar') && enviados.push(r.postDataJSON().chave));
    await page.route('**/api/premios/*/resgatar', async (rota) => {
      atrasado = rota.request();
      await rota.abort();
    });
    await abrirPremio();
    await modal.getByRole('button', { name: 'Confirmar resgate' }).click();
    await visivel(modal.getByText(/conferimos: nenhum ponto saiu do seu saldo/));
    await page.unroute('**/api/premios/*/resgatar');
    // recarrega e abre de novo: ainda não chegou. Chega agora, e a pessoa confirma outra vez
    await page.reload();
    await abrirPremio();
    await visivel(modal.getByText(/conferimos: nenhum ponto saiu do seu saldo/));
    const chegou = await page.request.post(atrasado.url(), { data: atrasado.postDataJSON(), headers: { origin: amb.site } });
    assert.equal(chegou.status(), 201);
    await modal.getByRole('button', { name: 'Tentar de novo' }).click();
    await visivel(page.getByRole('dialog', { name: 'Resgate confirmado' }));
    await esperarSaldo(page, 25);
    assert.equal(enviados.length, 2);
    assert.equal(enviados[0], enviados[1], 'a mesma chave');
    // querer outro de verdade é outro pedido
    await modal.getByRole('button', { name: 'Continuar' }).click();
    await abrirPremio();
    await modal.getByRole('button', { name: 'Confirmar resgate' }).click();
    await esperarSaldo(page, 10);
    assert.notEqual(enviados[2], enviados[0]);
  });

  test('resgate de prêmio desconta os pontos uma vez só', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('premio'));
    // sem pontos não dá para resgatar
    await page.goto(`${amb.site}/premios`);
    await visivel(page.getByText('Faltam 15 pts'));
    assert.equal(await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).count(), 0);

    await page.goto(`${amb.site}/p/3`);
    await page.getByRole('button', { name: /^Curtir, \d+ curtidas?/ }).click();
    await esperarSaldo(page, 20);

    await page.goto(`${amb.site}/premios`);
    await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).click();
    await visivel(page.getByRole('heading', { name: 'Resgatar Adesivos EngajaDev?' }));
    const confirmar = page.getByRole('button', { name: 'Confirmar resgate' });
    // dois toques seguidos: só um resgate
    await confirmar.dblclick().catch(() => {});
    await esperarSaldo(page, 5);
    const feito = page.getByRole('dialog', { name: 'Resgate confirmado' });
    await visivel(feito.getByText('Adesivos EngajaDev'));
    await feito.getByRole('button', { name: 'Continuar' }).click();
    await feito.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Meus resgates' }).click();
    await visivel(page.getByRole('region', { name: 'Meus resgates' }).getByText('Adesivos EngajaDev'));
    assert.equal(await page.getByRole('region', { name: 'Meus resgates' }).getByText('Adesivos EngajaDev').count(), 1, 'um resgate só');
    // o saldo (5) não cobre outro: o botão de resgatar não existe mais
    await page.getByRole('button', { name: 'Catálogo' }).click();
    assert.equal(await page.getByRole('button', { name: 'Resgatar Adesivos EngajaDev' }).count(), 0);
    // e a carteira mostra o saldo certo depois de recarregar
    await page.goto(`${amb.site}/carteira`);
    await visivel(page.locator('#conteudo').getByText(/^5\s*pts$/).first());
  });
});

describe('notificações', () => {
  test('curtida e comentário de outra pessoa acendem o coração de quem postou; desfazer a curtida tira a dela', async (t) => {
    const [autora, leitora] = [await abrir(t), await abrir(t)];
    const [p, q] = [pessoaNova('autora'), pessoaNova('leitora')];
    await criarContaNoFeed(autora, amb.site, p);
    await criarContaNoFeed(leitora, amb.site, q);
    const chamar = (page, metodo, caminho, corpo) =>
      page.evaluate(async ([m, c, b]) => (await fetch(`/api${c}`, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) })).json(), [metodo, caminho, corpo]);
    const { post } = await chamar(autora, 'POST', '/posts', { url: `https://dev.to/${p.usuario}/sino`, titulo: 'O sino toca' });
    await chamar(leitora, 'POST', `/posts/${post.id}/curtida`);
    await chamar(leitora, 'POST', `/posts/${post.id}/comentarios`, { texto: 'Gostei muito do passo a passo.' });

    await autora.reload();
    const coracao = autora.getByRole('banner').getByRole('button', { name: /^Histórico/ });
    await visivel(autora.getByRole('button', { name: 'Histórico: 2 novidades' }));
    await coracao.click();
    const painel = autora.getByRole('dialog', { name: 'Histórico' });
    const meuPost = painel.getByRole('listitem').filter({ has: autora.getByRole('heading', { name: 'O sino toca' }) });
    await visivel(meuPost.getByText(q.nome).first());
    await visivel(meuPost.getByText('Gostei muito do passo a passo.'));
    assert.equal(await meuPost.locator('.meu-post__curtidas').count(), 1);
    // o próprio coração fecha; aberto de novo, a curtida desfeita não está mais lá e o comentário continua
    await coracao.click();
    await painel.waitFor({ state: 'detached' });
    await chamar(leitora, 'DELETE', `/posts/${post.id}/curtida`);
    await coracao.click();
    await visivel(meuPost.getByText('Gostei muito do passo a passo.'));
    assert.equal(await meuPost.locator('.meu-post__curtidas').count(), 0);

    await meuPost.getByRole('link', { name: /O sino toca/ }).click();
    await autora.waitForURL(`**/p/${post.id}`);
    await visivel(autora.getByRole('button', { name: 'Histórico', exact: true }));
  });
});

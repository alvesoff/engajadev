// Fluxos no navegador: Minha conta, mudar e-mail, páginas de erro e API fora do ar (por último: derruba a API do arquivo).
// Contra a API de verdade e um banco descartável só deste arquivo; cada teste abre um contexto novo (sem cookie) e cria as
// próprias contas. As pessoas e os posts de exemplo (Ana, Bruno, Carla...) vêm da semeadura do ambiente. Uso: npm run e2e
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { abaDosFluxos, ambienteDoArquivo, criarContaNoFeed, entrar, esperarSaldo, irPeloMenuDaConta, lerBaixado, linkDoEmail, pessoaNova, visivel } from './ajuda.mjs';

const amb = ambienteDoArquivo();
const abrir = abaDosFluxos(amb);

describe('Minha conta', () => {
  test('trocar nome e bio aparece no perfil público', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('conta');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByLabel('Nome', { exact: true }).fill('Nome Novo da Conta');
    await page.getByLabel('Bio').fill('Escrevo sobre testes no navegador.');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await page.goto(`${amb.site}/u/${p.usuario}`);
    await visivel(page.getByRole('heading', { name: 'Nome Novo da Conta' }));
    await visivel(page.getByText('Escrevo sobre testes no navegador.'));
  });

  test('foto de perfil: a da câmera entra em pé, sem a localização; trocar e remover valem para todo mundo', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('foto');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    // Metade de cima vermelha e metade de baixo azul, 900 x 1200, como uma foto tirada com o celular.
    const [deitada, transparente] = await page.evaluate(() => {
      const desenhar = (l, a, pintar) => {
        const tela = Object.assign(document.createElement('canvas'), { width: l, height: a });
        pintar(tela.getContext('2d'));
        return tela;
      };
      const foto = desenhar(1200, 900, (c) => {
        c.fillStyle = '#d00';
        c.fillRect(0, 0, 600, 900);
        c.fillStyle = '#00d';
        c.fillRect(600, 0, 600, 900);
      });
      return [foto.toDataURL('image/jpeg'), desenhar(200, 200, () => {}).toDataURL('image/png')].map((u) => u.split(',')[1]);
    });
    // EXIF como o da câmera: "gire para ficar em pé" (orientação 6) e um texto no lugar do GPS.
    const jpeg = Buffer.from(deitada, 'base64');
    const tiff = Buffer.concat([Buffer.from('4d4d002a00000008000101120003000000010006000000000000', 'hex'), Buffer.from('SEGREDO-GPS')]);
    const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0, tiff.length + 8]), Buffer.from('Exif\0\0'), tiff]);
    const camera = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);

    const campo = page.getByLabel('Escolher a foto de perfil');
    await campo.setInputFiles({ name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: camera });
    await visivel(page.getByRole('button', { name: 'Trocar foto' }));
    const doPerfil = () => page.evaluate(async (u) => (await (await fetch(`/api/usuarios/${u}`)).json()).usuario, p.usuario);
    const um = await doPerfil();
    const lida = await page.evaluate(async (url) => {
      const bytes = await (await fetch(url)).arrayBuffer();
      const imagem = await createImageBitmap(new Blob([bytes]));
      const tela = Object.assign(document.createElement('canvas'), { width: imagem.width, height: imagem.height });
      const c = tela.getContext('2d');
      c.drawImage(imagem, 0, 0);
      const cor = (y) => [...c.getImageData(imagem.width / 2, y, 1, 1).data].map((v) => (v > 128 ? 1 : 0)).slice(0, 3).join('');
      return { lado: [imagem.width, imagem.height], cima: cor(50), baixo: cor(imagem.height - 50), texto: new TextDecoder('latin1').decode(bytes) };
    }, um.fotoGrande);
    assert.deepEqual([lida.lado, lida.cima, lida.baixo], [[720, 720], '100', '001']);
    assert.doesNotMatch(lida.texto, /SEGREDO|Exif/);

    // Continua depois de recarregar.
    await page.reload();
    assert.equal(await page.getByAltText('Sua foto de perfil').getAttribute('src'), um.foto);
    await page.waitForFunction(() => document.querySelector('.foto-perfil')?.naturalWidth === 192);

    // PNG pequeno: só a do avatar. Um arquivo que não é imagem é recusado, e a foto fica.
    await campo.setInputFiles({ name: 'eu.png', mimeType: 'image/png', buffer: Buffer.from(transparente, 'base64') });
    await visivel(page.getByText('não aparece nas capas do Feed'));
    const dois = await doPerfil();
    assert.notEqual(dois.foto, um.foto);
    assert.equal(dois.fotoGrande, null);
    assert.equal(await page.evaluate(async (u) => (await fetch(u, { cache: 'no-store' })).status, um.foto), 404);
    await campo.setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
    await visivel(page.getByText('Escolha uma foto em JPEG, PNG ou WebP.'));
    assert.equal((await doPerfil()).foto, dois.foto);

    await page.getByRole('button', { name: 'Remover foto' }).click();
    await visivel(page.getByRole('button', { name: 'Adicionar foto' }));
    assert.equal((await doPerfil()).foto, null);
  });

  test('trocar a senha: a antiga para de valer e a nova entra', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('senha');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByRole('button', { name: 'Trocar senha' }).click(); // abre os campos
    await page.getByLabel('Senha atual').fill('senha-completamente-errada');
    await page.getByLabel('Senha nova', { exact: true }).fill('outra-senha-456');
    await page.getByLabel('Repita a senha nova').fill('outra-senha-456');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await visivel(page.getByText('A senha atual está errada.'));

    await page.getByLabel('Senha atual').fill(p.senha);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await visivel(page.getByText('Senha trocada.'));

    // sair também em Minha conta, sem passar pelo Perfil
    await page.getByRole('navigation', { name: 'Sua conta' }).getByRole('link', { name: 'Sair', exact: true }).click();
    await page.waitForURL('**/entrar');
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    await entrar(page, amb.site, p.email, 'outra-senha-456');
  });

  test('baixar uma cópia dos meus dados: senha errada não baixa, a certa salva o arquivo com os dados da pessoa', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('copia');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    await page.getByRole('button', { name: 'Baixar cópia' }).click();
    await page.getByLabel('Sua senha').fill('senha-completamente-errada');
    await page.getByRole('button', { name: 'Baixar arquivo' }).click();
    await visivel(page.getByText('A senha está errada.'));

    await page.getByLabel('Sua senha').fill(p.senha);
    const [arquivo] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar arquivo' }).click()]);
    assert.match(arquivo.suggestedFilename(), /^engajadev-meus-dados-\d{4}-\d{2}-\d{2}\.json$/);
    const dados = await lerBaixado(arquivo);
    assert.equal(dados.email, p.email);
    assert.equal(dados.perfil.usuario, p.usuario);
    await visivel(page.getByText('Cópia baixada.'));
  });

  test('excluir a minha conta: Cancelar e senha errada não excluem, a certa exclui, a foto some, sai da sessão e não entra mais', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('excl');
    await criarContaNoFeed(page, amb.site, p);
    await page.goto(`${amb.site}/conta`);
    const imagem = await page.evaluate(() => {
      const tela = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
      tela.getContext('2d').fillRect(0, 0, 800, 800);
      return tela.toDataURL('image/jpeg').split(',')[1];
    });
    await page.getByLabel('Escolher a foto de perfil').setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(imagem, 'base64') });
    await visivel(page.getByRole('button', { name: 'Trocar foto' }));
    const { foto, fotoGrande } = (await (await page.request.get(`${amb.api}/api/usuarios/${p.usuario}`)).json()).usuario;
    // quem confere de fora é outra pessoa: sem conta, o servidor não mostra a foto nem o perfil de ninguém
    const outra = await abrir(t);
    await entrar(outra, amb.site, 'anadev@exemplo.com');
    const status = async (caminho) => (await outra.request.get(amb.api + caminho)).status();
    const respondem = () => Promise.all([foto, fotoGrande].map(status));
    assert.deepEqual(await respondem(), [200, 200], 'a foto está no ar');
    await page.getByRole('button', { name: 'Excluir minha conta' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Excluir sua conta?' });
    await visivel(dialogo);

    // Cancelar, mesmo com a senha certa escrita: a conta continua
    await dialogo.getByLabel('Confirme com sua senha').fill(p.senha);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await dialogo.waitFor({ state: 'detached' });
    assert.equal((await page.request.get(`${amb.api}/api/usuarios/${p.usuario}`)).status(), 200, 'Cancelar não pode excluir');
    assert.deepEqual(await respondem(), [200, 200], 'Cancelar não pode tirar a foto');
    await page.getByRole('button', { name: 'Excluir minha conta' }).click();

    // senha errada: a conta continua, o erro aparece no campo e o diálogo segue aberto
    await dialogo.getByLabel('Confirme com sua senha').fill('senha-completamente-errada');
    await dialogo.getByRole('button', { name: 'Excluir minha conta' }).click();
    await visivel(dialogo.getByText('A senha está errada.'));
    assert.ok(page.url().endsWith('/conta'), 'não deveria sair de Minha conta');
    const perfil = await page.request.get(`${amb.api}/api/usuarios/${p.usuario}`);
    assert.equal(perfil.status(), 200, 'a conta deveria continuar existindo');

    // senha certa: a conta é excluída e a pessoa cai no login com o aviso
    await dialogo.getByLabel('Confirme com sua senha').fill(p.senha);
    await dialogo.getByRole('button', { name: 'Excluir minha conta' }).click();
    await page.waitForURL('**/entrar?conta=excluida');
    await visivel(page.getByText('Sua conta foi excluída e seus dados pessoais foram apagados.'));
    assert.equal(await status(`/api/usuarios/${p.usuario}`), 404, 'o perfil some');
    assert.deepEqual(await respondem(), [404, 404], 'o endereço da foto deixa de responder');

    // sem sessão: páginas de quem está logada mandam para o login
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');

    // e o mesmo e-mail e senha não entram mais
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    assert.ok(page.url().includes('/entrar'), 'a conta excluída não pode entrar');
  });
});

describe('Mudar e-mail, Confirmar e-mail e Cancelar troca', () => {
  async function pedirTroca(page, p, emailNovo) {
    await page.goto(`${amb.site}/conta`);
    await page.getByRole('button', { name: 'Trocar e-mail' }).click(); // abre os campos
    await page.getByLabel('E-mail novo').fill(emailNovo);
    await page.getByLabel('Sua senha').fill(p.senha);
    await page.getByRole('button', { name: 'Enviar link ao e-mail novo' }).click();
    await visivel(page.getByText(`Enviamos um link para ${emailNovo}.`));
  }

  test('o e-mail só muda quando o link do e-mail novo é aberto; depois entra com o novo', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('mail');
    await criarContaNoFeed(page, amb.site, p);
    const novo = `novo.${p.usuario}@teste.com`;
    await pedirTroca(page, p, novo);
    // até abrir o link, vale o e-mail atual
    await page.reload();
    await visivel(page.getByText(`Falta confirmar ${novo}.`));
    await visivel(page.getByText(p.email, { exact: true }).first());

    // o link abre em outro aparelho (contexto sem cookie) e confirma na hora
    const outro = await abrir(t);
    await outro.goto(await linkDoEmail(amb, novo, '/confirmar-email'));
    await visivel(outro.getByRole('heading', { name: 'E-mail confirmado' }));
    await visivel(outro.getByText(`Seu e-mail agora é ${novo}.`));

    // aberto de novo dentro do prazo, o link já usado só repete que deu certo
    await outro.goto('about:blank');
    await outro.goto(await linkDoEmail(amb, novo, '/confirmar-email'));
    await visivel(outro.getByRole('heading', { name: 'E-mail confirmado' }));

    // a conta saiu de todos os aparelhos; o e-mail antigo não entra, o novo entra
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar?sessao=vencida');
    await page.getByLabel('E-mail').fill(p.email);
    await page.getByLabel('Senha', { exact: true }).fill(p.senha);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await visivel(page.getByRole('alert').first());
    await entrar(page, amb.site, novo, p.senha);
  });

  test('Cancelar troca invalida o link e mantém o e-mail atual', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('canc');
    await criarContaNoFeed(page, amb.site, p);
    const novo = `cancelado.${p.usuario}@teste.com`;
    await pedirTroca(page, p, novo);
    const link = await linkDoEmail(amb, novo, '/confirmar-email');
    await page.reload();
    await visivel(page.getByText(`Falta confirmar ${novo}.`));
    await page.getByRole('button', { name: 'Cancelar troca' }).click();
    await visivel(page.getByText('Troca cancelada.'));

    const outro = await abrir(t);
    await outro.goto(link);
    await visivel(outro.getByRole('heading', { name: 'Link vencido' }));

    // segue entrando com o e-mail de antes
    await page.context().clearCookies();
    await entrar(page, amb.site, p.email, p.senha);
  });
});

describe('páginas e servidor', () => {
  test('aviso dos Termos: em cada largura, tocar na letra de cada link abre o documento dele', async (t) => {
    const page = await abrir(t);
    await entrar(page, amb.site, 'brunolima@exemplo.com'); // conta de exemplo, que ainda não aceitou os termos em vigor
    await visivel(page.getByRole('region', { name: 'Termos atualizados' }));
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 345, 360, 390, 599, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const errados = await page.locator('.aviso-termos :is(a, button)').evaluateAll((alvos) => alvos.flatMap((alvo) => {
        const texto = document.createRange();
        texto.selectNodeContents(alvo);
        const r = texto.getBoundingClientRect();
        const pontos = [0.05, 0.5, 0.95].flatMap((f) => Array.from({ length: Math.floor(r.height) - 2 }, (_, i) => [r.left + r.width * f, r.top + 1.5 + i]));
        const altura = alvo.getBoundingClientRect().height;
        return [...(altura < 43.5 ? [`${alvo.textContent}: ${altura} px`] : []), ...new Set(pontos.map(([x, y]) => document.elementFromPoint(x, y)).filter((e) => !alvo.contains(e)).map((e) => `${alvo.textContent} coberto por ${e?.textContent.slice(0, 30)}`))];
      }));
      assert.deepEqual(errados, [], `em ${width}`);
    }
  });

  test('"e-mail" não parte no hífen: Privacidade e avisos da troca de e-mail, do celular ao computador', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('hifen');
    await criarContaNoFeed(page, amb.site, p);
    // a linha de cada letra: a palavra partida tem o "e" numa linha e o "l" na outra
    const partidos = () => page.locator('body').evaluate((raiz) => {
      const textos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      const linha = (no, i) => {
        const letra = document.createRange();
        letra.setStart(no, i);
        letra.setEnd(no, i + 1);
        return letra.getBoundingClientRect().top;
      };
      const achados = [];
      while (textos.nextNode()) {
        const no = textos.currentNode;
        for (const { index } of no.data.matchAll(/e-mail/gi)) if (Math.abs(linha(no, index) - linha(no, index + 5)) > 1) achados.push(no.data.slice(Math.max(0, index - 30), index + 12));
      }
      return achados;
    });
    const conferir = async (onde) => {
      await page.evaluate(() => document.fonts.ready);
      for (let width = 320; width <= 440; width += 5) {
        await page.setViewportSize({ width, height: 900 });
        assert.deepEqual(await partidos(), [], `${onde} em ${width}`);
      }
      for (const width of [600, 900, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert.deepEqual(await partidos(), [], `${onde} em ${width}`);
      }
    };
    await page.goto(`${amb.site}/privacidade`);
    await visivel(page.getByRole('heading', { level: 1, name: 'Política de privacidade' }));
    await conferir('Privacidade');
    await page.goto(`${amb.site}/conta`);
    await visivel(page.getByRole('heading', { level: 1, name: 'Minha conta' }));
    await conferir('Minha conta');
    await page.getByRole('button', { name: 'Trocar e-mail' }).click();
    await page.getByLabel('E-mail novo').fill(`novo.${p.email}`);
    await page.getByLabel('Sua senha').fill(p.senha);
    await page.getByRole('button', { name: 'Enviar link ao e-mail novo' }).click();
    await visivel(page.getByText(`Enviamos um link para novo.${p.email}.`));
    await conferir('Minha conta, link enviado');
    await page.getByRole('button', { name: 'Fechar a troca de e-mail' }).click();
    await page.getByRole('button', { name: 'Cancelar troca' }).click();
    await visivel(page.getByText('Troca cancelada.'));
    await conferir('Minha conta, troca cancelada');
  });

  test('endereço que não existe mostra a página 404 com caminho de volta', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('n404'));
    await page.goto(`${amb.site}/essa-rota-nao-existe`);
    await visivel(page.getByRole('heading', { name: 'Essa página não existe' }));
    await page.getByRole('link', { name: 'Ir para o feed', exact: true }).click();
    await page.waitForURL('**/feed');
  });

  test('sem conta, endereço que não existe mostra a 404 (não o login) e leva a Entrar', async (t) => {
    const page = await abrir(t);
    await page.goto(`${amb.site}/essa-rota-nao-existe`);
    await visivel(page.getByRole('heading', { name: 'Essa página não existe' }));
    assert.ok(page.url().endsWith('/essa-rota-nao-existe'), 'não manda para o login');
    await page.locator('#conteudo').getByRole('link', { name: 'Entrar', exact: true }).click();
    await page.waitForURL('**/entrar');
    // tela que existe e pede conta continua levando ao login
    await page.goto(`${amb.site}/carteira`);
    await page.waitForURL('**/entrar');
  });

  test('servidor acordando: a casca da página e o aviso aparecem enquanto a API não responde', async (t) => {
    const page = await abrir(t);
    let soltar;
    const acordou = new Promise((r) => (soltar = r));
    await page.route('**/api/auth/eu', async (rota) => {
      await acordou;
      await rota.continue();
    });
    await page.goto(`${amb.site}/cadastro`);
    await visivel(page.locator('.topo--publico'));
    await visivel(page.locator('.form-entrada .esqueleto').first());
    const aviso = page.locator('.aviso-servidor');
    await visivel(aviso);
    // discreto: não cobre a marca
    const [caixa, marca] = [await aviso.boundingBox(), await page.locator('.topo--publico').boundingBox()];
    assert.ok(caixa.y > marca.y + marca.height, 'o aviso não cobre o cabeçalho');
    soltar();
    await visivel(page.getByLabel('E-mail'));
    await aviso.waitFor({ state: 'hidden' });
  });

  test('post que não existe não quebra a tela', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('p404'));
    await page.goto(`${amb.site}/p/999999`);
    await visivel(page.getByRole('heading', { name: 'Esse post não existe mais' }));
  });

  test('arquivo da tela que não baixa mostra a página de erro, e recarregar abre a tela', async (t) => {
    const page = await abrir(t);
    await criarContaNoFeed(page, amb.site, pessoaNova('erro'));
    // o site atualizou no meio da visita: o arquivo da tela de Minha conta não baixa
    const arquivoDaTela = /\/(paginas|assets)\/Conta[^/]*$/; // no Vite de desenvolvimento e no build
    await page.route(arquivoDaTela, (rota) => rota.abort());
    await irPeloMenuDaConta(page, 'Minha conta');
    await visivel(page.getByRole('heading', { name: 'Não deu para abrir esta página' }));
    await visivel(page.getByRole('link', { name: 'Voltar' }));
    await page.unroute(arquivoDaTela);
    // recarregar a página (com o arquivo disponível de novo) abre a tela
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'Minha conta', level: 1 }));
  });

  // Por último: derruba e religa a API.
  test('API fora do ar avisa, mantém a sessão e volta quando a API volta', async (t) => {
    const page = await abrir(t);
    const p = pessoaNova('fora');
    await criarContaNoFeed(page, amb.site, p);
    await amb.derrubarApi();
    let religada = false;
    t.after(async () => {
      if (!religada) await amb.reiniciarApi();
    });
    await page.reload();
    await visivel(page.getByRole('heading', { name: 'O servidor está fora do ar' }));
    assert.ok(page.url().endsWith('/feed'), 'não manda para o login');
    await amb.reiniciarApi();
    religada = true;
    await page.reload();
    await visivel(page.getByRole('heading', { level: 1, name: 'Feed' }));
    await esperarSaldo(page);
    assert.ok(page.url().endsWith('/feed'));
  });
});

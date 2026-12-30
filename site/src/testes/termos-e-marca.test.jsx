// Vistoria de dezembro/2026: Termos de uso e Política de privacidade existem (antes os links levavam de volta ao
// Cadastro) e o produto tem uma marca só, a logo aprovada (Batimento duas cores).
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import { CANAL_DE_CONTATO, IDADE_MINIMA } from '../textos-legais.js';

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

describe('Termos de uso e Política de privacidade', () => {
  it('os links da caixa de termos do Cadastro levam às duas páginas, em outra aba', async () => {
    abrir('/cadastro');
    const termos = await screen.findByRole('link', { name: 'Termos de uso' }, ESPERA);
    const privacidade = screen.getByRole('link', { name: 'Política de privacidade' });
    expect(termos.getAttribute('href')).toBe('/termos');
    expect(privacidade.getAttribute('href')).toBe('/privacidade');
    for (const l of [termos, privacidade]) {
      expect(l.getAttribute('target')).toBe('_blank');
      expect(l.getAttribute('rel')).toMatch(/noopener/);
    }
  });

  it.each([
    ['/termos', 'Termos de uso', 'Política de privacidade'],
    ['/privacidade', 'Política de privacidade', 'Termos de uso'],
  ])('%s abre sem conta, com o título, o aviso de texto provisório e o link para o outro documento', async (rota, titulo, outro) => {
    abrir(rota);
    expect(await screen.findByRole('heading', { level: 1, name: titulo }, ESPERA)).toBeTruthy();
    expect(screen.getByText(/Texto provisório/)).toBeTruthy();
    expect(screen.getByRole('link', { name: outro }).getAttribute('href')).toBe(rota === '/termos' ? '/privacidade' : '/termos');
    // tela pública: sem saldo nem menu de quem está logado
    expect(screen.queryByRole('link', { name: /Abrir carteira/ })).toBeNull();
    expect(document.title).toBe(`${titulo} · EngajaDev`);
  });

  it('/termos mostra os pontos em aberto de textos-legais.js', async () => {
    abrir('/termos');
    const texto = (await screen.findByRole('article', {}, ESPERA)).textContent;
    for (const f of [`Idade mínima para criar conta: ${IDADE_MINIMA}.`, `Dúvidas sobre estes termos: ${CANAL_DE_CONTATO}.`]) expect(texto).toContain(f);
  });

  it('/privacidade não tem nada a definir nem promete prazo: diz o que sai na hora, o que fica e onde pedir', async () => {
    abrir('/privacidade');
    const artigo = await screen.findByRole('article', {}, ESPERA);
    expect(artigo.textContent).not.toMatch(/a definir|undefined|null|\d+ dias/);
    for (const p of artigo.querySelectorAll('p')) expect(p.textContent.trim()).not.toMatch(/^$|: ?\.?$/); // nenhuma frase vazia sem o e-mail de contato
    expect(artigo.textContent).toContain('baixa um arquivo com uma cópia dos seus dados e exclui a conta');
    expect(artigo.textContent).toContain('ninguém pode postar o mesmo link de novo');
    expect(artigo.textContent).toMatch(/fica guardado sem prazo depois da exclusão.*O endereço do link pode conter o seu nome/);
    expect(artigo.textContent).toMatch(/pontos que outras pessoas ganharam .* ficam com elas/);
    expect(artigo.textContent).not.toMatch(/Para outros pedidos/);
  });

  // cada página tem a sua data: a Privacidade mudou depois, sem mudar os Termos
  it.each([
    ['/termos', 'Atualizado em 18 de dezembro de 2026. Veja também a Política de privacidade.'],
    ['/privacidade', 'Atualizado em 30 de dezembro de 2026. Veja também os Termos de uso.'],
  ])('o pé de %s mostra a data da própria página e o link para a outra', async (rota, pe) => {
    abrir(rota);
    expect((await screen.findByText(/Atualizado em/, {}, ESPERA)).textContent).toBe(pe);
  });

  it('nenhum ponto em aberto fica escrito direto em Legal.jsx', () => {
    expect(fs.readFileSync(path.resolve(__dirname, '../paginas/Legal.jsx'), 'utf8')).not.toMatch(/a definir/);
  });

  it('a Política de privacidade diz o que fica público e que o e-mail não aparece', async () => {
    abrir('/privacidade');
    await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' }, ESPERA);
    expect(screen.getByRole('heading', { level: 2, name: 'O que fica público' })).toBeTruthy();
    expect(document.querySelector('.documento').textContent).toMatch(/Seu e-mail não aparece para outras pessoas/);
    // o servidor responde perfil, posts, comentários, placar e quem segue quem sem pedir sessão: a página diz isso
    expect(screen.getByText(/^Qualquer pessoa, mesmo sem conta, pode ver seu nome, .*sua bio, sua foto, seus posts, seus comentários, seus pontos/)).toBeTruthy();
    expect(document.querySelector('.documento').textContent).toMatch(/placar da semana aparece também nas telas de recuperar a senha e de confirmar o e-mail, com a posição, o nome e os pontos das três primeiras pessoas/);
    expect(screen.getByText(/Sua bio, se você escrever uma, também fica guardada/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/tecnologias e links|pedir para apagar/);
    expect(screen.getByRole('heading', { level: 2, name: 'Seus direitos' })).toBeTruthy();
  });

  it('a Política de privacidade fala da foto, de quem segue quem e de todas as redes em que o servidor busca o link', async () => {
    abrir('/privacidade');
    await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' }, ESPERA);
    const secao = (nome) => screen.getByRole('heading', { level: 2, name: nome }).closest('section').textContent;
    const guardamos = secao('Quais dados guardamos');
    expect(guardamos).toContain('Foto de perfil, se você quiser enviar uma.');
    expect(guardamos).toContain('quem você segue');
    // uma rede nova em FONTES (previa-fontes.js) precisa entrar no texto
    const NOMES = { youtube: 'YouTube', devto: 'Dev.to', github: 'GitHub', tabnews: 'TabNews' };
    const { FONTES } = await import('../../../backend/src/previa-fontes.js');
    for (const rede of Object.keys(FONTES)) expect(guardamos).toContain(NOMES[rede] ?? `(rede sem nome no teste: ${rede})`);
    // Postar busca assim que o link é colado ou digitado; no banco e no Feed, só entra o que foi publicado
    expect(guardamos).toContain('Quando você cola, digita ou publica um link do YouTube');
    expect(guardamos).toContain('Se você publicar, guardamos isso para mostrar no Feed');
    expect(guardamos).toContain('Se você não publicar, o que buscamos fica só por um tempo na memória do servidor, sem ligação com a sua conta, e não vai para o nosso banco de dados.');
    const publico = secao('O que fica público');
    expect(publico).toContain('Sua foto de perfil.');
    expect(publico).toContain('ela é apagada junto com a conta');
    expect(publico.match(/quem você segue/gi)).toHaveLength(1); // dito uma vez só
    // com quem os dados são compartilhados: os serviços da configuração do repositório
    const raiz = path.resolve(__dirname, '../../..');
    const usamos = secao('Para que usamos');
    for (const servico of ['Vercel', 'Render', 'Resend']) expect(usamos).toContain(servico);
    const render = fs.readFileSync(path.join(raiz, 'render.yaml'), 'utf8');
    expect(render).toMatch(/RESEND_API_KEY/);
    expect([...new Set(render.match(/region: \w+/g))]).toEqual(['region: virginia']); // mudou de região: mude o país no texto
    expect(usamos).toContain('nos Estados Unidos');
    // o navegador só carrega arquivos do próprio site: se isso mudar, a página precisa dizer
    const csp = fs.readFileSync(path.join(raiz, 'site/vercel.json'), 'utf8').match(/"default-src[^"]*"/)[0];
    expect(csp).not.toMatch(/https?:/);
    expect(guardamos).toMatch(/endereço IP por até uma hora.*Não gravamos o IP no nosso banco/);
  });

  it('o menu da conta (quem entrou) e o rodapé das telas de entrada levam aos dois documentos', async () => {
    for (const rota of ['/u/anasouza', '/conta']) {
      abrir(rota);
      if (rota !== '/conta') fireEvent.click(await screen.findByRole('button', { name: 'Menu da conta' }, ESPERA));
      const menu = rota === '/conta' ? await screen.findByRole('navigation', { name: 'Sua conta' }, ESPERA) : await screen.findByRole('dialog', { name: 'Menu da conta' }, ESPERA);
      expect(within(menu).getByRole('link', { name: /^\s*Termos/ }).getAttribute('href')).toBe('/termos');
      expect(within(menu).getByRole('link', { name: 'Privacidade' }).getAttribute('href')).toBe('/privacidade');
      cleanup();
    }
    abrir('/entrar');
    const rodapeEntrada = (await screen.findAllByRole('contentinfo', {}, ESPERA)).at(-1);
    expect(within(rodapeEntrada).getByRole('link', { name: 'Termos' }).getAttribute('href')).toBe('/termos');
    expect(within(rodapeEntrada).getByRole('link', { name: 'Privacidade' }).getAttribute('href')).toBe('/privacidade');
  });
});

describe('Uma marca só: Batimento duas cores', () => {
  it('Entrar, Cadastro e o Feed têm o mesmo cabeçalho: só o nome, nas duas cores', async () => {
    for (const rota of ['/entrar', '/cadastro', '/feed']) {
      abrir(rota);
      const marca = within(await screen.findByRole('banner', {}, ESPERA)).getByRole('link', { name: /^EngajaDev/ });
      expect(marca.querySelector('svg'), rota).toBeNull();
      expect([...marca.querySelectorAll('.marca__engaja, .marca__dev')].map((x) => x.textContent), rota).toEqual(['Engaja', 'Dev']);
      cleanup();
    }
    const { container } = abrir('/privacidade'); // Termos e Privacidade: o mesmo nome do cabeçalho do app
    await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' }, ESPERA);
    expect(container.querySelector('.topo .marca').textContent).toBe('EngajaDev');
    expect(container.querySelector('.topo svg')).toBeNull();
    expect(container.querySelector('.entrada__rodape').textContent).toMatch(/Iniciativa independente · comunidade AceleraDev/);
  });

  it('o ícone do site (aba e tela inicial) é o Batimento, sem metadados soltos', () => {
    const publico = path.resolve(__dirname, '../../public');
    const svg = fs.readFileSync(path.join(publico, 'icone.svg'), 'utf8');
    expect(svg).toMatch(/M150 592H300L366 504L446 682L552 364L628 552/);
    expect(svg).toMatch(/#3FBAC2/i);
    expect(svg).not.toMatch(/c2pa|metadata/);
    const manifesto = JSON.parse(fs.readFileSync(path.join(publico, 'manifest.webmanifest'), 'utf8'));
    for (const i of manifesto.icons) expect(fs.existsSync(path.join(publico, i.src))).toBe(true);
  });
});

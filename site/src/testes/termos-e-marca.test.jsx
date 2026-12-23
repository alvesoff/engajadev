// Vistoria de dezembro/2026: Termos de uso e Política de privacidade existem (antes os links levavam de volta ao
// Cadastro) e o produto tem uma marca só, a logo aprovada (Batimento duas cores).
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { ProvedorEstado } from '../estado.jsx';
import App from '../App.jsx';
import {
  ATUALIZADO, CANAL_DE_CONTATO, DOCUMENTO_DO_RESPONSAVEL, ENCARREGADO, ENDERECO_DO_RESPONSAVEL, FORO, IDADE_MINIMA, PRAZO_DE_EXCLUSAO,
  PRAZO_DOS_DOCUMENTOS, PRAZO_DOS_EMAILS, PRIVACIDADE,
  RESPONSAVEL_PELOS_DADOS, TERMOS,
} from '../textos-legais.js';

const ESPERA = { timeout: 3000 };
const RESPONSAVEL = `${RESPONSAVEL_PELOS_DADOS}, ${DOCUMENTO_DO_RESPONSAVEL}, ${ENDERECO_DO_RESPONSAVEL}.`;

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

  it.each([
    ['/termos', TERMOS, [`Quem responde pelo EngajaDev: ${RESPONSAVEL}`, `Idade mínima para criar conta: ${IDADE_MINIMA}.`, `seria julgado: ${FORO}.`, `Dúvidas sobre estes termos: ${CANAL_DE_CONTATO}.`]],
    ['/privacidade', PRIVACIDADE, [`Responsável pelos dados (controlador): ${RESPONSAVEL}`, `Encarregado pelos dados (DPO): ${ENCARREGADO}.`, `Como pedir: ${CANAL_DE_CONTATO}.`, `em ${PRAZO_DE_EXCLUSAO} depois que você exclui a conta.`, `A equipe apaga à mão. Prazo: ${PRAZO_DOS_EMAILS}.`, `o prazo é outro: ${PRAZO_DOS_DOCUMENTOS}.`]],
  ])('%s mostra o texto inteiro, os pontos em aberto e a data de textos-legais.js', async (rota, secoes, frases) => {
    abrir(rota);
    const texto = (await screen.findByRole('article', {}, ESPERA)).textContent;
    for (const f of [...secoes.flat(3), ...frases, `Atualizado em ${ATUALIZADO}.`]) expect(texto).toContain(f);
  });

  it('nenhum ponto em aberto fica escrito direto em Legal.jsx', () => {
    expect(fs.readFileSync(path.resolve(__dirname, '../paginas/Legal.jsx'), 'utf8')).not.toMatch(/a definir/);
  });

  it('a Política de privacidade diz o que fica público e que o e-mail não aparece', async () => {
    abrir('/privacidade');
    await screen.findByRole('heading', { level: 1, name: 'Política de privacidade' }, ESPERA);
    expect(screen.getByRole('heading', { level: 2, name: 'O que fica público' })).toBeTruthy();
    expect(screen.getByText(/Seu e-mail não aparece para outras pessoas/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Seus direitos' })).toBeTruthy();
  });

  it('os rodapés do app e das telas de entrada levam aos dois documentos', async () => {
    abrir('/feed');
    const rodape = (await screen.findAllByRole('contentinfo', {}, ESPERA)).at(-1);
    expect(within(rodape).getByRole('link', { name: 'Termos' }).getAttribute('href')).toBe('/termos');
    expect(within(rodape).getByRole('link', { name: 'Privacidade' }).getAttribute('href')).toBe('/privacidade');
    cleanup();
    abrir('/entrar');
    const rodapeEntrada = (await screen.findAllByRole('contentinfo', {}, ESPERA)).at(-1);
    expect(within(rodapeEntrada).getByRole('link', { name: 'Termos' }).getAttribute('href')).toBe('/termos');
    expect(within(rodapeEntrada).getByRole('link', { name: 'Privacidade' }).getAttribute('href')).toBe('/privacidade');
  });
});

describe('Uma marca só: Batimento duas cores', () => {
  it('Login e Cadastro mostram a mesma marca do cabeçalho do app (o desenho do Batimento)', async () => {
    for (const rota of ['/entrar', '/cadastro', '/feed']) {
      const { container } = abrir(rota);
      await screen.findAllByRole('heading', { level: 1 }, ESPERA);
      const icones = container.querySelectorAll('svg.marca__icone');
      expect(icones.length, rota).toBeGreaterThan(0);
      for (const svg of icones) {
        expect(svg.querySelector('.marca__linha')).toBeTruthy();
        expect(svg.querySelector('.marca__seta')).toBeTruthy();
      }
      expect(container.querySelector('.marca-a, .marca__quadro, .marca__pulso')).toBeNull();
      cleanup();
    }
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

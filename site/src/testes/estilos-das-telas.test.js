// O estilo de uma tela que falhou na pré-carga (rede caiu) é pedido de novo antes de a tela aparecer.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { comEstilos } from '../estilos-das-telas.js';

const links = () => [...document.head.querySelectorAll('link[rel="stylesheet"]')];
const TELA = { default: () => null };

/** Como o Vite faz: põe o <link> no head e ele falha. */
function falhar(href) {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
  document.head.append(link);
  link.dispatchEvent(new Event('error'));
}

afterEach(() => {
  vi.useRealTimers();
  // o que ainda estava a caminho chega: nada fica faltando para o teste seguinte
  links().forEach((l) => {
    l.dispatchEvent(new Event('load'));
    l.remove();
  });
});

describe('Estilo de tela que não baixou', () => {
  it('sem nada faltando, a tela sai direto e nenhum estilo é pedido', async () => {
    expect(await comEstilos(async () => TELA)).toBe(TELA);
    expect(links()).toHaveLength(0);
  });

  it('falhou na pré-carga: é pedido de novo, a tela espera por ele e ele não se repete depois', async () => {
    falhar('/assets/Rankings-a.css');
    expect(links()).toHaveLength(0);
    let mostrou = false;
    const tela = comEstilos(async () => TELA).then((t) => {
      mostrou = true;
      return t;
    });
    await vi.waitFor(() => expect(links()).toHaveLength(1));
    expect(links()[0].href).toMatch(/\/assets\/Rankings-a\.css$/);
    expect(mostrou).toBe(false);
    links()[0].dispatchEvent(new Event('load'));
    expect(await tela).toBe(TELA);
    await comEstilos(async () => TELA);
    expect(links()).toHaveLength(1);
  });

  it('continua sem internet: a tela aparece assim mesmo e o estilo vem quando a internet volta', async () => {
    falhar('/assets/carteira-a.css');
    const tela = comEstilos(async () => TELA);
    await vi.waitFor(() => expect(links()).toHaveLength(1));
    links()[0].dispatchEvent(new Event('error'));
    expect(await tela).toBe(TELA);
    expect(links()).toHaveLength(0);
    window.dispatchEvent(new Event('online'));
    expect(links()).toHaveLength(1);
  });

  it('conexão que não responde não segura a tela para sempre', async () => {
    vi.useFakeTimers();
    falhar('/assets/Perfil-a.css');
    const tela = comEstilos(async () => TELA);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await tela).toBe(TELA);
  });
});

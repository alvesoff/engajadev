// A bateria (scripts/bateria.mjs): a fila não passa do número de processos combinado e a mudança pede os testes certos.
import { describe, expect, test } from 'vitest';
import path from 'node:path';
import { notaDeFalhas, ordenar, processosDestePC, rodarFila } from '../../scripts/bateria/fila.mjs';
import { oQueRodar } from '../../scripts/bateria/tocados.mjs';

const RAIZ = path.resolve(import.meta.dirname, '../../..');
const nomes = (campo) => (campo === 'tudo' ? 'tudo' : [...campo].map((f) => path.basename(f)));

describe('fila', () => {
  test('usa no máximo 70% dos processadores, e pelo menos um', () => {
    expect([1, 2, 4, 8, 16].map(processosDestePC)).toEqual([1, 1, 2, 5, 11]);
  });

  test('começa pelo que falhou mais; depois, pelo que demora mais', () => {
    const tarefas = [{ id: 'rapido' }, { id: 'lento' }, { id: 'falhou' }, { id: 'novo', ms: 50 }];
    expect(ordenar(tarefas, { rapido: { ms: 10 }, lento: { ms: 90 }, falhou: { ms: 1, falhas: 1 } }).map((t) => t.id)).toEqual(['falhou', 'lento', 'novo', 'rapido']);
    expect([notaDeFalhas(0, true), notaDeFalhas(1, false), notaDeFalhas(0.1, false)]).toEqual([1, 0.5, 0]);
  });

  test('não passa dos lugares, respeita o limite por tipo e não roda o que depende de algo que falhou', async () => {
    let ocupados = 0;
    let pico = 0;
    let doTipo = 0;
    let picoDoTipo = 0;
    const rodadas = [];
    const tarefas = [
      ...Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, tipo: 'a', peso: 2 })),
      { id: 'grande', tipo: 'b', peso: 99 },
      { id: 'quebra', tipo: 'b', peso: 1 },
      { id: 'depois', tipo: 'b', peso: 1, depende: ['quebra'] },
    ];
    const r = await rodarFila(tarefas, {
      lugares: 5,
      juntas: { a: 1 },
      rodar: async (t) => {
        rodadas.push(t.id);
        ocupados += Math.min(t.peso, 5);
        doTipo += t.tipo === 'a';
        pico = Math.max(pico, ocupados);
        picoDoTipo = Math.max(picoDoTipo, doTipo);
        await new Promise((ok) => setTimeout(ok, 1));
        ocupados -= Math.min(t.peso, 5);
        doTipo -= t.tipo === 'a';
        return { ok: t.id !== 'quebra', ms: 1, falhas: [] };
      },
    });
    expect(r.size).toBe(tarefas.length);
    expect(pico).toBe(5);
    expect(picoDoTipo).toBe(1);
    expect(rodadas).not.toContain('depois');
    expect(r.get('depois')).toMatchObject({ ok: false, falhas: [{ erro: 'não rodou: quebra falhou antes' }] });
  });
});

describe('só o que a mudança tocou', () => {
  test('uma tela: as conferências do código, os testes do site e só essa tela nas auditorias', () => {
    const r = oQueRodar(RAIZ, ['site/src/paginas/Rankings.jsx']);
    expect([...r.rotas]).toEqual(['/placar']);
    expect([...r.partes].sort()).toEqual(['acessibilidade', 'build', 'e2e', 'estouro', 'orcamento', 'sobras', 'tokens', 'vitest']);
    expect(nomes(r.e2e)).toContain('fluxos-feed-e-pontos.e2e.mjs');
    expect(nomes(r.e2e)).not.toContain('fluxos-entrar.e2e.mjs');
  });

  test('o que aparece em toda tela pede todas elas', () => {
    for (const f of ['site/src/App.jsx', 'site/src/estilos/tokens.css', 'site/src/componentes/ui.jsx', 'site/vercel.json']) {
      const r = oQueRodar(RAIZ, [f]);
      expect([f, r.rotas, r.e2e]).toEqual([f, 'tudo', 'tudo']);
    }
  });

  test('o servidor pede os testes dele e os do navegador; um teste sozinho pede só ele', () => {
    expect(oQueRodar(RAIZ, ['backend/src/seguir.js'])).toMatchObject({ backend: 'tudo', e2e: 'tudo' });
    const teste = ['seguir', 'test', 'js'].join('.'); // o nome inteiro aqui faria este teste contar como um que fala dele
    const r = oQueRodar(RAIZ, [`backend/test/${teste}`]);
    expect(nomes(r.backend)).toEqual([teste]);
    expect([...r.partes]).toEqual(['servidor']);
  });

  test('ajuda de teste pede quem a importa; os .sh do banco pedem os testes que os rodam', () => {
    expect(nomes(oQueRodar(RAIZ, ['site/e2e/acessibilidade-logadas.mjs']).e2e).sort()).toEqual(['acessibilidade-logadas-celular.e2e.mjs', 'acessibilidade-logadas-desktop.e2e.mjs']);
    expect(nomes(oQueRodar(RAIZ, ['scripts/lib-banco.sh']).vitest)).toContain('backup-do-banco.test.js');
  });
});

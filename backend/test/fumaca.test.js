import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { criarAmbiente } from './ajuda.js';
import { rodarFumaca } from '../scripts/fumaca.js';

const SCRIPT = fileURLToPath(new URL('../scripts/fumaca.js', import.meta.url));
const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

async function comAmbiente(opcoes, fn) {
  const amb = await criarAmbiente(opcoes);
  try {
    await fn(amb);
  } finally {
    await amb.fechar();
  }
}

function rodarCli(args, env = {}) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { env: { ...process.env, ...env } });
    let saida = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (saida += d));
    p.on('close', (codigo) => ok({ codigo, saida }));
  });
}

describe('script de fumaça de produção', () => {
  test('passa em todos os passos contra uma API saudável, remove o post e exclui a conta que criou', async () => {
    await comAmbiente({ versao: 'abc1234' }, async (amb) => {
      const linhas = [];
      const r = await rodarFumaca({ base: amb.base, versaoEsperada: 'abc1234', log: (l) => linhas.push(l) });
      assert.equal(r.ok, true, linhas.join('\n'));
      assert.ok(r.resultados.length >= 9);
      const texto = linhas.join('\n');
      assert.match(texto, /versão abc1234/);
      // Nada de senha, e-mail ou cookie no relatório.
      assert.doesNotMatch(texto, /@engajadev\.invalid|cookie|senha:/i);
      const feed = await amb.cliente().get('/api/posts');
      assert.equal(feed.body.posts.length, 0);
      assert.match(texto, new RegExp(`@${r.usuario}: criada e excluída`));
      const perfil = await amb.cliente().get(`/api/usuarios/${r.usuario}`);
      assert.equal(perfil.status, 404);
    });
  });

  test('falha quando a API não mostra a versão', async () => {
    await comAmbiente({}, async (amb) => {
      const r = await rodarFumaca({ base: amb.base, log: () => {} });
      assert.equal(r.ok, false);
      assert.equal(r.resultados[0].ok, false);
      assert.equal(r.resultados.length, 1);
    });
  });

  test('falha quando a versão no ar não é a esperada', async () => {
    await comAmbiente({ versao: 'abc1234' }, async (amb) => {
      const r = await rodarFumaca({ base: amb.base, versaoEsperada: 'fffffff', log: () => {} });
      assert.equal(r.ok, false);
    });
  });

  test('funciona direto na API quando recebe o segredo do proxy', async () => {
    await comAmbiente({ versao: 'abc1234', segredoProxy: SEGREDO }, async (amb) => {
      const sem = await rodarFumaca({ base: amb.base, log: () => {} });
      assert.equal(sem.ok, false);
      const com = await rodarFumaca({ base: amb.base, segredoProxy: SEGREDO, log: () => {} });
      assert.equal(com.ok, true);
    });
  });

  test('na linha de comando sai com 0 se passou, 1 se falhou e 2 sem URL, sem imprimir segredo', async () => {
    await comAmbiente({ versao: 'abc1234', segredoProxy: SEGREDO }, async (amb) => {
      const bom = await rodarCli([amb.base], { FUMACA_PROXY_SEGREDO: SEGREDO });
      assert.equal(bom.codigo, 0, bom.saida);
      assert.doesNotMatch(bom.saida, new RegExp(SEGREDO));
      const ruim = await rodarCli([amb.base]);
      assert.equal(ruim.codigo, 1);
    });
    const semUrl = await rodarCli([]);
    assert.equal(semUrl.codigo, 2);
    const fora = await rodarCli(['http://127.0.0.1:1'], { FUMACA_TIMEOUT_MS: '2000' });
    assert.equal(fora.codigo, 1);
  });
});

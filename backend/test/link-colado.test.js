// O link como o aplicativo do celular compartilha: com texto antes, depois e em outras linhas.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './ajuda.js';
import { analisarLink } from '../src/redes.js';

const LIMPO = 'https://lnkd.in/dAbC123';

describe('link colado com texto junto', () => {
  const formas = {
    'só o link': LIMPO,
    'texto antes': `Confira este post de Ana Souza: ${LIMPO}`,
    'texto depois': `${LIMPO} Vale a leitura!`,
    'quebra de linha antes e depois': `Filas no Node sem dor\n${LIMPO}\n\nEnviado do meu celular`,
    'ponto final da frase': `Leia em ${LIMPO}.`,
    'entre parênteses': `Meu post novo (${LIMPO}), passa lá`,
    'entre aspas': `“Filas no Node” “${LIMPO}”`,
    'texto emendado antes do link': `Filas no Node sem dor${LIMPO}`,
  };
  for (const [nome, colado] of Object.entries(formas)) {
    test(nome, () => assert.deepEqual(analisarLink(colado), { url: LIMPO, rede: 'linkedin' }));
  }

  test('o parêntese que faz parte do endereço fica', () => {
    assert.equal(analisarLink('https://pt.wikipedia.org/wiki/Node_(rede)').url, 'https://pt.wikipedia.org/wiki/Node_(rede)');
  });
  test('colado sozinho, o link fica inteiro: o último sinal faz parte do endereço', () => {
    for (const fim of ['Yahoo!', 'Yahoo.', 'Yahoo*', "Yahoo'"]) {
      const { url } = analisarLink(`  https://en.wikipedia.org/wiki/${fim}\n`);
      assert.equal(url, `https://en.wikipedia.org/wiki/${fim}`);
    }
  });
  test('no meio de uma frase, o ponto do fim continua saindo', () => {
    assert.equal(analisarLink('Leia https://lnkd.in/a.').url, 'https://lnkd.in/a');
  });
  test('com dois links, vale o primeiro', () => {
    assert.equal(analisarLink('https://dev.to/ana/filas e também https://x.com/ana/status/1').url, 'https://dev.to/ana/filas');
  });
  test('texto sem link continua recusado', () => {
    for (const ruim of ['isso não é um link', 'veja http:// aqui', 'https://...', 'https://localhost/x oi']) assert.equal(analisarLink(ruim), null, ruim);
  });
});

describe('publicar com texto junto e link que já é seu', () => {
  let amb, ana, bia;
  before(async () => {
    amb = await criarAmbiente();
    ana = await amb.pessoa('ana');
    bia = await amb.pessoa('bia');
  });
  after(() => amb.fechar());

  test('o post é salvo só com o link', async () => {
    const r = await ana.post('/api/posts', { url: `Veja: ${LIMPO}\nEnviado do meu celular`, titulo: 'Filas no Node' });
    assert.equal(r.status, 201);
    assert.equal(r.body.post.url, LIMPO);
    assert.equal(r.body.post.rede, 'linkedin');
  });

  test('link repetido: a quem publicou, diz que o post é dela e está no feed; a outra pessoa, só que já foi divulgado', async () => {
    const minha = await ana.post('/api/posts', { url: LIMPO, titulo: 'De novo' });
    assert.equal(minha.status, 409);
    assert.equal(minha.body.erro, 'Este link já foi divulgado no EngajaDev. Foi você quem publicou, e o post está no feed.');
    const outra = await bia.post('/api/posts', { url: LIMPO, titulo: 'De novo' });
    assert.equal(outra.status, 409);
    assert.equal(outra.body.erro, 'Este link já foi divulgado no EngajaDev.');
  });
});

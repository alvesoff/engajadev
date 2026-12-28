import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nomeDoArquivo } from '../scripts/backup.js';
import { dataDoNome, defeitoDaCopia, executar } from '../scripts/limpar-copias-antigas.js';

const SCRIPT = fileURLToPath(new URL('../scripts/limpar-copias-antigas.js', import.meta.url));
const DIA = 86_400_000;
const AGORA = Date.UTC(2026, 11, 30, 12, 0, 0);
const de = (dias, ms = 0) => nomeDoArquivo(new Date(AGORA - dias * DIA - ms));

describe('limpar cópias antigas (scripts/limpar-copias-antigas.js)', () => {
  let base;
  let pasta;
  const criar = (nome, conteudo = 'PGDMP dados', onde = pasta) => writeFileSync(join(onde, nome), conteudo);
  // Os arquivos daqui são de mentira. A conferência de verdade, com o pg_restore, está em restaurar.test.js.
  const inteira = () => null;
  const nomes = (onde = pasta) => readdirSync(onde).sort();
  const rodar = (...args) => executar({ args: [pasta, ...args], agora: AGORA, defeito: inteira });
  /** Um atalho, ou false se o Windows não deixar (link de arquivo pede permissão; o de pasta, "junction", não). */
  const atalho = (alvo, nome, tipo) => {
    try {
      symlinkSync(alvo, join(pasta, nome), tipo);
      return true;
    } catch (e) {
      if (e.code === 'EPERM') return false;
      throw e;
    }
  };

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), 'engajadev-copias-'));
    pasta = join(base, 'copias');
    mkdirSync(pasta);
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  test('sem --confirmar só mostra; com ele apaga só as de mais de 14 dias; na segunda vez não há nada', () => {
    // 14 dias em ponto ainda fica; um segundo a mais, sai.
    for (const n of [de(0), de(7), de(14), de(14, 1000), de(40)]) criar(n);
    criar(`${de(20)}.parcial`);
    criar(`${de(1)}.parcial`);
    const antes = nomes();
    const so = rodar();
    assert.equal(so.codigo, 0);
    assert.match(so.mensagem, /Seriam apagadas, com mais de 14 dias: 3\n/);
    assert.match(so.mensagem, /\(40 dias\)[\s\S]*Nada foi apagado.*--confirmar/);
    assert.deepEqual(nomes(), antes);

    const r = rodar('--confirmar');
    assert.equal(r.codigo, 0);
    assert.match(r.mensagem, /Apagadas, com mais de 14 dias: 3\n/);
    assert.deepEqual(nomes(), [de(0), `${de(1)}.parcial`, de(7), de(14)].sort());
    assert.match(rodar('--confirmar').mensagem, /Apagadas, com mais de 14 dias: 0/);
  });

  test('a cópia mais nova fica mesmo velha, e o comando pede um backup novo', () => {
    criar(de(30));
    criar(de(60));
    // Backup interrompido e arquivo que não abre não contam como a mais nova.
    criar(`${de(20)}.parcial`);
    criar(de(16), 'cortado');
    const r = rodar('--confirmar');
    assert.equal(r.codigo, 0);
    assert.deepEqual(nomes(), [de(16), de(30)].sort());
    assert.match(r.mensagem, /ATENÇÃO: a cópia mais nova já passou de 14 dias/);
  });

  test('não mexe no que não é cópia nossa, e aponta o que parece uma', () => {
    criar(de(0));
    const velha = de(40);
    const outros = ['excluidas.json', 'notas.txt', 'outro-20260101-000000.dump', velha.replace('.dump', ' (1).dump'), `${velha}.zip`, velha.toUpperCase()];
    // Nome certo, formato errado: não saiu do nosso backup.
    outros.push(de(41));
    for (const n of outros) criar(n, 'qualquer coisa');
    mkdirSync(join(pasta, de(42)));
    mkdirSync(join(pasta, 'sub'));
    criar(de(43), 'PGDMP', join(pasta, 'sub'));
    const antes = nomes();
    const r = rodar('--confirmar');
    assert.equal(r.codigo, 0);
    assert.deepEqual(nomes(), antes);
    assert.deepEqual(nomes(join(pasta, 'sub')), [de(43)]);
    const linha = r.mensagem.split('\n').find((l) => l.startsWith('Não mexi'));
    for (const n of [de(41), de(42), velha.replace('.dump', ' (1).dump'), `${velha}.zip`]) assert.ok(linha.includes(n), n);
    assert.ok(!linha.includes('notas.txt') && !linha.includes('excluidas.json'));
  });

  test('não segue atalho: nem de arquivo, nem de subpasta, nem a própria pasta', (t) => {
    const fora = join(base, 'fora');
    mkdirSync(fora);
    criar(de(50), 'PGDMP de fora', fora);
    criar(de(0));
    assert.ok(atalho(fora, de(51), 'junction'));
    if (!atalho(join(fora, de(50)), de(50), 'file')) t.diagnostic('atalho de arquivo não testado: o Windows não deixou criar');
    const antes = nomes();
    assert.match(rodar('--confirmar').mensagem, /Apagadas, com mais de 14 dias: 0/);
    assert.deepEqual(nomes(), antes);

    const porAtalho = executar({ args: [`${join(pasta, de(51))}/`, '--confirmar'], agora: AGORA, defeito: inteira });
    assert.equal(porAtalho.codigo, 1);
    assert.match(porAtalho.mensagem, /Nada foi apagado\. Isto é um atalho/);
    assert.equal(readFileSync(join(fora, de(50)), 'utf8'), 'PGDMP de fora');
  });

  test('data estranha para tudo: dia que não existe, futuro ou antes do projeto', () => {
    for (const n of ['engajadev-20260231-101010.dump', 'engajadev-20261301-101010.dump', 'engajadev-20261201-250000.dump', de(-2), 'engajadev-19700101-000000.dump', 'engajadev-00000000-000000.dump']) {
      criar(de(0));
      criar(de(40));
      criar(n);
      const r = rodar('--confirmar');
      assert.equal(r.codigo, 1, n);
      assert.match(r.mensagem, /^Nada foi apagado\. Data estranha/);
      assert.ok(r.mensagem.includes(n));
      assert.equal(nomes().length, 3, n);
      rmSync(join(pasta, n));
    }
    assert.equal(dataDoNome('engajadev-20260228-235959.dump'), Date.UTC(2026, 1, 28, 23, 59, 59));
    assert.equal(dataDoNome('engajadev-20260228-235959.dump.bak'), null);
  });

  test('se um arquivo não puder ser apagado, diz qual e termina com erro', () => {
    for (const n of [de(0), de(20), de(30)]) criar(n);
    const apagar = (c) => {
      if (c.endsWith(de(20))) throw Object.assign(new Error('preso'), { code: 'EBUSY' });
      rmSync(c);
    };
    const r = executar({ args: [pasta, '--confirmar'], agora: AGORA, defeito: inteira, apagar });
    assert.equal(r.codigo, 1);
    assert.ok(r.mensagem.includes(`NÃO deu para apagar: ${de(20)} (EBUSY)`));
    assert.match(r.mensagem, /Apagadas, com mais de 14 dias: 1\n/);
    assert.ok(existsSync(join(pasta, de(20))) && !existsSync(join(pasta, de(30))));
  });

  test('mostra a lista antes de apagar a primeira', () => {
    for (const n of [de(0), de(20), de(30)]) criar(n);
    const antes = nomes();
    let vista;
    const r = executar({
      args: [pasta, '--confirmar'],
      agora: AGORA,
      defeito: inteira,
      mostrar: (texto) => {
        assert.deepEqual(nomes(), antes, 'nada saiu ainda');
        vista = texto;
      },
    });
    assert.equal(r.codigo, 0);
    assert.match(vista, /^Vão ser apagadas de .*: 2\n/);
    assert.ok(vista.includes(de(20)) && vista.includes(de(30)) && !vista.includes(de(0)));
    assert.deepEqual(nomes(), [de(0)]);
  });

  test('se a cópia mais nova some no meio da limpeza, as outras ficam', () => {
    for (const n of [de(0), de(20), de(30), de(40)]) criar(n);
    const apagar = (c) => {
      rmSync(c);
      rmSync(join(pasta, de(0)));
    };
    const r = executar({ args: [pasta, '--confirmar'], agora: AGORA, defeito: inteira, apagar });
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /NÃO deu para apagar: .*a cópia mais nova sumiu/);
    assert.deepEqual(nomes(), [de(30), de(40)].sort());
  });

  test('cópia mais nova estragada, ou que não dá para conferir: para sem apagar nada, com e sem --confirmar', () => {
    for (const n of [de(0), de(20), de(30), `${de(1)}.parcial`]) criar(n);
    const antes = nomes();
    const conferidas = [];
    const defeito = (c) => {
      conferidas.push(c);
      return 'could not read from input file: end of file';
    };
    for (const args of [[pasta], [pasta, '--confirmar']]) {
      const r = executar({ args, agora: AGORA, defeito, apagar: () => assert.fail('apagou'), mostrar: () => assert.fail('não há lista para mostrar') });
      assert.equal(r.codigo, 1);
      assert.ok(r.mensagem.startsWith(`Nada foi apagado. Não dá para confiar na cópia mais nova, ${de(0)}: could not read`), r.mensagem);
      assert.match(r.mensagem, /Faça um backup novo/);
    }
    assert.deepEqual(nomes(), antes);
    assert.ok(conferidas.length === 2 && conferidas.every((c) => c.endsWith(de(0))), 'confere só a mais nova');
    assert.match(defeitoDaCopia(join(pasta, de(0)), { PATH: '' }), /não achei o pg_restore/);
  });

  test('uso errado não apaga nada; pela linha de comando, a mais nova é conferida de verdade', () => {
    for (const args of [[], [pasta, pasta], [pasta, '--confirma'], ['--confirmar'], ['', '--confirmar']]) assert.equal(executar({ args }).codigo, 2, args.join(' '));
    assert.match(executar({ args: [join(base, 'nao-existe'), '--confirmar'] }).mensagem, /A pasta não existe/);
    assert.match(executar({ args: [resolve('package.json'), '--confirmar'] }).mensagem, /não é uma pasta/);

    const hoje = nomeDoArquivo(new Date());
    const velha = nomeDoArquivo(new Date(Date.now() - 15 * DIA));
    criar(hoje);
    criar(velha);
    const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
    // Com ou sem o Postgres neste computador, um arquivo só com o começo certo não passa.
    for (const args of [[pasta], [pasta, '--confirmar']]) {
      const r = cli(...args);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^Nada foi apagado\. Não dá para confiar na cópia mais nova/);
    }
    assert.deepEqual(nomes(), [velha, hoje].sort());
    assert.equal(cli().status, 2);
  });
});

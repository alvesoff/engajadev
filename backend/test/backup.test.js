import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ambienteDoUrl, nomeDoArquivo, fazerBackup, SEM_PG_DUMP } from '../scripts/backup.js';

describe('backup do Postgres (scripts/backup.js)', () => {
  test('separa o DATABASE_URL nas variáveis PG*, decodificando a senha', () => {
    const e = ambienteDoUrl('postgres://usu:p%40ss%2Fx@db.exemplo.com:5432/meubanco?sslmode=require');
    assert.deepEqual(e, { PGHOST: 'db.exemplo.com', PGPORT: '5432', PGUSER: 'usu', PGPASSWORD: 'p@ss/x', PGDATABASE: 'meubanco', PGSSLMODE: 'require' });
  });

  test('recusa endereço que não é de Postgres, sem repetir o endereço na mensagem', () => {
    assert.throws(() => ambienteDoUrl('mysql://usu:segredo@host/db'), (e) => !e.message.includes('segredo'));
    assert.throws(() => ambienteDoUrl('isso não é url'), /não é um endereço válido/);
  });

  test('nome do arquivo em UTC', () => {
    assert.equal(nomeDoArquivo(new Date('2026-03-04T05:06:07Z')), 'engajadev-20260304-050607.dump');
  });

  test('sem DATABASE_URL: erro claro', () => {
    const r = fazerBackup({ env: {} });
    assert.equal(r.codigo, 1);
    assert.match(r.mensagem, /Falta o DATABASE_URL/);
  });

  test('sem pg_dump no PATH: mostra o passo a passo da Render e não vaza a URL', () => {
    const url = 'postgres://usu:segredo-secreto@db.exemplo.com/banco';
    const r = fazerBackup({ env: { DATABASE_URL: url, PATH: '' }, pasta: 'nao-deve-ser-criada-xyz' });
    assert.equal(r.codigo, 1);
    assert.equal(r.mensagem, SEM_PG_DUMP);
    assert.ok(!r.mensagem.includes('segredo-secreto'));
  });
});

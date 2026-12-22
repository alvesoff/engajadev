import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { criarAmbiente } from './ajuda.js';
import { abrirBanco } from '../src/db.js';
import { definirAdmin, listarAdmins } from '../src/admin.js';

describe('quem administra', () => {
  test('cadastrar com qualquer e-mail não dá admin, nem o e-mail que antes ia no ADMIN_EMAILS', async () => {
    const antes = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = 'chefe@exemplo.com';
    const amb = await criarAmbiente();
    try {
      const intruso = await amb.pessoa('chefe');
      assert.equal((await intruso.get('/api/auth/eu')).body.admin, false);
      assert.equal((await intruso.get('/api/admin/regras')).status, 403);
      assert.equal((await intruso.get('/api/admin/resgates')).status, 403);
      assert.equal((await intruso.get('/api/admin/denuncias')).status, 403);
    } finally {
      if (antes === undefined) delete process.env.ADMIN_EMAILS;
      else process.env.ADMIN_EMAILS = antes;
      await amb.fechar();
    }
  });

  test('admin é a marca na conta: vale na hora e sai quando é tirada', async () => {
    const amb = await criarAmbiente();
    try {
      const chefe = await amb.pessoa('chefe');
      assert.deepEqual(definirAdmin(amb.db, 'CHEFE@exemplo.com'), {
        nome: 'Chefe',
        usuario: 'chefe',
        email: 'chefe@exemplo.com',
        admin: true,
      });
      assert.equal((await chefe.get('/api/auth/eu')).body.admin, true);
      assert.equal((await chefe.get('/api/admin/regras')).status, 200);

      definirAdmin(amb.db, 'chefe@exemplo.com', false);
      assert.equal((await chefe.get('/api/auth/eu')).body.admin, false);
      assert.equal((await chefe.get('/api/admin/regras')).status, 403);
    } finally {
      await amb.fechar();
    }
  });

  test('não dá para marcar como admin um e-mail que ainda não tem conta', () => {
    const db = abrirBanco(':memory:');
    assert.throws(() => definirAdmin(db, 'ninguem@exemplo.com'), /Não existe conta com o e-mail ninguem@exemplo.com/);
    assert.throws(() => definirAdmin(db, '  '), /Informe o e-mail da conta/);
    assert.deepEqual(listarAdmins(db), []);
  });

  test('banco antigo ganha a coluna admin sem ninguém marcado', () => {
    const dir = mkdtempSync(join(tmpdir(), 'engajadev-admin-'));
    try {
      const caminho = join(dir, 'antigo.db');
      const velho = new DatabaseSync(caminho);
      velho.exec(`CREATE TABLE usuarios (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, usuario TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE, senha_hash TEXT NOT NULL, criado_em INTEGER NOT NULL)`);
      velho.prepare('INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?)').run('Ana', 'ana', 'ana@exemplo.com', 'x', 1);
      velho.close();
      const db = abrirBanco(caminho);
      assert.equal(db.prepare('SELECT admin FROM usuarios').get().admin, 0);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('npm run admin dá, lista e tira admin pelo terminal', () => {
    const dir = mkdtempSync(join(tmpdir(), 'engajadev-admin-'));
    try {
      const caminho = join(dir, 'cli.db');
      const db = abrirBanco(caminho);
      db.prepare('INSERT INTO usuarios (nome, usuario, email, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?)').run('Ana Souza', 'ana_dev', 'ana@exemplo.com', 'x', 1);
      db.close();
      const rodar = (...args) =>
        execFileSync(process.execPath, ['src/admin.js', ...args], { env: { ...process.env, DB_PATH: caminho }, encoding: 'utf8' }).trim();
      assert.equal(rodar('ana@exemplo.com'), 'Ana Souza (@ana_dev) <ana@exemplo.com> agora administra.');
      assert.equal(rodar('--listar'), 'Ana Souza (@ana_dev) <ana@exemplo.com>');
      assert.equal(rodar('--remover', 'ana@exemplo.com'), 'Ana Souza (@ana_dev) <ana@exemplo.com> não administra mais.');
      assert.equal(rodar('--listar'), 'Ninguém administra ainda.');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
